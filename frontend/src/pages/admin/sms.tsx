import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { MessageSquare } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState } from '@/components/empty-state';
import { PageSpinner } from '@/components/spinner';
import { templatesApi } from '@/api/templates';

export function SmsPage() {
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'sms'], queryFn: () => templatesApi.sms() });

  return (
    <div>
      <PageHeader title="SMS" description={<>SMS templates (type prefixed <code>sms_</code>). Edit them from <Link to="/admin/templates" className="text-primary hover:underline">Templates</Link>.</>} />
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <PageSpinner />
          ) : !data?.data.length ? (
            <div className="p-6">
              <EmptyState icon={MessageSquare} title="No SMS templates configured" description="Create one from Templates with a type starting with sms_." />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Type</TableHead>
                  <TableHead>Subject</TableHead>
                  <TableHead>Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.map((tpl) => (
                  <TableRow key={tpl.id}>
                    <TableCell className="font-mono text-xs">{tpl.type}</TableCell>
                    <TableCell>{tpl.subject}</TableCell>
                    <TableCell>{new Date(tpl.updatedAt).toLocaleDateString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
