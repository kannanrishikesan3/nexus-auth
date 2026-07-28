import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/empty-state';
import { PageSpinner } from '@/components/spinner';
import { notificationsApi } from '@/api/notifications';

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['me', 'notifications'], queryFn: () => notificationsApi.list() });

  const markRead = useMutation({
    mutationFn: (id: number) => notificationsApi.markRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me', 'notifications'] }),
  });

  return (
    <div>
      <PageHeader title="Notifications" description="Emails, SMS, and in-app alerts sent to your account." />
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <PageSpinner />
          ) : !data?.data.length ? (
            <div className="p-6">
              <EmptyState icon={Bell} title="No notifications yet" />
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {data.data.map((n) => (
                <li key={n.id} className="flex items-center justify-between gap-4 p-4">
                  <div>
                    <p className="text-sm font-medium capitalize">{n.type.replaceAll('_', ' ')}</p>
                    <p className="text-xs text-muted-foreground">{n.channel} · {new Date(n.createdAt).toLocaleString()}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={n.status === 'failed' ? 'destructive' : n.status === 'read' ? 'secondary' : 'success'}>{n.status}</Badge>
                    {n.status !== 'read' && (
                      <Button variant="ghost" size="icon" onClick={() => markRead.mutate(n.id)}>
                        <Check className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
