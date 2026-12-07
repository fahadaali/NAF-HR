import { redirect } from "next/navigation"

import { Forbidden } from "@/components/common/forbidden"
import { requireUser } from "@/lib/auth/session"
import { settingsHref, settingsTabsFor } from "@/lib/settings-tabs"

/** «الإعدادات» تفتح على أوّل تبويب يملكه القارئ. */
export default async function SettingsPage() {
  const user = await requireUser()
  const first = settingsTabsFor(user.role)[0]
  if (!first) return <Forbidden />
  redirect(settingsHref(first.slug))
}
