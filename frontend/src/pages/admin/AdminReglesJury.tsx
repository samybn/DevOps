import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Alert, Loading } from '@/components/ui/Feedback';
import { useApi } from '@/hooks/useApi';
import { apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/these';

interface Parametres {
  min_membres: number;
  max_membres: number;
  nb_rapporteurs: number;
  part_min_externe: number;
  delai_rapports_jours: number;
  president_doit_etre_professeur: boolean;
  hdr_obligatoire_rapporteurs: boolean;
  equilibre_genre: boolean;
}

interface Regle extends Parametres {
  id: string | null;
  version: string;
  nom: string;
  est_active?: boolean;
  promulguee_le?: string;
  utilisee?: boolean;
}

const NOMBRES = [
  ['min_membres', 'Taille minimale du jury'],
  ['max_membres', 'Taille maximale du jury'],
  ['nb_rapporteurs', 'Nombre de rapporteurs'],
  ['part_min_externe', 'Part minimale de membres externes (%)'],
  ['delai_rapports_jours', 'Délai de remise des rapports (jours)'],
] as const;

const OPTIONS = [
  ['president_doit_etre_professeur', 'Le président doit être Professeur'],
  ['hdr_obligatoire_rapporteurs', 'Rapporteurs titulaires de l’HDR ou Professeurs'],
  ['equilibre_genre', 'Équilibre femmes / hommes (indicatif, non contrôlé)'],
] as const;

const champ = 'p-2.5 rounded-field border border-app-border bg-app-surface text-body-sm';

export function AdminReglesJury() {
  const { data, error, loading, reload } = useApi<{ active: Regle; versions: Regle[] }>(
    '/api/admin/regles-jury'
  );
  const [selected, setSelected] = useState<Regle | null>(null);
  const [form, setForm] = useState<Regle | null>(null);
  const [nouvelle, setNouvelle] = useState({ version: '', nom: '', activer: true });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (data) setSelected(data.active);
  }, [data]);

  useEffect(() => {
    if (selected) {
      setForm({ ...selected, part_min_externe: Number(selected.part_min_externe) });
    }
  }, [selected]);

  const executer = async (action: () => Promise<unknown>, succes: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setMessage({ type: 'success', text: succes });
      reload();
    } catch (err) {
      setMessage({ type: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const parametres = () => {
    if (!form) return {};
    return Object.fromEntries(
      [...NOMBRES, ...OPTIONS].map(([cle]) => [cle, form[cle]])
    );
  };

  const modifiable = Boolean(selected?.id) && !selected?.utilisee;

  return (
    <>
      <div className="flex items-start justify-between w-full max-sm:flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-caption text-app-text-secondary tracking-wide uppercase">
            Gouvernance réglementaire
          </span>
          <h1 className="font-serif text-h1 text-app-text">Règles du jury</h1>
          <p className="text-body text-app-text-secondary">
            Contraintes appliquées à la composition des jurys.
          </p>
        </div>
        {data && (
          <span className="text-badge px-3 py-1 rounded-pill bg-status-valide-bg text-status-valide-text">
            Version active : {data.active.version}
          </span>
        )}
      </div>

      <Alert message={error} />
      {message && <Alert type={message.type} message={message.text} />}
      {loading && !data && <Loading />}

      {form && data && (
        <div className="grid grid-cols-3 gap-6 max-lg:grid-cols-1">
          <div className="col-span-2 flex flex-col gap-6 max-lg:col-span-1">
            <Card className="gap-4">
              <h2 className="text-title text-app-text">Critères · {form.version}</h2>
              {selected?.utilisee && (
                <Alert type="warning" message="Version déjà appliquée à un jury : publiez-en une nouvelle pour changer les critères." />
              )}
              {NOMBRES.map(([cle, libelle]) => (
                <label key={cle} className="flex items-center justify-between gap-4 w-full text-body-sm">
                  {libelle}
                  <input
                    type="number"
                    min={0}
                    value={form[cle]}
                    onChange={(e) => setForm({ ...form, [cle]: Number(e.target.value) })}
                    className={`${champ} w-24 text-center`}
                  />
                </label>
              ))}
              {OPTIONS.map(([cle, libelle]) => (
                <label key={cle} className="flex items-center justify-between gap-4 w-full text-body-sm">
                  {libelle}
                  <input
                    type="checkbox"
                    checked={form[cle]}
                    onChange={(e) => setForm({ ...form, [cle]: e.target.checked })}
                    className="w-5 h-5 accent-app-action"
                  />
                </label>
              ))}
              <Button
                variant="outline"
                disabled={!modifiable || busy}
                onClick={() =>
                  executer(
                    () =>
                      apiFetch(`/api/admin/regles-jury/${form.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify(parametres()),
                      }),
                    'Version modifiée.'
                  )
                }
              >
                Modifier cette version
              </Button>
            </Card>

            <Card className="gap-4">
              <h2 className="text-title text-app-text">Publier une nouvelle version</h2>
              <p className="text-caption text-app-text-secondary">
                Elle reprend les critères affichés ci-dessus.
              </p>
              <div className="grid grid-cols-3 gap-3 w-full max-sm:grid-cols-1">
                <input aria-label="Numéro de version" placeholder="Version (ex. v2)" className={champ} value={nouvelle.version} onChange={(e) => setNouvelle({ ...nouvelle, version: e.target.value })} />
                <input aria-label="Nom du règlement" placeholder="Nom du règlement" className={`${champ} col-span-2 max-sm:col-span-1`} value={nouvelle.nom} onChange={(e) => setNouvelle({ ...nouvelle, nom: e.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-body-sm">
                <input type="checkbox" checked={nouvelle.activer} onChange={(e) => setNouvelle({ ...nouvelle, activer: e.target.checked })} />
                Activer immédiatement
              </label>
              <Button
                disabled={busy || !nouvelle.version.trim() || !nouvelle.nom.trim()}
                onClick={() =>
                  executer(async () => {
                    await apiFetch('/api/admin/regles-jury', {
                      method: 'POST',
                      body: JSON.stringify({ ...parametres(), ...nouvelle }),
                    });
                    setNouvelle({ version: '', nom: '', activer: true });
                  }, 'Nouvelle version publiée.')
                }
              >
                Publier
              </Button>
            </Card>
          </div>

          <Card className="gap-3 self-start">
            <div className="flex items-center gap-2 text-label text-app-text">
              <History size={18} className="text-app-action" /> Historique
            </div>
            {data.versions.length === 0 && (
              <p className="text-caption text-app-text-secondary">
                Aucune version enregistrée : les valeurs par défaut s'appliquent.
              </p>
            )}
            {data.versions.map((v) => (
              <div key={v.id} className={`flex flex-col gap-1 w-full p-2.5 rounded-field ${v.id === form.id ? 'bg-app-nested' : ''}`}>
                <button type="button" onClick={() => setSelected(v)} className="text-left">
                  <span className="block text-label text-app-text">
                    {v.version}
                    {v.est_active && ' · en vigueur'}
                  </span>
                  <span className="block text-tiny text-app-text-secondary">
                    {v.nom} · {formatDate(v.promulguee_le)}
                  </span>
                </button>
                {!v.est_active && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      executer(
                        () => apiFetch(`/api/admin/regles-jury/${v.id}/activer`, { method: 'POST' }),
                        `Version ${v.version} activée.`
                      )
                    }
                  >
                    Activer
                  </Button>
                )}
              </div>
            ))}
          </Card>
        </div>
      )}
    </>
  );
}
