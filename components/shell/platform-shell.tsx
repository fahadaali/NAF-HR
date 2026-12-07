"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  AccountMenu,
  AppContent,
  AppHeader,
  AppMain,
  AppShell,
  Breadcrumbs,
  HeaderEnd,
  HeaderStart,
  MenuButton,
  PanelToggle,
  Rail,
  RailItem,
  ShellBackdrop,
  type RailPlatform,
} from "@/components/ui/app-shell"
import { SectionPanel, type PanelGroupKey, type PanelItem } from "@/components/ui/section-panel"
import { NafLogo } from "@/components/naf-logo"
import type { AppearancePrefs } from "@/lib/appearance"
import { T } from "@/lib/terms"
import { iconFor } from "./nav-icons"
import type { NavItem, NavModel } from "./nav"
import { useAccountAppearance } from "./use-account-appearance"

// الهيكل بطبقاته الثلاث، مركّباً من السجلّ لا مبنيّاً هنا (CLAUDE.md §4):
// Rail ثم SectionPanel ثم AppHeader مع AccountMenu. الترتيب والمقاسات في
// المكوّنات؛ المنصة تمرّر اسمها وأقسامها ومنصات القارئ وحدها.

export interface ShellUser {
  profileHref: string
  name: string | null
  email: string
  roleLabel: string
  avatarUrl: string | null
  appearance: AppearancePrefs
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)
}

function toPanelItem(item: NavItem, pathname: string): PanelItem {
  return {
    key: item.href,
    label: item.label,
    icon: iconFor(item.icon),
    href: item.href,
    active: isActive(pathname, item.href),
  }
}

async function logout() {
  // naf-auth يردّ على نداء fetch بـ { ok, next } — والوجهة شبكة المنصات في المركز.
  const res = await fetch("/auth/logout", { method: "POST" })
  const data = (await res.json().catch(() => null)) as { next?: string } | null
  window.location.href = data?.next ?? "/"
}

export function PlatformShell({
  user,
  nav,
  platformId,
  platformsHref,
  platforms,
  defaultCollapsed,
  children,
}: {
  user: ShellUser
  nav: NavModel
  platformId: string
  platformsHref: string
  /** من naf-id عبر /api/rail؛ فارغةً يُرسم الشريط بأوّله وآخره (docs/naf-rail.md). */
  platforms: RailPlatform[]
  defaultCollapsed?: boolean
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const { theme, setTheme } = useAccountAppearance(user.appearance)

  const home = toPanelItem(nav.home, pathname)
  const groups: Partial<Record<PanelGroupKey, PanelItem[]>> = {}
  for (const [key, items] of Object.entries(nav.groups) as [PanelGroupKey, NavItem[]][]) {
    groups[key] = items.map((i) => toPanelItem(i, pathname))
  }

  // مسار التنقّل: اسم المنصة ثم القسم المفتوح.
  const current = [home, ...Object.values(groups).flat()].find((i) => i?.active)
  const crumbs = [{ label: T.platformName, href: "/" }, ...(current && current !== home ? [{ label: current.label }] : [])]

  const SettingsIcon = nav.settings ? iconFor(nav.settings.icon) : null

  return (
    <AppShell defaultCollapsed={defaultCollapsed}>
      <Rail
        homeHref={platformsHref}
        platforms={platforms}
        currentId={platformId}
        mark={<NafLogo variant="mark" onSurface="deep" className="h-8" />}
      >
        {nav.settings && SettingsIcon ? (
          <RailItem
            href={nav.settings.href}
            label={nav.settings.label}
            icon={<SettingsIcon size={24} aria-hidden="true" />}
          />
        ) : null}
      </Rail>

      <SectionPanel
        title={T.platformName}
        home={home}
        groups={groups}
        renderLink={(item, props) => (
          <Link href={item.href!} className={props.className} aria-current={props["aria-current"]}>
            {props.children}
          </Link>
        )}
      />

      <AppMain>
        <AppHeader>
          <HeaderStart>
            <MenuButton />
            <PanelToggle />
            <Breadcrumbs items={crumbs} />
          </HeaderStart>
          <HeaderEnd>
            <AccountMenu
              name={user.name}
              email={user.email}
              role={user.roleLabel}
              avatarUrl={user.avatarUrl}
              items={[{ label: T.nav.profile, href: user.profileHref }]}
              theme={theme}
              onThemeChange={setTheme}
              onLogout={logout}
            />
          </HeaderEnd>
        </AppHeader>
        <AppContent>{children}</AppContent>
      </AppMain>

      <ShellBackdrop />
    </AppShell>
  )
}
