import { Link } from 'react-router-dom';
import { FilePlus2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Alert, Loading } from '@/components/ui/Feedback';
import { useApi } from '@/hooks/useApi';
import { formatDate } from '@/lib/these';
import { SEANCES, nomComplet, nomSalle, type Seance, type TheseAPlanifier } from '@/lib/scolarite';

interface TableauDeBord {
  compteurs: {
    aPlanifier: number;
    convocationsAEnvoyer: number;
    soutenancesCeMois: number;
    attestationsDelivrees: number;
  };
  dossiersRecents: Seance[];
  aPlanifier: TheseAPlanifier[];
}

const RACCOURCIS = [
  { to: '/scolarite/planification', label: 'Planification' },
  { to: '/scolarite/convocations', label: 'Convocations' },
  { to: '/scolarite/decisions', label: 'Décisions' },
  { to: '/scolarite/archives', label: 'Archives' },
];

export function ScolariteDashboard() {
  const { data, error, loading } = useApi<TableauDeBord>('/api/scolarite/tableau-de-bord');

  if (loading && !data) return <Loading />;
  if (!data) return <Alert message={error} />;

  const { compteurs } = data;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-h1 text-app-text">Tableau de bord scolarité</h1>
        <Link to="/scolarite/theses/nouvelle">
          <Button icon={<FilePlus2 size={16} />}>Nouvelle thèse</Button>
        </Link>
      </div>

      <div className="grid grid-cols-4 gap-4 w-full max-lg:grid-cols-2 max-sm:grid-cols-1">
        {[
          ['À planifier', compteurs.aPlanifier],
          ['Convocations à envoyer', compteurs.convocationsAEnvoyer],
          ['Soutenances ce mois', compteurs.soutenancesCeMois],
          ['Attestations délivrées', compteurs.attestationsDelivrees],
        ].map(([label, valeur]) => (
          <Card key={label} className="p-5 gap-2">
            <span className="text-caption text-app-text-secondary">{label}</span>
            <span className="font-serif text-display text-app-text leading-none">{valeur}</span>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        {RACCOURCIS.map((r) => (
          <Link key={r.to} to={r.to}>
            <Button variant="outline" size="sm">
              {r.label} →
            </Button>
          </Link>
        ))}
      </div>

      <Card className="gap-4 w-full">
        <h2 className="text-title text-app-text">Dossiers de soutenance récents</h2>
        {data.dossiersRecents.length === 0 && data.aPlanifier.length === 0 && (
          <p className="text-caption text-app-text-secondary">Aucun dossier pour le moment.</p>
        )}
        <div className="flex flex-col w-full divide-y divide-app-border text-body-sm">
          {data.aPlanifier.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="font-medium text-app-text">{nomComplet(t.doctorant)}</span>
              <div className="flex items-center gap-3">
                <StatusBadge status="valide" label="À planifier" />
                <Link to="/scolarite/planification">
                  <Button variant="ghost" size="sm">Planifier →</Button>
                </Link>
              </div>
            </div>
          ))}
          {data.dossiersRecents.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="flex flex-col">
                <span className="font-medium text-app-text">{nomComplet(s.these?.doctorant)}</span>
                <span className="text-caption text-app-text-secondary">
                  {formatDate(s.date_soutenance)} · {nomSalle(s.salle)}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge status={SEANCES[s.statut].badge} label={SEANCES[s.statut].label} />
                <Link to={`/scolarite/soutenance/${s.id}/deroulement`}>
                  <Button variant="ghost" size="sm">Gérer →</Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
