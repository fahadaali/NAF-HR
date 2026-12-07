import Link from "next/link"
import { desc, eq } from "drizzle-orm"
import { ChartGantt, Paperclip, Send, Settings } from "lucide-react"

import { Page } from "@/components/ui/app-shell"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/common/controls"
import { Select } from "@/components/common/controls"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/common/controls"
import { ActionForm, FormField, SubmitBar } from "@/components/common/action-form"
import { Days } from "@/components/common/days"
import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { StatusBadge } from "@/components/common/status-badge"
import { cancelLeave, submitLeave } from "@/lib/actions/leaves"
import { can } from "@/lib/auth/roles"
import { requireUser } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { formatDate } from "@/lib/format"
import { SICK_TOTAL } from "@/lib/leave"
import { annualBalance, leaveTypes, liveLeaves, sickUsedBefore } from "@/lib/leave-data"
import { todayRiyadh } from "@/lib/time"
import { T } from "@/lib/terms"

const L = T.leaves

export default async function LeavesPage() {
  const user = await requireUser()
  const employee = user.employee
  const today = todayRiyadh()
  const year = Number(today.slice(0, 4))

  const [types, live, mine] = await Promise.all([
    leaveTypes(),
    liveLeaves(employee.id),
    getDb()
      .select({ leave: schema.leaveRequests, typeName: schema.leaveTypes.nameAr })
      .from(schema.leaveRequests)
      .innerJoin(schema.leaveTypes, eq(schema.leaveTypes.id, schema.leaveRequests.leaveTypeId))
      .where(eq(schema.leaveRequests.employeeId, employee.id))
      .orderBy(desc(schema.leaveRequests.startDate)),
  ])
  // الأنواع الخاصة بالمرأة العاملة لا تُعرض لغيرها
  const offered = types.filter((t) => !t.gender || t.gender === employee.gender)
  const annual = types.find((t) => t.kind === "annual")
  const bal = annual ? await annualBalance(employee, annual, year, live) : null
  const sickIds = new Set(types.filter((t) => t.kind === "sick").map((t) => t.id))
  const sick = sickUsedBefore(
    live.filter((l) => l.status === "approved"),
    sickIds,
    today,
  )

  const manageLeaves = can(user.role, "leaves.manage")
  const seeTeam = can(user.role, "team.view")

  return (
    <Page width="wide">
      <PageHeader
        title={L.title}
        actions={
          <>
            {seeTeam ? (
              <Button asChild variant="outline">
                <Link href="/leaves/team">
                  <ChartGantt aria-hidden="true" />
                  {L.team}
                </Link>
              </Button>
            ) : null}
            {manageLeaves ? (
              <>
                <Button asChild variant="outline">
                  <Link href="/leaves/balances">{L.balances}</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/leaves/holidays">{L.holidays}</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/leaves/types">
                    <Settings aria-hidden="true" />
                    {L.types}
                  </Link>
                </Button>
              </>
            ) : null}
          </>
        }
      />

      <div className="flex flex-col gap-6">
        {bal ? (
          <Card>
            <CardHeader>
              <CardTitle>{L.balanceTitle(String(year))}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">
                <Stat label={L.entitled} value={bal.entitled} />
                <Stat label={L.carried} value={bal.carried + bal.adjusted} />
                <Stat label={L.used} value={bal.used} />
                <Stat label={L.pending} value={bal.pending} />
                <Stat label={L.available} value={bal.available} strong />
              </dl>
              <p className="mt-4 text-sm text-muted-foreground">
                {L.sickUsed}: <Days value={sick.usedBefore} /> / <Days value={SICK_TOTAL} />
              </p>
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>{L.new}</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm action={submitLeave}>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField name="leaveTypeId" label={L.type} className="sm:col-span-2">
                  <Select id="leaveTypeId" name="leaveTypeId" defaultValue="">
                    <option value="" disabled>
                      {L.type}
                    </option>
                    {offered.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nameAr}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField name="startDate" label={T.fields.fromDate}>
                  <Input id="startDate" name="startDate" type="date" />
                </FormField>
                <FormField name="endDate" label={T.fields.toDate}>
                  <Input id="endDate" name="endDate" type="date" />
                </FormField>
                <FormField name="reason" label={L.reason}>
                  <Textarea id="reason" name="reason" rows={2} />
                </FormField>
                <FormField name="attachment" label={L.attachment}>
                  <Input id="attachment" name="attachment" type="file" accept="application/pdf,image/png,image/jpeg" />
                </FormField>
              </div>
              <SubmitBar label={T.actions.send} pendingLabel={T.loading.sending} icon={<Send aria-hidden="true" />} />
            </ActionForm>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{L.mine}</CardTitle>
          </CardHeader>
          <CardContent>
            {mine.length === 0 ? (
              <EmptyState text={L.empty} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{L.type}</TableHead>
                    <TableHead>{L.period}</TableHead>
                    <TableHead>{L.days}</TableHead>
                    <TableHead>{T.fields.status}</TableHead>
                    <TableHead>
                      <span className="sr-only">{T.requests.cancelRequest}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mine.map(({ leave: l, typeName }) => (
                    <TableRow key={l.id}>
                      <TableCell>
                        <div className="font-medium">{typeName}</div>
                        {l.attachmentKey ? (
                          <a href={`/api/files/leave/${l.id}`} className="inline-flex items-center gap-1 text-sm text-primary-strong hover:underline">
                            <Paperclip size={14} aria-hidden="true" />
                            {L.attachment}
                          </a>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <bdi>{formatDate(l.startDate)}</bdi> – <bdi>{formatDate(l.endDate)}</bdi>
                      </TableCell>
                      <TableCell>
                        <Days value={l.days} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={l.status} />
                      </TableCell>
                      <TableCell>
                        {l.status === "pending" ? (
                          <ActionForm action={cancelLeave.bind(null, l.id)}>
                            <SubmitBar label={T.requests.cancelRequest} pendingLabel={T.loading.saving} variant="ghost" size="sm" />
                          </ActionForm>
                        ) : null}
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

function Stat({ label, value, strong = false }: { label: string; value: number; strong?: boolean }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={strong ? "text-2xl font-bold" : "text-xl font-semibold"}>
        <Days value={value} />
      </dd>
    </div>
  )
}
