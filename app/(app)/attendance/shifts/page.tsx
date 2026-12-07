import { asc } from "drizzle-orm"

import { Page } from "@/components/ui/app-shell"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/common/controls"
import { ActionForm, FieldError, FormField, SubmitBar } from "@/components/common/action-form"
import { EmptyState } from "@/components/common/empty-state"
import { Forbidden } from "@/components/common/forbidden"
import { PageHeader } from "@/components/common/page-header"
import { saveShift } from "@/lib/actions/attendance"
import { workDaysOf } from "@/lib/attendance"
import { userWith } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { T } from "@/lib/terms"

const S = T.attendance.shifts

type Shift = typeof schema.shifts.$inferSelect

/** الدوام: بدايته ونهايته ومهلة السماح وأيام العمل. عليه يُحسب التأخير والغياب. */
export default async function ShiftsPage() {
  const { allowed } = await userWith("attendance.manage")
  if (!allowed) return <Page><Forbidden /></Page>

  const shifts = await getDb().select().from(schema.shifts).orderBy(asc(schema.shifts.name))

  return (
    <Page width="wide">
      <PageHeader title={S.title} />
      <div className="flex flex-col gap-6">
        {shifts.length === 0 ? <EmptyState text={S.empty} /> : null}
        {shifts.map((s) => (
          <Card key={s.id}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {s.name}
                {s.isDefault ? <Badge variant="info">{S.default}</Badge> : null}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ShiftForm shift={s} />
            </CardContent>
          </Card>
        ))}
        <Card>
          <CardHeader>
            <CardTitle>{S.add}</CardTitle>
          </CardHeader>
          <CardContent>
            <ShiftForm shift={null} />
          </CardContent>
        </Card>
      </div>
    </Page>
  )
}

function ShiftForm({ shift }: { shift: Shift | null }) {
  const p = shift?.id ?? "new"
  const days = new Set(shift ? workDaysOf(shift) : [0, 1, 2, 3, 4])
  return (
    <ActionForm action={saveShift.bind(null, shift?.id ?? null)} keepValues={Boolean(shift)}>
      <div className="grid gap-4 sm:grid-cols-4">
        <FormField name="name" label={S.name} htmlFor={`${p}-name`}>
          <Input id={`${p}-name`} name="name" defaultValue={shift?.name ?? ""} />
        </FormField>
        <FormField name="startTime" label={S.start} htmlFor={`${p}-start`}>
          <Input id={`${p}-start`} name="startTime" type="time" defaultValue={shift?.startTime ?? "08:00"} />
        </FormField>
        <FormField name="endTime" label={S.end} htmlFor={`${p}-end`}>
          <Input id={`${p}-end`} name="endTime" type="time" defaultValue={shift?.endTime ?? "16:00"} />
        </FormField>
        <FormField name="graceMinutes" label={S.grace} htmlFor={`${p}-grace`}>
          <Input id={`${p}-grace`} name="graceMinutes" type="number" min={0} max={240} defaultValue={shift?.graceMinutes ?? 0} />
        </FormField>
      </div>
      <fieldset className="flex flex-col gap-2" aria-describedby={`${p}-days-error`}>
        <legend className="mb-2 text-sm font-medium">{S.days}</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {S.weekdays.map((d, i) => (
            <label key={d} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="workDays" value={i} defaultChecked={days.has(i)} className="size-4 accent-primary" />
              {d}
            </label>
          ))}
        </div>
        <FieldError name="workDays" id={`${p}-days-error`} />
      </fieldset>
      <SubmitBar label={shift ? T.actions.save : S.add} pendingLabel={T.loading.saving} />
    </ActionForm>
  )
}
