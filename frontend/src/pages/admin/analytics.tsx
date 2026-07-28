import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { PageSpinner } from '@/components/spinner';
import { EmptyState } from '@/components/empty-state';
import { Users, UserCheck, ShieldCheck, TrendingUp, LogIn, Plug } from 'lucide-react';
import { analyticsApi } from '@/api/analytics';

export function AnalyticsPage() {
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'analytics'], queryFn: () => analyticsApi.summary() });
  const { data: reports } = useQuery({ queryKey: ['admin', 'reports'], queryFn: () => analyticsApi.reports() });
  const { data: integrations } = useQuery({ queryKey: ['admin', 'analytics', 'integrations'], queryFn: () => analyticsApi.integrations() });

  if (isLoading || !data) return <PageSpinner />;

  const max = Math.max(...(reports?.data.map((r) => r.count) ?? [1]), 1);

  return (
    <div>
      <PageHeader title="Analytics" description="Adoption and login trends over the last 30 days." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Total users" value={data.totalUsers} icon={Users} />
        <StatCard label="Active users" value={data.activeUsers} icon={UserCheck} />
        <StatCard label="MFA adoption" value={`${Math.round(data.mfaAdoptionRate * 100)}%`} icon={ShieldCheck} />
        <StatCard label="Signups (30d)" value={data.signupsLast30Days} icon={TrendingUp} />
        <StatCard label="Logins (30d)" value={data.loginsLast30Days} icon={LogIn} />
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Daily logins</CardTitle>
        </CardHeader>
        <CardContent>
          {!reports?.data.length ? (
            <p className="text-sm text-muted-foreground">No login activity recorded yet.</p>
          ) : (
            <div className="flex h-48 items-end gap-1 overflow-x-auto pb-2">
              {reports.data.map((row) => (
                <div key={row.day} className="group relative flex h-full w-6 shrink-0 flex-col items-center justify-end gap-1">
                  <div className="w-full rounded-t bg-primary transition-opacity group-hover:opacity-80" style={{ height: `${Math.max(4, (row.count / max) * 100)}%` }} />
                  <span className="absolute -top-6 hidden text-xs tabular-nums group-hover:block">{row.count}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Logins by integration</CardTitle>
          <CardDescription>Who's calling your login API — tagged when a caller sends its API key on /auth/login.</CardDescription>
        </CardHeader>
        <CardContent>
          {!integrations?.data.length ? (
            <EmptyState icon={Plug} title="No login activity to attribute yet" />
          ) : (
            <ul className="divide-y divide-border">
              {integrations.data.map((row) => {
                const max = Math.max(...integrations.data.map((r) => r.count), 1);
                return (
                  <li key={row.label} className="flex items-center gap-4 py-3">
                    <span className="w-48 shrink-0 truncate text-sm font-medium">{row.label}</span>
                    <div className="h-2 flex-1 rounded-full bg-muted">
                      <div className="h-2 rounded-full bg-primary" style={{ width: `${(row.count / max) * 100}%` }} />
                    </div>
                    <span className="w-10 shrink-0 text-right text-sm tabular-nums text-muted-foreground">{row.count}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
