import { Link } from 'react-router-dom';
import { LifeBuoy, BookOpen, Mail } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export function SupportPage() {
  return (
    <div>
      <PageHeader title="Support" description="Get help without leaving the app." />
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <BookOpen className="mb-1 h-5 w-5 text-primary" />
            <CardTitle>Documentation</CardTitle>
            <CardDescription>API reference and integration guides.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" asChild>
              <Link to="/docs">Browse docs</Link>
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Mail className="mb-1 h-5 w-5 text-primary" />
            <CardTitle>Contact support</CardTitle>
            <CardDescription>Reach our team for account or billing help.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" asChild>
              <Link to="/contact">Open contact form</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
      <div className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
        <LifeBuoy className="h-4 w-4" /> Average response time: under 4 business hours.
      </div>
    </div>
  );
}
