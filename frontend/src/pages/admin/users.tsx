import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, MoreHorizontal, Search } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/field';
import { Badge } from '@/components/ui/badge';
import { PageSpinner } from '@/components/spinner';
import { EmptyState } from '@/components/empty-state';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { usersApi } from '@/api/users';
import type { PublicUser } from '@/api/types';
import { ApiError } from '@/lib/api-client';
import { UserDetailDialog } from './user-detail-dialog';

interface CreateForm {
  name: string;
  email: string;
}

const STATUS_VARIANT: Record<PublicUser['status'], 'success' | 'secondary' | 'destructive' | 'warning'> = {
  active: 'success',
  pending_verification: 'secondary',
  suspended: 'destructive',
  locked: 'warning',
};

export function UsersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [detailUser, setDetailUser] = useState<PublicUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PublicUser | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'users', page, search],
    queryFn: () => usersApi.list({ page, pageSize: 20, search: search || undefined }),
  });

  const { register, handleSubmit, reset } = useForm<CreateForm>();

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
  }

  const create = useMutation({
    mutationFn: (values: CreateForm) => usersApi.create(values),
    onSuccess: () => {
      toast.success('User created — an invite email has been sent.');
      invalidate();
      reset();
      setCreateOpen(false);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not create user.'),
  });

  const remove = useMutation({
    mutationFn: (id: number) => usersApi.remove(id),
    onSuccess: () => {
      toast.success('User deleted.');
      invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not delete user.'),
  });

  function useSimpleAction(fn: (id: number) => Promise<unknown>, successMessage: string) {
    return useMutation({
      mutationFn: fn,
      onSuccess: () => {
        toast.success(successMessage);
        invalidate();
      },
      onError: (err: unknown) => toast.error(err instanceof ApiError ? err.message : 'Action failed.'),
    });
  }

  const suspend = useSimpleAction(usersApi.suspend, 'User suspended.');
  const unsuspend = useSimpleAction(usersApi.unsuspend, 'User unsuspended.');
  const lock = useSimpleAction(usersApi.lock, 'User locked.');
  const unlock = useSimpleAction(usersApi.unlock, 'User unlocked.');
  const resetPassword = useSimpleAction(usersApi.adminResetPassword, 'Password reset email sent.');
  const verifyEmail = useSimpleAction(usersApi.verifyEmail, 'Email marked as verified.');
  const resetMfa = useSimpleAction(usersApi.resetMfa, 'MFA reset for this user.');

  return (
    <div>
      <PageHeader
        title="Users"
        description="Create, suspend, lock, and assign roles to users in your organization."
        actions={<Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Create user</Button>}
      />

      <div className="mb-4 flex items-center gap-2">
        <div className="relative max-w-xs flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search name or email…" className="pl-8" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <PageSpinner />
          ) : !data?.data.length ? (
            <div className="p-6">
              <EmptyState icon={Search} title="No users found" />
            </div>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>MFA</TableHead>
                    <TableHead>Last login</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.data.map((user) => (
                    <TableRow key={user.id} className="cursor-pointer" onClick={() => setDetailUser(user)}>
                      <TableCell className="font-medium">{user.name}</TableCell>
                      <TableCell className="text-muted-foreground">{user.email}</TableCell>
                      <TableCell><Badge variant={STATUS_VARIANT[user.status]}>{user.status.replaceAll('_', ' ')}</Badge></TableCell>
                      <TableCell>{user.mfaEnabled ? <Badge variant="success">On</Badge> : <Badge variant="secondary">Off</Badge>}</TableCell>
                      <TableCell>{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleDateString() : 'Never'}</TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setDetailUser(user)}>Manage roles</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => resetPassword.mutate(user.id)}>Reset password</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => verifyEmail.mutate(user.id)}>Verify email</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => resetMfa.mutate(user.id)}>Reset MFA</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {user.status === 'suspended' ? (
                              <DropdownMenuItem onClick={() => unsuspend.mutate(user.id)}>Unsuspend</DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem onClick={() => suspend.mutate(user.id)}>Suspend</DropdownMenuItem>
                            )}
                            {user.status === 'locked' ? (
                              <DropdownMenuItem onClick={() => unlock.mutate(user.id)}>Unlock</DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem onClick={() => lock.mutate(user.id)}>Lock</DropdownMenuItem>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => setDeleteTarget(user)} className="text-destructive">Delete</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="flex items-center justify-between border-t border-border p-3 text-sm text-muted-foreground">
                <span>Page {data.meta.page} of {Math.max(1, Math.ceil(data.meta.total / data.meta.pageSize))} · {data.meta.total} users</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                  <Button variant="outline" size="sm" disabled={page * data.meta.pageSize >= data.meta.total} onClick={() => setPage((p) => p + 1)}>Next</Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create user</DialogTitle>
            <DialogDescription>They'll receive an email to set their password.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit((v) => create.mutate(v))} className="flex flex-col gap-4">
            <Field label="Full name" htmlFor="create-name">
              <Input id="create-name" {...register('name', { required: true })} />
            </Field>
            <Field label="Email" htmlFor="create-email">
              <Input id="create-email" type="email" {...register('email', { required: true })} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={create.isPending}>Create</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {detailUser && <UserDetailDialog user={detailUser} onOpenChange={(open) => !open && setDetailUser(null)} />}

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete this user?"
        description={`${deleteTarget?.name} will lose access immediately. This can be reversed by support.`}
        confirmLabel="Delete user"
        destructive
        loading={remove.isPending}
        onConfirm={() => deleteTarget && remove.mutate(deleteTarget.id)}
      />
    </div>
  );
}
