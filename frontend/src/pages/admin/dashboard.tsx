import { useQuery } from '@tanstack/react-query';
import { Users, UserCheck, ShieldCheck, TrendingUp, LogIn } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageSpinner } from '@/components/spinner';
import { analyticsApi } from '@/api/analytics';

export function AdminDashboardPage() {
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'analytics'], queryFn: () => analyticsApi.summary() });
  const { data: reports } = useQuery({ queryKey: ['admin', 'reports'], queryFn: () => analyticsApi.reports() });

  if (isLoading || !data) return <PageSpinner />;

  return (
    <div>
      <PageHeader title="Dashboard" description="Adoption and security posture across your organization." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total users" value={data.totalUsers} icon={Users} />
        <StatCard label="Active users" value={data.activeUsers} icon={UserCheck} />
        <StatCard label="MFA adoption" value={`${Math.round(data.mfaAdoptionRate * 100)}%`} icon={ShieldCheck} />
        <StatCard label="Signups (30d)" value={data.signupsLast30Days} icon={TrendingUp} />
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><LogIn className="h-4 w-4" /> Logins by day (last 30 days)</CardTitle>
        </CardHeader>
        <CardContent>
          {!reports?.data.length ? (
            <p className="text-sm text-muted-foreground">No login activity recorded yet.</p>
          ) : (
            <div className="flex items-end gap-1 overflow-x-auto pb-2">
              {reports.data.map((row) => {
                const max = Math.max(...reports.data.map((r) => r.count), 1);
                return (
                  <div key={row.day} className="flex w-6 shrink-0 flex-col items-center gap-1" title={`${row.day}: ${row.count}`}>
                    <div className="w-full rounded-t bg-primary" style={{ height: `${Math.max(4, (row.count / max) * 100)}px` }} />
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
