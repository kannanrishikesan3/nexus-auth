import { Link, useLocation } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function VerifyEmailNoticePage() {
  const location = useLocation();
  const email = (location.state as { email?: string } | null)?.email;

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-sm text-center">
        <CardHeader className="items-center">
          <MailCheck className="mb-1 h-8 w-8 text-primary" />
          <CardTitle>Check your inbox</CardTitle>
          <CardDescription>
            {email ? <>We sent a verification link to <strong>{email}</strong>.</> : 'We sent you a verification link.'}
            {' '}Click it to activate your account — you'll be logged in automatically.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link to="/login" className="text-sm text-primary hover:underline">Back to login</Link>
        </CardContent>
      </Card>
    </div>
  );
}
