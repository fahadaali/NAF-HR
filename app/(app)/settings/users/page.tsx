import { desc } from "drizzle-orm"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { EmptyState } from "@/components/common/empty-state"
import { Forbidden } from "@/components/common/forbidden"
import { StatusBadge } from "@/components/common/status-badge"
import { userWith } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { formatDateTime } from "@/lib/format"
import { riyadhClock } from "@/lib/time"
import { T } from "@/lib/terms"
import { MemberControls } from "./member-controls"

export default async function UsersPage() {
  const { user, allowed } = await userWith("settings.manage")
  if (!allowed) return <Forbidden />

  const db = getDb()
  const [members, employees] = await Promise.all([
    db.select().from(schema.members).orderBy(desc(schema.members.lastSeenAt)),
    db.select({ email: schema.employees.email, nameAr: schema.employees.nameAr }).from(schema.employees),
  ])
  const byEmail = new Map(employees.map((e) => [e.email.toLowerCase(), e.nameAr]))

  return (
    <Card>
        <CardHeader>
          <CardTitle>{T.members.title}</CardTitle>
          <CardDescription>{T.members.description}</CardDescription>
        </CardHeader>
        <CardContent>
          {members.length === 0 ? (
            <EmptyState text={T.empty.members} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{T.members.colName}</TableHead>
                  <TableHead>{T.members.colEmail}</TableHead>
                  <TableHead>{T.members.colStatus}</TableHead>
                  <TableHead>{T.members.colLastSeen}</TableHead>
                  <TableHead>{T.members.colRole}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((m) => {
                  const employeeName = m.email ? byEmail.get(m.email.toLowerCase()) : undefined
                  const isSelf = m.userId === user.userId
                  return (
                    <TableRow key={m.userId}>
                      <TableCell>
                        {employeeName ?? m.displayName}
                        {isSelf ? <span className="text-muted-foreground"> ({T.fields.you})</span> : null}
                        {!employeeName ? (
                          <div className="text-xs text-muted-foreground">{T.members.noEmployee}</div>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <bdi>{m.email}</bdi>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={m.isActive ? "active" : "suspended"} />
                      </TableCell>
                      <TableCell>
                        {m.lastSeenAt ? <bdi>{formatDateTime(riyadhClock(m.lastSeenAt))}</bdi> : null}
                      </TableCell>
                      <TableCell>
                        <MemberControls userId={m.userId} role={m.role} active={!!m.isActive} isSelf={isSelf} />
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
  )
}
