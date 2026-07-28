import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, FileText, Pencil, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/field';
import { EmptyState } from '@/components/empty-state';
import { PageSpinner } from '@/components/spinner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { templatesApi } from '@/api/templates';
import type { EmailTemplateRow } from '@/api/types';
import { ApiError } from '@/lib/api-client';

interface FormValues {
  type: string;
  subject: string;
  bodyHtml: string;
}

export function TemplatesPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'templates'], queryFn: () => templatesApi.list() });
  const [editing, setEditing] = useState<EmailTemplateRow | 'new' | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmailTemplateRow | null>(null);
  const { register, handleSubmit, reset } = useForm<FormValues>();

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['admin', 'templates'] });
  }

  function openEdit(template: EmailTemplateRow | 'new') {
    setEditing(template);
    reset(template === 'new' ? { type: '', subject: '', bodyHtml: '' } : template);
  }

  const save = useMutation({
    mutationFn: (values: FormValues) =>
      editing && editing !== 'new' ? templatesApi.update(editing.id, values) : templatesApi.upsert(values),
    onSuccess: () => {
      toast.success('Template saved.');
      invalidate();
      setEditing(null);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not save template.'),
  });

  const remove = useMutation({
    mutationFn: (id: number) => templatesApi.remove(id),
    onSuccess: () => {
      toast.success('Template deleted.');
      invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not delete template.'),
  });

  return (
    <div>
      <PageHeader
        title="Templates"
        description="Email and SMS content sent to your users."
        actions={<Button onClick={() => openEdit('new')}><Plus className="h-4 w-4" /> New template</Button>}
      />

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <PageSpinner />
          ) : !data?.data.length ? (
            <div className="p-6">
              <EmptyState icon={FileText} title="No templates yet" description="Platform defaults are used until you add an override." />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Type</TableHead>
                  <TableHead>Subject</TableHead>
                  <TableHead>Updated</TableHead>
                  <TableHead className="w-20" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.map((tpl) => (
                  <TableRow key={tpl.id}>
                    <TableCell className="font-mono text-xs">{tpl.type}</TableCell>
                    <TableCell>{tpl.subject}</TableCell>
                    <TableCell>{new Date(tpl.updatedAt).toLocaleDateString()}</TableCell>
                    <TableCell className="flex gap-1">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(tpl)}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(tpl)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? 'New template' : 'Edit template'}</DialogTitle>
            <DialogDescription>Use {'{{variable}}'} placeholders — they're filled in when the notification is sent.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit((v) => save.mutate(v))} className="flex flex-col gap-4">
            <Field label="Type" htmlFor="tpl-type" hint="e.g. verify_email, password_reset, sms_otp_code">
              <Input id="tpl-type" {...register('type', { required: true })} disabled={editing !== 'new'} />
            </Field>
            <Field label="Subject" htmlFor="tpl-subject">
              <Input id="tpl-subject" {...register('subject', { required: true })} />
            </Field>
            <Field label="Body" htmlFor="tpl-body">
              <Textarea id="tpl-body" rows={6} {...register('bodyHtml', { required: true })} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" disabled={save.isPending}>Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete this template?"
        description="The platform default will be used until a new override is created."
        confirmLabel="Delete"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
      />
    </div>
  );
}
