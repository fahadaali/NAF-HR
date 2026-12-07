"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { tabLinkClassName, tabListClassName } from "@/components/ui/tabs"

/** تبويبات «الإعدادات» روابطَ — naf-tabs بصورتها الثانية: لكل تبويب عنوانه. */
export function SettingsTabs({ tabs, label }: { tabs: { href: string; label: string }[]; label: string }) {
  const pathname = usePathname()
  const nav = React.useRef<HTMLElement>(null)
  // التبويب الحالي يُسحب إلى النظر حين يضيق الشريط فيتمرّر — كما في naf-tabs.
  React.useEffect(() => {
    nav.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [pathname])
  return (
    <nav ref={nav} aria-label={label} className={tabListClassName()}>
      {tabs.map((t) => {
        const active = pathname === t.href || pathname.startsWith(`${t.href}/`)
        return (
          <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined} className={tabLinkClassName(active)}>
            {t.label}
          </Link>
        )
      })}
    </nav>
  )
}
