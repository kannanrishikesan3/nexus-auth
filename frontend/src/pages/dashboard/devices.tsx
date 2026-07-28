import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Laptop, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/empty-state';
import { PageSpinner } from '@/components/spinner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { devicesApi } from '@/api/devices';
import { ApiError } from '@/lib/api-client';

export function DevicesPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['me', 'devices'], queryFn: () => devicesApi.list() });
  const [target, setTarget] = useState<number | null>(null);

  const revoke = useMutation({
    mutationFn: (id: number) => devicesApi.revoke(id),
    onSuccess: () => {
      toast.success('Device removed.');
      queryClient.invalidateQueries({ queryKey: ['me', 'devices'] });
      setTarget(null);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not remove device.'),
  });

  return (
    <div>
      <PageHeader title="Devices" description="Devices that have signed in to your account." />
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <PageSpinner />
          ) : !data?.data.length ? (
            <div className="p-6">
              <EmptyState icon={Laptop} title="No devices yet" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Device</TableHead>
                  <TableHead>Trusted</TableHead>
                  <TableHead>First seen</TableHead>
                  <TableHead>Last seen</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.map((device) => (
                  <TableRow key={device.id}>
                    <TableCell>{device.label ?? 'Unknown device'}</TableCell>
                    <TableCell><Badge variant={device.isTrusted ? 'success' : 'secondary'}>{device.isTrusted ? 'Trusted' : 'Unverified'}</Badge></TableCell>
                    <TableCell>{new Date(device.firstSeenAt).toLocaleDateString()}</TableCell>
                    <TableCell>{new Date(device.lastSeenAt).toLocaleString()}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" onClick={() => setTarget(device.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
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
        title="Remove this device?"
        description="Any active sessions on this device will be signed out immediately."
        confirmLabel="Remove device"
        destructive
        loading={revoke.isPending}
        onConfirm={() => target !== null && revoke.mutate(target)}
      />
    </div>
  );
}
