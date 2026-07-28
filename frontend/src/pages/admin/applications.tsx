import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AppWindow, Plus, Trash2, Copy, RefreshCw, Users } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/field';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { EmptyState } from '@/components/empty-state';
import { PageSpinner, Spinner } from '@/components/spinner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { applicationsApi } from '@/api/applications';
import type { ApplicationRow } from '@/api/types';
import { ApiError } from '@/lib/api-client';

interface FormValues {
  name: string;
  allowedOrigins: string;
}

export function ApplicationsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'applications'], queryFn: () => applicationsApi.list() });
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ApplicationRow | null>(null);
  const [newSecret, setNewSecret] = useState<{ name: string; clientId?: string; clientSecret: string } | null>(null);
  const [usersOf, setUsersOf] = useState<ApplicationRow | null>(null);
  const { register, handleSubmit, reset } = useForm<FormValues>();

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['admin', 'applications'] });
  }

  const create = useMutation({
    mutationFn: (values: FormValues) =>
      applicationsApi.create({ name: values.name, allowedOrigins: values.allowedOrigins || undefined }),
    onSuccess: (created) => {
      setNewSecret({ name: created.name, clientId: created.clientId, clientSecret: created.clientSecret });
      invalidate();
      reset();
      setCreateOpen(false);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not create application.'),
  });

  const toggle = useMutation({
    mutationFn: (vars: { id: number; enabled: boolean }) => applicationsApi.update(vars.id, { enabled: vars.enabled }),
    onSuccess: invalidate,
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not update application.'),
  });

  const rotate = useMutation({
    mutationFn: (app: ApplicationRow) => applicationsApi.rotateSecret(app.id).then((r) => ({ ...r, name: app.name })),
    onSuccess: (result) => {
      setNewSecret({ name: result.name, clientSecret: result.clientSecret });
      toast.success('Secret rotated — update the application with the new value.');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not rotate secret.'),
  });

  const remove = useMutation({
    mutationFn: (id: number) => applicationsApi.remove(id),
    onSuccess: () => {
      toast.success('Application deleted.');
      invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not delete application.'),
  });

  const { data: endUsers, isLoading: loadingUsers } = useQuery({
    queryKey: ['admin', 'applications', usersOf?.id, 'users'],
    queryFn: () => applicationsApi.endUsers(usersOf!.id),
    enabled: !!usersOf,
  });

  return (
    <div>
      <PageHeader
        title="Applications"
        description="Your products that use Nexus for sign-in. Each one gets credentials its backend uses to authenticate its own users."
        actions={<Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Add application</Button>}
      />

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <PageSpinner />
          ) : !data?.data.length ? (
            <div className="p-6">
              <EmptyState icon={AppWindow} title="No applications yet" description="Add one for each product that should let people sign in with Nexus." />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Client ID</TableHead>
                  <TableHead>Users</TableHead>
                  <TableHead>Enabled</TableHead>
                  <TableHead className="w-32" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.map((app) => (
                  <TableRow key={app.id}>
                    <TableCell className="font-medium">{app.name}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{app.clientId}</TableCell>
                    <TableCell>
                      <button className="inline-flex items-center gap-1.5 hover:underline" onClick={() => setUsersOf(app)}>
                        <Users className="h-3.5 w-3.5" />
                        <span className="tabular-nums">{app.endUserCount ?? 0}</span>
                      </button>
                    </TableCell>
                    <TableCell>
                      <Switch checked={app.enabled} onCheckedChange={(enabled) => toggle.mutate({ id: app.id, enabled })} />
                    </TableCell>
                    <TableCell className="flex gap-1">
                      <Button variant="ghost" size="icon" title="Rotate secret" onClick={() => rotate.mutate(app)} disabled={rotate.isPending}>
                        <RefreshCw className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(app)}>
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

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add application</DialogTitle>
            <DialogDescription>You'll get a client secret to put in that product's backend configuration.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit((v) => create.mutate(v))} className="flex flex-col gap-4">
            <Field label="Name" htmlFor="app-name">
              <Input id="app-name" placeholder="TrustCenter" {...register('name', { required: true })} />
            </Field>
            <Field label="Allowed origins" htmlFor="app-origins" hint="Comma-separated, e.g. https://app.example.com">
              <Input id="app-origins" {...register('allowedOrigins')} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={create.isPending}>Create</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!newSecret} onOpenChange={(open) => !open && setNewSecret(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Credentials for {newSecret?.name}</DialogTitle>
            <DialogDescription>The secret is shown only once. Store it in that product's backend config.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            {newSecret?.clientId && (
              <div>
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Client ID</p>
                <div className="rounded-md border border-border bg-muted p-3 font-mono text-sm">{newSecret.clientId}</div>
              </div>
            )}
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">Client secret</p>
              <div className="flex items-center gap-2 rounded-md border border-border bg-muted p-3 font-mono text-sm">
                <span className="flex-1 truncate">{newSecret?.clientSecret}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    if (newSecret) navigator.clipboard.writeText(newSecret.clientSecret);
                    toast.success('Copied.');
                  }}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => setNewSecret(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!usersOf} onOpenChange={(open) => !open && setUsersOf(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{usersOf?.name} users</DialogTitle>
            <DialogDescription>People who sign in to this product through Nexus.</DialogDescription>
          </DialogHeader>
          {loadingUsers ? (
            <Spinner />
          ) : !endUsers?.data.length ? (
            <EmptyState icon={Users} title="No users yet" />
          ) : (
            <ul className="max-h-80 divide-y divide-border overflow-y-auto">
              {endUsers.data.map((user) => (
                <li key={user.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span>
                    <span className="font-medium">{user.name}</span>
                    <span className="ml-2 text-muted-foreground">{user.email}</span>
                  </span>
                  <Badge variant={user.status === 'active' ? 'success' : 'secondary'}>{user.status.replaceAll('_', ' ')}</Badge>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.name}?`}
        description="Its credentials stop working immediately and that product can no longer authenticate anyone. Its users keep their accounts."
        confirmLabel="Delete application"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
      />
    </div>
  );
}
