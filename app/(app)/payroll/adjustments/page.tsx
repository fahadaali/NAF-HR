import { and, asc, eq } from "drizzle-orm"
import { Trash2 } from "lucide-react"

import { Page } from "@/components/ui/app-shell"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input as PlainInput } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input, Select } from "@/components/common/controls"
import { ActionForm, FormField, SubmitBar } from "@/components/common/action-form"
import { EmptyState } from "@/components/common/empty-state"
import { Forbidden } from "@/components/common/forbidden"
import { PageHeader } from "@/components/common/page-header"
import { Money } from "@/components/money"
import { addAdjustment, removeAdjustment } from "@/lib/actions/payroll"
import { userWith } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { formatMonth } from "@/lib/format"
import { todayRiyadh } from "@/lib/time"
import { T } from "@/lib/terms"

const P = T.payroll
const A = P.adjustments

/** بنود الشهر اليدوية: مكافأة، سلفة، أي إضافة أو خصم. تدخل المسير عند احتسابه. */
export default async function AdjustmentsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { allowed } = await userWith("payroll.manage")
  if (!allowed) return <Page><Forbidden /></Page>

  const q = await searchParams
  const month = q.month && /^\d{4}-\d{2}$/.test(q.month) ? q.month : todayRiyadh().slice(0, 7)
  const db = getDb()
  const [employees, rows] = await Promise.all([
    db
      .select({ id: schema.employees.id, name: schema.employees.nameAr })
      .from(schema.employees)
      .where(eq(schema.employees.status, "active"))
      .orderBy(asc(schema.employees.nameAr)),
    db
      .select({ a: schema.payrollAdjustments, name: schema.employees.nameAr })
      .from(schema.payrollAdjustments)
      .innerJoin(schema.employees, eq(schema.employees.id, schema.payrollAdjustments.employeeId))
      .where(and(eq(schema.payrollAdjustments.month, month)))
      .orderBy(asc(schema.employees.nameAr)),
  ])

  return (
    <Page width="wide">
      <PageHeader title={A.title} description={A.hint} />
      <div className="flex flex-col gap-6">
        <Card>
          <CardContent className="pt-6">
            <form method="get" className="flex items-end gap-2">
              <div className="flex flex-col gap-2">
                <label htmlFor="adj-month" className="text-sm font-medium">
                  {P.month}
                </label>
                <PlainInput id="adj-month" name="month" type="month" defaultValue={month} />
              </div>
              <Button type="submit" variant="outline">
                {T.attendance.report.show}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{A.add}</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm action={addAdjustment}>
              <input type="hidden" name="month" value={month} />
              <div className="grid gap-4 sm:grid-cols-4">
                <FormField name="employeeId" label={A.employee}>
                  <Select id="employeeId" name="employeeId" defaultValue="">
                    <option value="" disabled>
                      {A.employee}
                    </option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField name="kind" label={A.kind}>
                  <Select id="kind" name="kind" defaultValue="addition">
                    <option value="addition">{A.addition}</option>
                    <option value="deduction">{A.deduction}</option>
                  </Select>
                </FormField>
                <FormField name="label" label={A.label}>
                  <Input id="label" name="label" />
                </FormField>
                <FormField name="amount" label={A.amount}>
                  <Input id="amount" name="amount" type="number" min={0} step="0.01" dir="ltr" />
                </FormField>
              </div>
              <SubmitBar label={A.add} pendingLabel={T.loading.saving} />
            </ActionForm>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <bdi className="tabular-nums">{formatMonth(`${month}-01`)}</bdi>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {rows.length === 0 ? (
              <EmptyState text={A.empty} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{A.employee}</TableHead>
                    <TableHead>{A.kind}</TableHead>
                    <TableHead>{A.label}</TableHead>
                    <TableHead>{A.amount}</TableHead>
                    <TableHead>
                      <span className="sr-only">{T.actions.delete}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map(({ a, name }) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-medium">{name}</TableCell>
                      <TableCell>{a.kind === "addition" ? A.addition : A.deduction}</TableCell>
                      <TableCell>{a.label}</TableCell>
                      <TableCell>
                        <Money value={a.amount / 100} />
                      </TableCell>
                      <TableCell>
                        <ActionForm action={removeAdjustment.bind(null, a.id)}>
                          <SubmitBar label={T.actions.delete} pendingLabel={T.loading.saving} variant="ghost" size="sm" icon={<Trash2 aria-hidden="true" />} />
                        </ActionForm>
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
