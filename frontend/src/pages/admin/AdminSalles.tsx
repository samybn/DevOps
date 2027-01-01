import { useState, type FormEvent } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Alert, Loading } from '@/components/ui/Feedback';
import { useApi } from '@/hooks/useApi';
import { useAction } from '@/hooks/useAction';
import { apiFetch } from '@/lib/api';
import { champ, nomSalle, type Salle } from '@/lib/scolarite';

const VIDE = {
  numero: '',
  bloc: '',
  localisation: '',
  capacite: '50',
  equipements: 'projecteur, sono',
  visioconference: true,
  est_active: true,
};

export function AdminSalles() {
  const { data, error, loading, reload } = useApi<Salle[]>('/api/salles');
  const action = useAction(reload);
  const [form, setForm] = useState(VIDE);
  // null : formulaire fermé ; '' : création ; sinon : id de la salle modifiée
  const [cible, setCible] = useState<string | null>(null);

  const ouvrir = (s?: Salle) => {
    setCible(s?.id ?? '');
    setForm(
      s
        ? {
            numero: String(s.numero),
            bloc: s.bloc,
            localisation: s.localisation,
            capacite: String(s.capacite),
            equipements: s.equipements.join(', '),
            visioconference: s.visioconference,
            est_active: s.est_active,
          }
        : VIDE
    );
  };

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault();
    const corps = {
      ...form,
      numero: Number(form.numero),
      capacite: Number(form.capacite),
      equipements: form.equipements.split(',').map((x) => x.trim()).filter(Boolean),
    };
    const ok = await action.run(
      () =>
        apiFetch(cible ? `/api/salles/${cible}` : '/api/salles', {
          method: cible ? 'PATCH' : 'POST',
          body: JSON.stringify(corps),
        }),
      'Salle enregistrée.'
    );
    if (ok) setCible(null);
  };

  const supprimer = (s: Salle) => {
    if (!window.confirm(`Supprimer ${nomSalle(s)} ?`)) return;
    action.run(() => apiFetch(`/api/salles/${s.id}`, { method: 'DELETE' }), 'Salle supprimée.');
  };

  const saisie = (
    cle: 'numero' | 'bloc' | 'localisation' | 'capacite' | 'equipements',
    label: string,
    type = 'text'
  ) => (
    <label className="flex flex-col gap-1 text-label text-app-text">
      {label}
      <input
        type={type}
        min={type === 'number' ? 1 : undefined}
        required={cle !== 'equipements'}
        className={champ}
        value={form[cle]}
        onChange={(e) => setForm({ ...form, [cle]: e.target.value })}
      />
    </label>
  );

  if (loading && !data) return <Loading />;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 w-full">
        <h1 className="font-serif text-h1 text-app-text">Salles de soutenance</h1>
        <Button onClick={() => ouvrir()}>Ajouter une salle</Button>
      </div>
      <Alert message={action.error ?? error} />
      <Alert type="success" message={action.success} />

      {cible !== null && (
        <Card className="w-full">
          <form onSubmit={enregistrer} className="flex flex-col gap-4 w-full">
            <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
              {saisie('numero', 'Numéro', 'number')}
              {saisie('bloc', 'Bloc')}
              {saisie('localisation', 'Localisation')}
              {saisie('capacite', 'Capacité', 'number')}
              {saisie('equipements', 'Équipements (séparés par des virgules)')}
            </div>
            <div className="flex flex-wrap gap-5 text-body-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.visioconference}
                  onChange={(e) => setForm({ ...form, visioconference: e.target.checked })}
                />
                Visioconférence
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.est_active}
                  onChange={(e) => setForm({ ...form, est_active: e.target.checked })}
                />
                Disponible (décocher = maintenance)
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCible(null)}>
                Annuler
              </Button>
              <Button type="submit" disabled={action.busy}>
                Enregistrer
              </Button>
            </div>
          </form>
        </Card>
      )}

      <div className="grid grid-cols-3 gap-6 w-full max-lg:grid-cols-1">
        {data?.map((s) => (
          <Card key={s.id} className="gap-3">
            <span className="text-title text-app-text">{nomSalle(s)}</span>
            <span className="text-caption text-app-text-secondary">{s.localisation}</span>
            <span className="text-caption">
              {s.capacite} places{s.visioconference ? ' · Visio' : ''} ·{' '}
              {s.est_active ? 'Disponible' : 'En maintenance'}
            </span>
            <span className="text-tiny text-app-text-secondary">{s.equipements.join(', ')}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => ouvrir(s)}>
                Modifier
              </Button>
              <Button variant="ghost" size="sm" disabled={action.busy} onClick={() => supprimer(s)}>
                Supprimer
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
