import { redirect } from "next/navigation"

import { settingsHref } from "@/lib/settings-tabs"

/** انتقلت إلى «الإعدادات» — naf-terms.md §١٦-١٤. يبقى العنوان القديم محوِّلاً، ومعه موقعٌ قيد التعديل. */
export default async function LocationsRedirect({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const { edit } = await searchParams
  redirect(edit ? `${settingsHref("locations")}?edit=${encodeURIComponent(edit)}` : settingsHref("locations"))
}
