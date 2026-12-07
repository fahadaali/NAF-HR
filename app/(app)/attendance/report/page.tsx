import { FileOutput } from "lucide-react"

import { Page } from "@/components/ui/app-shell"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input as FieldInput } from "@/components/common/controls"
import { ActionForm, FormField, SubmitBar } from "@/components/common/action-form"
import { EmptyState } from "@/components/common/empty-state"
import { Forbidden } from "@/components/common/forbidden"
import { PageHeader } from "@/components/common/page-header"
import { StatusBadge } from "@/components/common/status-badge"
import { Clock24, Minutes, OutsideBadge } from "@/components/attendance/bits"
import { closeDayAction } from "@/lib/actions/attendance"
import { dayReport, monthReport, reportScope } from "@/lib/attendance-report"
import { can } from "@/lib/auth/roles"
import { userWith } from "@/lib/auth/session"
import { isDate } from "@/lib/forms"
import { formatDate, formatMonth, formatNumber } from "@/lib/format"
import { addDays } from "@/lib/leave"
import { todayRiyadh } from "@/lib/time"
import { T } from "@/lib/terms"

const A = T.attendance
const R = A.report

/** تقرير الحضور: يومٌ بعينه أو ملخص شهر. المدير لفريقه، والموارد البشرية للجميع. */
export default async function AttendanceReportPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; month?: string }>
}) {
  const { user, allowed } = await userWith("team.view")
  if (!allowed) return <Page><Forbidden /></Page>

  const params = await searchParams
  const today = todayRiyadh()
  const month = params.month && /^\d{4}-\d{2}$/.test(params.month) ? params.month : null
  const date = !month && params.date && isDate(params.date) ? params.date : today
  const employees = await reportScope(user)
  const manage = can(user.role, "attendance.manage")
  const exportHref = month ? `/api/attendance/export?month=${month}` : `/api/attendance/export?date=${date}`

  return (
    <Page width="wide">
      <PageHeader
        title={R.title}
        actions={
          <Button asChild variant="outline">
            <a href={exportHref}>
              <FileOutput aria-hidden="true" />
              {T.actions.export}
            </a>
          </Button>
        }
      />

      <div className="flex flex-col gap-6">
        <Card>
          <CardContent className="flex flex-wrap items-end gap-6 pt-6">
            <form method="get" className="flex items-end gap-2">
              <div className="flex flex-col gap-2">
                <label htmlFor="r-date" className="text-sm font-medium">
                  {R.day}
                </label>
                <Input id="r-date" name="date" type="date" defaultValue={month ? "" : date} />
              </div>
              <Button type="submit" variant="outline">
                {R.show}
              </Button>
            </form>
            <form method="get" className="flex items-end gap-2">
              <div className="flex flex-col gap-2">
                <label htmlFor="r-month" className="text-sm font-medium">
                  {R.monthView}
                </label>
                <Input id="r-month" name="month" type="month" defaultValue={month ?? today.slice(0, 7)} />
              </div>
              <Button type="submit" variant="outline">
                {R.show}
              </Button>
            </form>
          </CardContent>
        </Card>

        {month ? <MonthTable rows={await monthReport(employees, month)} month={month} /> : <DayTable rows={await dayReport(employees, date, today)} date={date} />}

        {manage ? (
          <Card>
            <CardHeader>
              <CardTitle>{R.close}</CardTitle>
            </CardHeader>
            <CardContent>
              <ActionForm action={closeDayAction}>
                <p className="text-sm text-muted-foreground">{R.closeHint}</p>
                <FormField name="date" label={A.date} htmlFor="close-date" className="max-w-xs">
                  <FieldInput id="close-date" name="date" type="date" max={addDays(today, -1)} defaultValue={addDays(today, -1)} />
                </FormField>
                <SubmitBar label={R.close} pendingLabel={T.loading.saving} />
              </ActionForm>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </Page>
  )
}

function DayTable({ rows, date }: { rows: Awaited<ReturnType<typeof dayReport>>; date: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <bdi className="tabular-nums">{formatDate(date)}</bdi>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyState text={R.empty} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{R.employee}</TableHead>
                <TableHead>{T.fields.status}</TableHead>
                <TableHead>{A.in}</TableHead>
                <TableHead>{A.out}</TableHead>
                <TableHead>{A.late}</TableHead>
                <TableHead>{A.early}</TableHead>
                <TableHead>{A.location}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ employee: e, record: r, status }) => (
                <TableRow key={e.id}>
                  <TableCell className="font-medium">{e.nameAr}</TableCell>
                  <TableCell>{status ? <StatusBadge status={status} /> : <span className="text-muted-foreground">—</span>}</TableCell>
                  <TableCell>
                    <Clock24 at={r?.checkIn ?? null} />
                  </TableCell>
                  <TableCell>
                    <Clock24 at={r?.checkOut ?? null} />
                  </TableCell>
                  <TableCell>
                    <Minutes value={r?.lateMinutes ?? 0} />
                  </TableCell>
                  <TableCell>
                    <Minutes value={r?.earlyMinutes ?? 0} />
                  </TableCell>
                  <TableCell>{r && (r.inOutside || r.outOutside) ? <OutsideBadge /> : null}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}

function MonthTable({ rows, month }: { rows: Awaited<ReturnType<typeof monthReport>>; month: string }) {
  const n = (v: number) => <bdi className="tabular-nums">{formatNumber(v)}</bdi>
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <bdi className="tabular-nums">{formatMonth(`${month}-01`)}</bdi>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyState text={R.empty} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{R.employee}</TableHead>
                <TableHead>{R.presentDays}</TableHead>
                <TableHead>{R.absentDays}</TableHead>
                <TableHead>{R.leaveDays}</TableHead>
                <TableHead>{R.lateTotal}</TableHead>
                <TableHead>{R.earlyTotal}</TableHead>
                <TableHead>{R.outsideCount}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.employee.id}>
                  <TableCell className="font-medium">{r.employee.nameAr}</TableCell>
                  <TableCell>{n(r.present)}</TableCell>
                  <TableCell>{n(r.absent)}</TableCell>
                  <TableCell>{n(r.leave)}</TableCell>
                  <TableCell>{n(r.late)}</TableCell>
                  <TableCell>{n(r.early)}</TableCell>
                  <TableCell>{n(r.outside)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
