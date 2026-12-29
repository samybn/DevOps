import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  Shield,
  ExternalLink,
  AlertCircle,
  Clock,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { apiFetch, ApiError } from '@/lib/api';
import { formatDateFr, triggerBlobDownload } from '@/lib/doctorant';

interface AttestationResponse {
  these: {
    id: string;
    numero_dossier: string;
    titre: string;
    specialite: string;
    laboratoire: string;
    regime: string;
    statut: string;
  } | null;
  doctorant?: {
    nom: string;
    prenom: string;
    matricule: string;
    date_naissance: string;
    etablissement: string;
  };
  soutenance: {
    date_soutenance: string;
    decision: string | null;
    mention: string | null;
  } | null;
  attestation: {
    id: string;
    code_verification: string;
    numero_attestation: string;
    date_delivrance: string;
    statut: string;
    hasStoredPdf: boolean;
  } | null;
  verificationUrl: string | null;
  apiVerificationUrl: string | null;
  qrDataUrl: string | null;
}

export function DoctorantAttestation() {
  const [data, setData] = useState<AttestationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [dlError, setDlError] = useState<string | null>(null);

  const loadAttestation = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AttestationResponse>('/api/doctorant/attestation');
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Impossible de charger votre attestation de succès."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAttestation();
  }, [loadAttestation]);

  const handleDownloadPdf = async () => {
    if (!data?.attestation) return;
    setDownloading(true);
    setDlError(null);
    try {
      const response = await fetch('/api/doctorant/attestation/pdf', {
        credentials: 'include',
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || `Erreur serveur (${response.status}).`);
      }
      const blob = await response.blob();
      triggerBlobDownload(
        blob,
        `attestation_${data.attestation.numero_attestation}.pdf`
      );
    } catch (err) {
      setDlError(
        err instanceof Error
          ? err.message
          : "Impossible de télécharger l'attestation PDF."
      );
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <Card className="p-8 items-center text-body-sm text-app-text-secondary">
        Chargement de votre attestation…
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
        <Button variant="outline" size="sm" onClick={loadAttestation}>
          Réessayer
        </Button>
      </Card>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        <span className="text-caption text-app-text-secondary tracking-wide uppercase">
          Titre et diplomation
        </span>
        <h1 className="font-serif text-h1 text-app-text">Attestation de succès</h1>
        <p className="text-body text-app-text-secondary">
          Document provisoire certifié valant diplôme officiel de Doctorat en attente d&apos;édition du parchemin ministériel.
        </p>
      </div>

      {!data.attestation || !data.these ? (
        <Card className="gap-4 py-10 items-center text-center">
          <Clock size={32} className="text-app-text-secondary opacity-50" />
          <h2 className="font-serif text-h3 text-app-text">
            Attestation non encore délivrée
          </h2>
          <p className="text-body-sm text-app-text-secondary max-w-md">
            Votre attestation provisoire de succès sera disponible ici dès la validation définitive du procès-verbal de soutenance (et des éventuelles corrections) par la scolarité.
          </p>
          <Link to="/doctorant/decision">
            <Button variant="outline" size="sm">
              Voir l&apos;état de ma décision →
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="grid grid-cols-3 gap-6 max-lg:grid-cols-1">
          <div className="col-span-2 flex flex-col gap-6 max-lg:col-span-1">
            <Card className="gap-6 bg-app-surface border-2 border-app-border relative">
              <div className="flex items-center justify-between w-full border-b border-app-border pb-4 gap-3 flex-wrap">
                <div className="flex flex-col">
                  <span className="font-serif text-h3 text-app-text">
                    République Algérienne Démocratique et Populaire
                  </span>
                  <span className="text-caption text-app-text-secondary">
                    Ministère de l&apos;Enseignement Supérieur et de la Recherche Scientifique
                  </span>
                  <span className="text-caption text-app-text font-medium mt-0.5">
                    {data.doctorant?.etablissement || 'Université'} · {data.these.laboratoire}
                  </span>
                </div>
                <StatusBadge
                  status={data.attestation.statut === 'VALIDE' ? 'clos' : 'ajourne'}
                  label={
                    data.attestation.statut === 'VALIDE'
                      ? 'Document Authentifié'
                      : data.attestation.statut
                  }
                />
              </div>

              <div className="flex flex-col gap-4 text-center py-6 w-full max-w-xl mx-auto">
                <span className="text-tiny text-app-text-secondary uppercase tracking-widest font-semibold">
                  Attestation provisoire de succès · N° {data.attestation.numero_attestation}
                </span>
                <h2 className="font-serif text-h2 text-app-text">
                  Grade de Docteur ({data.these.regime})
                </h2>

                <p className="text-body-sm text-app-text-secondary leading-relaxed">
                  Il est attesté que le / la candidat(e) :
                </p>

                <div className="py-2">
                  <span className="font-serif text-h2 text-app-text font-normal">
                    {data.doctorant?.prenom} {data.doctorant?.nom}
                  </span>
                  <p className="text-caption text-app-text-secondary mt-1">
                    Né(e) le {formatDateFr(data.doctorant?.date_naissance)} · Matricule :{' '}
                    {data.doctorant?.matricule || '—'}
                  </p>
                </div>

                <p className="text-body-sm text-app-text-secondary leading-relaxed">
                  A soutenu avec succès sa thèse en date du{' '}
                  <strong className="text-app-text">
                    {formatDateFr(data.soutenance?.date_soutenance)}
                  </strong>{' '}
                  dans la spécialité{' '}
                  <strong className="text-app-text">{data.these.specialite}</strong>, avec la mention :
                </p>

                <div className="p-3 bg-app-nested rounded-field font-semibold text-app-text">
                  {data.soutenance?.mention || 'Admis'}
                </div>

                <p className="text-caption text-app-text-secondary italic">
                  « {data.these.titre} »
                </p>
              </div>

              <hr className="w-full border-0 h-px bg-app-border" />

              {dlError && (
                <div className="flex items-center gap-2 p-3 rounded-field bg-decision-ajourne-bg text-decision-ajourne-text text-caption w-full">
                  <AlertCircle size={16} />
                  <span>{dlError}</span>
                </div>
              )}

              <div className="flex items-center justify-between w-full gap-4 max-sm:flex-col max-sm:items-start">
                <div className="flex items-center gap-3">
                  {data.qrDataUrl && (
                    <img
                      src={data.qrDataUrl}
                      alt={`QR code de vérification ${data.attestation.code_verification}`}
                      className="w-20 h-20 rounded-field border border-app-border bg-white p-1 shrink-0"
                    />
                  )}
                  <div className="flex flex-col gap-0.5">
                    <span className="text-tiny text-app-text-secondary">
                      Code de vérification numérique :
                    </span>
                    <span className="font-mono text-caption text-app-text font-medium">
                      {data.attestation.code_verification}
                    </span>
                    <span className="text-tiny text-app-text-secondary">
                      Délivrée le {formatDateFr(data.attestation.date_delivrance)}
                    </span>
                    <Link
                      to={`/verification/${encodeURIComponent(data.attestation.code_verification)}`}
                      className="inline-flex items-center gap-1 text-tiny text-app-link hover:underline mt-0.5"
                    >
                      Ouvrir la page de vérification
                      <ExternalLink size={12} />
                    </Link>
                  </div>
                </div>

                <Button
                  variant="primary"
                  disabled={downloading}
                  onClick={handleDownloadPdf}
                  icon={<Download size={16} />}
                >
                  {downloading ? 'Téléchargement…' : "Télécharger l'attestation PDF"}
                </Button>
              </div>
            </Card>
          </div>

          <div className="flex flex-col gap-6">
            <Card className="gap-3">
              <div className="flex items-center gap-2 text-label text-app-text">
                <Shield size={18} className="text-app-action" />
                <span>Validité administrative</span>
              </div>
              <p className="text-caption text-app-text-secondary leading-relaxed">
                Cette attestation peut être vérifiée en ligne à tout moment en scannant le QR code ou via le lien public de vérification d&apos;authenticité.
              </p>
            </Card>

            <Card peach className="gap-3">
              <span className="text-caption font-semibold tracking-wide uppercase text-peach-text">
                Dépôt légal & Archivage
              </span>
              <p className="text-body-sm text-peach-text">
                Le manuscrit final et les pièces officielles sont archivés de manière sécurisée par l&apos;établissement et versés au dépôt légal (CERIST).
              </p>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
