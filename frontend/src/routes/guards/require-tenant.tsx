import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';

/**
 * Keeps end users of a customer's application out of the Nexus dashboard entirely. They have a
 * valid Nexus login (that's the point — the customer's product authenticates them against us),
 * but they have no standing in Nexus itself and nothing here belongs to them.
 */
export function RequireTenant() {
  const { user } = useAuth();
  if (user?.accountType === 'end_user') return <Navigate to="/not-your-dashboard" replace />;
  return <Outlet />;
}
