import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle,
  Clock,
  FileText,
  UserCheck,
  AlertCircle,
  Check,
  Info,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { apiFetch, ApiError, type AuthUser, type NotificationItem } from '@/lib/api';
import { formatRelativeDate, mapTheseStatus } from '@/lib/doctorant';

interface TimelineStep {
  step: string;
  code: string;
  label: string;
  state: 'done' | 'current' | 'pending';
}

interface DashboardResponse {
  user: AuthUser;
  these: {
    id: string;
    numero_dossier: string;
    titre: string;
    specialite: string;
    annee_inscription: number;
    date_premiere_inscription: string;
    laboratoire: string;
    statut: string;
  } | null;
  directeur: {
    nom_complet: string;
    grade: string | null;
  } | null;
  dernierManuscrit: {
    id: string;
    version: string;
    statut: string;
  } | null;
  timeline: TimelineStep[];
  notifications: NotificationItem[];
  unreadCount: number;
  depot: {
    autorise: boolean;
    mode: 'initial' | 'corrections' | null;
    raison: string | null;
  };
}

function getNotifIcon(type: NotificationItem['type']) {
  switch (type) {
    case 'success':
      return <CheckCircle size={18} className="text-status-valide-text" />;
    case 'warning':
      return <Clock size={18} className="text-peach-text" />;
    case 'error':
      return <AlertCircle size={18} className="text-decision-ajourne-text" />;
    default:
      return <Info size={18} className="text-app-action" />;
  }
}

