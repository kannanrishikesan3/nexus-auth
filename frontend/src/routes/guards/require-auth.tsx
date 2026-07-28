import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';
import { PageSpinner } from '@/components/spinner';

/** Protects /dashboard/** and /admin/** — an unauthenticated visitor bounces to /login?returnTo=. */
export function RequireAuth() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <PageSpinner />;
  if (status === 'unauthenticated') {
    return <Navigate to={`/login?returnTo=${encodeURIComponent(location.pathname)}`} replace />;
  }
  return <Outlet />;
}
