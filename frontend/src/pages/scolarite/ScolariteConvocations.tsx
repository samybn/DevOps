import { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw, Send } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Alert, Loading } from '@/components/ui/Feedback';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiFetch } from '@/lib/api';

type Conv = {
  id: string;
  destinataire_nom: string;
  destinataire_email: string;
  role_destinataire: string;
  statut_envoi: 'A_ENVOYER' | 'ENVOYEE' | 'ECHEC';
  lettre_convocation_url: string | null;
};

type ToGenerate = {
  id: string;
  date_soutenance: string;
  heure_debut: string;
  these: {
    titre: string;
    numero_dossier: string;
    doctorant: { nom: string; prenom: string } | null;
  };
  salle?: { numero: number; bloc: string; localisation: string } | null;
};

type Group = {
  soutenance: {
    id: string;
    date_soutenance: string;
    heure_debut: string;
    these: {
      titre: string;
      numero_dossier: string;
      doctorant: { nom: string; prenom: string } | null;
    };
    salle?: { numero: number; bloc: string; localisation: string } | null;
  };
  convocations: Conv[];
};

const ENVOI_BADGE: Record<
  Conv['statut_envoi'],
  { status: 'propose' | 'valide' | 'ajourne'; label: string }
> = {
  A_ENVOYER: { status: 'propose', label: 'À envoyer' },
  ENVOYEE: { status: 'valide', label: 'Envoyée' },
  ECHEC: { status: 'ajourne', label: 'Échec' },
};

export function ScolariteConvocations() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [toGenerate, setToGenerate] = useState<ToGenerate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState('');

  const load = useCallback(() => {
    setError(null);
    return Promise.all([
      apiFetch<{ groupes: Group[] }>('/api/scolarite/convocations'),
      apiFetch<{ soutenances: ToGenerate[] }>('/api/scolarite/convocations/soutenances-a-generer'),
    ])
      .then(([a, b]) => {
        setGroups(a.groupes);
        setToGenerate(b.soutenances);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Chargement impossible.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const action = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Erreur lors de l’opération.');
    } finally {
      setBusy('');
    }
  };

  const download = async (id: string) => {
    try {
      const r = await apiFetch<{ url: string }>(`/api/scolarite/convocations/${id}/pdf`);
      window.open(r.url, '_blank', 'noopener,noreferrer');
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Impossible d’ouvrir le PDF.');
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-caption text-app-text-secondary tracking-wide uppercase">
            Correspondance officielle
          </span>
          <h1 className="font-serif text-h1 text-app-text">Convocations aux soutenances</h1>
          <p className="text-body text-app-text-secondary">
            Génération PDF, diffusion et suivi des statuts d&apos;envoi.
          </p>
        </div>
        <Button variant="outline" onClick={load} icon={<RefreshCw size={14} />}>
          Actualiser
        </Button>
      </div>

      {error && <Alert type="error" message={error} />}
      {loading && <Loading />}

      {!loading && !error && groups.length === 0 && toGenerate.length === 0 && (
        <Card>
          <p className="text-body-sm text-app-text-secondary">
            Aucune convocation enregistrée. Générez les convocations depuis une soutenance planifiée.
          </p>
        </Card>
      )}

      {!loading && (
        <div className="flex flex-col gap-5">
          {toGenerate.length > 0 && (
            <Card className="gap-3">
              <h2 className="text-title text-app-text">Soutenances sans convocations</h2>
              {toGenerate.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap justify-between items-center gap-3 border-b border-app-border pb-3 last:border-b-0 last:pb-0"
                >
                  <div>
                    <b className="text-body-sm text-app-text">
                      {s.these?.doctorant
                        ? `${s.these.doctorant.prenom} ${s.these.doctorant.nom}`
                        : s.these?.titre}
                    </b>
                    <p className="text-caption text-app-text-secondary">
                      {s.date_soutenance} · {s.heure_debut} · {s.these?.numero_dossier}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    disabled={busy === s.id}
                    onClick={() =>
                      action(s.id, () =>
                        apiFetch(`/api/scolarite/convocations/soutenance/${s.id}/generer`, {
                          method: 'POST',
                        })
                      )
                    }
                  >
                    {busy === s.id ? 'Génération…' : 'Générer les convocations'}
                  </Button>
                </div>
              ))}
            </Card>
          )}

          {groups.map((g) => (
            <Card key={g.soutenance.id} className="gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-title text-app-text">
                    {g.soutenance.these?.doctorant
                      ? `${g.soutenance.these.doctorant.prenom} ${g.soutenance.these.doctorant.nom}`
                      : g.soutenance.these?.titre}
                  </h2>
                  <p className="text-caption text-app-text-secondary">
                    {g.soutenance.date_soutenance} · {g.soutenance.heure_debut} ·{' '}
                    {g.soutenance.salle
                      ? `${g.soutenance.salle.numero} ${g.soutenance.salle.bloc}`
                      : 'Salle à préciser'}
                  </p>
                </div>
                <Button
                  disabled={busy === g.soutenance.id}
                  onClick={() =>
                    action(g.soutenance.id, () =>
                      apiFetch(
                        `/api/scolarite/convocations/soutenance/${g.soutenance.id}/envoyer-tout`,
                        { method: 'POST' }
                      )
                    )
                  }
                  icon={<Send size={14} />}
                >
                  {busy === g.soutenance.id
                    ? 'Envoi…'
                    : 'Envoyer les convocations en attente'}
                </Button>
              </div>

              <div className="flex flex-wrap gap-3">
                {g.convocations.map((c) => {
                  const badge = ENVOI_BADGE[c.statut_envoi];
                  return (
                    <div
                      key={c.id}
                      className="p-3 bg-app-nested rounded-field flex-1 min-w-[240px] flex flex-col gap-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <b className="text-body-sm text-app-text">{c.destinataire_nom}</b>
                        <StatusBadge status={badge.status} label={badge.label} />
                      </div>
                      <p className="text-caption text-app-text-secondary">
                        {c.role_destinataire} · {c.destinataire_email}
                      </p>
                      <div className="flex gap-2 mt-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={c.statut_envoi === 'ENVOYEE' || busy === c.id}
                          onClick={() =>
                            action(c.id, () =>
                              apiFetch(`/api/scolarite/convocations/${c.id}/envoyer`, {
                                method: 'POST',
                              })
                            )
                          }
                        >
                          Envoyer
                        </Button>
                        {c.lettre_convocation_url && (
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={<Download size={14} />}
                            onClick={() => download(c.id)}
                          >
                            PDF
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
