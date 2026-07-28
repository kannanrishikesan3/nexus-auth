import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/field';
import { Button } from '@/components/ui/button';
import { PageSpinner } from '@/components/spinner';
import { EmptyState } from '@/components/empty-state';
import { Building2 } from 'lucide-react';
import { organizationsApi } from '@/api/organizations';
import { ApiError } from '@/lib/api-client';

interface FormValues {
  name: string;
}

export function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'organizations'], queryFn: () => organizationsApi.list() });
  const org = data?.data[0];
  const { register, handleSubmit, reset, formState: { isDirty, isSubmitting } } = useForm<FormValues>();

  useEffect(() => {
    if (org) reset({ name: org.name });
  }, [org, reset]);

  const mutation = useMutation({
    mutationFn: (values: FormValues) => organizationsApi.update(org!.id, values),
    onSuccess: () => {
      toast.success('Organization settings saved.');
      queryClient.invalidateQueries({ queryKey: ['admin', 'organizations'] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not save settings.'),
  });

  return (
    <div>
      <PageHeader title="Settings" description="General settings for your organization." />
      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>Organization</CardTitle>
          <CardDescription>The display name shown across the admin console and outbound emails.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <PageSpinner />
          ) : !org ? (
            <EmptyState icon={Building2} title="No organization found" />
          ) : (
            <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="flex flex-col gap-4">
              <Field label="Name" htmlFor="org-name">
                <Input id="org-name" {...register('name', { required: true })} />
              </Field>
              <Field label="Slug" htmlFor="org-slug" hint="Contact support to change your organization's slug.">
                <Input id="org-slug" value={org.slug} disabled />
              </Field>
              <Button type="submit" className="w-fit" disabled={!isDirty || isSubmitting}>
                {isSubmitting ? 'Saving…' : 'Save changes'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
