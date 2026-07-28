import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Building2,
  Shield,
  KeySquare,
  Plug,
  Cable,
  Fingerprint,
  Lock,
  Timer,
  ShieldAlert,
  ScrollText,
  BarChart3,
  Mail,
  MessageSquare,
  FileText,
  KeyRound,
  AppWindow,
  Webhook,
  CreditCard,
  ReceiptText,
  Settings,
  UserCircle,
  ShieldCheck as Logo,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { SidebarNav, type SidebarNavItem } from '@/components/sidebar-nav';
import { DarkModeToggle } from '@/components/dark-mode-toggle';
import { UserMenu } from '@/components/user-menu';
import { useAuth } from '@/hooks/use-auth';

interface AdminNavItem extends SidebarNavItem {
  permission?: string;
}

const NAV_ITEMS: (AdminNavItem & { icon: LucideIcon })[] = [
  { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard, end: true },
  { label: 'Users', to: '/admin/users', icon: Users, permission: 'users:read' },
  { label: 'Organizations', to: '/admin/organizations', icon: Building2, permission: 'organizations:read' },
  { label: 'Roles', to: '/admin/roles', icon: Shield, permission: 'roles:read' },
  { label: 'Permissions', to: '/admin/permissions', icon: KeySquare, permission: 'permissions:read' },
  { label: 'OAuth Providers', to: '/admin/oauth-providers', icon: Plug, permission: 'identity_providers:manage' },
  { label: 'Identity Providers', to: '/admin/identity-providers', icon: Fingerprint, permission: 'identity_providers:manage' },
  { label: 'Auth Settings', to: '/admin/auth-settings', icon: Settings, permission: 'settings:manage' },
  { label: 'Password Policies', to: '/admin/password-policies', icon: Lock, permission: 'settings:manage' },
  { label: 'Session Policies', to: '/admin/session-policies', icon: Timer, permission: 'settings:manage' },
  { label: 'Security Logs', to: '/admin/security-logs', icon: ShieldAlert, permission: 'security_logs:read' },
  { label: 'Audit Logs', to: '/admin/audit-logs', icon: ScrollText, permission: 'audit_logs:read' },
  { label: 'Analytics', to: '/admin/analytics', icon: BarChart3, permission: 'reports:read' },
  { label: 'Emails', to: '/admin/emails', icon: Mail, permission: 'templates:manage' },
  { label: 'SMS', to: '/admin/sms', icon: MessageSquare, permission: 'templates:manage' },
  { label: 'Templates', to: '/admin/templates', icon: FileText, permission: 'templates:manage' },
  { label: 'Applications', to: '/admin/applications', icon: AppWindow, permission: 'api_keys:manage' },
  { label: 'Connect Your Product', to: '/admin/integration', icon: Cable, permission: 'api_keys:manage' },
  { label: 'API Keys', to: '/admin/api-keys', icon: KeyRound, permission: 'api_keys:manage' },
  { label: 'Webhooks', to: '/admin/webhooks', icon: Webhook, permission: 'webhooks:manage' },
  { label: 'Billing', to: '/admin/billing', icon: CreditCard, permission: 'billing:read' },
  { label: 'Subscriptions', to: '/admin/subscriptions', icon: CreditCard, permission: 'billing:manage' },
  { label: 'Reports', to: '/admin/reports', icon: ReceiptText, permission: 'reports:read' },
  { label: 'Settings', to: '/admin/settings', icon: Settings, permission: 'settings:manage' },
];

export function AdminLayout() {
  const { hasPermission } = useAuth();
  const visibleItems = NAV_ITEMS.filter((item) => !item.permission || hasPermission(item.permission));

  return (
    <div className="grid min-h-dvh grid-cols-[260px_1fr]">
      <aside className="flex flex-col gap-4 overflow-y-auto border-r border-border py-4">
        <Link to="/admin/dashboard" className="flex items-center gap-2 px-4 font-semibold">
          <Logo className="h-5 w-5 text-primary" />
          Nexus Identity <span className="text-xs font-normal text-muted-foreground">Admin</span>
        </Link>
        <SidebarNav items={visibleItems} />

        {/* Reciprocal of the "Admin Console" link in dashboard-layout — the two shells are
            separate route trees, so each needs an explicit way back to the other. */}
        <div className="mt-auto border-t border-border px-2 pt-3">
          <NavLink
            to="/dashboard"
            className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
          >
            <UserCircle className="h-4 w-4 shrink-0" />
            My Account
          </NavLink>
        </div>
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
