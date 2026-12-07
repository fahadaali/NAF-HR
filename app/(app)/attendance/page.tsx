import Link from "next/link"
import { and, desc, eq, gte } from "drizzle-orm"
import { MapPin, Send, Settings, Table2 } from "lucide-react"

import { Page } from "@/components/ui/app-shell"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input, Select, Textarea } from "@/components/common/controls"
import { ActionForm, FormField, SubmitBar } from "@/components/common/action-form"
import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { StatusBadge } from "@/components/common/status-badge"
import { PunchButton } from "@/components/attendance/punch-button"
import { Clock24, Minutes, OutsideBadge } from "@/components/attendance/bits"
import { requestCorrection } from "@/lib/actions/attendance"
import { can } from "@/lib/auth/roles"
import { requireUser } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { formatDate } from "@/lib/format"
import { shiftFor } from "@/lib/attendance-server"
import { todayRiyadh } from "@/lib/time"
import { T } from "@/lib/terms"

const A = T.attendance

export default async function AttendancePage() {
  const user = await requireUser()
  const employee = user.employee
  const today = todayRiyadh()
  const monthStart = `${today.slice(0, 7)}-01`
  const db = getDb()

  const [shift, offices, month, corrections] = await Promise.all([
    shiftFor(employee),
    db.select().from(schema.officeLocations),
    db
      .select()
      .from(schema.attendanceRecords)
      .where(and(eq(schema.attendanceRecords.employeeId, employee.id), gte(schema.attendanceRecords.date, monthStart)))
      .orderBy(desc(schema.attendanceRecords.date)),
    db
      .select()
      .from(schema.attendanceCorrections)
      .where(eq(schema.attendanceCorrections.employeeId, employee.id))
      .orderBy(desc(schema.attendanceCorrections.createdAt))
      .limit(10),
  ])
  const officeName = new Map(offices.map((o) => [o.id, o.name]))
  const record = month.find((r) => r.date === today)
  const manage = can(user.role, "attendance.manage")
  const seeTeam = can(user.role, "team.view")

  return (
    <Page width="wide">
      <PageHeader
        title={A.title}
        actions={
          <>
            {seeTeam ? (
              <Button asChild variant="outline">
                <Link href="/attendance/report">
                  <Table2 aria-hidden="true" />
                  {A.report.title}
                </Link>
              </Button>
            ) : null}
            {manage ? (
              <>
                <Button asChild variant="outline">
                  <Link href="/attendance/locations">
                    <MapPin aria-hidden="true" />
                    {A.locations.title}
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/attendance/shifts">
                    <Settings aria-hidden="true" />
                    {A.shifts.title}
                  </Link>
                </Button>
              </>
            ) : null}
          </>
        }
      />

      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>
              {A.today} · <bdi>{formatDate(today)}</bdi>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <p className="text-sm text-muted-foreground">
              {A.shifts.title}: <bdi className="tabular-nums">{shift.startTime}</bdi> – <bdi className="tabular-nums">{shift.endTime}</bdi>
            </p>
            <PunchButton kind={!record?.checkIn ? "in" : !record.checkOut ? "out" : null} />
            {record?.checkIn ? (
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Stat label={A.in}>
                  <Clock24 at={record.checkIn} />
                </Stat>
                <Stat label={A.out}>
                  <Clock24 at={record.checkOut} />
                </Stat>
                <Stat label={A.late}>
                  <Minutes value={record.lateMinutes} />
                </Stat>
                <Stat label={A.location}>
                  {record.inOutside ? (
                    <OutsideBadge />
                  ) : (
                    <span>{(record.inLocationId && officeName.get(record.inLocationId)) || "—"}</span>
                  )}
                </Stat>
              </dl>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{A.month}</CardTitle>
          </CardHeader>
          <CardContent>
            {month.length === 0 ? (
              <EmptyState text={A.monthEmpty} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{A.date}</TableHead>
                    <TableHead>{T.fields.status}</TableHead>
                    <TableHead>{A.in}</TableHead>
                    <TableHead>{A.out}</TableHead>
                    <TableHead>{A.late}</TableHead>
                    <TableHead>{A.early}</TableHead>
                    <TableHead>{A.location}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {month.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <bdi className="tabular-nums">{formatDate(r.date)}</bdi>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={r.status} />
                      </TableCell>
                      <TableCell>
                        <Clock24 at={r.checkIn} />
                      </TableCell>
                      <TableCell>
                        {r.checkIn && !r.checkOut && r.date < today ? (
                          <span className="text-muted-foreground">{A.noCheckOut}</span>
                        ) : (
                          <Clock24 at={r.checkOut} />
                        )}
                      </TableCell>
                      <TableCell>
                        <Minutes value={r.lateMinutes} />
                      </TableCell>
                      <TableCell>
                        <Minutes value={r.earlyMinutes} />
                      </TableCell>
                      <TableCell>{r.inOutside || r.outOutside ? <OutsideBadge /> : null}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{A.correction.title}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <ActionForm action={requestCorrection}>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField name="date" label={A.date}>
                  <Input id="date" name="date" type="date" max={today} />
                </FormField>
                <FormField name="kind" label={A.correction.kind}>
                  <Select id="kind" name="kind" defaultValue="both">
                    <option value="both">{A.correction.both}</option>
                    <option value="check_in">{A.correction.checkIn}</option>
                    <option value="check_out">{A.correction.checkOut}</option>
                  </Select>
                </FormField>
                <FormField name="inTime" label={A.correction.inTime}>
                  <Input id="inTime" name="inTime" type="time" />
                </FormField>
                <FormField name="outTime" label={A.correction.outTime}>
                  <Input id="outTime" name="outTime" type="time" />
                </FormField>
                <FormField name="reason" label={A.correction.reason} className="sm:col-span-2">
                  <Textarea id="reason" name="reason" rows={2} />
                </FormField>
              </div>
              <SubmitBar label={T.actions.send} pendingLabel={T.loading.sending} icon={<Send aria-hidden="true" />} />
            </ActionForm>

            {corrections.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{A.date}</TableHead>
                    <TableHead>{A.in}</TableHead>
                    <TableHead>{A.out}</TableHead>
                    <TableHead>{T.fields.status}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {corrections.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell>
                        <bdi className="tabular-nums">{formatDate(c.date)}</bdi>
                      </TableCell>
                      <TableCell>
                        <Clock24 at={c.checkIn} />
                      </TableCell>
                      <TableCell>
                        <Clock24 at={c.checkOut} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={c.status} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </Page>
  )
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold">{children}</dd>
    </div>
  )
}
