import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { KeyRound, Plus, Trash2, Copy } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/field';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/empty-state';
import { PageSpinner } from '@/components/spinner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { myApiKeysApi } from '@/api/api-keys';
import { ApiError } from '@/lib/api-client';

interface FormValues {
  name: string;
  scopes: string;
}

export function ApiKeysPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['me', 'api-keys'], queryFn: () => myApiKeysApi.list() });
  const [createOpen, setCreateOpen] = useState(false);
  const [target, setTarget] = useState<number | null>(null);
  const [newKey, setNewKey] = useState<string | null>(null);
  const { register, handleSubmit, reset } = useForm<FormValues>({ defaultValues: { scopes: 'read' } });

  const create = useMutation({
    mutationFn: (values: FormValues) => myApiKeysApi.create({ name: values.name, scopes: values.scopes.split(',').map((s) => s.trim()) }),
    onSuccess: (created) => {
      setNewKey(created.fullKey);
      queryClient.invalidateQueries({ queryKey: ['me', 'api-keys'] });
      reset();
      setCreateOpen(false);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not create API key.'),
  });

  const revoke = useMutation({
    mutationFn: (id: number) => myApiKeysApi.revoke(id),
    onSuccess: () => {
      toast.success('API key revoked.');
      queryClient.invalidateQueries({ queryKey: ['me', 'api-keys'] });
      setTarget(null);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not revoke key.'),
  });

  return (
    <div>
      <PageHeader
        title="API Keys"
        description="Personal keys for integrating with the Nexus Identity API."
        actions={<Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Create key</Button>}
      />

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <PageSpinner />
          ) : !data?.data.length ? (
            <div className="p-6">
              <EmptyState icon={KeyRound} title="No API keys yet" description="Create one to authenticate server-to-server requests." />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Key</TableHead>
                  <TableHead>Scopes</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.map((key) => (
                  <TableRow key={key.id}>
                    <TableCell>{key.name}</TableCell>
                    <TableCell className="font-mono text-xs">{key.keyPrefix}…</TableCell>
                    <TableCell className="text-xs">{key.scopes}</TableCell>
                    <TableCell><Badge variant={key.revokedAt ? 'secondary' : 'success'}>{key.revokedAt ? 'Revoked' : 'Active'}</Badge></TableCell>
                    <TableCell>
                      {!key.revokedAt && (
                        <Button variant="ghost" size="icon" onClick={() => setTarget(key.id)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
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

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create API key</DialogTitle>
            <DialogDescription>The full key is shown once — copy it somewhere safe.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit((v) => create.mutate(v))} className="flex flex-col gap-4">
            <Field label="Name" htmlFor="key-name">
              <Input id="key-name" placeholder="CI pipeline" {...register('name', { required: true })} />
            </Field>
            <Field label="Scopes" htmlFor="key-scopes" hint="Comma-separated, e.g. read, write">
              <Input id="key-scopes" {...register('scopes', { required: true })} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={create.isPending}>Create</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!newKey} onOpenChange={(open) => !open && setNewKey(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Your new API key</DialogTitle>
            <DialogDescription>This is the only time the full key will be shown.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-md border border-border bg-muted p-3 font-mono text-sm">
            <span className="flex-1 truncate">{newKey}</span>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                if (newKey) navigator.clipboard.writeText(newKey);
                toast.success('Copied to clipboard.');
              }}
            >
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => setNewKey(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={target !== null}
        onOpenChange={(open) => !open && setTarget(null)}
        title="Revoke this API key?"
        description="Any integration using this key will immediately stop working."
        confirmLabel="Revoke key"
        destructive
        loading={revoke.isPending}
        onConfirm={() => target !== null && revoke.mutate(target)}
      />
    </div>
  );
}
