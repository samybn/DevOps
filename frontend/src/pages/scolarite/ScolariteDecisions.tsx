import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Alert, Loading } from '@/components/ui/Feedback';
import { useApi } from '@/hooks/useApi';
import { useAction } from '@/hooks/useAction';
import { apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/these';
import { DECISIONS, nomComplet, type Decision, type Personne } from '@/lib/scolarite';

const BASE = '/api/scolarite/decisions';

interface Ligne {
  id: string;
  date_soutenance: string;
  decision: Decision;
  mention: string | null;
  statut_corrections: 'NON_REQUIS' | 'EN_ATTENTE' | 'DEPOSE' | 'VALIDE';
  echeance?: string;
  enRetard?: boolean;
  these: {
    titre: string;
    doctorant: Personne | null;
    attestation: object | object[] | null;
  } | null;
}

const CORRECTIONS = {
  NON_REQUIS: 'Non requises',
  EN_ATTENTE: 'En attente du dépôt',
  DEPOSE: 'Déposées, à valider',
  VALIDE: 'Validées',
};

export function ScolariteDecisions() {
  const { data, error, loading, reload } = useApi<Ligne[]>(BASE);
  const action = useAction(reload);

  const telecharger = (id: string) =>
    action.run(async () => {
      const { url } = await apiFetch<{ url: string }>(`${BASE}/${id}/attestation`);
      window.open(url, '_blank', 'noopener,noreferrer');
    });

  if (loading && !data) return <Loading />;

  return (
    <>
      <h1 className="font-serif text-h1 text-app-text">Décisions et suivi des corrections</h1>
      <Alert message={action.error ?? error} />
      <Alert type="success" message={action.success} />
      {data?.length === 0 && <p className="text-body-sm">Aucune décision enregistrée.</p>}

      {data?.map((d) => {
        const attestation = [d.these?.attestation].flat()[0];
        const admis =
          d.decision === 'ADMIS' ||
          (d.decision === 'ADMIS_AVEC_CORRECTIONS' && d.statut_corrections === 'VALIDE');

        return (
          <Card key={d.id} className="gap-3 w-full">
            <div className="flex flex-wrap items-start justify-between gap-3 w-full">
              <div className="flex flex-col gap-1">
                <span className="text-title text-app-text">{nomComplet(d.these?.doctorant)}</span>
                <span className="text-caption text-app-text-secondary">
                  {d.these?.titre} · soutenu le {formatDate(d.date_soutenance)}
                </span>
                {d.mention && <span className="text-caption">Mention : {d.mention}</span>}
              </div>
              <StatusBadge status={DECISIONS[d.decision].badge} label={DECISIONS[d.decision].label} />
            </div>

            {d.decision === 'ADMIS_AVEC_CORRECTIONS' && (
              <p className="text-caption text-app-text-secondary">
                Corrections : {CORRECTIONS[d.statut_corrections]} · échéance {formatDate(d.echeance)}
              </p>
            )}
            {d.enRetard && <Alert type="warning" message="Délai de correction dépassé." />}

            <div className="flex flex-wrap gap-2">
              {d.statut_corrections === 'DEPOSE' && (
                <Button
                  size="sm"
                  disabled={action.busy}
                  onClick={() =>
                    action.run(async () => {
                      const res = await apiFetch<{ attestationError?: string }>(
                        `${BASE}/${d.id}/valider-corrections`,
                        { method: 'PATCH' }
                      );
                      if (res.attestationError) {
                        throw new Error(res.attestationError);
                      }
                    }, 'Corrections validées et attestation générée.')
                  }
                >
                  Valider les corrections
                </Button>
              )}
              {admis && !attestation && (
                <Button
                  size="sm"
                  disabled={action.busy}
                  onClick={() =>
                    action.run(
                      () => apiFetch(`${BASE}/${d.id}/attestation`, { method: 'POST' }),
                      'Attestation générée.'
                    )
                  }
                >
                  Générer l’attestation
                </Button>
              )}
              {attestation && (
                <Button variant="outline" size="sm" disabled={action.busy} onClick={() => telecharger(d.id)}>
                  Télécharger l’attestation
                </Button>
              )}
            </div>
          </Card>
        );
      })}
    </>
  );
}
