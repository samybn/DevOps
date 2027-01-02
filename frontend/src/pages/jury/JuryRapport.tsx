import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FileCheck2, Send } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Alert, Loading } from '@/components/ui/Feedback';
import { apiFetch } from '@/lib/api';

type AvisRapport = 'FAVORABLE' | 'RESERVES' | 'DEFAVORABLE';

interface CommissionRapport {
  id: string;
  qualite: string;
  rapport_statut: string;
  rapport_appreciation: string | null;
  rapport_signe: boolean | null;
  rapport_depose_le: string | null;
  these?: {
    titre?: string;
    numero_dossier?: string;
  } | null;
}

const AVIS_VALIDES: AvisRapport[] = ['FAVORABLE', 'RESERVES', 'DEFAVORABLE'];

export function JuryRapport() {
  const { id } = useParams();

  const [avis, setAvis] = useState<AvisRapport>('FAVORABLE');
  const [appreciation, setAppreciation] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [commission, setCommission] = useState<CommissionRapport | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    apiFetch<{ commissions: CommissionRapport[] }>('/api/jury')
      .then((res) => {
        if (cancelled) return;
        const found = res.commissions.find((c) => c.id === id) || null;
        if (!found) {
          setFeedback({ type: 'error', text: 'Commission introuvable.' });
          return;
        }
        setCommission(found);
        if (AVIS_VALIDES.includes(found.rapport_statut as AvisRapport)) {
          setAvis(found.rapport_statut as AvisRapport);
        }
        setAppreciation(found.rapport_appreciation || '');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setFeedback({
          type: 'error',
          text: err instanceof Error ? err.message : 'Impossible de charger le rapport existant.',
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const submit = async () => {
    if (!id) return;
    if (!file && !commission?.rapport_signe) {
      setFeedback({
        type: 'error',
        text: "Veuillez joindre le rapport signé au format PDF (obligatoire pour l'archivage final).",
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('avis', avis);
      formData.append('appreciation', appreciation);
      if (file) {
        formData.append('file', file);
      }

      const response = await fetch(`/api/jury/${id}/rapport`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || `Erreur ${response.status}`);
      }

      if (data.rapport) {
        setCommission((prev) => ({
          ...(prev || { id, qualite: 'RAPPORTEUR' }),
          ...data.rapport,
        }));
      }
      setFile(null);
      setFeedback({ type: 'success', text: 'Rapport enregistré avec succès.' });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur lors du dépôt.',
      });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <Loading />;
  }

  const nonRapporteur = commission !== null && commission.qualite !== 'RAPPORTEUR';

  return (
    <>
      <Link
        to="/jury/theses"
        className="flex items-center gap-2 text-caption text-app-text-secondary hover:text-app-text w-fit"
      >
        <ArrowLeft size={18} />
        <span>Retour à mes thèses</span>
      </Link>

      <div className="flex flex-col gap-1">
        <h1 className="font-serif text-h1 text-app-text">Avis de soutenance</h1>
        {commission?.these?.titre && (
          <p className="text-body-sm text-app-text-secondary">
            {commission.these.numero_dossier ? `${commission.these.numero_dossier} · ` : ''}
            {commission.these.titre}
          </p>
        )}
      </div>

      {nonRapporteur && (
        <Alert
          type="warning"
          message="Seuls les rapporteurs peuvent déposer ou modifier un rapport d'expertise."
        />
      )}

      {commission?.rapport_depose_le && (
        <div className="flex items-center gap-2 text-caption text-app-text-secondary">
          <FileCheck2 size={16} className="shrink-0" />
          <span>
            Dernier dépôt le {new Date(commission.rapport_depose_le).toLocaleString('fr-FR')}
            {commission.rapport_signe ? ' · PDF signé joint' : ''}
          </span>
        </div>
      )}

      {feedback && <Alert type={feedback.type} message={feedback.text} />}

      <Card className="gap-5">
        <label className="text-label text-app-text">
          Avis du rapporteur
          <select
            className="block w-full mt-2 p-3 border border-app-border rounded-field bg-app-surface text-body-sm"
            value={avis}
            disabled={nonRapporteur}
            onChange={(e) => setAvis(e.target.value as AvisRapport)}
          >
            <option value="FAVORABLE">Favorable</option>
            <option value="RESERVES">Avec réserves</option>
            <option value="DEFAVORABLE">Défavorable</option>
          </select>
        </label>

        <label className="text-label text-app-text">
          Appréciation détaillée
          <textarea
            className="block w-full mt-2 p-3 border border-app-border rounded-field bg-app-surface text-body-sm"
            rows={9}
            value={appreciation}
            disabled={nonRapporteur}
            onChange={(e) => setAppreciation(e.target.value)}
            placeholder="Votre analyse critique du manuscrit…"
          />
        </label>

        <label className="text-label text-app-text">
          {commission?.rapport_signe
            ? 'Remplacer le rapport signé (PDF optionnel, max 15 Mo)'
            : 'Rapport signé * (PDF obligatoire, max 15 Mo)'}
          <input
            className="block mt-2 text-body-sm"
            type="file"
            accept="application/pdf,.pdf"
            required={!commission?.rapport_signe}
            disabled={nonRapporteur}
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
          {commission?.rapport_signe && !file ? (
            <span className="block mt-1 text-tiny text-app-text-secondary">
              Un PDF signé est déjà enregistré : il sera conservé si vous ne sélectionnez pas de nouveau fichier.
            </span>
          ) : (
            <span className="block mt-1 text-tiny text-app-text-secondary">
              Ce PDF signé est requis pour la clôture et l&apos;archivage définitif de la thèse.
            </span>
          )}
        </label>

        <div className="flex justify-end">
          <Button
            disabled={busy || nonRapporteur}
            onClick={submit}
            icon={<Send size={16} />}
          >
            {busy ? 'Enregistrement…' : 'Enregistrer le rapport'}
          </Button>
        </div>
      </Card>
    </>
  );
}
