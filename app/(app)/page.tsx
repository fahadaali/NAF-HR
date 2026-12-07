import Link from "next/link"
import { and, eq } from "drizzle-orm"
import { CalendarX } from "lucide-react"

import { Page } from "@/components/ui/app-shell"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { StatusBadge } from "@/components/common/status-badge"
import { PunchButton } from "@/components/attendance/punch-button"
import { Clock24, Minutes } from "@/components/attendance/bits"
import { RunStatusBadge } from "@/components/payroll/run-status"
import { Money } from "@/components/money"
import { pendingFor } from "@/lib/approvals"
import { describeSubjects, subjectEmployees } from "@/lib/approval-subjects"
import { dayReport, reportScope } from "@/lib/attendance-report"
import { can } from "@/lib/auth/roles"
import { requireUser } from "@/lib/auth/session"
import { scanStats } from "@/lib/card-server"
import {
  expiringDocuments,
  lastPayslip,
  myPending,
  orgPendingCount,
  payrollRunOf,
  recentAudit,
} from "@/lib/dashboard"
import { TEAM_BUCKETS, teamBuckets } from "@/lib/dashboard-core"
import { daysUntil } from "@/lib/expiry"
import { getDb, schema } from "@/lib/db"
import { formatDate, formatDateTime, formatMonth, formatNumber, isolate } from "@/lib/format"
import { annualBalance, leaveTypes } from "@/lib/leave-data"
import { epochDate, todayRiyadh } from "@/lib/time"
import { T } from "@/lib/terms"

const D = T.dashboard

function Num({ value }: { value: number }) {
  return <bdi className="tabular-nums">{formatNumber(value)}</bdi>
}

/** قسمٌ من اللوحة: عنوان ورابط إلى صفحته. */
function Tile({ title, count, href, children }: { title: string; count?: number; href?: string; children: React.ReactNode }) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-lg">
          {title}
          {count !== undefined ? (
            <>
              {" "}(<Num value={count} />)
            </>
          ) : null}
        </CardTitle>
        {href ? (
          <Button asChild variant="ghost" size="sm">
            <Link href={href}>{D.viewAll}</Link>
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">{children}</CardContent>
    </Card>
  )
}

