
import { useCallback, useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { apiFetch } from '@/lib/api';
import { Activity, RefreshCw, Database, Server } from 'lucide-react';

type Job = {
  id: string;
  nom_job: string;
  statut: string;
  duree_ms: number | null;
  details: string | null;
  executed_at: string;
};

type Data = {
  api: { ok: boolean };
  supabase: { ok: boolean; error?: string };
  jobs: Job[];
  audits: unknown[];
  jobsDisponibles: string[];
};

const JOBS_AUTORISES = [
  'rappels-echeance',
  'envoi-convocations',
  'levee-embargo',
];

const descriptions: Record<string, string> = {
  'rappels-echeance':
    'Créer des notifications pour les rapporteurs dont le rapport est en attente.',
  'envoi-convocations':
    'Envoyer les convocations en attente ou en échec.',
  'levee-embargo':
    'Lever les embargos dont la date de fin est atteinte.',
};

export function AdminSupervision() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(() => {
    return apiFetch<Data>('/api/admin/supervision')
      .then(setData)
      .catch(e => setError(e.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (name: string) => {
    if (!JOBS_AUTORISES.includes(name)) return;

    setBusy(name);
    setError('');

    try {
      await apiFetch(`/api/admin/supervision/jobs/${name}/run`, {
        method: 'POST',
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Échec tâche');
      await load();
    } finally {
      setBusy('');
    }
  };

  const audits = (data?.audits || []) as Array<{
    id: string;
    action: string;
    entite: string;
    created_at: string;
    user_id: string | null;
  }>;

  return (
    <>
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <span className="text-caption uppercase">
            Observabilité & tâches de fond
          </span>
          <h1 className="font-serif text-h1">
            Supervision et santé du système
          </h1>
        </div>

        <Button variant="outline" onClick={load} icon={<RefreshCw size={14} />}>
          Actualiser
        </Button>
      </div>

      {error && <p className="text-red-600">{error}</p>}

      <div className="grid grid-cols-2 gap-4">
        <Card>
          <Server size={18} />
          <b>API</b>
          <p>{data?.api.ok ? 'Opérationnelle' : 'Chargement…'}</p>
        </Card>

        <Card>
          <Database size={18} />
          <b>Supabase</b>
          <p>
            {data?.supabase.ok
              ? 'Connecté'
              : data?.supabase.error || 'Vérification…'}
          </p>
        </Card>
      </div>

      <Card className="gap-4">
        <h2 className="text-title">Exécution manuelle des trois tâches</h2>

        {JOBS_AUTORISES.map(name => (
          <div
            key={name}
            className="flex flex-wrap justify-between items-center gap-3 border-b pb-3"
          >
            <div>
              <b className="font-mono">{name}</b>
              <p className="text-caption text-app-text-secondary">
                {descriptions[name]}
              </p>
            </div>

            <Button
              size="sm"
              disabled={!!busy}
              onClick={() => run(name)}
              icon={
                <RefreshCw
                  size={14}
                  className={busy === name ? 'animate-spin' : ''}
                />
              }
            >
              {busy === name ? 'Exécution…' : 'Exécuter'}
            </Button>
          </div>
        ))}
      </Card>

      <Card className="gap-3">
        <h2 className="text-title">
          <Activity size={18} className="inline" /> Historique des tâches
        </h2>

        {(data?.jobs || []).map(j => (
          <div key={j.id} className="border-b pb-2">
            <div className="flex flex-wrap justify-between gap-2">
              <b>{j.nom_job}</b>
              <span>{j.statut}</span>
            </div>
            <p className="text-caption">
              {new Date(j.executed_at).toLocaleString()} · {j.duree_ms ?? 0} ms
            </p>
            <p className="text-caption">{j.details}</p>
          </div>
        ))}

        {data?.jobs.length === 0 && (
          <p>Aucune exécution enregistrée.</p>
        )}
      </Card>

      <Card className="gap-3">
        <h2 className="text-title">Dernières opérations (audit_logs)</h2>

        {audits.map(a => (
          <p key={a.id} className="text-caption border-b pb-2">
            {new Date(a.created_at).toLocaleString()} · {a.action} ·{' '}
            {a.entite} · {a.user_id || 'Système'}
          </p>
        ))}
      </Card>
    </>
  );
}
