import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Alert, Loading } from '@/components/ui/Feedback';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useAuth } from '@/context/AuthContext';
import { useApi } from '@/hooks/useApi';
import { JURY_BADGES, JURY_LABELS, formatDate, type JuryStatut } from '@/lib/these';

interface Jury {
  these_id: string;
  numero_dossier: string;
  titre: string;
  doctorant: string | null;
  directeur: string | null;
  nb_membres: number;
  statut: JuryStatut;
  soumis_le: string | null;
}

interface Liste {
  jurys: Jury[];
  compteurs: { total: number; aValider: number };
}

const FILTRES = [
  ['EN_ATTENTE', 'À valider'],
  ['VALIDE', 'Validés'],
  ['REFUSE', 'Refusés'],
  ['', 'Tous'],
] as const;

export function DepartementValidations() {
  const { user } = useAuth();
  const [statut, setStatut] = useState('EN_ATTENTE');
  const [search, setSearch] = useState('');
  const query = new URLSearchParams({ statut, q: search });
  const { data, error, loading } = useApi<Liste>(`/api/departement/jurys?${query}`);

  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="text-caption text-app-text-secondary tracking-wide uppercase">
          Département {user?.departement}
        </span>
        <h1 className="font-serif text-h1 text-app-text">Validation des jurys de thèse</h1>
        <p className="text-body text-app-text-secondary">
          {data ? `${data.compteurs.aValider} proposition(s) à traiter sur ${data.compteurs.total}.` : ' '}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {FILTRES.map(([value, label]) => (
          <Button key={label} size="sm" variant={statut === value ? 'primary' : 'outline'} onClick={() => setStatut(value)}>
            {label}
          </Button>
        ))}
        <label className="flex items-center gap-2 p-2 bg-app-nested rounded-field">
          <Search size={16} className="text-app-text-secondary" />
          <input
            type="search"
            aria-label="Rechercher"
            placeholder="Doctorant, directeur, sujet…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-transparent outline-none text-caption w-56"
          />
        </label>
      </div>

      <Alert message={error} />

      <Card className="gap-4">
        <div className="flex items-center gap-3">
          <ClipboardCheck size={22} className="text-app-action" />
          <h2 className="text-title text-app-text">Propositions ({data?.jurys.length ?? 0})</h2>
        </div>
        {loading && !data && <Loading />}
        {data?.jurys.length === 0 && (
          <p className="text-body-sm text-app-text-secondary">Aucune proposition pour ce filtre.</p>
        )}
        <div className="flex flex-col w-full divide-y divide-app-border">
          {data?.jurys.map((j) => (
            <div key={j.these_id} className="flex items-center justify-between py-4 gap-4 max-sm:flex-col max-sm:items-start">
              <div className="flex flex-col gap-1 min-w-0 flex-1">
                <span className="text-label text-app-text">{j.doctorant}</span>
                <p className="text-caption text-app-text-secondary line-clamp-1">{j.titre}</p>
                <span className="text-tiny text-app-text-secondary">
                  {j.numero_dossier} · Direction : {j.directeur} · {j.nb_membres} membres · Soumis le{' '}
                  {formatDate(j.soumis_le)}
                </span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <StatusBadge status={JURY_BADGES[j.statut]} label={JURY_LABELS[j.statut]} />
                <Link to={`/departement/validations/${j.these_id}`}>
                  <Button variant="outline" size="sm">
                    Examiner →
                  </Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
