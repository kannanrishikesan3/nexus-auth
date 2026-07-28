import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { rolesApi, permissionsApi } from '@/api/roles';
import type { Role } from '@/api/types';
import { ApiError } from '@/lib/api-client';

export function RoleDetailDialog({ role, onOpenChange }: { role: Role; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const [permissionId, setPermissionId] = useState('');
  const { data: allPermissions } = useQuery({ queryKey: ['admin', 'permissions'], queryFn: () => permissionsApi.list() });

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['admin', 'roles'] });
  }

  const addPermission = useMutation({
    mutationFn: () => rolesApi.addPermission(role.id, Number(permissionId)),
    onSuccess: () => {
      toast.success('Permission added.');
      invalidate();
      setPermissionId('');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not add permission.'),
  });

  const removePermission = useMutation({
    mutationFn: (permId: number) => rolesApi.removePermission(role.id, permId),
    onSuccess: () => {
      toast.success('Permission removed.');
      invalidate();
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not remove permission.'),
  });

  const assignedIds = new Set((role.Permissions ?? []).map((p) => p.id));
  const available = (allPermissions?.data ?? []).filter((p) => !assignedIds.has(p.id));

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="capitalize">{role.name.replaceAll('_', ' ')}</DialogTitle>
          <DialogDescription>{role.description ?? 'Manage the permission bundle for this role.'}</DialogDescription>
        </DialogHeader>

        {role.isSystem && (
          <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">
            This is a system role — its name can't be changed, but you can still adjust which permissions it grants.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {(role.Permissions ?? []).length === 0 && <p className="text-sm text-muted-foreground">No permissions granted.</p>}
          {(role.Permissions ?? []).map((perm) => (
            <Badge key={perm.id} variant="secondary" className="gap-1 pr-1">
              {perm.keyName}
              <button onClick={() => removePermission.mutate(perm.id)} className="rounded-full p-0.5 hover:bg-background/50">
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>

        <div className="flex items-end gap-2 border-t border-border pt-4">
          <div className="flex-1">
            <label className="mb-1.5 block text-sm font-medium">Add permission</label>
            <Select value={permissionId} onValueChange={setPermissionId}>
              <SelectTrigger><SelectValue placeholder="Select permission" /></SelectTrigger>
              <SelectContent>
                {available.map((perm) => (
                  <SelectItem key={perm.id} value={String(perm.id)}>{perm.keyName}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={() => addPermission.mutate()} disabled={!permissionId || addPermission.isPending}>Add</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
