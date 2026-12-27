import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, AlertCircle, Save, Phone } from 'lucide-react';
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
    </>
  );
}
