import Link from "next/link"
import { and, asc, desc, eq, gte, inArray, lte, or } from "drizzle-orm"
import { Pencil, Plus } from "lucide-react"

import { Page } from "@/components/ui/app-shell"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input as FieldInput, Select as FieldSelect, Textarea } from "@/components/common/controls"
import { ActionForm, FormField, SubmitBar } from "@/components/common/action-form"
import { EmptyState } from "@/components/common/empty-state"
import { Forbidden } from "@/components/common/forbidden"
import { PageHeader } from "@/components/common/page-header"
import { StatusBadge } from "@/components/common/status-badge"
import { Clock24, Minutes, OutsideBadge } from "@/components/attendance/bits"
import { saveAttendanceRecord } from "@/lib/actions/attendance"
import { userWith } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { isDate } from "@/lib/forms"
import { formatDate, formatDateTime, formatTime } from "@/lib/format"
import { epochDate, todayRiyadh } from "@/lib/time"
import { T } from "@/lib/terms"

const A = T.attendance
const L = A.log
const STATUSES = ["present", "absent", "leave", "holiday", "weekend"] as const
const SOURCES = ["mobile", "correction", "system", "admin"] as const
const HREF = "/attendance/log"
/** سقف الصفوف المعروضة: الفترة الواسعة تُضيَّق بالفلاتر لا تُعرض كلها. */
const LIMIT = 500

type Params = { employee?: string; from?: string; to?: string; status?: string; source?: string; outside?: string; edit?: string; add?: string }
type AttendanceRecord = typeof schema.attendanceRecords.$inferSelect

