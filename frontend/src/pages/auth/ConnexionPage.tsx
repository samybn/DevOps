import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail, Eye, EyeOff, LogIn, AlertCircle, Calendar, UserPlus } from 'lucide-react';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/context/AuthContext';
import { ApiError } from '@/lib/api';

export function ConnexionPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fromPath = (location.state as { from?: string } | null)?.from;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const result = await login(email.trim(), password);
      const target =
        fromPath && fromPath !== '/connexion' && fromPath !== '/'
          ? fromPath
          : result.redirectTo;
      navigate(target, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Impossible de joindre le serveur. Veuillez réessayer.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <span className="text-caption text-app-text-secondary tracking-wide">ESPACE UNIVERSITAIRE</span>
      <h2 className="font-serif text-h1 text-app-text">Bienvenue.</h2>
      <p className="text-body text-app-text-secondary">
        Connectez-vous avec les identifiants fournis par votre établissement.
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
          placeholder="ex. prenom.nom@gmail.com"
          icon={<Mail size={20} />}
        />

        <Input
          id="password"
          label="Mot de passe"
          type={showPassword ? 'text' : 'password'}
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.currentTarget.value)}
          placeholder="Votre mot de passe"
          endIcon={
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              className="text-app-text-secondary hover:text-app-text"
            >
              {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          }
        />

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <Link to="/mot-de-passe-oublie" className="text-label text-app-link">
            Mot de passe oublié →
          </Link>
          <Link
            to="/agenda"
            className="inline-flex items-center gap-1.5 text-caption text-app-text-secondary hover:text-app-text"
          >
            <Calendar size={15} />
            Agenda public
          </Link>
        </div>

        <Button type="submit" disabled={submitting} icon={<LogIn size={20} />}>
          {submitting ? 'Connexion…' : 'Se connecter'}
        </Button>
      </form>

      <hr className="w-full border-0 h-px bg-app-border" />
      <div className="flex flex-col gap-3 w-full">
        <div className="flex flex-col gap-1">
          <p className="text-label text-app-text">
            Vous n&apos;avez pas encore de compte ?
          </p>
          <p className="text-tiny text-app-text-secondary">
            Déposez une demande d&apos;accès : l&apos;administrateur la validera et activera votre compte.
          </p>
        </div>
        <Link to="/demande-compte" className="w-full">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full"
            icon={<UserPlus size={20} />}
          >
            Demander un compte
          </Button>
        </Link>
      </div>
    </AuthLayout>
  );
}
