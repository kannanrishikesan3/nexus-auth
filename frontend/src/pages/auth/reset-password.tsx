import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/field';
import { authApi } from '@/api/auth';
import { ApiError } from '@/lib/api-client';

const schema = z
  .object({
    newPassword: z.string().min(12, 'Password must be at least 12 characters'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] });
type FormValues = z.infer<typeof schema>;

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const navigate = useNavigate();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({ resolver: zodResolver(schema) });

  async function onSubmit(values: FormValues) {
    try {
      await authApi.resetPassword({ token, newPassword: values.newPassword });
      toast.success('Password reset. Please log in with your new password.');
      navigate('/login', { replace: true });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'This reset link is invalid or has expired.');
    }
  }

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <ShieldCheck className="mb-1 h-6 w-6 text-primary" />
          <CardTitle>Set a new password</CardTitle>
          <CardDescription>This will sign you out of every other active session.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <Field label="New password" htmlFor="newPassword" error={errors.newPassword?.message} hint="At least 12 characters.">
              <Input id="newPassword" type="password" autoComplete="new-password" {...register('newPassword')} />
            </Field>
            <Field label="Confirm password" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
              <Input id="confirmPassword" type="password" autoComplete="new-password" {...register('confirmPassword')} />
            </Field>
            <Button type="submit" disabled={isSubmitting || !token}>
              {isSubmitting ? 'Resetting…' : 'Reset password'}
            </Button>
            {!token && <p className="text-xs text-destructive">This link is missing its reset token.</p>}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