/** سجلّ الحضور — naf-terms.md §١٦-١٨: كل التسجيلات، وتعديلها بسبب. للموارد البشرية والمسؤول. */
export default async function AttendanceLogPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { allowed } = await userWith("attendance.manage")
  if (!allowed) return <Page><Forbidden /></Page>

  const p = await searchParams
  const today = todayRiyadh()
  const from = p.from && isDate(p.from) ? p.from : `${today.slice(0, 7)}-01`
  const to = p.to && isDate(p.to) ? p.to : today
  const status = (STATUSES as readonly string[]).includes(p.status ?? "") ? p.status! : ""
  const source = (SOURCES as readonly string[]).includes(p.source ?? "") ? p.source! : ""
  const outside = p.outside === "1"

  const db = getDb()
  const R = schema.attendanceRecords
  const where = and(
    gte(R.date, from),
    lte(R.date, to),
    p.employee ? eq(R.employeeId, p.employee) : undefined,
    status ? eq(R.status, status) : undefined,
    source ? eq(R.source, source) : undefined,
    outside ? or(eq(R.inOutside, 1), eq(R.outOutside, 1)) : undefined,
  )
  const [employees, rows, editing] = await Promise.all([
    db.select({ id: schema.employees.id, nameAr: schema.employees.nameAr }).from(schema.employees).orderBy(asc(schema.employees.nameAr)),
    db.select().from(R).where(where).orderBy(desc(R.date)).limit(LIMIT),
    p.edit ? db.query.attendanceRecords.findFirst({ where: eq(R.id, p.edit) }) : Promise.resolve(undefined),
  ])
  const names = new Map(employees.map((e) => [e.id, e.nameAr]))
  const query = new URLSearchParams(Object.entries({ employee: p.employee, from, to, status, source, outside: outside ? "1" : "" }).filter(([, v]) => v) as [string, string][])
  const back = `${HREF}?${query}`

  return (
    <Page width="wide">
      <PageHeader
        title={L.title}
        description={L.description}
        actions={
          <Button asChild variant="outline">
            <Link href={`${back}&add=1`}>
              <Plus aria-hidden="true" />
              {L.add}
            </Link>
          </Button>
        }
      />
      <div className="flex flex-col gap-6">
        {editing || p.add ? (
          <Card>
            <CardHeader>
              <CardTitle>{editing ? L.edit : L.add}</CardTitle>
              <CardDescription>
                {editing ? (
                  <>
                    {names.get(editing.employeeId)} · <bdi className="tabular-nums">{formatDate(editing.date)}</bdi>
                  </>
                ) : (
                  L.hint
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-6">
              <RecordForm key={editing?.id ?? "new"} record={editing ?? null} employees={employees} today={today} />
              {editing ? <History recordId={editing.id} /> : null}
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardContent className="pt-6">
            <form method="get" className="flex flex-wrap items-end gap-4">
              <Filter id="f-employee" label={T.attendance.report.employee}>
                <Select id="f-employee" name="employee" defaultValue={p.employee ?? ""}>
                  <option value="">{L.allEmployees}</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nameAr}
                    </option>
                  ))}
                </Select>
              </Filter>
              <Filter id="f-from" label={L.from}>
                <Input id="f-from" name="from" type="date" defaultValue={from} />
              </Filter>
              <Filter id="f-to" label={L.to}>
                <Input id="f-to" name="to" type="date" defaultValue={to} />
              </Filter>
              <Filter id="f-status" label={T.fields.status}>
                <Select id="f-status" name="status" defaultValue={status}>
                  <option value="">{L.allStatuses}</option>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {A.status[s]}
                    </option>
                  ))}
                </Select>
              </Filter>
              <Filter id="f-source" label={A.source.title}>
                <Select id="f-source" name="source" defaultValue={source}>
                  <option value="">{L.allSources}</option>
                  {SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {A.source[s]}
                    </option>
                  ))}
                </Select>
              </Filter>
              <label className="flex h-10 items-center gap-2 text-sm">
                <input type="checkbox" name="outside" value="1" defaultChecked={outside} className="size-4 accent-primary" />
                {L.outsideOnly}
              </label>
              <Button type="submit" variant="outline">
                {A.report.show}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            {rows.length === 0 ? (
              <EmptyState text={L.empty} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{A.report.employee}</TableHead>
                    <TableHead>{A.date}</TableHead>
                    <TableHead>{A.in}</TableHead>
                    <TableHead>{A.out}</TableHead>
                    <TableHead>{A.late}</TableHead>
                    <TableHead>{A.early}</TableHead>
                    <TableHead>{T.fields.status}</TableHead>
                    <TableHead>{A.source.title}</TableHead>
                    <TableHead>
                      <span className="sr-only">{L.edit}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id} aria-current={r.id === editing?.id ? "true" : undefined}>
                      <TableCell className="font-medium">{names.get(r.employeeId) ?? "—"}</TableCell>
                      <TableCell>
                        <bdi className="tabular-nums">{formatDate(r.date)}</bdi>
                      </TableCell>
                      <TableCell>
                        <Clock24 at={r.checkIn} />
                      </TableCell>
                      <TableCell>
                        <Clock24 at={r.checkOut} />
                      </TableCell>
                      <TableCell>
                        <Minutes value={r.lateMinutes} />
                      </TableCell>
                      <TableCell>
                        <Minutes value={r.earlyMinutes} />
                      </TableCell>
                      <TableCell>
                        {/* «خارج النطاق» وسمٌ ثانوي على السجلّ لا حالة يوم (§١٦-٣)، فيقع تحت الحالة */}
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge status={r.status} />
                          {r.inOutside || r.outOutside ? <OutsideBadge /> : null}
                        </div>
                      </TableCell>
                      <TableCell>{A.source[r.source as (typeof SOURCES)[number]] ?? r.source}</TableCell>
                      <TableCell>
                        <Button asChild variant="ghost" size="sm">
                          <Link href={`${back}&edit=${r.id}`}>
                            <Pencil aria-hidden="true" />
                            {T.actions.edit}
                          </Link>
                        </Button>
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

function Filter({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
    </div>
  )
}

/** «HH:MM» لحقل الوقت من لحظةٍ بالثواني، بتوقيت الرياض. */
function timeValue(at: number | null): string {
  return at === null ? "" : formatTime(epochDate(at))
}

function RecordForm({
  record,
  employees,
  today,
}: {
  record: AttendanceRecord | null
  employees: { id: string; nameAr: string }[]
  today: string
}) {
  const p = record?.id ?? "new"
  return (
    <ActionForm action={saveAttendanceRecord.bind(null, record?.id ?? null)} keepValues={Boolean(record)}>
      {record ? <p className="text-sm text-muted-foreground">{L.hint}</p> : null}
      <div className="grid gap-4 @workspace-grid:grid-cols-3">
        {record ? null : (
          <>
            <FormField name="employeeId" label={A.report.employee} htmlFor={`${p}-employee`}>
              <FieldSelect id={`${p}-employee`} name="employeeId" defaultValue="">
                <option value="" disabled>
                  {A.report.employee}
                </option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nameAr}
                  </option>
                ))}
              </FieldSelect>
            </FormField>
            <FormField name="date" label={A.date} htmlFor={`${p}-date`}>
              <FieldInput id={`${p}-date`} name="date" type="date" max={today} defaultValue={today} />
            </FormField>
          </>
        )}
        <FormField name="status" label={T.fields.status} htmlFor={`${p}-status`}>
          <FieldSelect id={`${p}-status`} name="status" defaultValue={record?.status ?? "present"}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {A.status[s]}
              </option>
            ))}
          </FieldSelect>
        </FormField>
        <FormField name="inTime" label={A.correction.inTime} htmlFor={`${p}-in`}>
          <FieldInput id={`${p}-in`} name="inTime" type="time" defaultValue={timeValue(record?.checkIn ?? null)} />
        </FormField>
        <FormField name="outTime" label={A.correction.outTime} htmlFor={`${p}-out`}>
          <FieldInput id={`${p}-out`} name="outTime" type="time" defaultValue={timeValue(record?.checkOut ?? null)} />
        </FormField>
      </div>
      <FormField name="reason" label={L.reason} htmlFor={`${p}-reason`}>
        <Textarea id={`${p}-reason`} name="reason" rows={2} />
      </FormField>
      <SubmitBar label={record ? T.actions.save : L.add} pendingLabel={T.loading.saving} />
    </ActionForm>
  )
}

