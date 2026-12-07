import { asc } from "drizzle-orm"
import { Plus, Trash2 } from "lucide-react"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/common/controls"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ActionForm, FormField, SubmitBar } from "@/components/common/action-form"
import { EmptyState } from "@/components/common/empty-state"
import { Forbidden } from "@/components/common/forbidden"
import { addHoliday, removeHoliday } from "@/lib/actions/leaves"
import { userWith } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { formatDualDate } from "@/lib/format"
import { T } from "@/lib/terms"

const H = T.leaves.holiday

export default async function HolidaysPage() {
  const { allowed } = await userWith("leaves.manage")
  if (!allowed) return <Forbidden />
  const holidays = await getDb().select().from(schema.holidays).orderBy(asc(schema.holidays.date))

  return (
    <>
      <p className="text-sm text-muted-foreground">{H.hint}</p>
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>{H.add}</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionForm action={addHoliday}>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField name="name" label={H.name}>
                  <Input id="name" name="name" />
                </FormField>
                <FormField name="date" label={H.date}>
                  <Input id="date" name="date" type="date" />
                </FormField>
              </div>
              <SubmitBar label={T.actions.add} pendingLabel={T.loading.saving} icon={<Plus aria-hidden="true" />} />
            </ActionForm>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            {holidays.length === 0 ? (
              <EmptyState text={H.empty} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{H.date}</TableHead>
                    <TableHead>{H.name}</TableHead>
                    <TableHead>
                      <span className="sr-only">{T.actions.delete}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {holidays.map((h) => (
                    <TableRow key={h.date}>
                      <TableCell>
                        <bdi>{formatDualDate(h.date)}</bdi>
                      </TableCell>
                      <TableCell>{h.name}</TableCell>
                      <TableCell>
                        <ActionForm action={removeHoliday.bind(null, h.date)}>
                          <SubmitBar
                            label={T.actions.delete}
                            pendingLabel={T.loading.saving}
                            variant="ghost"
                            size="sm"
                            icon={<Trash2 aria-hidden="true" />}
                          />
                        </ActionForm>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
