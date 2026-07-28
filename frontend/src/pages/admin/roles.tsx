import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Shield, Trash2 } from 'lucide-react';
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
import { rolesApi } from '@/api/roles';
import type { Role } from '@/api/types';
import { ApiError } from '@/lib/api-client';
import { RoleDetailDialog } from './role-detail-dialog';

interface CreateForm {
  name: string;
  description: string;
}

export function RolesPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'roles'], queryFn: () => rolesApi.list() });
  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<Role | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Role | null>(null);
  const { register, handleSubmit, reset } = useForm<CreateForm>();

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['admin', 'roles'] });
  }

  const create = useMutation({
    mutationFn: (values: CreateForm) => rolesApi.create(values),
    onSuccess: () => {
      toast.success('Role created.');
      invalidate();
      reset();
      setCreateOpen(false);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not create role.'),
  });

  const remove = useMutation({
    mutationFn: (id: number) => rolesApi.remove(id),
    onSuccess: () => {
      toast.success('Role deleted.');
      invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not delete role.'),
  });

  return (
    <div>
      <PageHeader
        title="Roles"
        description="Bundles of permissions. System roles ship pre-configured; you can still tune their grants."
        actions={<Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Create role</Button>}
      />

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <PageSpinner />
          ) : !data?.data.length ? (
            <div className="p-6">
              <EmptyState icon={Shield} title="No roles yet" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Role</TableHead>
                  <TableHead>Scope</TableHead>
                  <TableHead>Permissions</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.map((role) => (
                  <TableRow key={role.id} className="cursor-pointer" onClick={() => setDetail(role)}>
                    <TableCell className="font-medium capitalize">
                      {role.name.replaceAll('_', ' ')}
                      {role.isSystem && <Badge variant="secondary" className="ml-2">System</Badge>}
                    </TableCell>
                    <TableCell>{role.organizationId ? 'Organization' : 'Platform-wide'}</TableCell>
                    <TableCell>{role.Permissions?.length ?? 0}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      {!role.isSystem && (
                        <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(role)}>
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
            <DialogTitle>Create role</DialogTitle>
            <DialogDescription>Add permissions to the new role after creating it.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit((v) => create.mutate(v))} className="flex flex-col gap-4">
            <Field label="Name" htmlFor="role-name">
              <Input id="role-name" {...register('name', { required: true })} />
            </Field>
            <Field label="Description" htmlFor="role-description">
              <Input id="role-description" {...register('description')} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={create.isPending}>Create</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {detail && <RoleDetailDialog role={detail} onOpenChange={(open) => !open && setDetail(null)} />}

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete this role?"
        description="Users holding this role will lose the permissions it grants."
        confirmLabel="Delete role"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
      />
    </div>
  );
}