/** تعديلات السجلّ من سجلّ التدقيق: من عدّل ومتى ولماذا. */
async function History({ recordId }: { recordId: string }) {
  const db = getDb()
  const entries = await db
    .select()
    .from(schema.auditLog)
    .where(and(eq(schema.auditLog.entity, "attendance_record"), eq(schema.auditLog.entityId, recordId), inArray(schema.auditLog.action, ["attendance.edit", "attendance.add"])))
    .orderBy(desc(schema.auditLog.createdAt))
  const actors = [...new Set(entries.map((e) => e.actorId).filter((a): a is string => Boolean(a)))]
  const members = actors.length
    ? await db.select({ id: schema.members.userId, name: schema.members.displayName }).from(schema.members).where(inArray(schema.members.userId, actors))
    : []
  const names = new Map(members.map((m) => [m.id, m.name]))
  const reasonOf = (after: string | null) => {
    try {
      return (JSON.parse(after ?? "{}") as { reason?: string }).reason ?? ""
    } catch {
      return ""
    }
  }
  return (
    <section aria-labelledby="history-title" className="flex flex-col gap-2">
      <h3 id="history-title" className="font-semibold">
        {L.history}
      </h3>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">{L.historyEmpty}</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-col gap-1 rounded-md border border-border p-4 text-sm">
              <span className="text-muted-foreground">
                {(e.actorId && names.get(e.actorId)) ?? "—"} · <bdi className="tabular-nums">{formatDateTime(epochDate(e.createdAt))}</bdi>
              </span>
              <span>{reasonOf(e.after)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
