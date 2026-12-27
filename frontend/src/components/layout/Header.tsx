import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Check, LogOut, Search, Settings } from 'lucide-react';
import { Avatar } from '../ui/Avatar';
import { useAuth } from '@/context/AuthContext';
import {
  apiFetch,
  getUserInitials,
  ROLE_LABELS,
  type NotificationItem,
} from '@/lib/api';

interface HeaderProps {
  breadcrumb: string;
}

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin < 1) return "À l'instant";
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `Il y a ${diffH} h`;
  const diffD = Math.floor(diffH / 24);
  return `Il y a ${diffD} j`;
}

export function Header({ breadcrumb }: HeaderProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [openNotifs, setOpenNotifs] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = async () => {
    if (!user) return;
    setLoadingNotifs(true);
    try {
      const data = await apiFetch<{
        notifications: NotificationItem[];
        unreadCount: number;
      }>('/api/notifications?limit=8');
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // Silencieux dans l'en-tête pour ne pas bloquer la navigation
    } finally {
      setLoadingNotifs(false);
    }
  };

  useEffect(() => {
    loadNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setOpenNotifs(false);
      }
    };
    if (openNotifs) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openNotifs]);

  const handleToggleNotifs = () => {
    const nextState = !openNotifs;
    setOpenNotifs(nextState);
    if (nextState) {
      loadNotifications();
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, lu: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // Ignore transient error
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => ({ ...n, lu: true })));
      setUnreadCount(0);
    } catch {
      // Ignore transient error
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/connexion', { replace: true });
  };

  const displayName = user ? `${user.prenom} ${user.nom}` : 'Compte';
  const initials = getUserInitials(user);

  return (
    <header className="flex min-h-20 items-center gap-4 px-8 py-4 bg-app-surface border-b border-app-border">
      <div className="flex-1 text-caption text-app-text-secondary">{breadcrumb}</div>

      {/* Search */}
      <label className="flex w-[220px] h-10 items-center gap-2 px-3 bg-app-nested rounded-field max-md:hidden">
        <Search size={16} className="text-app-text-secondary shrink-0" />
        <input
          type="search"
          placeholder="Rechercher…"
          aria-label="Rechercher"
          className="flex-1 min-w-0 bg-transparent outline-none text-caption text-app-text placeholder:text-app-text-secondary"
        />
        <span className="text-caption text-app-text-secondary whitespace-nowrap">⌘ K</span>
      </label>

      {/* Notification bell */}
      <div className="relative" ref={dropdownRef}>
        <button
          type="button"
          onClick={handleToggleNotifs}
          aria-label="Notifications"
          aria-expanded={openNotifs}
          className="relative flex w-10 h-10 items-center justify-center rounded-field hover:bg-app-nested transition-colors"
        >
          <Bell size={20} className="text-app-text" />
          {unreadCount > 0 && (
            <span className="absolute top-0.5 right-0.5 flex min-w-4 h-4 px-1 items-center justify-center bg-app-text rounded-full">
              <span className="text-[10px] font-medium text-white">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            </span>
          )}
        </button>

        {openNotifs && (
          <div className="absolute right-0 mt-2 w-80 bg-app-surface border border-app-border rounded-card shadow-lg z-50 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-app-border">
              <span className="text-label text-app-text">
                Notifications ({unreadCount} non lue{unreadCount > 1 ? 's' : ''})
              </span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="text-tiny text-app-link hover:underline"
                >
                  Tout marquer lu
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-app-border">
              {loadingNotifs ? (
                <div className="p-4 text-center text-caption text-app-text-secondary">
                  Chargement…
                </div>
              ) : notifications.length === 0 ? (
                <div className="p-4 text-center text-caption text-app-text-secondary">
                  Aucune notification pour le moment.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`flex items-start gap-2 px-4 py-3 ${n.lu ? 'bg-app-surface' : 'bg-app-nested/60'}`}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-caption font-medium text-app-text truncate">
                        {n.titre}
                      </p>
                      <p className="text-tiny text-app-text-secondary line-clamp-2 mt-0.5">
                        {n.message}
                      </p>
                      <span className="text-[11px] text-app-text-secondary mt-1 block">
                        {formatRelativeDate(n.created_at)}
                      </span>
                    </div>
                    {!n.lu && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(n.id)}
                        aria-label="Marquer comme lue"
                        className="p-1 text-app-text-secondary hover:text-app-action shrink-0"
                      >
                        <Check size={14} />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Settings / Profil */}
      <Link
        to="/profil"
        aria-label="Paramètres et profil"
        className="flex w-10 h-10 items-center justify-center rounded-field hover:bg-app-nested transition-colors"
      >
        <Settings size={20} className="text-app-text" />
      </Link>

      {/* User profile link */}
      <Link
        to="/profil"
        className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-field hover:bg-app-nested transition-colors"
        title={user ? `${displayName} (${ROLE_LABELS[user.role]})` : 'Profil'}
      >
        <Avatar initials={initials} />
        {user && (
          <span className="flex flex-col max-sm:hidden leading-tight">
            <span className="text-caption font-medium text-app-text whitespace-nowrap">
              {displayName}
            </span>
            <span className="text-tiny text-app-text-secondary whitespace-nowrap">
              {ROLE_LABELS[user.role]}
            </span>
          </span>
        )}
      </Link>

      {/* Logout */}
      <button
        type="button"
        onClick={handleLogout}
        aria-label="Se déconnecter"
        title="Se déconnecter"
        className="flex w-10 h-10 items-center justify-center rounded-field text-app-text-secondary hover:text-decision-ajourne-text hover:bg-app-nested transition-colors"
      >
        <LogOut size={18} />
      </button>
    </header>
  );
}
