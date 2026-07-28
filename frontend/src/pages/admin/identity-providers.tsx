import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Fingerprint, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/field';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState } from '@/components/empty-state';
import { PageSpinner } from '@/components/spinner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { identityProvidersApi } from '@/api/identity-providers';
import type { IdentityProviderRow } from '@/api/types';
import { ApiError } from '@/lib/api-client';

const PROVIDERS = ['google', 'github', 'microsoft', 'apple', 'linkedin', 'facebook'] as const;

interface FormValues {
  provider: string;
  clientId: string;
  clientSecret: string;
  scopes: string;
}

export function IdentityProvidersPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'identity-providers'], queryFn: () => identityProvidersApi.list() });
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<IdentityProviderRow | null>(null);
  const { register, handleSubmit, reset, watch, setValue } = useForm<FormValues>({ defaultValues: { provider: 'google' } });

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['admin', 'identity-providers'] });
  }

  const upsert = useMutation({
    mutationFn: (values: FormValues) => identityProvidersApi.upsert(values),
    onSuccess: () => {
      toast.success('Identity provider connection saved.');
      invalidate();
      reset();
      setCreateOpen(false);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not save connection.'),
  });

  const toggle = useMutation({
    mutationFn: (vars: { id: number; enabled: boolean }) => identityProvidersApi.setEnabled(vars.id, vars.enabled),
    onSuccess: invalidate,
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not update connection.'),
  });

  const remove = useMutation({
    mutationFn: (id: number) => identityProvidersApi.remove(id),
    onSuccess: () => {
      toast.success('Connection removed.');
      invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not remove connection.'),
  });

  return (
    <div>
      <PageHeader
        title="Identity Providers"
        description="Configure OAuth client credentials for social and enterprise login."
        actions={<Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Add connection</Button>}
      />

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <PageSpinner />
          ) : !data?.data.length ? (
            <div className="p-6">
              <EmptyState icon={Fingerprint} title="No identity providers configured" description="Add Google, GitHub, Microsoft, Apple, LinkedIn, or Facebook." />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Provider</TableHead>
                  <TableHead>Client ID</TableHead>
                  <TableHead>Scopes</TableHead>
                  <TableHead>Enabled</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.map((idp) => (
                  <TableRow key={idp.id}>
                    <TableCell className="font-medium capitalize">{idp.provider}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{idp.clientId}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{idp.scopes ?? '—'}</TableCell>
                    <TableCell>
                      <Switch checked={idp.enabled} onCheckedChange={(checked) => toggle.mutate({ id: idp.id, enabled: checked })} />
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(idp)}>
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
            <DialogTitle>Add identity provider</DialogTitle>
            <DialogDescription>Client secrets are encrypted at rest and never displayed again.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit((v) => upsert.mutate(v))} className="flex flex-col gap-4">
            <Field label="Provider" htmlFor="idp-provider">
              <Select value={watch('provider')} onValueChange={(v) => setValue('provider', v)}>
                <SelectTrigger id="idp-provider" className="capitalize"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PROVIDERS.map((p) => (
                    <SelectItem key={p} value={p} className="capitalize">{p}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Client ID" htmlFor="idp-client-id">
              <Input id="idp-client-id" {...register('clientId', { required: true })} />
            </Field>
            <Field label="Client secret" htmlFor="idp-client-secret">
              <Input id="idp-client-secret" type="password" {...register('clientSecret', { required: true })} />
            </Field>
            <Field label="Scopes" htmlFor="idp-scopes" hint="Space-separated OAuth scopes.">
              <Input id="idp-scopes" {...register('scopes')} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={upsert.isPending}>Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Remove this connection?"
        description="Users will no longer be able to log in with this provider."
        confirmLabel="Remove"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
      />
    </div>
  );
}
