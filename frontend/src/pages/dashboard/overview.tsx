import { useQuery } from '@tanstack/react-query';
import { ShieldCheck, Clock, KeyRound, Activity } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { StatCard } from '@/components/stat-card';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/empty-state';
import { PageSpinner } from '@/components/spinner';
import { useAuth } from '@/hooks/use-auth';
import { sessionsApi } from '@/api/sessions';
import { activityLogsApi } from '@/api/logs';

export function DashboardOverviewPage() {
  const { user } = useAuth();
  const { data: sessions } = useQuery({ queryKey: ['me', 'sessions'], queryFn: () => sessionsApi.list() });
  const { data: activity, isLoading } = useQuery({ queryKey: ['me', 'activity', 1], queryFn: () => activityLogsApi.list({ page: 1, pageSize: 8 }) });

  if (!user) return <PageSpinner />;

  const securityScore = (user.mfaEnabled ? 60 : 20) + (user.emailVerified ? 40 : 0);

  return (
    <div>
      <PageHeader title={`Welcome back, ${user.name.split(' ')[0]}`} description="Here's what's happening with your account." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Security score" value={`${securityScore}%`} icon={ShieldCheck} hint={user.mfaEnabled ? 'MFA enabled' : 'Enable MFA to improve'} />
        <StatCard label="Active sessions" value={sessions?.data.length ?? '—'} icon={Clock} />
        <StatCard label="Last login" value={user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleDateString() : 'Never'} icon={Activity} />
        <StatCard label="MFA status" value={user.mfaEnabled ? 'On' : 'Off'} icon={KeyRound} />
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Recent activity</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <PageSpinner />
          ) : !activity?.data.length ? (
            <EmptyState icon={Activity} title="No recent activity" description="Security-relevant events on your account will show up here." />
          ) : (
            <ul className="divide-y divide-border">
              {activity.data.map((event) => (
                <li key={event.id} className="flex items-center justify-between py-3 text-sm">
                  <span className="font-medium">{event.event.replaceAll('.', ' → ')}</span>
                  <span className="text-muted-foreground">{new Date(event.createdAt).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
