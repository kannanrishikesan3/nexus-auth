import { UserX } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/use-auth';

export function NotYourDashboardPage() {
  const { logout } = useAuth();

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader className="items-center">
          <UserX className="mb-1 h-8 w-8 text-muted-foreground" />
          <CardTitle>This dashboard isn't for your account</CardTitle>
          <CardDescription>
            Your account is managed by the product you signed up for, which uses Nexus Identity to
            handle sign-in. Log in through that product instead — there's nothing here for you to manage.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={() => logout()}>Log out</Button>
        </CardContent>
      </Card>
    </div>
  );
}
