import { asc, eq } from "drizzle-orm"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/common/controls"
import { Select } from "@/components/common/controls"
import { TemplateField } from "@/components/requests/template-field"
import { ActionForm, FormField, SubmitBar } from "@/components/common/action-form"
import { Forbidden } from "@/components/common/forbidden"
import { saveRequestType } from "@/lib/actions/requests"
import { CHAINS, parseChain } from "@/lib/approvals-core"
import { userWith } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { LETTER_VARIABLES, letterVariables } from "@/lib/letters"
import { companyName } from "@/lib/org"
import { getOrg } from "@/lib/settings-server"
import { T } from "@/lib/terms"

const R = T.requests
const CHAIN_LABELS: Record<string, string> = {
  manager_hr: R.chainManagerHr,
  hr: R.chainHr,
  manager: R.chainManager,
}

function chainKey(json: string): string {
  const chain = JSON.stringify(parseChain(json))
  return Object.entries(CHAINS).find(([, v]) => JSON.stringify(v) === chain)?.[0] ?? "manager_hr"
}

type RequestType = typeof schema.requestTypes.$inferSelect

export default async function RequestTypesPage() {
  const { user, allowed } = await userWith("requests.manage")
  if (!allowed) return <Forbidden />
  const db = getDb()
  const [types, salary, org] = await Promise.all([
    db.select().from(schema.requestTypes).orderBy(asc(schema.requestTypes.nameAr)),
    db.select().from(schema.salaryComponents).where(eq(schema.salaryComponents.employeeId, user.employee.id)),
    getOrg(),
  ])
  // المعاينة بملف من يحرّر القالب: قيمٌ تجريبية حقيقية الشكل لا مخترعة
  const sample = letterVariables(user.employee, {
    addressee: null,
    salaryHalalas: salary.reduce((sum, c) => sum + c.amount, 0),
    company: companyName(org),
  })

  return (
    <>
      <div className="flex flex-col gap-6">
        {types.map((t) => (
          <Card key={t.id}>
            <CardHeader>
              <CardTitle>{t.nameAr}</CardTitle>
              <CardDescription>
                {R.route}: {t.kind === "letter" && t.autoIssue === 1 ? R.autoIssue : CHAIN_LABELS[chainKey(t.approvalChain)]}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TypeForm type={t} sample={sample} />
            </CardContent>
          </Card>
        ))}
        <Card>
          <CardHeader>
            <CardTitle>{R.addType}</CardTitle>
          </CardHeader>
          <CardContent>
            <TypeForm sample={sample} />
          </CardContent>
        </Card>
      </div>
    </>
  )
}

function TypeForm({ type, sample }: { type?: RequestType; sample: Record<string, string> }) {
  const p = type?.id ?? "new"
  const vars = LETTER_VARIABLES.map((v) => `{{${v}}}`).join("، ")
  return (
    <ActionForm action={saveRequestType.bind(null, type?.id ?? null)} keepValues={Boolean(type)}>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField name="nameAr" label={T.leaves.f.nameAr} htmlFor={`${p}-name`}>
          <Input id={`${p}-name`} name="nameAr" defaultValue={type?.nameAr} />
        </FormField>
        <FormField name="kind" label={R.kind} htmlFor={`${p}-kind`}>
          <Select id={`${p}-kind`} name="kind" defaultValue={type?.kind ?? "general"}>
            <option value="letter">{R.kindLetter}</option>
            <option value="general">{R.kindGeneral}</option>
          </Select>
        </FormField>
        <FormField name="chain" label={R.chain} htmlFor={`${p}-chain`}>
          <Select id={`${p}-chain`} name="chain" defaultValue={type ? chainKey(type.approvalChain) : "manager_hr"}>
            {Object.keys(CHAINS).map((k) => (
              <option key={k} value={k}>
                {CHAIN_LABELS[k]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField name="template" label={R.template} htmlFor={`${p}-template`} hint={R.templateHint(vars)} className="sm:col-span-3">
          <TemplateField id={`${p}-template`} defaultValue={type?.template ?? ""} sample={sample} />
        </FormField>
        <div className="flex flex-col gap-1 sm:col-span-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="autoIssue"
              defaultChecked={type?.autoIssue === 1}
              aria-describedby={`${p}-auto-hint`}
              className="size-4 accent-primary"
            />
            {R.autoIssue}
          </label>
          <p id={`${p}-auto-hint`} className="text-sm text-muted-foreground">
            {R.autoIssueHint}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={type ? type.active === 1 : true} className="size-4 accent-primary" />
          {R.active}
        </label>
      </div>
      <SubmitBar label={type ? T.actions.save : T.actions.add} pendingLabel={T.loading.saving} />
    </ActionForm>
  )
}
