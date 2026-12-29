import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CheckCircle,
  Download,
  ShieldCheck,
  AlertCircle,
  UploadCloud,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { apiFetch, ApiError } from '@/lib/api';
import {
  formatDateFr,
  mapDecisionStatus,
  openSignedUrl,
} from '@/lib/doctorant';

interface DecisionResponse {
  these: {
    id: string;
    numero_dossier: string;
    titre: string;
    statut: string;
  } | null;
  soutenance: {
    id: string;
    date_soutenance: string;
    heure_debut: string;
    statut: string;
    decision: string | null;
    mention: string | null;
    pv_texte: string | null;
    pv_signe_le: string | null;
    hasPvFile: boolean;
    recommandations: string | null;
    statut_corrections: string;
    echeance_corrections: string | null;
    corrections_description: string | null;
    corrections_validees_le: string | null;
  } | null;
  president: {
    nom_complet: string;
    grade: string | null;
  } | null;
  attestationDisponible: boolean;
  depotCorrectionsAutorise: boolean;
}

const STATUT_CORRECTIONS_LABELS: Record<string, string> = {
  NON_REQUIS: 'Aucune correction requise',
  EN_ATTENTE: 'Corrections en attente de dépôt',
  DEPOSE: 'Version corrigée déposée (en vérification)',
  VALIDE: 'Corrections validées',
};

