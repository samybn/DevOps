import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Alert, Loading } from '@/components/ui/Feedback';
import { useApi } from '@/hooks/useApi';
import { useAction } from '@/hooks/useAction';
import { apiFetch } from '@/lib/api';
import {
  DECISIONS,
  SEANCES,
  champ,
  nomComplet,
  type Decision,
  type Presence,
  type Seance,
} from '@/lib/scolarite';

interface Membre {
  id: string;
  nom_complet: string;
  qualite: string;
  presence: Presence;
}

type Detail = Omit<Seance, 'these'> & {
  decision: Decision | null;
  mention: string | null;
  pv_url: string | null;
  pv_texte: string | null;
  recommandations: string | null;
  corrections_description: string | null;
  these: (NonNullable<Seance['these']> & { jury_member: Membre[] }) | null;
};

const MENTIONS = ['Très Honorable avec Félicitations', 'Très Honorable', 'Honorable'];

export function ScolariteDeroulement() {
  const { id } = useParams();
  const base = `/api/scolarite/deroulement/${id}`;
  const { data, error, loading, reload } = useApi<Detail>(base);
  const action = useAction(reload);

  const [presences, setPresences] = useState<Record<string, Presence>>({});
  const [verdict, setVerdict] = useState({
    decision: 'ADMIS' as Decision,
    mention: MENTIONS[0],
    pv_texte: '',
    recommandations: '',
    corrections_description: '',
  });

  if (loading && !data) return <Loading />;
  if (!data) return <Alert message={error} />;

  const jury = data.these?.jury_member ?? [];
  const ouverte = !data.decision && (data.statut === 'CONVOQUEE' || data.statut === 'EN_COURS');
  const presence = (m: Membre) => presences[m.id] ?? m.presence;

  const enregistrerPresence = () =>
    action.run(
      () =>
        apiFetch(`${base}/presence`, {
          method: 'PUT',
          body: JSON.stringify({ membres: jury.map((m) => ({ id: m.id, presence: presence(m) })) }),
        }),
      'Feuille de présence enregistrée.'
    );

  const deposerPv = (fichier: File) => {
    const corps = new FormData();
    corps.append('file', fichier);
    action.run(() => apiFetch(`${base}/pv`, { method: 'POST', body: corps }), 'PV signé enregistré.');
  };

  const enregistrerDecision = (e: FormEvent) => {
    e.preventDefault();
    if (!window.confirm('Le verdict est définitif. Confirmer ?')) return;
    const ajourne = verdict.decision === 'AJOURNE';
    action.run(
      () =>
        apiFetch(`${base}/decision`, {
          method: 'POST',
          body: JSON.stringify({
            decision: verdict.decision,
            mention: ajourne ? null : verdict.mention,
            pv_texte: verdict.pv_texte || null,
            recommandations: verdict.recommandations || null,
            corrections_description: verdict.corrections_description || null,
          }),
        }),
      'Verdict enregistré.'
    );
  };

  const zone = (cle: 'pv_texte' | 'recommandations' | 'corrections_description', label: string) => (
    <textarea
      aria-label={label}
      placeholder={label}
      required={cle === 'corrections_description'}
      className={champ}
      rows={3}
      value={verdict[cle]}
      onChange={(e) => setVerdict({ ...verdict, [cle]: e.target.value })}
    />
  );

  return (
    <>
      <Link to="/scolarite" className="text-caption text-app-text-secondary">
        ← Retour au tableau de bord
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3 w-full">
        <div className="flex flex-col gap-2">
          <h1 className="font-serif text-h1 text-app-text">Procès-verbal de délibération</h1>
          <p className="text-body text-app-text-secondary">
            {nomComplet(data.these?.doctorant)} · {data.these?.numero_dossier} · {data.these?.titre}
          </p>
        </div>
        <StatusBadge status={SEANCES[data.statut].badge} label={SEANCES[data.statut].label} />
      </div>

      <Alert message={action.error ?? error} />
      <Alert type="success" message={action.success} />

      <Card className="gap-3 w-full">
        <h2 className="text-title text-app-text">Feuille de présence</h2>
        {jury.map((m) => (
          <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 w-full">
            <span className="text-body-sm text-app-text">
              {m.nom_complet} ({m.qualite})
            </span>
            <select
              aria-label={`Présence de ${m.nom_complet}`}
              disabled={!ouverte}
              className={`${champ} max-w-56`}
              value={presence(m)}
              onChange={(e) => setPresences({ ...presences, [m.id]: e.target.value as Presence })}
            >
              <option value="NON_DEFINI">Non défini</option>
              <option value="PRESENT">Présent</option>
              <option value="VISIOCONFERENCE">Visioconférence</option>
              <option value="ABSENT">Absent</option>
            </select>
          </div>
        ))}
        {ouverte && (
          <Button variant="outline" size="sm" disabled={action.busy} onClick={enregistrerPresence}>
            Enregistrer la présence
          </Button>
        )}
      </Card>

      <Card className="gap-4 w-full">
        <h2 className="text-title text-app-text">Décision du jury</h2>
        {data.decision ? (
          <div className="flex flex-col gap-2 text-body-sm text-app-text">
            <StatusBadge status={DECISIONS[data.decision].badge} label={DECISIONS[data.decision].label} />
            {data.mention && <span>Mention : {data.mention}</span>}
            {data.pv_texte && <p>{data.pv_texte}</p>}
            {data.recommandations && <p>Recommandations : {data.recommandations}</p>}
            {data.corrections_description && <p>Corrections : {data.corrections_description}</p>}
          </div>
        ) : ouverte ? (
          <form onSubmit={enregistrerDecision} className="flex flex-col gap-3 w-full">
            <select
              aria-label="Décision"
              className={champ}
              value={verdict.decision}
              onChange={(e) => setVerdict({ ...verdict, decision: e.target.value as Decision })}
            >
              {Object.entries(DECISIONS).map(([valeur, d]) => (
                <option key={valeur} value={valeur}>
                  {d.label}
                </option>
              ))}
            </select>
            {verdict.decision !== 'AJOURNE' && (
              <select
                aria-label="Mention"
                className={champ}
                value={verdict.mention}
                onChange={(e) => setVerdict({ ...verdict, mention: e.target.value })}
              >
                {MENTIONS.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            )}
            {zone('pv_texte', 'Texte du procès-verbal')}
            {zone('recommandations', 'Recommandations')}
            {verdict.decision === 'ADMIS_AVEC_CORRECTIONS' &&
              zone('corrections_description', 'Corrections demandées')}
            <Button type="submit" disabled={action.busy}>
              Enregistrer le verdict officiel
            </Button>
          </form>
        ) : (
          <p className="text-caption text-app-text-secondary">La séance doit d’abord être convoquée.</p>
        )}
      </Card>

      <Card className="gap-3 w-full">
        <h2 className="text-title text-app-text">PV signé (PDF, 15 Mo max.)</h2>
        <p className="text-caption text-app-text-secondary">
          {data.pv_url ? 'Un PV signé est enregistré.' : 'Aucun PV déposé.'}
        </p>
        {data.statut !== 'PLANIFIEE' && data.statut !== 'ANNULEE' && !(data.decision && data.pv_url) && (
          <input
            type="file"
            accept="application/pdf"
            aria-label="PV signé"
            disabled={action.busy}
            onChange={(e) => e.target.files?.[0] && deposerPv(e.target.files[0])}
          />
        )}
      </Card>
    </>
  );
}
