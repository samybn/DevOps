import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  GraduationCap,
  ShieldCheck,
  ShieldAlert,
  Search,
  ArrowLeft,
  Award,
  Calendar,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { apiFetch, ApiError } from '@/lib/api';
import { formatDateFr } from '@/lib/doctorant';

interface VerificationResult {
  valide: boolean;
  statut: string;
  code_verification: string;
  numero_attestation: string;
  date_delivrance: string;
  doctorant: string | null;
  etablissement: string | null;
  specialite: string | null;
  laboratoire: string | null;
  titre_these: string | null;
  date_soutenance: string | null;
  mention: string | null;
}

export function VerificationAttestation() {
  const { code = '' } = useParams();
  const navigate = useNavigate();

  const [inputCode, setInputCode] = useState(code);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [loading, setLoading] = useState(Boolean(code));
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const verifyCode = useCallback(async (targetCode: string) => {
    const clean = targetCode.trim();
    if (!clean) {
      setResult(null);
      setErrorMessage(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setResult(null);
    try {
      const data = await apiFetch<{ attestation: VerificationResult }>(
        `/api/public/attestations/${encodeURIComponent(clean)}`,
        { skipAuthRedirect: true }
      );
      setResult(data.attestation);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : 'Impossible de vérifier ce code pour le moment.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setInputCode(code);
    verifyCode(code);
  }, [code, verifyCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputCode.trim();
    if (!clean) return;
    navigate(`/verification/${encodeURIComponent(clean)}`);
  };

  return (
    <div className="min-h-screen bg-app-bg flex flex-col">
      <header className="flex items-center justify-between px-8 py-6 bg-app-surface border-b border-app-border max-sm:px-4">
        <div className="flex items-center gap-3">
          <GraduationCap size={28} className="text-app-text" />
          <div className="flex flex-col">
            <span className="font-serif text-h3 text-app-text leading-tight">
              Soutenances
            </span>
            <span className="text-caption text-app-text-secondary">
              Vérification publique d&apos;attestation
            </span>
          </div>
        </div>
        <Link
          to="/connexion"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-pill bg-app-action text-white text-label hover:bg-app-action-hover transition-colors"
        >
          <ArrowLeft size={16} />
          Accès portail
        </Link>
      </header>

      <main className="flex-1 max-w-[780px] w-full mx-auto px-6 py-10 flex flex-col gap-8">
        <div className="flex flex-col gap-3">
          <span className="text-caption text-app-text-secondary tracking-wide uppercase">
            Authenticité du diplôme
          </span>
          <h1 className="font-serif text-h1 text-app-text">
            Vérifier une attestation de doctorat
          </h1>
          <p className="text-body text-app-text-secondary">
            Saisissez le code figurant sur le document (ou scannez le QR code) pour confirmer son authenticité.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex gap-3 max-sm:flex-col">
          <div className="flex-1 flex items-center gap-2 px-3 bg-app-surface rounded-field border border-app-border min-h-12">
            <Search size={18} className="text-app-text-secondary shrink-0" />
            <input
              type="text"
              placeholder="Ex : VERIF-DOCTORAT-2026-0007"
              value={inputCode}
              onChange={(e) => setInputCode(e.currentTarget.value)}
              className="flex-1 bg-transparent outline-none text-body-sm text-app-text font-mono placeholder:font-sans placeholder:text-app-text-secondary"
            />
          </div>
          <Button type="submit" disabled={loading || !inputCode.trim()}>
            Vérifier
          </Button>
        </form>

        {loading && (
          <Card className="p-8 items-center text-body-sm text-app-text-secondary">
            Vérification en cours…
          </Card>
        )}

        {!loading && errorMessage && (
          <Card className="gap-3 border border-decision-ajourne-text/20 bg-decision-ajourne-bg">
            <div className="flex items-center gap-2.5 text-decision-ajourne-text">
              <ShieldAlert size={22} className="shrink-0" />
              <span className="text-title font-medium">Attestation non trouvée</span>
            </div>
            <p className="text-body-sm text-decision-ajourne-text">{errorMessage}</p>
          </Card>
        )}

        {!loading && result && (
          <Card className="gap-6">
            <div
              className={`flex items-center gap-3 p-4 rounded-field w-full ${
                result.valide
                  ? 'bg-decision-admis-bg text-decision-admis-text'
                  : 'bg-decision-ajourne-bg text-decision-ajourne-text'
              }`}
            >
              {result.valide ? (
                <ShieldCheck size={24} className="shrink-0" />
              ) : (
                <ShieldAlert size={24} className="shrink-0" />
              )}
              <div className="flex flex-col">
                <span className="text-label font-semibold">
                  {result.valide
                    ? 'Attestation authentique et valide'
                    : `Document non valide (statut : ${result.statut})`}
                </span>
                <span className="font-mono text-tiny">{result.code_verification}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 w-full text-body-sm max-sm:grid-cols-1">
              <div className="flex flex-col gap-0.5 p-3 bg-app-nested rounded-field">
                <span className="text-tiny text-app-text-secondary">Docteur(e)</span>
                <span className="font-medium text-app-text">{result.doctorant || '—'}</span>
              </div>
              <div className="flex flex-col gap-0.5 p-3 bg-app-nested rounded-field">
                <span className="text-tiny text-app-text-secondary">N° d&apos;attestation</span>
                <span className="font-mono text-app-text">{result.numero_attestation}</span>
              </div>
              <div className="flex flex-col gap-0.5 p-3 bg-app-nested rounded-field">
                <span className="text-tiny text-app-text-secondary">Établissement</span>
                <span className="text-app-text">{result.etablissement || '—'}</span>
              </div>
              <div className="flex flex-col gap-0.5 p-3 bg-app-nested rounded-field">
                <span className="text-tiny text-app-text-secondary">Spécialité / Laboratoire</span>
                <span className="text-app-text">
                  {result.specialite || '—'}
                  {result.laboratoire ? ` · ${result.laboratoire}` : ''}
                </span>
              </div>
            </div>

            {result.titre_these && (
              <div className="flex flex-col gap-1 w-full">
                <span className="text-caption text-app-text-secondary">Intitulé de la thèse</span>
                <p className="font-serif text-h3 text-app-text font-normal">
                  {result.titre_these}
                </p>
              </div>
            )}

            <hr className="w-full border-0 h-px bg-app-border" />

            <div className="flex items-center gap-6 text-caption text-app-text-secondary flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-app-text font-medium">
                <Award size={16} className="text-app-action" />
                Mention : {result.mention || '—'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar size={16} />
                Soutenue le {formatDateFr(result.date_soutenance)}
              </span>
              <span>Délivrée le {formatDateFr(result.date_delivrance)}</span>
            </div>
          </Card>
        )}

        <Link to="/agenda" className="text-label text-app-link self-start">
          ← Consulter l&apos;agenda public des soutenances
        </Link>
      </main>
    </div>
  );
}
