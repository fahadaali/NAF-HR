import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/common/controls"
import { ActionForm, FormField, SubmitBar } from "@/components/common/action-form"
import { Forbidden } from "@/components/common/forbidden"
import { saveOrg } from "@/lib/actions/settings"
import { userWith } from "@/lib/auth/session"
import type { OrgField } from "@/lib/org"
import { getOrg } from "@/lib/settings-server"
import { T } from "@/lib/terms"

const O = T.org

/** ما يُكتب بحروف لاتينية أو أرقام يُدخل من اليسار. */
const LTR: ReadonlySet<OrgField> = new Set(["nameEn", "cr", "vat", "phone", "email", "website"])
const TYPES: Partial<Record<OrgField, string>> = { phone: "tel", email: "email", website: "url" }

/** بيانات المنشأة — naf-terms.md §١٦-١٥. */
export default async function OrgSettingsPage() {
  const { allowed } = await userWith("org.manage")
  if (!allowed) return <Forbidden />
  const org = await getOrg()

  const field = (name: OrgField) => (
    <FormField key={name} name={name} label={O[name]} htmlFor={`org-${name}`}>
      <Input id={`org-${name}`} name={name} type={TYPES[name] ?? "text"} dir={LTR.has(name) ? "ltr" : undefined} defaultValue={org[name]} />
    </FormField>
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>{O.title}</CardTitle>
        <CardDescription>{O.hint}</CardDescription>
      </CardHeader>
      <CardContent>
        <ActionForm action={saveOrg} keepValues>
          <div className="grid gap-4 @workspace-grid:grid-cols-2">
            {field("nameAr")}
            {field("nameEn")}
            {field("cr")}
            {field("vat")}
          </div>
          {field("address")}
          <div className="grid gap-4 @workspace-grid:grid-cols-3">
            {field("phone")}
            {field("email")}
            {field("website")}
          </div>
          <SubmitBar label={T.actions.save} pendingLabel={T.loading.saving} />
        </ActionForm>
      </CardContent>
    </Card>
  )
}
