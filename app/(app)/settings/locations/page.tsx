import Link from "next/link"
import { asc } from "drizzle-orm"
import { Pencil, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { EmptyState } from "@/components/common/empty-state"
import { Forbidden } from "@/components/common/forbidden"
import { StatusBadge } from "@/components/common/status-badge"
import { LocationEditor } from "@/components/attendance/location-editor"
import { userWith } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { formatNumber } from "@/lib/format"
import { settingsHref } from "@/lib/settings-tabs"
import { T } from "@/lib/terms"

const A = T.attendance.locations
const HREF = settingsHref("locations")

/** مواقع المكاتب: تُحدَّد من الخريطة مباشرة، ولكل موقع نطاقه. */
export default async function LocationsPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const { allowed } = await userWith("attendance.manage")
  if (!allowed) return <Forbidden />

  const { edit } = await searchParams
  const locations = await getDb().select().from(schema.officeLocations).orderBy(asc(schema.officeLocations.name))
  const editing = locations.find((l) => l.id === edit) ?? null
  const others = locations.filter((l) => l.id !== editing?.id)

  return (
    <div className="flex flex-col gap-6">
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
            <CardTitle>{editing ? editing.name : A.add}</CardTitle>
            {editing ? (
              <Button asChild variant="outline">
                <Link href={HREF}>
                  <Plus aria-hidden="true" />
                  {A.add}
                </Link>
              </Button>
            ) : null}
          </CardHeader>
          <CardContent>
            <LocationEditor key={editing?.id ?? "new"} location={editing} others={others} />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            {locations.length === 0 ? (
              <EmptyState text={A.empty} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{A.name}</TableHead>
                    <TableHead>{A.radius}</TableHead>
                    <TableHead>{T.fields.status}</TableHead>
                    <TableHead>
                      <span className="sr-only">{T.actions.edit}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {locations.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell className="font-medium">{l.name}</TableCell>
                      <TableCell>
                        <bdi className="tabular-nums">{formatNumber(l.radiusM)}</bdi>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={l.active ? "active" : "suspended"} />
                      </TableCell>
                      <TableCell>
                        <Button asChild variant="ghost" size="sm">
                          <Link href={`${HREF}?edit=${l.id}`}>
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
  )
}
