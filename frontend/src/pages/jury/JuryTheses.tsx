import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, MapPin } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Alert, Loading } from '@/components/ui/Feedback';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiFetch } from '@/lib/api';

type Commission = {
  id: string;
  qualite: string;
  rapport_statut: string;
  these: {
    id: string;
    numero_dossier: string;
    titre: string;
    doctorant: { nom: string; prenom: string } | null;
    soutenance?: {
      date_soutenance: string;
      heure_debut: string;
      salle?: { numero: number; bloc: string; localisation: string } | null;
    } | null;
  };
  manuscrit?: { version: string; nb_pages: number; sha256: string } | null;
};

const ROLE_LABELS: Record<string, string> = {
  RAPPORTEUR: 'Rapporteur',
  PRESIDENT: 'Président',
  EXAMINATEUR: 'Examinateur',
  DIRECTEUR: 'Directeur',
  CO_DIRECTEUR: 'Co-directeur',
  INVITE: 'Invité',
};

function getRapportBadge(statut: string): {
  status: 'propose' | 'valide' | 'corrections' | 'ajourne' | 'clos';
  label: string;
} {
  switch (statut) {
    case 'FAVORABLE':
      return { status: 'valide', label: 'Favorable' };
    case 'RESERVES':
      return { status: 'corrections', label: 'Avec réserves' };
    case 'DEFAVORABLE':
      return { status: 'ajourne', label: 'Défavorable' };
    case 'EN_ATTENTE':
      return { status: 'propose', label: 'Rapport en attente' };
    default:
      return { status: 'clos', label: 'Non applicable' };
  }
}

export function JuryTheses() {
  const [rows, setRows] = useState<Commission[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ commissions: Commission[] }>('/api/jury')
      .then((r) => setRows(r.commissions))
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : 'Chargement des commissions impossible.')
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="text-caption text-app-text-secondary tracking-wide uppercase">
          Espace Membre de jury
        </span>
        <h1 className="font-serif text-h1 text-app-text">Mes commissions de thèse</h1>
        <p className="text-body text-app-text-secondary">
          Consultez les manuscrits validés, déposez vos rapports et suivez vos séances.
        </p>
      </div>

      {loading && <Loading />}
      {error && <Alert type="error" message={error} />}

      {!loading && !error && rows.length === 0 && (
        <Card>
          <p className="text-body-sm text-app-text-secondary">
            Aucune commission ne vous est actuellement affectée.
          </p>
        </Card>
      )}

      {!loading && !error && (
        <div className="flex flex-col gap-4">
          {rows.map((c) => {
            const s = c.these?.soutenance;
            const m = c.manuscrit;
            const rapportBadge = getRapportBadge(c.rapport_statut);

            return (
              <Card key={c.id} className="gap-4">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <b className="text-body-sm text-app-text">
                        {c.these?.doctorant
                          ? `${c.these.doctorant.prenom} ${c.these.doctorant.nom}`
                          : 'Doctorant non renseigné'}
                      </b>
                      <span className="text-caption text-app-text-secondary">
                        · {ROLE_LABELS[c.qualite] || c.qualite}
                      </span>
                    </div>
                    <StatusBadge status={rapportBadge.status} label={rapportBadge.label} />
                  </div>
                  <h2 className="font-serif text-h3 text-app-text">{c.these?.titre}</h2>
                  <span className="text-caption text-app-text-secondary">
                    Dossier {c.these?.numero_dossier} · Manuscrit{' '}
                    {m ? `${m.version} (${m.nb_pages} pages)` : 'non disponible'}
                  </span>
                </div>

                <hr className="w-full border-0 h-px bg-app-border" />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  {s ? (
                    <div className="flex flex-wrap gap-4 text-caption text-app-text-secondary">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar size={14} /> {s.date_soutenance}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock size={14} /> {s.heure_debut}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin size={14} />{' '}
                        {s.salle
                          ? `${s.salle.numero} ${s.salle.bloc} - ${s.salle.localisation}`
                          : 'Salle à préciser'}
                      </span>
                    </div>
                  ) : (
                    <span className="text-caption text-app-text-secondary">
                      Séance non planifiée
                    </span>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <Link to={`/jury/these/${c.id}/lecture`}>
                      <Button size="sm" variant="outline">
                        Lire le manuscrit
                      </Button>
                    </Link>
                    {c.qualite === 'RAPPORTEUR' && (
                      <Link to={`/jury/these/${c.id}/rapport`}>
                        <Button size="sm">
                          {c.rapport_statut === 'EN_ATTENTE'
                            ? 'Déposer mon rapport'
                            : 'Consulter / modifier le rapport'}
                        </Button>
                      </Link>
                    )}
                    <Link to={`/jury/these/${c.id}/seance`}>
                      <Button size="sm" variant="ghost">
                        Séance
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
