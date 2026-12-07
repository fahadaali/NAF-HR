import { desc, eq } from "drizzle-orm"
import { Printer, Send } from "lucide-react"

import { Page } from "@/components/ui/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/common/controls"
import { Select } from "@/components/common/controls"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/common/controls"
import { ActionForm, FormField, SubmitBar } from "@/components/common/action-form"
import { EmptyState } from "@/components/common/empty-state"
import { PageHeader } from "@/components/common/page-header"
import { StatusBadge } from "@/components/common/status-badge"
import { cancelRequest, submitRequest } from "@/lib/actions/requests"
import { can } from "@/lib/auth/roles"
import { requireUser } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { formatDate } from "@/lib/format"
import { riyadhClock } from "@/lib/time"
import { T } from "@/lib/terms"

const R = T.requests

export default async function RequestsPage() {
  const user = await requireUser()
  const manage = can(user.role, "requests.manage")
  const db = getDb()

  const columns = {
    request: schema.requests,
    typeName: schema.requestTypes.nameAr,
    employeeName: schema.employees.nameAr,
  }
  const base = () =>
    db
      .select(columns)
      .from(schema.requests)
      .innerJoin(schema.requestTypes, eq(schema.requestTypes.id, schema.requests.requestTypeId))
      .innerJoin(schema.employees, eq(schema.employees.id, schema.requests.employeeId))

  const [types, mine, all] = await Promise.all([
    db.select().from(schema.requestTypes).where(eq(schema.requestTypes.active, 1)),
    base().where(eq(schema.requests.employeeId, user.employee.id)).orderBy(desc(schema.requests.createdAt)),
    manage ? base().orderBy(desc(schema.requests.createdAt)).limit(200) : Promise.resolve([]),
  ])

  return (
    <Page width="wide">
      <PageHeader
        title={R.title}
      />
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>{R.new}</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm action={submitRequest}>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField name="requestTypeId" label={R.type}>
                  <Select id="requestTypeId" name="requestTypeId" defaultValue="">
                    <option value="" disabled>
                      {R.type}
                    </option>
                    {types.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nameAr}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField name="addressee" label={R.addressee} hint={R.addresseeHint}>
                  <Input id="addressee" name="addressee" />
                </FormField>
                <FormField name="details" label={R.details} className="sm:col-span-2">
                  <Textarea id="details" name="details" rows={3} />
                </FormField>
              </div>
              <SubmitBar label={T.actions.send} pendingLabel={T.loading.sending} icon={<Send aria-hidden="true" />} />
            </ActionForm>
          </CardContent>
        </Card>

        <RequestTable title={R.mine} rows={mine} empty={R.empty} cancellable />
        {manage ? <RequestTable title={R.all} rows={all} empty={R.allEmpty} showEmployee /> : null}
      </div>
    </Page>
  )
}

type Row = {
  request: typeof schema.requests.$inferSelect
  typeName: string
  employeeName: string
}

function RequestTable({
  title,
  rows,
  empty,
  cancellable = false,
  showEmployee = false,
}: {
  title: string
  rows: Row[]
  empty: string
  cancellable?: boolean
  showEmployee?: boolean
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <EmptyState text={empty} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                {showEmployee ? <TableHead>{T.approvals.requester}</TableHead> : null}
                <TableHead>{R.type}</TableHead>
                <TableHead>{T.approvals.submittedAt}</TableHead>
                <TableHead>{T.fields.status}</TableHead>
                <TableHead>
                  <span className="sr-only">{R.letter}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ request: r, typeName, employeeName }) => (
                <TableRow key={r.id}>
                  {showEmployee ? <TableCell>{employeeName}</TableCell> : null}
                  <TableCell>
                    <div className="font-medium">{typeName}</div>
                    {r.details ? <div className="text-sm text-muted-foreground line-clamp-2">{r.details}</div> : null}
                  </TableCell>
                  <TableCell>
                    <bdi>{formatDate(riyadhClock(r.createdAt))}</bdi>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={r.status} />
                  </TableCell>
                  <TableCell>
                    {r.letterRef ? (
                      <a
                        href={`/letters/${r.letterRef}`}
                        target="_blank"
                        rel="noopener"
                        className="inline-flex items-center gap-1 text-primary-strong hover:underline"
                      >
                        <Printer size={16} aria-hidden="true" />
                        {T.actions.print}
                      </a>
                    ) : cancellable && r.status === "pending" ? (
                      <ActionForm action={cancelRequest.bind(null, r.id)}>
                        <SubmitBar label={R.cancelRequest} pendingLabel={T.loading.saving} variant="ghost" size="sm" />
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
  )
}
