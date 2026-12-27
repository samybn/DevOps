import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Send, AlertCircle } from 'lucide-react';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { apiFetch, ApiError } from '@/lib/api';

export function MotDePasseOubliePage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);
    const cleanEmail = email.trim();

    try {
      await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail }),
        skipAuthRedirect: true,
      });
      navigate('/confirmation-reset', { state: { email: cleanEmail } });
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : 'Impossible de joindre le serveur. Veuillez réessayer.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <span className="text-caption text-app-text-secondary tracking-wide">ESPACE UNIVERSITAIRE</span>
      <h2 className="font-serif text-h1 text-app-text">Un nouvel accès.</h2>
      <p className="text-body text-app-text-secondary">
        Indiquez votre adresse institutionnelle pour recevoir un lien d&apos;activation ou de réinitialisation.
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-6 w-full">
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
          id="email"
          label="Adresse e-mail"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.currentTarget.value)}
          placeholder="prenom.nom@univ-demo.dz"
          icon={<Mail size={20} />}
        />

        <Button type="submit" disabled={submitting} icon={<Send size={20} />}>
          {submitting ? 'Envoi en cours…' : 'Envoyer le lien'}
        </Button>
      </form>

      <Link to="/connexion" className="text-label text-app-link">
        Retour à la connexion →
      </Link>

      <hr className="w-full border-0 h-px bg-app-border" />
      <p className="text-caption text-app-text-secondary">
        Besoin d&apos;aide ? support@univ-demo.dz
      </p>
    </AuthLayout>
  );
}
