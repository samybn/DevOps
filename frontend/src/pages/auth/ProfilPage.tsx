import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, AlertCircle, Save, Phone, KeyRound } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/context/AuthContext';
import {
  apiFetch,
  ApiError,
  getUserInitials,
  ROLE_LABELS,
  type AuthUser,
} from '@/lib/api';

function formatDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('fr-FR');
}

export function ProfilPage() {
  const { user, setUser } = useAuth();
  const [telephone, setTelephone] = useState(user?.telephone || '');
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    user?.preferences?.notifications !== false
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);
  const [pwdFeedback, setPwdFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    setTelephone(user?.telephone || '');
    setNotificationsEnabled(user?.preferences?.notifications !== false);
  }, [user]);

  if (!user) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const data = await apiFetch<{ user: AuthUser }>('/api/profil', {
        method: 'PATCH',
        body: JSON.stringify({
          telephone: telephone.trim() || null,
          preferences: {
            notifications: notificationsEnabled,
          },
        }),
      });
      setUser(data.user);
      setFeedback({
        type: 'success',
        message: 'Vos informations ont été enregistrées.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : 'Erreur lors de la mise à jour du profil.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdFeedback(null);

    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setPwdFeedback({
        type: 'error',
        message: 'Le nouveau mot de passe doit contenir au moins 8 caractères, une lettre et un chiffre.',
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPwdFeedback({
        type: 'error',
        message: 'Les deux nouveaux mots de passe ne correspondent pas.',
      });
      return;
    }

    setChangingPwd(true);
    try {
      const data = await apiFetch<{ ok: boolean; message: string }>(
        '/api/auth/change-password',
        {
          method: 'POST',
          body: JSON.stringify({ currentPassword, newPassword }),
        }
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwdFeedback({
        type: 'success',
        message: data.message,
      });
    } catch (err) {
      setPwdFeedback({
        type: 'error',
        message:
          err instanceof ApiError
            ? err.message
            : 'Erreur lors du changement de mot de passe.',
      });
    } finally {
      setChangingPwd(false);
    }
  };

  return (
    <>
      <div className="flex flex-col gap-3">
        <span className="text-caption text-app-text-secondary tracking-wide">MON COMPTE</span>
        <h1 className="font-serif text-h1 text-app-text">Profil</h1>
        <p className="text-body text-app-text-secondary">
          Consultez vos informations institutionnelles et gérez vos préférences de notification.
        </p>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-2 gap-6 max-lg:grid-cols-1">
        <Card className="gap-5">
          <div className="flex items-center gap-4 w-full">
            <Avatar initials={getUserInitials(user)} size="lg" />
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="text-label text-app-text">
                {user.prenom} {user.nom}
              </span>
              <span className="text-caption text-app-text-secondary truncate">
                {user.email}
              </span>
            </div>
          </div>

          <hr className="w-full border-0 h-px bg-app-border" />

          <div className="grid grid-cols-2 gap-4 w-full max-sm:grid-cols-1">
            <div className="flex flex-col gap-1">
              <span className="text-caption text-app-text-secondary">Rôle</span>
              <span className="text-body-sm text-app-text">{ROLE_LABELS[user.role]}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-caption text-app-text-secondary">Matricule</span>
              <span className="text-body-sm text-app-text">{user.matricule || '—'}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-caption text-app-text-secondary">Établissement</span>
              <span className="text-body-sm text-app-text">{user.etablissement || '—'}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-caption text-app-text-secondary">Département</span>
              <span className="text-body-sm text-app-text">{user.departement || '—'}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-caption text-app-text-secondary">Laboratoire</span>
              <span className="text-body-sm text-app-text">{user.laboratoire || '—'}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-caption text-app-text-secondary">Grade</span>
              <span className="text-body-sm text-app-text">
                {user.grade || '—'}{user.hdr ? ' (HDR)' : ''}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-caption text-app-text-secondary">Date de naissance</span>
              <span className="text-body-sm text-app-text">{formatDate(user.date_naissance)}</span>
            </div>
          </div>
        </Card>

        <div className="flex flex-col gap-6">
          <Card className="gap-4">
            <Input
              id="profil-telephone"
              label="Numéro de téléphone"
              type="tel"
              value={telephone}
              onChange={(e) => setTelephone(e.currentTarget.value)}
              placeholder="Ex : 0550 00 00 00"
              maxLength={30}
              icon={<Phone size={18} />}
            />
          </Card>

          <Card className="gap-4">
            <div className="flex items-center gap-3 w-full">
              <div className="flex w-10 h-10 items-center justify-center bg-app-nested rounded-field shrink-0">
                <Bell size={20} className="text-app-text" />
              </div>
              <div className="flex flex-col gap-0.5 flex-1">
                <span className="text-label text-app-text">Notifications</span>
                <span className="text-caption text-app-text-secondary">
                  Recevoir les alertes dans le portail et par e-mail
                </span>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notificationsEnabled}
                  onChange={(e) => setNotificationsEnabled(e.currentTarget.checked)}
                  className="w-5 h-5 accent-app-action cursor-pointer"
                />
                <span
                  className={`text-caption px-2 py-0.5 rounded-pill ${
                    notificationsEnabled
                      ? 'text-status-soutenu-text bg-status-soutenu-bg'
                      : 'text-app-text-secondary bg-app-nested'
                  }`}
                >
                  {notificationsEnabled ? 'Activées' : 'Désactivées'}
                </span>
              </label>
            </div>
          </Card>

          {feedback && (
            <div
              role="status"
              className={`flex items-center gap-2 p-3 rounded-field text-caption ${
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

          <div className="flex justify-end">
            <Button type="submit" disabled={saving} icon={<Save size={16} />}>
              {saving ? 'Enregistrement…' : 'Enregistrer les modifications'}
            </Button>
          </div>
        </div>
      </form>

      <Card className="gap-5">
        <div className="flex items-center gap-3 w-full">
          <div className="flex w-10 h-10 items-center justify-center bg-app-nested rounded-field shrink-0">
            <KeyRound size={20} className="text-app-action" />
          </div>
          <div className="flex flex-col">
            <h2 className="text-title text-app-text">Changer mon mot de passe</h2>
            <span className="text-caption text-app-text-secondary">
              Minimum 8 caractères, avec au moins une lettre et un chiffre.
            </span>
          </div>
        </div>

        <form onSubmit={handleChangePassword} className="grid grid-cols-3 gap-4 w-full max-lg:grid-cols-1">
          <Input
            id="profil-current-password"
            label="Mot de passe actuel"
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.currentTarget.value)}
            placeholder="••••••••"
          />
          <Input
            id="profil-new-password"
            label="Nouveau mot de passe"
            type="password"
            required
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.currentTarget.value)}
            placeholder="••••••••"
          />
          <Input
            id="profil-confirm-password"
            label="Confirmer le nouveau"
            type="password"
            required
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.currentTarget.value)}
            placeholder="••••••••"
          />

          <div className="col-span-3 max-lg:col-span-1 flex items-center justify-between gap-4 flex-wrap pt-2">
            <div className="flex-1 min-w-0">
              {pwdFeedback && (
                <div
                  role="status"
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-field text-caption ${
                    pwdFeedback.type === 'success'
                      ? 'bg-decision-admis-bg text-decision-admis-text'
                      : 'bg-decision-ajourne-bg text-decision-ajourne-text'
                  }`}
                >
                  {pwdFeedback.type === 'success' ? (
                    <CheckCircle2 size={16} />
                  ) : (
                    <AlertCircle size={16} />
                  )}
                  <span>{pwdFeedback.message}</span>
                </div>
              )}
            </div>
            <Button type="submit" variant="outline" disabled={changingPwd} icon={<KeyRound size={16} />}>
              {changingPwd ? 'Mise à jour…' : 'Mettre à jour le mot de passe'}
            </Button>
          </div>
        </form>
      </Card>
    </>
  );
}
