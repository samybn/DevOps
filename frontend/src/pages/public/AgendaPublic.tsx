import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, MapPin, Search, ArrowLeft, GraduationCap, AlertCircle } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiFetch, ApiError } from '@/lib/api';

interface SoutenancePublique {
  soutenance_id: string;
  these_id: string;
  titre: string;
  specialite: string;
  laboratoire: string;
  doctorant: string;
  directeur: string;
  date_soutenance: string;
  heure: string;
  num_salle: number | null;
  bloc_salle: string | null;
  salle_localisation: string | null;
  salle_label: string;
  statut: string;
}

const STATUT_CONFIG: Record<
  string,
  { badge: 'convoque' | 'valide' | 'soutenu' | 'propose'; label: string }
> = {
  PLANIFIEE: { badge: 'valide', label: 'Séance planifiée' },
  CONVOQUEE: { badge: 'convoque', label: 'Séance convoquée' },
  SOUTENUE: { badge: 'soutenu', label: 'Soutenue' },
};

function formatDateFr(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function AgendaPublic() {
  const [search, setSearch] = useState('');
  const [soutenances, setSoutenances] = useState<SoutenancePublique[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const query = search.trim()
          ? `?q=${encodeURIComponent(search.trim())}`
          : '';
        const data = await apiFetch<{
          soutenances: SoutenancePublique[];
          total: number;
        }>(`/api/public/agenda${query}`, { skipAuthRedirect: true });
        if (active) setSoutenances(data.soutenances);
      } catch (err) {
        if (active) {
          setErrorMessage(
            err instanceof ApiError
              ? err.message
              : "Impossible de charger l'agenda des soutenances."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search]);

  return (
    <div className="min-h-screen bg-app-bg flex flex-col">
      {/* Header public */}
      <header className="flex items-center justify-between px-8 py-6 bg-app-surface border-b border-app-border max-sm:px-4">
        <div className="flex items-center gap-3">
          <GraduationCap size={28} className="text-app-text" />
          <div className="flex flex-col">
            <span className="font-serif text-h3 text-app-text leading-tight">Soutenances</span>
            <span className="text-caption text-app-text-secondary">
              Agenda public · Portail académique
            </span>
          </div>
        </div>
        <Link
          to="/connexion"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-pill bg-app-action text-white text-label hover:bg-app-action-hover transition-colors"
        >
          <ArrowLeft size={16} />
          Accès portail
        </Link>
      </header>

      {/* Main content */}
      <main className="flex-1 max-w-[1100px] w-full mx-auto px-6 py-10 flex flex-col gap-8">
        <div className="flex flex-col gap-3">
          <span className="text-caption text-app-text-secondary tracking-wide uppercase">
            Diffusion publique
          </span>
          <h1 className="font-serif text-h1 text-app-text">
            Soutenances de doctorat
          </h1>
          <p className="text-body text-app-text-secondary max-w-2xl">
            Consultez les dates, horaires et lieux des soutenances de thèses programmées ou soutenues au sein de l&apos;établissement. Les séances publiques sont accessibles sous réserve des capacités d&apos;accueil.
          </p>
        </div>

        {/* Search bar */}
        <div className="flex items-center gap-3 p-3 bg-app-surface rounded-field border border-app-border max-w-md">
          <Search size={18} className="text-app-text-secondary shrink-0" />
          <input
            type="search"
            placeholder="Rechercher un candidat, sujet, laboratoire, salle…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 bg-transparent outline-none text-body-sm text-app-text placeholder:text-app-text-secondary"
          />
        </div>

        {/* Error state */}
        {errorMessage && (
          <div
            role="alert"
            className="flex items-center gap-2.5 p-4 rounded-field bg-decision-ajourne-bg text-decision-ajourne-text text-body-sm"
          >
            <AlertCircle size={18} className="shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* List of soutenances */}
        <div className="flex flex-col gap-4">
          {loading ? (
            <div className="p-8 text-center text-body-sm text-app-text-secondary bg-app-surface rounded-card border border-app-border">
              Chargement des soutenances…
            </div>
          ) : soutenances.length > 0 ? (
            soutenances.map((s) => {
              const cfg = STATUT_CONFIG[s.statut] || {
                badge: 'propose' as const,
                label: s.statut,
              };
              return (
                <Card key={s.soutenance_id} className="gap-4 hover:border-app-text/20 transition-colors">
                  <div className="flex items-start justify-between gap-4 w-full max-sm:flex-col">
                    <div className="flex flex-col gap-1.5 flex-1">
                      <span className="text-caption text-app-text-secondary">
                        {s.laboratoire} · {s.specialite}
                      </span>
                      <h2 className="font-serif text-h3 text-app-text font-normal">
                        {s.titre}
                      </h2>
                      <div className="flex items-center gap-2 flex-wrap mt-1">
                        <span className="text-label text-app-text">
                          Candidat(e) : {s.doctorant}
                        </span>
                        <span className="text-caption text-app-text-secondary">
                          · Direction : {s.directeur}
                        </span>
                      </div>
                    </div>
                    <StatusBadge status={cfg.badge} label={cfg.label} />
                  </div>

                  <hr className="w-full border-0 h-px bg-app-border" />

                  <div className="flex items-center gap-6 text-caption text-app-text-secondary max-sm:flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-app-text font-medium">
                      <Calendar size={16} className="text-app-action" />
                      {formatDateFr(s.date_soutenance)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock size={16} />
                      {s.heure}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin size={16} />
                      {s.salle_label}
                    </span>
                  </div>
                </Card>
              );
            })
          ) : (
            <div className="p-8 text-center text-body-sm text-app-text-secondary bg-app-surface rounded-card border border-app-border">
              Aucune soutenance trouvée pour votre recherche.
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-app-border py-6 px-8 text-center text-caption text-app-text-secondary bg-app-surface">
        Portail académique · Décret exécutif n° 98-254 et arrêtés ministériels relatifs aux études doctorales
      </footer>
    </div>
  );
}
