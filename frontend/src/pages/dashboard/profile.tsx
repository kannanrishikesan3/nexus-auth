import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { MailWarning } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/field';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/hooks/use-auth';
import { usersApi } from '@/api/users';
import { ApiError } from '@/lib/api-client';

interface FormValues {
  name: string;
  phone: string;
  company: string;
  timezone: string;
  locale: string;
  photoUrl: string;
}

const emailChangeSchema = z.object({
  newEmail: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(1, 'Enter your current password'),
});
type EmailChangeForm = z.infer<typeof emailChangeSchema>;

export function ProfilePage() {
  const { user, refreshCurrentUser } = useAuth();
  const queryClient = useQueryClient();
  const { register, handleSubmit, reset, formState: { isSubmitting, isDirty } } = useForm<FormValues>();
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);

  useEffect(() => {
    if (user) {
      reset({
        name: user.name,
        phone: user.phone ?? '',
        company: user.company ?? '',
        timezone: user.timezone,
        locale: user.locale,
        photoUrl: user.photoUrl ?? '',
      });
    }
  }, [user, reset]);

  const mutation = useMutation({
    mutationFn: (values: FormValues) => usersApi.updateMyProfile(values),
    onSuccess: async () => {
      await refreshCurrentUser();
      queryClient.invalidateQueries();
      toast.success('Profile updated.');
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not update profile.'),
  });

  const {
    register: registerEmail,
    handleSubmit: handleEmailSubmit,
    reset: resetEmailForm,
    formState: { errors: emailErrors, isSubmitting: isEmailSubmitting },
  } = useForm<EmailChangeForm>({ resolver: zodResolver(emailChangeSchema) });

  const emailChangeMutation = useMutation({
    mutationFn: (values: EmailChangeForm) => usersApi.requestEmailChange(values),
    onSuccess: async () => {
      toast.success("If that email is available, we've sent a confirmation link to it.");
      await refreshCurrentUser();
      resetEmailForm();
      setEmailDialogOpen(false);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : 'Could not start email change.'),
  });

  if (!user) return null;

  return (
    <div>
      <PageHeader title="Profile" description="Update the personal details shown to your organization." />
      <Card className="max-w-xl">
        <CardContent className="p-6">
          <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" htmlFor="name" className="sm:col-span-2">
              <Input id="name" {...register('name')} />
            </Field>

            <div className="sm:col-span-2 flex flex-col gap-1.5">
              <Field label="Email" htmlFor="email">
                <div className="flex gap-2">
                  <Input id="email" value={user.email} disabled className="flex-1" />
                  <Button type="button" variant="outline" onClick={() => setEmailDialogOpen(true)}>Change</Button>
                </div>
              </Field>
              {user.pendingEmail && (
                <p className="flex items-center gap-1.5 text-xs text-warning">
                  <MailWarning className="h-3.5 w-3.5" />
                  Confirmation pending for <strong className="font-medium">{user.pendingEmail}</strong> — check that inbox to finish.
                </p>
              )}
            </div>

            <Field label="Phone" htmlFor="phone">
              <Input id="phone" {...register('phone')} />
            </Field>
            <Field label="Company" htmlFor="company">
              <Input id="company" {...register('company')} />
            </Field>
            <Field label="Photo URL" htmlFor="photoUrl">
              <Input id="photoUrl" {...register('photoUrl')} />
            </Field>
            <Field label="Timezone" htmlFor="timezone">
              <Input id="timezone" {...register('timezone')} />
            </Field>
            <Field label="Language" htmlFor="locale">
              <Input id="locale" {...register('locale')} />
            </Field>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={!isDirty || isSubmitting}>
                {isSubmitting ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Dialog open={emailDialogOpen} onOpenChange={setEmailDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change email address</DialogTitle>
            <DialogDescription>
              We'll send a confirmation link to the new address — your email won't change until you click it.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEmailSubmit((v) => emailChangeMutation.mutate(v))} className="flex flex-col gap-4">
            <Field label="New email" htmlFor="new-email" error={emailErrors.newEmail?.message}>
              <Input id="new-email" type="email" {...registerEmail('newEmail')} />
            </Field>
            <Field label="Current password" htmlFor="email-change-password" error={emailErrors.password?.message}>
              <Input id="email-change-password" type="password" {...registerEmail('password')} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEmailDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isEmailSubmitting}>
                {isEmailSubmitting ? 'Sending…' : 'Send confirmation link'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
