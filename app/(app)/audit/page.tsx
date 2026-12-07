import { desc } from "drizzle-orm"

import { Page } from "@/components/ui/app-shell"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { EmptyState } from "@/components/common/empty-state"
import { Forbidden } from "@/components/common/forbidden"
import { PageHeader } from "@/components/common/page-header"
import { userWith } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { formatDateTime } from "@/lib/format"
import { epochDate } from "@/lib/time"
import { T } from "@/lib/terms"

export default async function AuditPage() {
  const { allowed } = await userWith("audit.view")
  if (!allowed) return <Page><Forbidden /></Page>

  const db = getDb()
  const [rows, members] = await Promise.all([
    db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.createdAt)).limit(200),
    db.select({ id: schema.members.userId, name: schema.members.displayName }).from(schema.members),
  ])
  const names = new Map(members.map((m) => [m.id, m.name]))

  return (
    <Page width="wide">
      <PageHeader title={T.nav.auditLog} />
      <Card>
        <CardContent className="pt-6">
          {rows.length === 0 ? (
            <EmptyState text={T.empty.auditLog} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{T.auditCols.time}</TableHead>
                  <TableHead>{T.auditCols.actor}</TableHead>
                  <TableHead>{T.auditCols.action}</TableHead>
                  <TableHead>{T.auditCols.entity}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <bdi>{formatDateTime(epochDate(r.createdAt))}</bdi>
                    </TableCell>
                    <TableCell>{(r.actorId && names.get(r.actorId)) ?? <bdi>{r.actorId}</bdi>}</TableCell>
                    <TableCell>
                      <bdi>{r.action}</bdi>
                    </TableCell>
                    <TableCell>
                      <bdi>
                        {r.entity}
                        {r.entityId ? ` · ${r.entityId}` : ""}
                      </bdi>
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
