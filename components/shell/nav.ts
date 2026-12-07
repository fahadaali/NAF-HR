import { can, type Permission, type Role } from "@/lib/auth/roles"
import type { PanelGroupKey } from "@/components/ui/section-panel"
import { settingsTabsFor } from "@/lib/settings-tabs"
import { T } from "@/lib/terms"

export interface NavItem {
  href: string
  label: string
  /** اسم أيقونة Lucide — تُحلّ في nav-icons.ts. كلها مسجّلة بمعانيها في naf-icons.md. */
  icon: string
  permission: Permission
}

export interface NavModel {
  /** أوّل التنقّل، خارج المجموعات. */
  home: NavItem
  /** المجموعات المسجّلة لـnaf-hr في naf-terms.md «مجموعات التنقّل»؛ الفارغة لا تظهر. */
  groups: Partial<Record<PanelGroupKey, NavItem[]>>
  /** رابط «الإعدادات» في آخر الشريط — لمن يملك تبويباً منها (naf-terms.md §٢ و§١٦-١٤). */
  settings: NavItem | null
}

const HOME: NavItem = { href: "/", label: T.nav.home, icon: "House", permission: "self" }

// صلاحيته ليست واحدة: يظهر لمن يملك تبويباً من الإعدادات — isVisible() أدناه.
const SETTINGS: NavItem = { href: "/settings", label: T.nav.settings, icon: "Settings", permission: "settings.manage" }

function isVisible(role: Role, item: NavItem): boolean {
  return item === SETTINGS ? settingsTabsFor(role).length > 0 : can(role, item.permission)
}

const GROUPS: Partial<Record<PanelGroupKey, NavItem[]>> = {
  self: [
    { href: "/leaves", label: T.nav.leaves, icon: "TreePalm", permission: "self" },
    { href: "/attendance", label: T.nav.attendance, icon: "Fingerprint", permission: "self" },
    { href: "/requests", label: T.nav.requests, icon: "ClipboardPen", permission: "self" },
    { href: "/payslips", label: T.nav.payslips, icon: "BanknoteArrowDown", permission: "self" },
    { href: "/card", label: T.nav.myCard, icon: "Contact", permission: "self" },
  ],
  people: [
    { href: "/approvals", label: T.nav.approvals, icon: "ListChecks", permission: "team.approve" },
    { href: "/employees", label: T.nav.employees, icon: "Users", permission: "team.view" }, // المدير يرى فريقه المباشر
    { href: "/departments", label: T.nav.departments, icon: "FolderTree", permission: "employees.manage" },
  ],
  operations: [
    { href: "/payroll", label: T.nav.payroll, icon: "Coins", permission: "payroll.manage" },
    { href: "/cards", label: T.nav.cards, icon: "WalletCards", permission: "cards.manage" },
  ],
  system: [
    SETTINGS,
    { href: "/audit", label: T.nav.auditLog, icon: "ShieldCheck", permission: "audit.view" },
  ],
}

/** ما يراه الدور. المجموعة الفارغة تسقط مع آخر عنصر فيها — naf-terms.md §٢. */
export function navFor(role: Role): NavModel {
  const groups: NavModel["groups"] = {}
  for (const [key, items] of Object.entries(GROUPS) as [PanelGroupKey, NavItem[]][]) {
    const visible = items.filter((i) => isVisible(role, i))
    if (visible.length > 0) groups[key] = visible
  }
  return { home: HOME, groups, settings: isVisible(role, SETTINGS) ? SETTINGS : null }
}
