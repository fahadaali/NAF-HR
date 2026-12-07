import Link from "next/link"
import { desc } from "drizzle-orm"
import { ListPlus, Settings } from "lucide-react"

import { Page } from "@/components/ui/app-shell"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/common/controls"
import { ActionForm, FormField, SubmitBar } from "@/components/common/action-form"
import { EmptyState } from "@/components/common/empty-state"
import { Forbidden } from "@/components/common/forbidden"
import { PageHeader } from "@/components/common/page-header"
import { RunStatusBadge } from "@/components/payroll/run-status"
import { Money } from "@/components/money"
import { createRun } from "@/lib/actions/payroll"
import { userWith } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { formatMonth } from "@/lib/format"
import { todayRiyadh } from "@/lib/time"
import { T } from "@/lib/terms"

const P = T.payroll

export default async function PayrollPage() {
  const { allowed } = await userWith("payroll.manage")
  if (!allowed) return <Page><Forbidden /></Page>

  const runs = await getDb().select().from(schema.payrollRuns).orderBy(desc(schema.payrollRuns.month))

  return (
    <Page width="wide">
      <PageHeader
        title={P.title}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/payroll/adjustments">
                <ListPlus aria-hidden="true" />
                {P.adjustments.title}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/payroll/settings">
                <Settings aria-hidden="true" />
                {P.settings.title}
              </Link>
            </Button>
          </>
        }
      />
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>{P.create}</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm action={createRun}>
              <FormField name="month" label={P.month} className="max-w-80">
                <Input id="month" name="month" type="month" defaultValue={todayRiyadh().slice(0, 7)} />
              </FormField>
              <SubmitBar label={P.create} pendingLabel={T.loading.generating} />
            </ActionForm>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{P.runs}</CardTitle>
          </CardHeader>
          <CardContent>
            {runs.length === 0 ? (
              <EmptyState text={P.empty} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{P.month}</TableHead>
                    <TableHead>{T.fields.status}</TableHead>
                    <TableHead>{P.totalNet}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {runs.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <Link href={`/payroll/${r.month}`} className="font-medium text-primary-strong hover:underline">
                          <bdi className="tabular-nums">{formatMonth(`${r.month}-01`)}</bdi>
                        </Link>
                      </TableCell>
                      <TableCell>
                        <RunStatusBadge status={r.status} />
                      </TableCell>
                      <TableCell>
                        <Money value={r.totalNet / 100} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </Page>
  )
}
