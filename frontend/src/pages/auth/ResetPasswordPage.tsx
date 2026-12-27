import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { apiFetch, ApiError } from '@/lib/api';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const isActivation = searchParams.get('mode') === 'activation';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!token) {
      setErrorMessage('Lien invalide : jeton manquant.');
      return;
    }

    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setErrorMessage(
        'Le mot de passe doit contenir au moins 8 caractères, avec au moins une lettre et un chiffre.'
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiFetch<{ ok: boolean; mode: string; message: string }>(
        '/api/auth/reset-password',
        {
          method: 'POST',
          body: JSON.stringify({ token, newPassword }),
          skipAuthRedirect: true,
        }
      );
      setSuccessMessage(data.message);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : 'Impossible de définir le mot de passe. Veuillez réessayer.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <span className="text-caption text-app-text-secondary tracking-wide">
        {isActivation ? 'ACTIVATION DU COMPTE' : 'RÉINITIALISATION'}
      </span>
      <h2 className="font-serif text-h1 text-app-text">
        {isActivation ? 'Activez votre compte.' : 'Nouveau mot de passe.'}
      </h2>
      <p className="text-body text-app-text-secondary">
        {isActivation
          ? 'Choisissez un mot de passe personnel pour finaliser l’activation de votre accès.'
          : 'Choisissez un nouveau mot de passe pour retrouver l’accès à votre espace.'}
      </p>

      {successMessage ? (
        <div className="flex flex-col gap-5 w-full">
          <div
            role="status"
            className="flex items-start gap-3 p-4 rounded-field bg-decision-admis-bg text-decision-admis-text text-caption"
          >
            <CheckCircle2 size={20} className="shrink-0 mt-0.5" />
            <span>{successMessage}</span>
          </div>
          <Link to="/connexion">
            <Button variant="primary">Se connecter →</Button>
          </Link>
        </div>
      ) : !token ? (
        <div className="flex flex-col gap-5 w-full">
          <div
            role="alert"
            className="flex items-start gap-2.5 p-4 rounded-field bg-decision-ajourne-bg text-decision-ajourne-text text-caption"
          >
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <span>
              Ce lien est incomplet ou invalide. Demandez un nouveau lien depuis la page de réinitialisation.
            </span>
          </div>
          <Link to="/mot-de-passe-oublie" className="text-label text-app-link">
            Demander un nouveau lien →
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-5 w-full">
          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-field bg-decision-ajourne-bg text-decision-ajourne-text text-caption"
            >
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <Input
            id="new-password"
            label="Nouveau mot de passe"
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.currentTarget.value)}
            placeholder="Au moins 8 caractères (lettre + chiffre)"
            endIcon={
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Masquer' : 'Afficher'}
                className="text-app-text-secondary hover:text-app-text"
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            }
          />

          <Input
            id="confirm-password"
            label="Confirmer le mot de passe"
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.currentTarget.value)}
            placeholder="Retapez votre mot de passe"
          />

          <span className="text-tiny text-app-text-secondary">
            Exigences : minimum 8 caractères, contenant au moins une lettre et un chiffre.
          </span>

          <Button type="submit" disabled={submitting} icon={<KeyRound size={18} />}>
            {submitting
              ? 'Validation…'
              : isActivation
                ? 'Activer mon compte'
                : 'Enregistrer le mot de passe'}
          </Button>
        </form>
      )}

      <Link to="/connexion" className="text-label text-app-link">
        Retour à la connexion →
      </Link>

      <hr className="w-full border-0 h-px bg-app-border" />
      <p className="text-caption text-app-text-secondary">
        Lien expiré ?{' '}
        <Link to="/mot-de-passe-oublie" className="text-app-link">
          En demander un nouveau
        </Link>
      </p>
    </AuthLayout>
  );
}
