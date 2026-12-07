"use server"

import { revalidatePath } from "next/cache"

import { audit } from "@/lib/audit"
import { assertPermission } from "@/lib/auth/session"
import { done, fail, str, type FormState } from "@/lib/forms"
import { ORG_FIELDS, isOrgWebsite, type Org } from "@/lib/org"
import { isEmail, normalizeRecipients, normalizeStages } from "@/lib/notify-settings"
import { getExpirySettings, getOrg, saveExpirySettings, saveOrgSettings } from "@/lib/settings-server"
import { T } from "@/lib/terms"

/** بيانات المنشأة — §١٦-١٥. كلها اختيارية؛ ما أُدخل منها يُتحقّق من صيغته. */
export async function saveOrg(_: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("org.manage")
  const after = Object.fromEntries(ORG_FIELDS.map((f) => [f, str(formData, f)])) as Org
  after.email = after.email.toLowerCase()

  const errors: Record<string, string> = {}
  if (after.email && !isEmail(after.email)) errors.email = T.errors.email
  if (!isOrgWebsite(after.website)) errors.website = T.org.websiteInvalid
  if (Object.keys(errors).length) return fail("", errors)

  const before = await getOrg()
  await saveOrgSettings(after)
  await audit({ actorId: user.userId, action: "org.update", entity: "settings", entityId: "org", before, after })
  revalidatePath("/settings/org")
  return done(T.success.saved)
}

/** تنبيه انتهاء الوثائق — §١٦-١٦. مرحلةٌ واحدة على الأقل، والمستلمون بريدٌ صالح. */
export async function saveExpiryNotifications(_: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("org.manage")
  const stages = normalizeStages(formData.getAll("stages"))
  const lines = str(formData, "recipients").split(/[\s,;،]+/).filter(Boolean)

  const errors: Record<string, string> = {}
  if (stages.length === 0) errors.stages = T.notifications.expiry.stagesHint
  if (lines.some((l) => !isEmail(l))) errors.recipients = T.errors.email
  if (Object.keys(errors).length) return fail("", errors)

  const before = await getExpirySettings()
  const after = { enabled: formData.get("enabled") === "on", stages, recipients: normalizeRecipients(lines) }
  await saveExpirySettings(after)
  await audit({ actorId: user.userId, action: "notifications.expiry.update", entity: "settings", entityId: "notifications.expiry", before, after })
  revalidatePath("/settings/notifications")
  return done(T.success.saved)
}
