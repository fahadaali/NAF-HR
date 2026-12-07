import { redirect } from "next/navigation"

import { settingsHref } from "@/lib/settings-tabs"

/** انتقلت إلى «الإعدادات» — naf-terms.md §١٦-١٤. يبقى العنوان القديم محوِّلاً. */
export default function Redirect() {
  redirect(settingsHref("request-types"))
}
