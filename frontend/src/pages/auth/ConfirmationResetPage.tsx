import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle, RotateCcw, AlertCircle } from 'lucide-react';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Button } from '@/components/ui/Button';
import { apiFetch, ApiError } from '@/lib/api';

export function ConfirmationResetPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const email = (location.state as { email?: string } | null)?.email || '';

  const [resending, setResending] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleResend = async () => {
    if (!email) {
      navigate('/mot-de-passe-oublie');
      return;
    }

    setResending(true);
    setResendFeedback(null);
    try {
      await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
        skipAuthRedirect: true,
      });
      setResendFeedback({
        type: 'success',
        message: 'Un nouveau lien vient d’être renvoyé.',
      });
    } catch (err) {
      setResendFeedback({
        type: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : 'Erreur lors du renvoi du lien.',
      });
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout>
      <span className="text-caption text-app-text-secondary tracking-wide">ESPACE UNIVERSITAIRE</span>
      <h2 className="font-serif text-h1 text-app-text">Consultez votre messagerie.</h2>
      <p className="text-body text-app-text-secondary">
        Si {email ? <strong className="text-app-text">{email}</strong> : 'cette adresse'} est associée à un compte actif, un lien vient de vous être envoyé.
      </p>

      {/* Success banner */}
      <div
        role="status"
        aria-live="polite"
        className="flex w-full gap-3 p-4 rounded-field bg-decision-admis-bg"
      >
        <CheckCircle size={20} className="text-decision-admis-text shrink-0 mt-0.5" />
        <div className="flex flex-col gap-1">
          <span className="text-label text-decision-admis-text">Demande prise en compte</span>
          <span className="text-caption text-app-text">
            Le lien de réinitialisation reste valable 30 minutes (48 heures pour une première activation de compte). Pensez à vérifier les courriers indésirables.
          </span>
        </div>
      </div>

      {resendFeedback && (
        <div
          role="status"
          className={`flex items-center gap-2 p-3 w-full rounded-field text-caption ${
            resendFeedback.type === 'success'
              ? 'bg-status-valide-bg text-status-valide-text'
              : 'bg-decision-ajourne-bg text-decision-ajourne-text'
          }`}
        >
          {resendFeedback.type === 'success' ? (
            <CheckCircle size={16} />
          ) : (
            <AlertCircle size={16} />
          )}
          <span>{resendFeedback.message}</span>
        </div>
      )}

      <Link to="/connexion">
        <Button variant="outline">
          Revenir à la connexion
        </Button>
      </Link>

      <Button
        variant="link"
        onClick={handleResend}
        disabled={resending}
        icon={<RotateCcw size={16} />}
      >
        {resending ? 'Renvoi en cours…' : 'Renvoyer le lien →'}
      </Button>

      <hr className="w-full border-0 h-px bg-app-border" />
      <p className="text-caption text-app-text-secondary">
        Besoin d&apos;aide ? support@univ-bejaia.dz
      </p>
    </AuthLayout>
  );
}
