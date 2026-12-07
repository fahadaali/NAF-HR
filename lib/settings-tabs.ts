// تبويبات صفحة «الإعدادات» — naf-terms.md §١٦-١٤. لكل تبويب عنوانه وصلاحيته،
// فيرى كلٌّ ما يملكه، ويظهر «الإعدادات» في لوحة الأقسام لمن يملك واحداً منها.
import { can, type Permission, type Role } from "@/lib/auth/roles"
import { T } from "@/lib/terms"

export interface SettingsTab {
  slug: string
  label: string
  permission: Permission
}

export const SETTINGS_TABS: readonly SettingsTab[] = [
  { slug: "users", label: T.settings.tab.users, permission: "settings.manage" },
  { slug: "org", label: T.settings.tab.org, permission: "org.manage" },
  { slug: "shifts", label: T.settings.tab.shifts, permission: "attendance.manage" },
  { slug: "locations", label: T.settings.tab.locations, permission: "attendance.manage" },
  { slug: "leave-types", label: T.settings.tab.leaveTypes, permission: "leaves.manage" },
  { slug: "holidays", label: T.settings.tab.holidays, permission: "leaves.manage" },
  { slug: "request-types", label: T.settings.tab.requests, permission: "requests.manage" },
  { slug: "payroll", label: T.settings.tab.payroll, permission: "payroll.manage" },
  { slug: "cards", label: T.settings.tab.cards, permission: "cards.manage" },
  { slug: "notifications", label: T.settings.tab.notifications, permission: "org.manage" },
]

export const settingsHref = (slug: string) => `/settings/${slug}`

/** التبويبات التي يملكها الدور، بترتيبها. */
export function settingsTabsFor(role: Role): SettingsTab[] {
  return SETTINGS_TABS.filter((t) => can(role, t.permission))
}