export function DoctorantDashboard() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyNotif, setBusyNotif] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<DashboardResponse>('/api/doctorant/dashboard');
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger votre tableau de bord.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleMarkRead = async (id: string) => {
    setBusyNotif(id);
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          notifications: prev.notifications.map((n) =>
            n.id === id ? { ...n, lu: true } : n
          ),
          unreadCount: Math.max(0, prev.unreadCount - 1),
        };
      });
    } catch {
      // Ignore transient error
    } finally {
      setBusyNotif(null);
    }
  };

  const handleMarkAllRead = async () => {
    setBusyNotif('all');
    try {
      await apiFetch('/api/notifications/read-all', { method: 'PATCH' });
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          notifications: prev.notifications.map((n) => ({ ...n, lu: true })),
          unreadCount: 0,
        };
      });
    } catch {
      // Ignore transient error
    } finally {
      setBusyNotif(null);
    }
  };

  if (loading) {
    return (
      <Card className="p-8 items-center text-body-sm text-app-text-secondary">
        Chargement de votre tableau de bord…
      </Card>
    );
  }

  if (error || !data) {
    return (
      <Card className="gap-4">
        <div className="flex items-center gap-2 text-decision-ajourne-text text-body-sm">
          <AlertCircle size={18} />
          <span>{error || 'Impossible de charger les données.'}</span>
        </div>
        <Button variant="outline" size="sm" onClick={loadDashboard}>
          Réessayer
        </Button>
      </Card>
    );
  }

  const statusInfo = data.these ? mapTheseStatus(data.these.statut) : null;

  return (
    <>
      <div className="flex flex-col gap-3">
        <span className="text-caption text-app-text-secondary tracking-wide uppercase">
          Mon parcours doctoral
        </span>
        <h1 className="font-serif text-h1 text-app-text">Tableau de bord</h1>
        <p className="text-body text-app-text-secondary">
          Votre espace institutionnel et le suivi en temps réel de votre dossier de soutenance.
        </p>
      </div>

      <div className="flex items-start gap-6 max-lg:flex-col">
        {/* Left column */}
        <div className="flex flex-col gap-6 flex-1 w-full">
          <Card>
            <h2 className="text-title text-app-text">Votre espace</h2>
            <div className="flex items-center gap-4 w-full">
              <div className="flex w-10 h-10 items-center justify-center bg-app-nested rounded-field shrink-0">
                <UserCheck size={20} className="text-app-text" />
              </div>
              <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                <span className="text-label text-app-text">
                  {data.user.prenom} {data.user.nom}
                </span>
                <span className="text-caption text-app-text-secondary">
                  Doctorant · {data.user.etablissement}
                  {data.user.laboratoire ? ` · ${data.user.laboratoire}` : ''}
                </span>
              </div>
            </div>
            <hr className="w-full border-0 h-px bg-app-border" />
            <p className="text-body text-app-text">
              Les informations et actions affichées sont adaptées à l&apos;avancement réel de votre thèse.
            </p>
            <Link to="/doctorant/these">
              <Button variant="ghost" className="p-0 hover:bg-transparent">
                Consulter les détails de ma thèse →
              </Button>
            </Link>
          </Card>

          <Card>
            <div className="flex items-center justify-between w-full gap-3 flex-wrap">
              <h2 className="text-title text-app-text">Mon dossier de thèse</h2>
              {statusInfo && (
                <StatusBadge status={statusInfo.status} label={statusInfo.label} />
              )}
            </div>

            {data.these ? (
              <>
                <div className="flex flex-col gap-3 w-full">
                  <div className="flex flex-col gap-1">
                    <span className="text-label text-app-text">{data.these.titre}</span>
                    <span className="text-caption text-app-text-secondary">
                      {data.these.numero_dossier} · Spécialité {data.these.specialite} · {data.these.annee_inscription}e année · Laboratoire {data.these.laboratoire}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap text-caption text-app-text-secondary mt-1">
                    <span>
                      Directeur :{' '}
                      {data.directeur
                        ? `${data.directeur.grade ? `${data.directeur.grade} ` : ''}${data.directeur.nom_complet}`
                        : 'Non assigné'}
                    </span>
                    <span>·</span>
                    <span>
                      Manuscrit :{' '}
                      {data.dernierManuscrit
                        ? `${data.dernierManuscrit.version} (${data.dernierManuscrit.statut})`
                        : 'Aucun dépôt'}
                    </span>
                  </div>
                </div>

                <hr className="w-full border-0 h-px bg-app-border" />

                <div className="w-full flex items-center justify-between gap-2 overflow-x-auto py-2">
                  {data.timeline.map((item) => (
                    <div
                      key={item.code}
                      className={`flex items-center gap-2 px-3 py-1.5 rounded-pill text-caption whitespace-nowrap ${
                        item.state === 'done'
                          ? 'bg-status-soutenu-bg text-status-soutenu-text font-medium'
                          : item.state === 'current'
                            ? 'bg-status-valide-bg text-status-valide-text font-medium'
                            : 'bg-app-nested text-app-text-secondary'
                      }`}
                    >
                      <span>{item.step}</span>
                      <span>{item.label}</span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-3 flex-wrap mt-2">
                  <Link to="/doctorant/manuscrit">
                    <Button variant="outline">
                      {data.depot.mode === 'corrections'
                        ? 'Déposer ma version corrigée'
                        : 'Gérer mes manuscrits et documents'}
                    </Button>
                  </Link>
                  <Link to="/doctorant/jury">
                    <Button variant="ghost">Voir mon jury →</Button>
                  </Link>
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-3 text-body-sm text-app-text-secondary py-2">
                <div className="flex items-center gap-2">
                  <FileText size={18} />
                  <span>Aucun dossier de thèse n&apos;est encore rattaché à votre compte.</span>
                </div>
                <p className="text-caption">
                  Contactez votre directeur de thèse ou la scolarité pour enregistrer votre sujet.
                </p>
              </div>
            )}
          </Card>
        </div>

        {/* Right column: Notifications */}
        <Card className="w-[380px] shrink-0 max-lg:w-full">
          <div className="flex items-center justify-between w-full">
            <h2 className="text-title text-app-text">Notifications</h2>
            <span className="bg-app-nested px-2.5 py-1 rounded-pill text-badge text-app-text-secondary">
              {data.unreadCount} non lue{data.unreadCount > 1 ? 's' : ''}
            </span>
          </div>

          {data.unreadCount > 0 && (
            <button
              type="button"
              disabled={busyNotif === 'all'}
              onClick={handleMarkAllRead}
              className="text-caption text-app-link self-start hover:underline disabled:opacity-50"
            >
              {busyNotif === 'all' ? 'Mise à jour…' : 'Tout marquer comme lu'}
            </button>
          )}

          {data.notifications.length === 0 ? (
            <p className="text-caption text-app-text-secondary py-4 w-full text-center">
              Aucune notification pour le moment.
            </p>
          ) : (
            <div className="flex flex-col gap-3 w-full">
              {data.notifications.map((n) => (
                <article
                  key={n.id}
                  className={`p-3 rounded-field flex gap-3 ${!n.lu ? 'bg-app-nested' : 'border border-app-border/60'}`}
                >
                  <div className="flex w-9 h-9 shrink-0 items-center justify-center bg-app-surface rounded-field">
                    {getNotifIcon(n.type)}
                  </div>
                  <div className="flex flex-col gap-1 min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-label text-app-text">{n.titre}</h3>
                      {!n.lu && (
                        <button
                          type="button"
                          disabled={busyNotif === n.id}
                          onClick={() => handleMarkRead(n.id)}
                          aria-label="Marquer comme lue"
                          title="Marquer comme lue"
                          className="text-app-text-secondary hover:text-app-action shrink-0 p-0.5"
                        >
                          <Check size={14} />
                        </button>
                      )}
                    </div>
                    <p className="text-caption text-app-text-secondary">{n.message}</p>
                    <span className="text-tiny text-app-text-secondary">
                      {formatRelativeDate(n.created_at)}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}

          <Link to="/doctorant/jury" className="w-full mt-2">
            <Button variant="outline" className="w-full">
              Voir l&apos;état de mon jury
            </Button>
          </Link>
        </Card>
      </div>
    </>
  );
}
