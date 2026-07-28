import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  UserCircle,
  ShieldCheck,
  Laptop,
  Clock,
  KeyRound,
  ScrollText,
  Bell,
  CreditCard,
  LifeBuoy,
  Settings2,
  ShieldCheck as Logo,
} from 'lucide-react';
import { SidebarNav, type SidebarNavItem } from '@/components/sidebar-nav';
import { DarkModeToggle } from '@/components/dark-mode-toggle';
import { UserMenu } from '@/components/user-menu';
import { useAuth } from '@/hooks/use-auth';

const NAV_ITEMS: SidebarNavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, end: true },
  { label: 'Profile', to: '/dashboard/profile', icon: UserCircle },
  { label: 'Security', to: '/dashboard/security', icon: ShieldCheck },
  { label: 'Devices', to: '/dashboard/devices', icon: Laptop },
  { label: 'Sessions', to: '/dashboard/sessions', icon: Clock },
  { label: 'API Keys', to: '/dashboard/api-keys', icon: KeyRound },
  { label: 'Audit Logs', to: '/dashboard/audit-logs', icon: ScrollText },
  { label: 'Notifications', to: '/dashboard/notifications', icon: Bell },
  { label: 'Billing', to: '/dashboard/billing', icon: CreditCard },
  { label: 'Support', to: '/dashboard/support', icon: LifeBuoy },
];

export function DashboardLayout() {
  const { isAdminArea } = useAuth();

  return (
    <div className="grid min-h-dvh grid-cols-[240px_1fr]">
      <aside className="flex flex-col gap-4 overflow-y-auto border-r border-border py-4">
        <Link to="/dashboard" className="flex items-center gap-2 px-4 font-semibold">
          <Logo className="h-5 w-5 text-primary" />
          Nexus Identity
        </Link>
        <SidebarNav items={NAV_ITEMS} />

        {/* The admin console is a separate shell; without this there's no way to reach it but
            typing the URL. Only rendered for people who can actually get in. */}
        {isAdminArea() && (
          <div className="mt-auto border-t border-border px-2 pt-3">
            <NavLink
              to="/admin/dashboard"
              className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
            >
              <Settings2 className="h-4 w-4 shrink-0" />
              Admin Console
            </NavLink>
          </div>
        )}
      </aside>

      <div className="flex flex-col">
        <header className="flex h-14 items-center justify-end gap-2 border-b border-border px-6">
          <DarkModeToggle />
          <UserMenu />
        </header>
        <main className="flex-1 p-6 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
