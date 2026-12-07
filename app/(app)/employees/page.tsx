import Link from "next/link"
import { and, asc, eq, like, or, type SQL } from "drizzle-orm"
import { FileOutput, Import, Plus } from "lucide-react"

import { Page } from "@/components/ui/app-shell"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { EmptyState } from "@/components/common/empty-state"
import { Forbidden } from "@/components/common/forbidden"
import { PageHeader } from "@/components/common/page-header"
import { StatusBadge } from "@/components/common/status-badge"
import { can } from "@/lib/auth/roles"
import { userWith } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { T } from "@/lib/terms"

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; department?: string; status?: string }>
}) {
  const { user } = await userWith("self")
  const seeAll = can(user.role, "employees.view")
  if (!seeAll && !can(user.role, "team.view")) return <Page><Forbidden /></Page>
  const manage = can(user.role, "employees.manage")

  const { q = "", department = "", status = "" } = await searchParams
  const e = schema.employees
  const where: SQL[] = []
  if (!seeAll) where.push(eq(e.managerId, user.employee.id))
  if (q.trim()) {
    const term = `%${q.trim()}%`
    where.push(or(like(e.nameAr, term), like(e.nameEn, term), like(e.email, term), like(e.employeeNo, term))!)
  }
  if (department) where.push(eq(e.departmentId, department))
  if (status) where.push(eq(e.status, status))

  const db = getDb()
  const [rows, departments] = await Promise.all([
    db.select().from(e).where(where.length ? and(...where) : undefined).orderBy(asc(e.nameAr)),
    db.select().from(schema.departments).orderBy(asc(schema.departments.nameAr)),
  ])
  const deptName = new Map(departments.map((d) => [d.id, d.nameAr]))
  const filtered = Boolean(q || department || status)

  return (
    <Page width="wide">
      <PageHeader
        title={T.employee.listTitle}
        actions={
          manage ? (
            <>
              <Button variant="outline" asChild>
                <a href="/api/employees/export">
                  <FileOutput aria-hidden="true" />
                  {T.actions.export}
                </a>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/employees/import">
                  <Import aria-hidden="true" />
                  {T.actions.import}
                </Link>
              </Button>
              <Button asChild>
                <Link href="/employees/new">
                  <Plus aria-hidden="true" />
                  {T.employee.add}
                </Link>
              </Button>
            </>
          ) : null
        }
      />
      <Card>
        <CardContent className="pt-6 flex flex-col gap-4">
          <form className="flex flex-wrap gap-3" role="search">
            <Input
              name="q"
              defaultValue={q}
              placeholder={T.employee.searchPlaceholder}
              aria-label={T.employee.searchPlaceholder}
              className="max-w-80"
            />
            <Select name="department" defaultValue={department} aria-label={T.employee.f.department} wrapperClassName="w-auto">
              <option value="">{T.employee.allDepartments}</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nameAr}
                </option>
              ))}
            </Select>
            <Select name="status" defaultValue={status} aria-label={T.fields.status} wrapperClassName="w-auto">
              <option value="">{T.fields.allStatuses}</option>
              <option value="active">{T.status.active}</option>
              <option value="suspended">{T.status.disabled}</option>
              <option value="terminated">{T.status.terminated}</option>
            </Select>
            <Button type="submit" variant="secondary">
              {T.actions.filter}
            </Button>
          </form>

          {rows.length === 0 ? (
            <EmptyState text={filtered ? T.empty.noResults : T.employee.empty} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{T.employee.f.employeeNo}</TableHead>
                  <TableHead>{T.members.colName}</TableHead>
                  <TableHead>{T.employee.f.titleAr}</TableHead>
                  <TableHead>{T.employee.f.department}</TableHead>
                  <TableHead>{T.fields.status}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <bdi>{r.employeeNo}</bdi>
                    </TableCell>
                    <TableCell>
                      <Link href={`/employees/${r.id}`} className="font-medium hover:underline">
                        {r.nameAr}
                      </Link>
                    </TableCell>
                    <TableCell>{r.titleAr}</TableCell>
                    <TableCell>{r.departmentId ? deptName.get(r.departmentId) : null}</TableCell>
                    <TableCell>
                      <StatusBadge status={r.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </Page>
  )
}