export function DoctorantDecision() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [data, setData] = useState<DecisionResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingPv, setDownloadingPv] = useState(false);
  const [uploadingCorr, setUploadingCorr] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadDecision = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<DecisionResponse>('/api/doctorant/decision');
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger la décision de soutenance.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDecision();
  }, [loadDecision]);

  const handleDownloadPv = async () => {
    setDownloadingPv(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ url: string; expiresIn: number }>(
        '/api/doctorant/decision/pv/download'
      );
      openSignedUrl(res.url);
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : 'Impossible de télécharger le procès-verbal.',
      });
    } finally {
      setDownloadingPv(false);
    }
  };

  const handleUploadCorrections = async (file: File | null) => {
    if (!file) return;
    setUploadingCorr(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('embargo', 'aucun');

      const res = await apiFetch<{ ok: boolean; manuscrit: { version: string } }>(
        '/api/doctorant/manuscrits',
        {
          method: 'POST',
          body: formData,
        }
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFeedback({
        type: 'success',
        message: `Version corrigée (${res.manuscrit.version}) déposée avec succès.`,
      });
      await loadDecision();
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : 'Erreur lors du dépôt de la version corrigée.',
      });
    } finally {
      setUploadingCorr(false);
    }
  };

  if (loading) {
    return (
      <Card className="p-8 items-center text-body-sm text-app-text-secondary">
        Chargement de la décision…
      </Card>
    );
  }

  if (error || !data) {
    return (
      <Card className="gap-4">
        <div className="flex items-center gap-2 text-decision-ajourne-text text-body-sm">
          <AlertCircle size={18} />
          <span>{error || 'Erreur de chargement.'}</span>
        </div>
        <Button variant="outline" size="sm" onClick={loadDecision}>
          Réessayer
        </Button>
      </Card>
    );
  }

  const soutenance = data.soutenance;
  const decisionBadge = mapDecisionStatus(soutenance?.decision);

  return (
    <>
      <div className="flex flex-col gap-3">
        <span className="text-caption text-app-text-secondary tracking-wide uppercase">
          Résultats de la délibération{data.these ? ` · ${data.these.numero_dossier}` : ''}
        </span>
        <h1 className="font-serif text-h1 text-app-text">Décision et procès-verbal</h1>
        <p className="text-body text-app-text-secondary">
          Consultez la décision officielle rendue par le jury et suivez les éventuelles corrections post-soutenance.
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 p-4 rounded-field text-caption ${
            feedback.type === 'success'
              ? 'bg-decision-admis-bg text-decision-admis-text'
              : 'bg-decision-ajourne-bg text-decision-ajourne-text'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={18} />
          ) : (
            <AlertCircle size={18} />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <div className="grid grid-cols-3 gap-6 max-lg:grid-cols-1">
        <div className="col-span-2 flex flex-col gap-6 max-lg:col-span-1">
          {!soutenance || !soutenance.decision ? (
            <Card className="gap-4 py-10 items-center text-center">
              <Clock size={32} className="text-app-text-secondary opacity-50" />
              <h2 className="font-serif text-h3 text-app-text">
                Délibération en attente
              </h2>
              <p className="text-body-sm text-app-text-secondary max-w-md">
                {soutenance
                  ? `Votre soutenance est prévue le ${formatDateFr(soutenance.date_soutenance)}. Le verdict et le procès-verbal seront publiés après la séance.`
                  : "Aucune soutenance n'est encore enregistrée pour votre dossier."}
              </p>
            </Card>
          ) : (
            <Card className="gap-6">
              <div className="flex items-start justify-between w-full gap-3 flex-wrap">
                <div className="flex flex-col gap-1">
                  <span className="text-caption text-app-text-secondary">
                    Verdict du jury · {formatDateFr(soutenance.date_soutenance)}
                  </span>
                  <h2 className="font-serif text-h2 text-app-text">
                    {soutenance.decision === 'ADMIS'
                      ? 'Candidat(e) admis(e) au grade de Docteur'
                      : soutenance.decision === 'ADMIS_AVEC_CORRECTIONS'
                        ? 'Admis(e) sous réserve de corrections'
                        : 'Soutenance ajournée'}
                  </h2>
                </div>
                <StatusBadge status={decisionBadge.status} label={decisionBadge.label} />
              </div>

              {soutenance.mention && (
                <div className="flex items-center gap-3 p-4 bg-decision-admis-bg rounded-field w-full">
                  <Award size={24} className="text-decision-admis-text shrink-0" />
                  <div className="flex flex-col">
                    <span className="text-caption text-decision-admis-text font-medium uppercase tracking-wide">
                      Mention attribuée
                    </span>
                    <span className="text-label text-decision-admis-text font-semibold">
                      {soutenance.mention}
                    </span>
                  </div>
                </div>
              )}

              <hr className="w-full border-0 h-px bg-app-border" />

              <div className="flex flex-col gap-3 w-full">
                <span className="text-label text-app-text">Procès-verbal de soutenance</span>
                <p className="text-body-sm text-app-text-secondary leading-relaxed">
                  {soutenance.pv_texte || 'Le texte du procès-verbal n’a pas encore été saisi.'}
                </p>
              </div>

              {soutenance.recommandations && (
                <div className="flex flex-col gap-1.5 p-3 bg-app-nested rounded-field w-full">
                  <span className="text-caption font-medium text-app-text">Recommandations du jury</span>
                  <p className="text-caption text-app-text-secondary">{soutenance.recommandations}</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 w-full pt-2 max-sm:grid-cols-1">
                <div className="flex flex-col gap-1 p-3 bg-app-nested rounded-field">
                  <span className="text-tiny text-app-text-secondary">Président de séance</span>
                  <span className="text-label text-app-text">
                    {data.president ? data.president.nom_complet : 'Non renseigné'}
                  </span>
                  <span className="text-tiny text-status-soutenu-text">
                    {soutenance.pv_signe_le
                      ? `PV signé le ${formatDateFr(soutenance.pv_signe_le)}`
                      : 'En attente de signature'}
                  </span>
                </div>

                <div className="flex flex-col gap-1 p-3 bg-app-nested rounded-field">
                  <span className="text-tiny text-app-text-secondary">Statut des corrections</span>
                  <span className="text-label text-app-text">
                    {STATUT_CORRECTIONS_LABELS[soutenance.statut_corrections] ||
                      soutenance.statut_corrections}
                  </span>
                  <span className="text-tiny text-app-text-secondary">
                    {soutenance.corrections_validees_le
                      ? `Validées le ${formatDateFr(soutenance.corrections_validees_le)}`
                      : soutenance.echeance_corrections
                        ? `Échéance : ${formatDateFr(soutenance.echeance_corrections)}`
                        : '—'}
                  </span>
                </div>
              </div>

              {data.depotCorrectionsAutorise && (
                <div className="flex flex-col gap-3 p-4 bg-peach-bg rounded-field w-full">
                  <span className="text-label text-peach-text">
                    Dépôt de votre version corrigée requis
                  </span>
                  {soutenance.corrections_description && (
                    <p className="text-caption text-peach-text">
                      {soutenance.corrections_description}
                    </p>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="sr-only"
                    onChange={(e) => handleUploadCorrections(e.currentTarget.files?.[0] || null)}
                  />
                  <div className="flex items-center gap-3 flex-wrap">
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={uploadingCorr}
                      onClick={() => fileInputRef.current?.click()}
                      icon={<UploadCloud size={14} />}
                    >
                      {uploadingCorr ? 'Envoi…' : 'Téléverser le PDF corrigé'}
                    </Button>
                    <Link to="/doctorant/manuscrit" className="text-caption text-peach-text underline">
                      Voir tout l&apos;historique
                    </Link>
                  </div>
                </div>
              )}

              <hr className="w-full border-0 h-px bg-app-border" />

              <div className="flex items-center justify-between w-full max-sm:flex-col max-sm:items-start max-sm:gap-3">
                <span className="text-caption text-app-text-secondary">
                  {soutenance.hasPvFile
                    ? 'PV signé accessible via un lien temporaire de 60 secondes.'
                    : 'Le scan du PV signé n’a pas encore été téléversé par la scolarité.'}
                </span>
                <Button
                  variant="outline"
                  disabled={!soutenance.hasPvFile || downloadingPv}
                  onClick={handleDownloadPv}
                  icon={<Download size={16} />}
                >
                  {downloadingPv ? 'Génération…' : 'Télécharger le PV signé (PDF)'}
                </Button>
              </div>
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-6">
          <Card className="gap-3">
            <div className="flex items-center gap-2 text-label text-app-text">
              <ShieldCheck size={18} className="text-app-action" />
              <span>Effets juridiques</span>
            </div>
            <p className="text-caption text-app-text-secondary leading-relaxed">
              La décision de délibération confère le titre de Docteur à compter de la date de soutenance, sous réserve du dépôt régulier de la version finale.
            </p>
          </Card>

          {data.attestationDisponible && (
            <Card className="gap-3 bg-status-valide-bg border-status-valide-bg">
              <div className="flex items-center gap-2 text-label text-status-valide-text">
                <CheckCircle size={18} />
                <span>Attestation disponible</span>
              </div>
              <p className="text-body-sm text-status-valide-text">
                Votre attestation provisoire de succès est prête au téléchargement.
              </p>
              <Link to="/doctorant/attestation" className="mt-1">
                <Button variant="outline" size="sm">
                  Consulter mon attestation →
                </Button>
              </Link>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
