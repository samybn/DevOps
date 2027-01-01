import { Outlet } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import { Header } from '../components/layout/Header';
import { useAuth } from '@/context/AuthContext';
import { ROLE_LABELS, type UserRole } from '@/lib/api';

interface AppLayoutProps {
  role?: UserRole;
}

export function AppLayout({ role }: AppLayoutProps) {
  const { user } = useAuth();
  const activeRole: UserRole = role || user?.role || 'doctorant';

  return (
    <div className="flex min-h-screen w-full bg-app-bg">
      <Sidebar role={activeRole} />
      <div className="flex flex-col flex-1 min-w-0">
        <Header breadcrumb={ROLE_LABELS[activeRole]} />
        <div className="flex flex-col flex-1 p-8 gap-6">
          <Outlet />
        </div>
        <footer className="flex items-center justify-between px-8 py-4">
          <span className="text-caption text-app-text-secondary">Université Abderrahmane Mira</span>
          <span className="text-caption text-app-text-secondary">Confidentialité · Assistance</span>
        </footer>
      </div>
    </div>
  );
}
