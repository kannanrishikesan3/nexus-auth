import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Webhook as WebhookIcon, Plus, Trash2, Send, Copy } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/field';
import { Switch } from '@/components/ui/switch';
import { EmptyState } from '@/components/empty-state';
import { PageSpinner } from '@/components/spinner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { webhooksApi } from '@/api/webhooks';
import type { WebhookRow } from '@/api/types';
import { ApiError } from '@/lib/api-client';

interface FormValues {
  url: string;
  events: string;
}

const SAMPLE_EVENTS = ['user.created', 'login.success', 'login.mfa_success', 'password.reset', 'admin.user.delete'];

export function WebhooksPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'webhooks'], queryFn: () => webhooksApi.list() });
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<WebhookRow | null>(null);
  const [newSecret, setNewSecret] = useState<string | null>(null);
  const { register, handleSubmit, reset } = useForm<FormValues>({ defaultValues: { events: SAMPLE_EVENTS.join(', ') } });

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['admin', 'webhooks'] });
  }

  const create = useMutation({
    mutationFn: (values: FormValues) => webhooksApi.create({ url: values.url, events: values.events.split(',').map((s) => s.trim()) }),
    onSuccess: (created) => {
      setNewSecret(created.secret);
      invalidate();
      reset();
      setCreateOpen(false);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not create webhook.'),
  });

  const toggle = useMutation({
    mutationFn: (vars: { id: number; enabled: boolean }) => webhooksApi.update(vars.id, { enabled: vars.enabled }),
    onSuccess: invalidate,
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not update webhook.'),
  });

  const test = useMutation({
    mutationFn: (id: number) => webhooksApi.test(id),
    onSuccess: () => toast.success('Test event queued.'),
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not send test event.'),
  });

  const remove = useMutation({
    mutationFn: (id: number) => webhooksApi.remove(id),
    onSuccess: () => {
      toast.success('Webhook removed.');
      invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not remove webhook.'),
  });

  return (
    <div>
      <PageHeader
        title="Webhooks"
        description="React to identity events in real time — every payload is HMAC-signed."
        actions={<Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Add webhook</Button>}
      />

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <PageSpinner />
          ) : !data?.data.length ? (
            <div className="p-6">
              <EmptyState icon={WebhookIcon} title="No webhooks configured" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>URL</TableHead>
                  <TableHead>Events</TableHead>
                  <TableHead>Enabled</TableHead>
                  <TableHead className="w-24" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.map((hook) => (
                  <TableRow key={hook.id}>
                    <TableCell className="max-w-xs truncate font-mono text-xs">{hook.url}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{hook.events.join(', ')}</TableCell>
                    <TableCell>
                      <Switch checked={hook.enabled} onCheckedChange={(checked) => toggle.mutate({ id: hook.id, enabled: checked })} />
                    </TableCell>
                    <TableCell className="flex gap-1">
                      <Button variant="ghost" size="icon" onClick={() => test.mutate(hook.id)} title="Send test event">
                        <Send className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(hook)}>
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
            <DialogTitle>Add webhook</DialogTitle>
            <DialogDescription>Your endpoint must respond 2xx within a few seconds.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit((v) => create.mutate(v))} className="flex flex-col gap-4">
            <Field label="Endpoint URL" htmlFor="hook-url">
              <Input id="hook-url" type="url" placeholder="https://example.com/webhooks/nexus" {...register('url', { required: true })} />
            </Field>
            <Field label="Events" htmlFor="hook-events" hint="Comma-separated event names.">
              <Input id="hook-events" {...register('events', { required: true })} />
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
            <DialogTitle>Signing secret</DialogTitle>
            <DialogDescription>Use this to verify the X-Nexus-Signature header. It won't be shown again.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-md border border-border bg-muted p-3 font-mono text-sm">
            <span className="flex-1 truncate">{newSecret}</span>
            <Button variant="ghost" size="icon" onClick={() => { if (newSecret) navigator.clipboard.writeText(newSecret); toast.success('Copied.'); }}>
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => setNewSecret(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Remove this webhook?"
        description="It will stop receiving events immediately."
        confirmLabel="Remove"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
      />
    </div>
  );
}
