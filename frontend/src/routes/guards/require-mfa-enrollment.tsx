import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';

/**
 * Enforces the organization's "Require MFA for admin roles" setting (Admin → Auth Settings).
 *
 * The session is deliberately issued even when enrollment is outstanding — the person needs a login
 * to reach the setup page at all, and blocking it outright would lock out the very admin who just
 * turned the policy on. So the gate lives here instead: nothing but MFA setup is reachable until
 * they enroll. `mfaEnrollmentRequired` is re-derived by the server on every /me call, so reloading
 * or opening a new tab doesn't get around it.
 */
const ALLOWED_WHILE_UNENROLLED = ['/dashboard/security', '/dashboard/profile'];

export function RequireMfaEnrollment() {
  const { user } = useAuth();
  const location = useLocation();

  if (user?.mfaEnrollmentRequired && !ALLOWED_WHILE_UNENROLLED.includes(location.pathname)) {
    return <Navigate to="/dashboard/security?enroll=required" replace />;
  }
  return <Outlet />;
}
