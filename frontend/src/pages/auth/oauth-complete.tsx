import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { XCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageSpinner } from '@/components/spinner';
import { useAuth, ADMIN_ROLES } from '@/context/auth-context';

export function OAuthCompletePage() {
  const { applySession } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    (async () => {
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const accessToken = hash.get('accessToken');
      if (!accessToken) {
        setError('No access token was returned by the identity provider.');
        return;
      }
      try {
        const user = await applySession(accessToken);
        const isAdmin = user.roles.some((r) => ADMIN_ROLES.includes(r));
        navigate(isAdmin ? '/admin/dashboard' : '/dashboard', { replace: true });
      } catch {
        setError('We could not complete sign-in with that provider.');
      }
    })();
  }, [applySession, navigate]);

  if (!error) return <PageSpinner />;

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-sm text-center">
        <CardHeader className="items-center">
          <XCircle className="mb-1 h-8 w-8 text-destructive" />
          <CardTitle>Sign-in failed</CardTitle>
          <CardDescription>{error}</CardDescription>
        </CardHeader>
        <CardContent>
          <Link to="/login" className="text-sm text-primary hover:underline">Back to login</Link>
        </CardContent>
      </Card>
    </div>
  );
}
