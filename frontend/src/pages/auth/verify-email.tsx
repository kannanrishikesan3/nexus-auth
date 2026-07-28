import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageSpinner } from '@/components/spinner';
import { authApi } from '@/api/auth';
import { useAuth, ADMIN_ROLES } from '@/context/auth-context';
import { ApiError } from '@/lib/api-client';

export function VerifyEmailPage() {
  const { token } = useParams<{ token: string }>();
  const { applySession } = useAuth();
  const navigate = useNavigate();
  const [state, setState] = useState<'verifying' | 'error'>('verifying');
  const [error, setError] = useState('');
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current || !token) return;
    ran.current = true;
    (async () => {
      try {
        const result = await authApi.verifyEmail(token);
        const user = await applySession(result.accessToken);
        const isAdmin = user.roles.some((r) => ADMIN_ROLES.includes(r));
        navigate(isAdmin ? '/admin/dashboard' : '/dashboard', { replace: true });
      } catch (err) {
        setState('error');
        setError(err instanceof ApiError ? err.message : 'This verification link is invalid or has expired.');
      }
    })();
  }, [token, applySession, navigate]);

  if (state === 'verifying') return <PageSpinner />;

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-sm text-center">
        <CardHeader className="items-center">
          {state === 'error' ? <XCircle className="mb-1 h-8 w-8 text-destructive" /> : <CheckCircle2 className="mb-1 h-8 w-8 text-success" />}
          <CardTitle>Verification failed</CardTitle>
          <CardDescription>{error}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link to="/login" className="text-sm text-primary hover:underline">Back to login</Link>
        </CardContent>
      </Card>
    </div>
  );
}