export default async function HomePage() {
  const user = await requireUser()
  const employee = user.employee
  const today = todayRiyadh()
  const year = Number(today.slice(0, 4))
  const month = today.slice(0, 7)
  const db = getDb()

  const seeTeam = can(user.role, "team.view")
  const approve = can(user.role, "team.approve")
  const hr = can(user.role, "employees.manage")
  const audit = can(user.role, "audit.view")

  const [record, types, pending, stats, payslip] = await Promise.all([
    db.query.attendanceRecords.findFirst({
      where: and(eq(schema.attendanceRecords.employeeId, employee.id), eq(schema.attendanceRecords.date, today)),
    }),
    leaveTypes(),
    myPending(employee.id),
    scanStats(30, [employee.id]),
    lastPayslip(employee.id),
  ])
  const annual = types.find((t) => t.kind === "annual")
  const bal = annual ? await annualBalance(employee, annual, year) : null

  const [queue, team, expiring, run, orgPending, events] = await Promise.all([
    approve ? pendingFor(user, subjectEmployees) : Promise.resolve([]),
    seeTeam ? reportScope(user).then((people) => dayReport(people, today, today)) : Promise.resolve(null),
    hr ? expiringDocuments(today) : Promise.resolve(null),
    hr ? payrollRunOf(month) : Promise.resolve(null),
    hr ? orgPendingCount() : Promise.resolve(0),
    audit ? recentAudit() : Promise.resolve([]),
  ])
  const firstQueue = queue.slice(0, 5)
  const queueTypes = ["leave", "request", "attendance_correction"] as const
  const described = new Map(
    (
      await Promise.all(
        queueTypes.map((t) => describeSubjects(t, firstQueue.filter((q) => q.subjectType === t).map((q) => q.subjectId))),
      )
    ).flatMap((m) => [...m]),
  )
  const buckets = team ? teamBuckets(team) : null

  return (
    <Page width="wide">
      <PageHeader title={D.welcome(employee.nameAr)} description={formatDate(today)} />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Tile title={D.mine.attendance} href="/attendance">
          <PunchButton kind={!record?.checkIn ? "in" : !record.checkOut ? "out" : null} />
          {record?.checkIn ? (
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-muted-foreground">{T.attendance.in}</dt>
              <dd>
                <Clock24 at={record.checkIn} />
              </dd>
              <dt className="text-muted-foreground">{T.attendance.out}</dt>
              <dd>
                <Clock24 at={record.checkOut} />
              </dd>
              <dt className="text-muted-foreground">{T.attendance.late}</dt>
              <dd>
                <Minutes value={record.lateMinutes} />
              </dd>
            </dl>
          ) : null}
        </Tile>

        <Tile title={D.mine.leave} href="/leaves">
          {bal ? (
            <>
              <p className="text-3xl font-bold">
                <Num value={bal.available} />
              </p>
              <p className="text-sm text-muted-foreground">{D.mine.leaveUnit}</p>
              {bal.pending ? (
                <p className="text-sm">
                  <bdi className="tabular-nums">{formatNumber(bal.pending)}</bdi> {D.mine.leavePendingUnit}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{D.mine.noAnnual}</p>
          )}
        </Tile>

        <Tile title={D.mine.requests} href="/requests">
          {pending.length === 0 ? (
            <p className="text-sm text-muted-foreground">{D.mine.requestsEmpty}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {pending.slice(0, 4).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2">
                  <Link href={p.href} className="truncate underline-offset-4 hover:underline">
                    {p.title}
                  </Link>
                  <StatusBadge status="pending" />
                </li>
              ))}
            </ul>
          )}
        </Tile>

        <Tile title={D.mine.card} href="/card">
          {employee.cardActive ? (
            <>
              <p className="text-3xl font-bold">
                <Num value={stats.page_open} />
              </p>
              <p className="text-sm text-muted-foreground">{T.card.stats.page_open} · {T.card.stats.range(isolate(formatNumber(30)))}</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{D.mine.cardOff}</p>
          )}
        </Tile>

        <Tile title={D.mine.payslip} href="/payslips">
          {payslip ? (
            <>
              <p className="text-3xl font-bold">
                <Money value={payslip.net / 100} />
              </p>
              <p className="text-sm text-muted-foreground">
                <bdi>{formatMonth(`${payslip.month}-01`)}</bdi>
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{D.mine.payslipEmpty}</p>
          )}
        </Tile>
      </div>

      {approve || buckets ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {approve ? (
            <Tile title={D.team.approvals} count={queue.length} href="/approvals">
              {firstQueue.length === 0 ? (
                <EmptyState text={T.approvals.empty} />
              ) : (
                <ul className="flex flex-col gap-3">
                  {firstQueue.map((q) => {
                    const s = described.get(q.subjectId)
                    return (
                      <li key={q.id} className="flex flex-col">
                        <span className="font-medium">{s?.employeeName}</span>
                        <span className="text-sm text-muted-foreground">
                          {s?.title}
                          {s?.startDate ? (
                            <>
                              {" · "}
                              <bdi>{formatDate(s.startDate)}</bdi>
                            </>
                          ) : null}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Tile>
          ) : null}

          {buckets && team ? (
            <Tile title={hr ? D.team.allToday : D.team.today} href="/attendance/report">
              {team.length === 0 ? (
                <p className="text-sm text-muted-foreground">{D.team.empty}</p>
              ) : (
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {TEAM_BUCKETS.map((b) => (
                    <div key={b} className="rounded-md border border-border p-3">
                      <dt className="text-sm text-muted-foreground">{D.team[b]}</dt>
                      <dd className="text-2xl font-bold">
                        <Num value={buckets[b]} />
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </Tile>
          ) : null}
        </div>
      ) : null}

      {hr && expiring ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <div className="md:col-span-2">
            <Tile title={D.hr.expiring} count={expiring.total} href="/employees">
              {expiring.rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">{D.hr.expiringEmpty}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {expiring.rows.map((r) => {
                    const left = daysUntil(today, r.date)
                    return (
                      <li key={`${r.kind}-${r.ref}-${r.date}`} className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <Link href={`/employees/${r.employeeId}`} className="font-medium underline-offset-4 hover:underline">
                            {r.employeeName}
                          </Link>
                          <span className="text-muted-foreground"> · {r.title ?? D.hr.kinds[r.kind]}</span>
                        </span>
                        <span className="flex items-center gap-2 text-sm">
                          <bdi className="tabular-nums">{formatDate(r.date)}</bdi>
                          {left < 0 ? (
                            <Badge variant="default">
                              <CalendarX aria-hidden="true" />
                              {D.hr.expired}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">{D.hr.daysLeft(left, isolate(formatNumber(left)))}</span>
                          )}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </Tile>
          </div>
          <div className="flex flex-col gap-4">
            <Tile title={D.hr.payroll} href={run ? `/payroll/${month}` : "/payroll"}>
              {run ? (
                <div className="flex flex-col gap-2">
                  <bdi>{formatMonth(`${month}-01`)}</bdi>
                  <RunStatusBadge status={run.status} />
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{D.hr.payrollNone}</p>
              )}
            </Tile>
            <Tile title={D.hr.pending} href="/approvals">
              <p className="text-3xl font-bold">
                <Num value={orgPending} />
              </p>
            </Tile>
          </div>
        </div>
      ) : null}

      {audit ? (
        <div className="mt-6">
          <Tile title={D.admin.recent} href="/audit">
            {events.length === 0 ? (
              <EmptyState text={T.empty.auditLog} />
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {events.map((e) => (
                  <li key={e.id} className="flex flex-wrap gap-x-3">
                    <bdi className="tabular-nums text-muted-foreground">{formatDateTime(epochDate(e.createdAt))}</bdi>
                    <span>{e.actorName ?? <bdi>{e.actorId}</bdi>}</span>
                    <bdi>{e.action}</bdi>
                  </li>
                ))}
              </ul>
            )}
          </Tile>
        </div>
      ) : null}
    </Page>
  )
}
