import { Info } from "lucide-react"

import { Alert } from "@/components/ui/alert"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/common/controls"
import { ActionForm, FieldError, FormField, SubmitBar } from "@/components/common/action-form"
import { Forbidden } from "@/components/common/forbidden"
import { saveExpiryNotifications } from "@/lib/actions/settings"
import { userWith } from "@/lib/auth/session"
import { getEnv } from "@/lib/db"
import { COUNT_FORMS, formatCount } from "@/lib/format"
import { EXPIRY_STAGE_CHOICES } from "@/lib/notify-settings"
import { getExpirySettings } from "@/lib/settings-server"
import { T } from "@/lib/terms"

const E = T.notifications.expiry

/** إعدادات الإشعارات — naf-terms.md §١٦-١٦: تنبيه انتهاء الوثائق بالبريد. */
export default async function NotificationSettingsPage() {
  const { allowed } = await userWith("org.manage")
  if (!allowed) return <Forbidden />
  const settings = await getExpirySettings()
  const env = getEnv() as CloudflareEnv & { RESEND_API_KEY?: string }
  const configured = Boolean(env.RESEND_API_KEY && env.ALERT_FROM)
  const chosen = new Set(settings.stages)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{E.title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!configured ? (
          <Alert variant="info" className="flex items-start gap-2">
            <Info aria-hidden="true" size={20} />
            <span>{E.notConfigured}</span>
          </Alert>
        ) : null}
        <ActionForm action={saveExpiryNotifications} keepValues>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="enabled" defaultChecked={settings.enabled} className="size-4 accent-primary" />
            {E.enabled}
          </label>
          <fieldset className="flex flex-col gap-2" aria-describedby="stages-hint stages-error">
            <legend className="mb-2 text-sm font-medium">{E.stages}</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {EXPIRY_STAGE_CHOICES.map((s) => (
                <label key={s} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="stages" value={s} defaultChecked={chosen.has(s)} className="size-4 accent-primary" />
                  {s === 0 ? E.stageToday : <span>{E.stage(formatCount(s, COUNT_FORMS.day))}</span>}
                </label>
              ))}
            </div>
            <p id="stages-hint" className="text-sm text-muted-foreground">{E.stagesHint}</p>
            <FieldError name="stages" id="stages-error" />
          </fieldset>
          <FormField name="recipients" label={E.recipients} htmlFor="recipients" hint={E.recipientsHint}>
            <Textarea id="recipients" name="recipients" dir="ltr" rows={4} defaultValue={settings.recipients.join("\n")} />
          </FormField>
          <SubmitBar label={T.actions.save} pendingLabel={T.loading.saving} />
        </ActionForm>
      </CardContent>
    </Card>
  )
}
