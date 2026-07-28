import { useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/field';
import { Button } from '@/components/ui/button';
import { PageSpinner } from '@/components/spinner';
import { passwordPolicyApi } from '@/api/policies';
import { ApiError } from '@/lib/api-client';

interface FormValues {
  minLength: number;
  requireUpper: boolean;
  requireNumber: boolean;
  requireSymbol: boolean;
  historyCount: number;
  maxAttempts: number;
  lockoutMinutes: number;
}

export function PasswordPoliciesPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'password-policy'], queryFn: () => passwordPolicyApi.get() });
  const { register, control, handleSubmit, reset, formState: { isDirty, isSubmitting } } = useForm<FormValues>();

  useEffect(() => {
    if (data) reset(data);
  }, [data, reset]);

  const mutation = useMutation({
    mutationFn: (values: FormValues) => passwordPolicyApi.update(values),
    onSuccess: (updated) => {
      toast.success('Password policy saved.');
      queryClient.setQueryData(['admin', 'password-policy'], updated);
      reset(updated);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not save policy.'),
  });

  return (
    <div>
      <PageHeader title="Password Policies" description="Complexity, history, and lockout rules enforced at registration and reset." />
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>Requirements</CardTitle>
          <CardDescription>Applies to every password set in this organization.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <PageSpinner />
          ) : (
            <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="flex flex-col gap-5">
              <Field label="Minimum length" htmlFor="minLength">
                <Input id="minLength" type="number" min={8} max={128} {...register('minLength', { valueAsNumber: true })} />
              </Field>
              {([
                ['requireUpper', 'Require an uppercase letter'],
                ['requireNumber', 'Require a number'],
                ['requireSymbol', 'Require a symbol'],
              ] as const).map(([key, label]) => (
                <div key={key} className="flex items-center justify-between">
                  <span className="text-sm font-medium">{label}</span>
                  <Controller control={control} name={key} render={({ field }) => <Switch checked={field.value} onCheckedChange={field.onChange} />} />
                </div>
              ))}
              <Field label="Password history" htmlFor="historyCount" hint="Number of previous passwords a user cannot reuse.">
                <Input id="historyCount" type="number" min={0} max={24} {...register('historyCount', { valueAsNumber: true })} />
              </Field>
              <Field label="Max failed attempts before lockout" htmlFor="maxAttempts">
                <Input id="maxAttempts" type="number" min={1} max={20} {...register('maxAttempts', { valueAsNumber: true })} />
              </Field>
              <Field label="Lockout duration (minutes)" htmlFor="lockoutMinutes">
                <Input id="lockoutMinutes" type="number" min={1} max={1440} {...register('lockoutMinutes', { valueAsNumber: true })} />
              </Field>
              <Button type="submit" className="mt-2 w-fit" disabled={!isDirty || isSubmitting}>
                {isSubmitting ? 'Saving…' : 'Save changes'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
