import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/common/controls"
import { ActionForm, FormField, SubmitBar } from "@/components/common/action-form"
import { Forbidden } from "@/components/common/forbidden"
import { saveLeaveType } from "@/lib/actions/leaves"
import { userWith } from "@/lib/auth/session"
import { leaveTypes, type LeaveType } from "@/lib/leave-data"
import { T } from "@/lib/terms"

const L = T.leaves
const F = L.f

export default async function LeaveTypesPage() {
  const { allowed } = await userWith("leaves.manage")
  if (!allowed) return <Forbidden />
  const types = await leaveTypes(false)

  return (
    <>
      <p className="text-sm text-muted-foreground">{L.holiday.hint}</p>
      <div className="flex flex-col gap-6">
        {types.map((t) => (
          <Card key={t.id}>
            <CardHeader>
              <CardTitle>{t.nameAr}</CardTitle>
              <p className="text-sm text-muted-foreground">
                {L.kind[t.kind as keyof typeof L.kind] ?? t.kind}
                {t.legalRef ? ` · ${L.legalRef}: ${t.legalRef}` : null}
              </p>
            </CardHeader>
            <CardContent>
              <TypeForm type={t} />
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  )
}

function NumberField({ type, name, label }: { type: LeaveType; name: keyof LeaveType; label: string }) {
  const id = `${type.id}-${name}`
  const value = type[name]
  return (
    <FormField name={name} label={label} htmlFor={id}>
      <Input id={id} name={name} type="number" min={0} step="0.5" dir="ltr" defaultValue={value === null ? "" : String(value)} />
    </FormField>
  )
}

function Check({ type, name, label }: { type: LeaveType; name: "paid" | "requiresAttachment" | "active"; label: string }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" name={name} defaultChecked={type[name] === 1} className="size-4 accent-primary" />
      {label}
    </label>
  )
}

function TypeForm({ type }: { type: LeaveType }) {
  return (
    <ActionForm action={saveLeaveType.bind(null, type.id)} keepValues>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField name="nameAr" label={F.nameAr} htmlFor={`${type.id}-nameAr`}>
          <Input id={`${type.id}-nameAr`} name="nameAr" defaultValue={type.nameAr} />
        </FormField>
        {type.kind === "annual" || type.kind === "sick" ? <NumberField type={type} name="annualDays" label={F.annualDays} /> : null}
        {type.kind === "annual" ? (
          <>
            <NumberField type={type} name="seniorDays" label={F.seniorDays} />
            <NumberField type={type} name="seniorAfterYears" label={F.seniorAfterYears} />
          </>
        ) : (
          <>
            <NumberField type={type} name="maxPerRequest" label={F.maxPerRequest} />
            <NumberField type={type} name="minServiceYears" label={F.minServiceYears} />
          </>
        )}
      </div>
      <div className="flex flex-wrap gap-6">
        <Check type={type} name="paid" label={F.paid} />
        <Check type={type} name="requiresAttachment" label={F.requiresAttachment} />
        <Check type={type} name="active" label={F.active} />
      </div>
      <SubmitBar label={T.actions.save} pendingLabel={T.loading.saving} />
    </ActionForm>
  )
}
