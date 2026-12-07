import { Page } from "@/components/ui/app-shell"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/common/controls"
import { ActionForm, FormField, SubmitBar } from "@/components/common/action-form"
import { Forbidden } from "@/components/common/forbidden"
import { PageHeader } from "@/components/common/page-header"
import { saveGosiSettings } from "@/lib/actions/payroll"
import { userWith } from "@/lib/auth/session"
import { gosiRates } from "@/lib/payroll-server"
import { T } from "@/lib/terms"

const S = T.payroll.settings
const CLASSES = ["saudi_old", "saudi_new", "non_saudi"] as const
const BRANCHES = ["pension", "saned", "hazards"] as const

/** نسب التأمينات لكل فئة. القيم إعدادٌ تراجعه ناف لا قيمٌ مكتوبة في الشيفرة. */
export default async function GosiSettingsPage() {
  const { allowed } = await userWith("payroll.manage")
  if (!allowed) return <Page><Forbidden /></Page>
  const rates = await gosiRates()

  return (
    <Page width="wide">
      <PageHeader title={S.title} description={S.hint} />
      <ActionForm action={saveGosiSettings} keepValues>
        <Card>
          <CardContent className="flex flex-col gap-4 pt-6">
            <p className="text-sm text-muted-foreground">{S.base}</p>
            <FormField name="cap" label={S.cap} className="max-w-80">
              <Input id="cap" name="cap" type="number" min={1} step="1" dir="ltr" defaultValue={rates.cap} />
            </FormField>
          </CardContent>
        </Card>
        {CLASSES.map((c) => (
          <Card key={c}>
            <CardHeader>
              <CardTitle>{S.class[c]}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              {BRANCHES.map((b) => (
                <fieldset key={b} className="flex flex-col gap-3 rounded-md border border-border p-4">
                  <legend className="px-1 text-sm font-medium">{S.branch[b]}</legend>
                  {(["employee", "employer"] as const).map((side) => {
                    const name = `${c}.${b}.${side}`
                    return (
                      <FormField key={side} name={name} label={S[side]} htmlFor={name}>
                        <Input id={name} name={name} type="number" min={0} max={50} step="0.01" dir="ltr" defaultValue={rates.classes[c][b][side]} />
                      </FormField>
                    )
                  })}
                </fieldset>
              ))}
            </CardContent>
          </Card>
        ))}
        <SubmitBar label={T.actions.save} pendingLabel={T.loading.saving} />
      </ActionForm>
    </Page>
  )
}
