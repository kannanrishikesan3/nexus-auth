import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageSpinner } from '@/components/spinner';
import { usersApi } from '@/api/users';
import { useAuth } from '@/hooks/use-auth';
import { ApiError } from '@/lib/api-client';

export function EmailChangeConfirmPage() {
  const { token } = useParams<{ token: string }>();
  const { status, refreshCurrentUser } = useAuth();
  const [state, setState] = useState<'working' | 'success' | 'error'>('working');
  const [message, setMessage] = useState('');
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current || !token) return;
    ran.current = true;
    (async () => {
      try {
        const updated = await usersApi.confirmEmailChange(token);
        setMessage(updated.email);
        setState('success');
        if (status === 'authenticated') await refreshCurrentUser();
      } catch (err) {
        setMessage(err instanceof ApiError ? err.message : 'This confirmation link is invalid or has expired.');
        setState('error');
      }
    })();
  }, [token, status, refreshCurrentUser]);

  if (state === 'working') return <PageSpinner />;

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-sm text-center">
        <CardHeader className="items-center">
          {state === 'success' ? <CheckCircle2 className="mb-1 h-8 w-8 text-success" /> : <XCircle className="mb-1 h-8 w-8 text-destructive" />}
          <CardTitle>{state === 'success' ? 'Email updated' : 'Confirmation failed'}</CardTitle>
          <CardDescription>
            {state === 'success' ? <>Your account email is now <strong>{message}</strong>.</> : message}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link to={status === 'authenticated' ? '/dashboard/profile' : '/login'} className="text-sm text-primary hover:underline">
            {status === 'authenticated' ? 'Back to profile' : 'Back to login'}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
