import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/spinner';
import { usersApi } from '@/api/users';
import { rolesApi } from '@/api/roles';
import { organizationsApi } from '@/api/organizations';
import type { PublicUser } from '@/api/types';
import { ApiError } from '@/lib/api-client';

export function UserDetailDialog({ user, onOpenChange }: { user: PublicUser; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const [roleId, setRoleId] = useState<string>('');
  const [orgId, setOrgId] = useState<string>('');

  const { data: userRoles } = useQuery({ queryKey: ['admin', 'users', user.id, 'roles'], queryFn: () => usersApi.listRoles(user.id) });
  const { data: userOrgs } = useQuery({ queryKey: ['admin', 'users', user.id, 'organizations'], queryFn: () => usersApi.listOrganizations(user.id) });
  const { data: allRoles } = useQuery({ queryKey: ['admin', 'roles'], queryFn: () => rolesApi.list() });
  const { data: allOrgs } = useQuery({ queryKey: ['admin', 'organizations'], queryFn: () => organizationsApi.list() });

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['admin', 'users', user.id] });
  }

  const assignRole = useMutation({
    mutationFn: () => usersApi.assignRole(user.id, { roleId: Number(roleId), organizationId: orgId ? Number(orgId) : null }),
    onSuccess: () => {
      toast.success('Role assigned.');
      invalidate();
      setRoleId('');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not assign role.'),
  });

  const removeRole = useMutation({
    mutationFn: (vars: { roleId: number; organizationId: number | null }) => usersApi.removeRole(user.id, vars.roleId, vars.organizationId),
    onSuccess: () => {
      toast.success('Role removed.');
      invalidate();
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not remove role.'),
  });

  const assignOrg = useMutation({
    mutationFn: () => usersApi.assignOrganization(user.id, { organizationId: Number(orgId) }),
    onSuccess: () => {
      toast.success('Organization assigned.');
      invalidate();
      setOrgId('');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not assign organization.'),
  });

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{user.name}</DialogTitle>
          <DialogDescription>{user.email}</DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="roles">
          <TabsList>
            <TabsTrigger value="roles">Roles</TabsTrigger>
            <TabsTrigger value="organizations">Organizations</TabsTrigger>
          </TabsList>

          <TabsContent value="roles" className="flex flex-col gap-4">
            {!userRoles ? (
              <Spinner />
            ) : userRoles.data.length === 0 ? (
              <p className="text-sm text-muted-foreground">No roles assigned yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {userRoles.data.map((ur) => (
                  <li key={ur.id} className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm">
                    <span>
                      <Badge variant="secondary" className="mr-2 capitalize">{ur.Role?.name}</Badge>
                      {ur.Organization ? ur.Organization.name : 'Platform-wide'}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removeRole.mutate({ roleId: ur.roleId, organizationId: ur.organizationId })}
                      disabled={removeRole.isPending}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-end gap-2 border-t border-border pt-4">
              <div className="flex-1">
                <label className="mb-1.5 block text-sm font-medium">Role</label>
                <Select value={roleId} onValueChange={setRoleId}>
                  <SelectTrigger><SelectValue placeholder="Select role" /></SelectTrigger>
                  <SelectContent>
                    {allRoles?.data.map((role) => (
                      <SelectItem key={role.id} value={String(role.id)}>{role.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1">
                <label className="mb-1.5 block text-sm font-medium">Organization</label>
                <Select value={orgId} onValueChange={setOrgId}>
                  <SelectTrigger><SelectValue placeholder="Platform-wide" /></SelectTrigger>
                  <SelectContent>
                    {allOrgs?.data.map((org) => (
                      <SelectItem key={org.id} value={String(org.id)}>{org.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={() => assignRole.mutate()} disabled={!roleId || assignRole.isPending}>Assign</Button>
            </div>
          </TabsContent>

          <TabsContent value="organizations" className="flex flex-col gap-4">
            {!userOrgs ? (
              <Spinner />
            ) : userOrgs.data.length === 0 ? (
              <p className="text-sm text-muted-foreground">Not a member of any organization yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {userOrgs.data.map((membership) => (
                  <li key={membership.id} className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm">
                    <span>{membership.Organization?.name}</span>
                    {membership.isPrimary && <Badge variant="success">Primary</Badge>}
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-end gap-2 border-t border-border pt-4">
              <div className="flex-1">
                <label className="mb-1.5 block text-sm font-medium">Add to organization</label>
                <Select value={orgId} onValueChange={setOrgId}>
                  <SelectTrigger><SelectValue placeholder="Select organization" /></SelectTrigger>
                  <SelectContent>
                    {allOrgs?.data.map((org) => (
                      <SelectItem key={org.id} value={String(org.id)}>{org.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={() => assignOrg.mutate()} disabled={!orgId || assignOrg.isPending}>Add</Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
