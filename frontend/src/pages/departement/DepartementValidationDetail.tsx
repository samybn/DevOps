import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CriteresJury, type Evaluation } from '@/components/ui/CriteresJury';
import { Alert, Loading } from '@/components/ui/Feedback';
import { ListeMembres, type Membre } from '@/components/ui/ListeMembres';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useApi } from '@/hooks/useApi';
import { apiFetch } from '@/lib/api';
import {
  AVIS_LABELS,
  JURY_BADGES,
  JURY_LABELS,
  formatDate,
  type JuryStatut,
  type ProfilResume,
} from '@/lib/these';

interface Dossier {
  these: {
    numero_dossier: string;
    titre: string;
    avis_directeur: string | null;
    avis_directeur_motif: string | null;
  };
  doctorant: ProfilResume | null;
  directeur: ProfilResume | null;
  manuscrit: { version: string; nom_fichier: string } | null;
  membres: Membre[];
  evaluation: Evaluation;
  validation: { statut: JuryStatut; motif: string | null; soumis_le: string | null };
}

export function DepartementValidationDetail() {
  const { juryId } = useParams();
  const base = `/api/departement/jurys/${juryId}`;
  const { data, error, loading, reload } = useApi<Dossier>(base);
  const [motif, setMotif] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const decider = async (decision: 'VALIDE' | 'REFUSE') => {
    if (decision === 'REFUSE' && motif.trim().length < 10) {
      setMessage({ type: 'error', text: 'Le refus doit être motivé (10 caractères minimum).' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await apiFetch(`${base}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, motif }),
      });
      setMessage({
        type: 'success',
        text: decision === 'VALIDE' ? 'Le jury est validé.' : 'La proposition est renvoyée au directeur.',
      });
      reload();
    } catch (err) {
      setMessage({ type: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const retour = (
    <Link to="/departement/validations" className="flex items-center gap-2 text-caption text-app-text-secondary">
      <ArrowLeft size={18} /> Retour aux validations
    </Link>
  );

  if (!data) {
    return (
      <>
        {retour}
        {loading && <Loading />}
        <Alert message={error} />
      </>
    );
  }

  const aTraiter = data.validation.statut === 'EN_ATTENTE';

  return (
    <>
      {retour}
      <div className="flex items-start justify-between w-full max-sm:flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-caption text-app-text-secondary tracking-wide uppercase">
            Dossier {data.these.numero_dossier} · soumis le {formatDate(data.validation.soumis_le)}
          </span>
          <h1 className="font-serif text-h1 text-app-text">{data.doctorant?.nom_complet}</h1>
          <p className="text-body text-app-text-secondary">
            {data.these.titre} · Direction : {data.directeur?.nom_complet}
          </p>
        </div>
        <StatusBadge status={JURY_BADGES[data.validation.statut]} label={JURY_LABELS[data.validation.statut]} />
      </div>

      {message && <Alert type={message.type} message={message.text} />}

      <div className="grid grid-cols-3 gap-6 max-lg:grid-cols-1">
        <div className="col-span-2 flex flex-col gap-6 max-lg:col-span-1">
          <Card className="gap-4">
            <h2 className="text-title text-app-text">Composition ({data.membres.length} membres)</h2>
            <ListeMembres membres={data.membres} />
          </Card>

          <Card className="gap-3">
            <h2 className="text-title text-app-text">Dossier scientifique</h2>
            <p className="text-body-sm">
              Manuscrit : {data.manuscrit ? `${data.manuscrit.version} (${data.manuscrit.nom_fichier})` : 'non déposé'}
            </p>
            <p className="text-body-sm">
              Avis du directeur : {data.these.avis_directeur ? AVIS_LABELS[data.these.avis_directeur] : 'non émis'}
              {data.these.avis_directeur_motif && ` — ${data.these.avis_directeur_motif}`}
            </p>
          </Card>

          <Card className="gap-4">
            <h2 className="text-title text-app-text">Décision du département</h2>
            {aTraiter ? (
              <>
                <textarea
                  aria-label="Motif"
                  rows={3}
                  placeholder="Observations (obligatoires en cas de refus)"
                  value={motif}
                  onChange={(e) => setMotif(e.target.value)}
                  className="w-full p-3 rounded-field border border-app-border bg-app-surface text-body-sm resize-none"
                />
                <div className="flex justify-end gap-3 w-full">
                  <Button variant="outline" disabled={busy} onClick={() => decider('REFUSE')}>
                    Refuser
                  </Button>
                  <Button disabled={busy || !data.evaluation.conforme} onClick={() => decider('VALIDE')}>
                    Valider le jury
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-body-sm text-app-text-secondary">
                Proposition traitée.{data.validation.motif && ` Observations : ${data.validation.motif}`}
              </p>
            )}
          </Card>
        </div>
        <div>
          <CriteresJury evaluation={data.evaluation} />
        </div>
      </div>
    </>
  );
}
