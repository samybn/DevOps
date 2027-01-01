import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Alert } from '@/components/ui/Feedback';
import { useApi } from '@/hooks/useApi';
import { useAction } from '@/hooks/useAction';
import { apiFetch } from '@/lib/api';
import { formatDate } from '@/lib/these';
import {
  SEANCES,
  champ,
  nomComplet,
  nomSalle,
  type Salle,
  type Seance,
  type TheseAPlanifier,
} from '@/lib/scolarite';

const BASE = '/api/scolarite/planification';
const VIDE = { these_id: '', date_soutenance: '', heure_debut: '09:00', salle_id: '', duree_minutes: 180 };

interface Verification {
  salleOccupee: boolean;
  membresOccupes: string[];
}

export function ScolaritePlanification() {
  const theses = useApi<TheseAPlanifier[]>(`${BASE}/theses-a-planifier`);
  const salles = useApi<Salle[]>('/api/salles/actives');
  const seances = useApi<Seance[]>(BASE);

  const [form, setForm] = useState(VIDE);
  const [edition, setEdition] = useState<Seance | null>(null);
  const [verif, setVerif] = useState<Verification | null>(null);

  const recharger = () => {
    theses.reload();
    seances.reload();
  };
  const action = useAction(recharger);

  const complet = Boolean(form.these_id && form.date_soutenance && form.heure_debut && form.salle_id);

  // Vérification des conflits à chaque changement de créneau
  useEffect(() => {
    setVerif(null);
    if (!complet) return;
    let actif = true;
    apiFetch<Verification>(`${BASE}/verifier`, {
      method: 'POST',
      body: JSON.stringify({ ...form, soutenance_id: edition?.id }),
    })
      .then((v) => actif && setVerif(v))
      .catch(() => actif && setVerif(null));
    return () => {
      actif = false;
    };
  }, [form, edition, complet]);

  const conflit = Boolean(verif && (verif.salleOccupee || verif.membresOccupes.length));

  const fermer = () => {
    setForm(VIDE);
    setEdition(null);
  };

  const modifier = (s: Seance) => {
    setEdition(s);
    setForm({
      these_id: s.these_id,
      date_soutenance: s.date_soutenance,
      heure_debut: s.heure_debut.slice(0, 5),
      salle_id: s.salle_id ?? '',
      duree_minutes: s.duree_minutes,
    });
  };

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault();
    const { these_id, ...creneau } = form;
    const ok = await action.run(
      () =>
        apiFetch(edition ? `${BASE}/${edition.id}` : BASE, {
          method: edition ? 'PATCH' : 'POST',
          body: JSON.stringify(edition ? creneau : { these_id, ...creneau }),
        }),
      'Planification enregistrée.'
    );
    if (ok) fermer();
  };

  const annuler = (s: Seance) => {
    if (!window.confirm('Annuler cette séance ? Les convocations seront supprimées.')) return;
    action.run(() => apiFetch(`${BASE}/${s.id}`, { method: 'DELETE' }), 'Séance annulée.');
  };

  return (
    <>
      <h1 className="font-serif text-h1 text-app-text">Planification des soutenances</h1>
      <Alert message={action.error ?? theses.error ?? salles.error ?? seances.error} />
      <Alert type="success" message={action.success} />

      <Card className="gap-4 w-full">
        <h2 className="text-title text-app-text">
          {edition ? `Modifier : ${nomComplet(edition.these?.doctorant)}` : 'Programmer une soutenance'}
        </h2>
        <form onSubmit={enregistrer} className="flex flex-col gap-4 w-full">
          {!edition && (
            <select
              required
              aria-label="Dossier de thèse"
              className={champ}
              value={form.these_id}
              onChange={(e) => setForm({ ...form, these_id: e.target.value })}
            >
              <option value="">— Choisir une thèse à planifier —</option>
              {theses.data?.map((t) => (
                <option key={t.id} value={t.id}>
                  {nomComplet(t.doctorant)} · {t.numero_dossier} · {t.titre}
                </option>
              ))}
            </select>
          )}
          <div className="grid grid-cols-4 gap-4 max-sm:grid-cols-1">
            <input
              required
              type="date"
              aria-label="Date de soutenance"
              className={champ}
              value={form.date_soutenance}
              onChange={(e) => setForm({ ...form, date_soutenance: e.target.value })}
            />
            <input
              required
              type="time"
              aria-label="Heure de début"
              className={champ}
              value={form.heure_debut}
              onChange={(e) => setForm({ ...form, heure_debut: e.target.value })}
            />
            <input
              required
              type="number"
              min={60}
              max={480}
              step={15}
              aria-label="Durée en minutes"
              className={champ}
              value={form.duree_minutes}
              onChange={(e) => setForm({ ...form, duree_minutes: Number(e.target.value) })}
            />
            <select
              required
              aria-label="Salle"
              className={champ}
              value={form.salle_id}
              onChange={(e) => setForm({ ...form, salle_id: e.target.value })}
            >
              <option value="">— Salle —</option>
              {salles.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {nomSalle(s)} ({s.capacite} pl.)
                </option>
              ))}
            </select>
          </div>

          {verif?.salleOccupee && <Alert message="La salle est déjà réservée sur ce créneau." />}
          {verif && verif.membresOccupes.length > 0 && (
            <Alert message={`Jury indisponible : ${verif.membresOccupes.join(', ')}.`} />
          )}
          {verif && !conflit && <Alert type="success" message="Créneau disponible." />}

          <div className="flex justify-end gap-2">
            {edition && (
              <Button variant="ghost" onClick={fermer}>
                Abandonner
              </Button>
            )}
            <Button type="submit" disabled={action.busy || conflit || !complet}>
              {edition ? 'Enregistrer les modifications' : 'Planifier'}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="gap-4 w-full">
        <h2 className="text-title text-app-text">Séances</h2>
        <div className="flex flex-col w-full divide-y divide-app-border text-body-sm">
          {seances.data?.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="flex flex-col">
                <span className="font-medium text-app-text">{nomComplet(s.these?.doctorant)}</span>
                <span className="text-caption text-app-text-secondary">
                  {formatDate(s.date_soutenance)} à {s.heure_debut.slice(0, 5)} · {nomSalle(s.salle)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={SEANCES[s.statut].badge} label={SEANCES[s.statut].label} />
                {s.statut === 'PLANIFIEE' && (
                  <Button
                    size="sm"
                    disabled={action.busy}
                    onClick={() =>
                      action.run(
                        () => apiFetch(`${BASE}/${s.id}/convoquer`, { method: 'POST' }),
                        'Séance convoquée.'
                      )
                    }
                  >
                    Convoquer
                  </Button>
                )}
                {(s.statut === 'PLANIFIEE' || s.statut === 'CONVOQUEE') && (
                  <>
                    <Button variant="outline" size="sm" onClick={() => modifier(s)}>
                      Modifier
                    </Button>
                    <Button variant="ghost" size="sm" disabled={action.busy} onClick={() => annuler(s)}>
                      Annuler
                    </Button>
                  </>
                )}
                {s.statut !== 'ANNULEE' && s.statut !== 'PLANIFIEE' && (
                  <Link to={`/scolarite/soutenance/${s.id}/deroulement`}>
                    <Button variant="ghost" size="sm">Déroulement →</Button>
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
