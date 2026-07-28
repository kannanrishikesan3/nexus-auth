import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Building2 } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/field';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmptyState } from '@/components/empty-state';
import { PageSpinner } from '@/components/spinner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { organizationsApi } from '@/api/organizations';
import type { Organization } from '@/api/types';
import { ApiError } from '@/lib/api-client';

interface CreateForm {
  name: string;
  slug: string;
}

export function OrganizationsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'organizations'], queryFn: () => organizationsApi.list() });
  const [createOpen, setCreateOpen] = useState(false);
  const { register, handleSubmit, reset } = useForm<CreateForm>();

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: ['admin', 'organizations'] });
  }

  const create = useMutation({
    mutationFn: (values: CreateForm) => organizationsApi.create(values),
    onSuccess: () => {
      toast.success('Organization created.');
      invalidate();
      reset();
      setCreateOpen(false);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not create organization.'),
  });

  const updatePlan = useMutation({
    mutationFn: (vars: { id: number; plan: Organization['plan'] }) => organizationsApi.update(vars.id, { plan: vars.plan }),
    onSuccess: () => {
      toast.success('Plan updated.');
      invalidate();
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not update plan.'),
  });

  const toggleStatus = useMutation({
    mutationFn: (vars: { id: number; status: Organization['status'] }) => organizationsApi.update(vars.id, { status: vars.status }),
    onSuccess: () => {
      toast.success('Status updated.');
      invalidate();
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not update status.'),
  });

  return (
    <div>
      <PageHeader
        title="Organizations"
        description="Multi-tenant structure — every user belongs to one or more organizations."
        actions={<Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Create organization</Button>}
      />

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <PageSpinner />
          ) : !data?.data.length ? (
            <div className="p-6">
              <EmptyState icon={Building2} title="No organizations yet" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Slug</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.map((org) => (
                  <TableRow key={org.id}>
                    <TableCell className="font-medium">{org.name}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{org.slug}</TableCell>
                    <TableCell>
                      <Select value={org.plan} onValueChange={(plan) => updatePlan.mutate({ id: org.id, plan: plan as Organization['plan'] })}>
                        <SelectTrigger className="h-8 w-32 capitalize"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="free">Free</SelectItem>
                          <SelectItem value="pro">Pro</SelectItem>
                          <SelectItem value="enterprise">Enterprise</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <button onClick={() => toggleStatus.mutate({ id: org.id, status: org.status === 'active' ? 'suspended' : 'active' })}>
                        <Badge variant={org.status === 'active' ? 'success' : 'destructive'} className="cursor-pointer">{org.status}</Badge>
                      </button>
                    </TableCell>
                    <TableCell>{new Date(org.createdAt).toLocaleDateString()}</TableCell>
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
            <DialogTitle>Create organization</DialogTitle>
            <DialogDescription>Every organization gets default password and session policies.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit((v) => create.mutate(v))} className="flex flex-col gap-4">
            <Field label="Name" htmlFor="org-name">
              <Input id="org-name" {...register('name', { required: true })} />
            </Field>
            <Field label="Slug" htmlFor="org-slug" hint="Lowercase letters, numbers, and hyphens only.">
              <Input id="org-slug" {...register('slug', { required: true, pattern: /^[a-z0-9-]+$/ })} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={create.isPending}>Create</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
