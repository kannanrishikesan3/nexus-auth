import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Clock, LogOut } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/empty-state';
import { PageSpinner } from '@/components/spinner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { sessionsApi } from '@/api/sessions';
import { ApiError } from '@/lib/api-client';

export function SessionsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['me', 'sessions'], queryFn: () => sessionsApi.list() });
  const [target, setTarget] = useState<number | null>(null);

  const revoke = useMutation({
    mutationFn: (id: number) => sessionsApi.revoke(id),
    onSuccess: () => {
      toast.success('Session revoked.');
      queryClient.invalidateQueries({ queryKey: ['me', 'sessions'] });
      setTarget(null);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not revoke session.'),
  });

  return (
    <div>
      <PageHeader title="Sessions" description="Everywhere you're currently signed in." />
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <PageSpinner />
          ) : !data?.data.length ? (
            <div className="p-6">
              <EmptyState icon={Clock} title="No active sessions" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Device</TableHead>
                  <TableHead>IP address</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Last active</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.map((session) => (
                  <TableRow key={session.id}>
                    <TableCell className="flex items-center gap-2">
                      {session.device?.label ?? 'Unknown device'}
                      {session.isCurrent && <Badge variant="success">This device</Badge>}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{session.ipAddress}</TableCell>
                    <TableCell>{session.location ?? '—'}</TableCell>
                    <TableCell>{new Date(session.lastActiveAt).toLocaleString()}</TableCell>
                    <TableCell>
                      {!session.isCurrent && (
                        <Button variant="ghost" size="icon" onClick={() => setTarget(session.id)}>
                          <LogOut className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={target !== null}
        onOpenChange={(open) => !open && setTarget(null)}
        title="Revoke this session?"
        description="That device will be signed out immediately."
        confirmLabel="Revoke session"
        destructive
        loading={revoke.isPending}
        onConfirm={() => target !== null && revoke.mutate(target)}
      />
    </div>
  );
}
