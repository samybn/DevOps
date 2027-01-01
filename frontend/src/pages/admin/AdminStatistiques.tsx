import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Alert, Loading } from '@/components/ui/Feedback';
import { useApi } from '@/hooks/useApi';
import { useAction } from '@/hooks/useAction';
import { apiDownload } from '@/lib/api';
import { DECISIONS, type Decision } from '@/lib/scolarite';

interface Statistiques {
  globales: { total_theses: number; soutenances_programmees: number } | null;
  annee: number;
  soutenancesAnnee: number;
  tauxReussiteDirect: number | null;
  repartition: { decision: Decision; mention: string | null; total: number; pourcentage: number }[];
  delais: Record<
    'validationJury' | 'rapports' | 'convocationSeance' | 'depotSoutenance' | 'seanceAttestation',
    number | null
  >;
}

const ETAPES: [keyof Statistiques['delais'], string][] = [
  ['validationJury', 'Soumission → validation du jury'],
  ['rapports', 'Validation du jury → dépôt des rapports'],
  ['convocationSeance', 'Convocation → séance'],
  ['depotSoutenance', 'Dépôt du manuscrit → soutenance'],
  ['seanceAttestation', 'Séance → attestation'],
];

const jours = (n: number | null) => (n === null ? '—' : `${n} j.`);

export function AdminStatistiques() {
  const { data, error, loading } = useApi<Statistiques>('/api/admin/statistiques');
  const action = useAction();

  if (loading && !data) return <Loading />;
  if (!data) return <Alert message={error} />;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 w-full">
        <h1 className="font-serif text-h1 text-app-text">Statistiques académiques</h1>
        <Button
          variant="outline"
          disabled={action.busy}
          onClick={() =>
            action.run(() =>
              apiDownload('/api/admin/statistiques/export', 'statistiques_soutenances.csv')
            )
          }
        >
          Exporter en CSV
        </Button>
      </div>
      <Alert message={action.error} />

      <div className="grid grid-cols-4 gap-4 w-full max-lg:grid-cols-2 max-sm:grid-cols-1">
        {[
          ['Thèses', data.globales?.total_theses ?? 0],
          ['Soutenances convoquées', data.globales?.soutenances_programmees ?? 0],
          [`Soutenances ${data.annee}`, data.soutenancesAnnee],
          [
            'Taux de réussite direct',
            data.tauxReussiteDirect === null ? '—' : `${data.tauxReussiteDirect} %`,
          ],
        ].map(([label, valeur]) => (
          <Card key={label} className="p-5 gap-2">
            <span className="text-caption text-app-text-secondary">{label}</span>
            <span className="font-serif text-display text-app-text leading-none">{valeur}</span>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-6 w-full max-lg:grid-cols-1">
        <Card className="gap-3">
          <h2 className="text-title text-app-text">Répartition des décisions</h2>
          {data.repartition.length === 0 && <p className="text-caption">Aucune décision.</p>}
          {data.repartition.map((r) => (
            <div key={`${r.decision}-${r.mention}`} className="flex flex-col gap-1 w-full">
              <div className="flex justify-between gap-3 text-caption">
                <span>
                  {DECISIONS[r.decision].label}
                  {r.mention ? ` (${r.mention})` : ''}
                </span>
                <span>
                  {r.total} ({r.pourcentage} %)
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-app-border overflow-hidden">
                <div className="h-full bg-app-action" style={{ width: `${r.pourcentage}%` }} />
              </div>
            </div>
          ))}
        </Card>

        <Card className="gap-3">
          <h2 className="text-title text-app-text">Délais moyens</h2>
          {ETAPES.map(([cle, label]) => (
            <div key={cle} className="flex justify-between gap-3 w-full text-caption">
              <span>{label}</span>
              <strong>{jours(data.delais[cle])}</strong>
            </div>
          ))}
        </Card>
      </div>
    </>
  );
}
