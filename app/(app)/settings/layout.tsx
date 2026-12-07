import { Page } from "@/components/ui/app-shell"
import { PageHeader } from "@/components/common/page-header"
import { SettingsTabs } from "@/components/settings/settings-tabs"
import { requireUser } from "@/lib/auth/session"
import { settingsHref, settingsTabsFor } from "@/lib/settings-tabs"
import { T } from "@/lib/terms"

/**
 * صفحة «الإعدادات» الموحّدة — naf-terms.md §١٦-١٤. العنوان والتبويبات هنا،
 * ومحتوى كل تبويب في صفحته. كل صفحة تتحقّق من صلاحيتها بنفسها.
 */
export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser()
  const tabs = settingsTabsFor(user.role).map((t) => ({ href: settingsHref(t.slug), label: t.label }))
  return (
    <Page width="wide">
      <PageHeader title={T.settings.title} description={T.settings.description} />
      <div className="flex flex-col gap-6">
        {tabs.length > 0 ? <SettingsTabs tabs={tabs} label={T.settings.title} /> : null}
        {children}
      </div>
    </Page>
  )
}
