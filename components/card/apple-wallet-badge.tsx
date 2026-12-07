"use client"

import type { MouseEvent } from "react"

import { T } from "@/lib/terms"

const HREF = "/api/wallet/apple/pass"

/**
 * التطبيق المثبّت على الشاشة الرئيسية في iOS لا يعرض ورقة «إضافة إلى Apple Wallet» —
 * يحفظ البطاقة ملفاً. فيُفتح رابطٌ موقّع قصير العمر في Safari نفسه بمخطّط ‎x-safari-https‎
 * (iOS 17 فما بعد)، وSafari يعرض الورقة. انظر lib/wallet/link.ts.
 */
function inIosStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  return ios && (nav.standalone === true || matchMedia("(display-mode: standalone)").matches)
}

/** شارة Apple الرسمية كما وردت بلا تعديل — naf-terms.md §١٦-٧. */
export function AppleWalletBadge() {
  async function onClick(e: MouseEvent<HTMLAnchorElement>) {
    if (!inIosStandalone()) return
    e.preventDefault()
    try {
      const res = await fetch("/api/wallet/apple/link", { method: "POST" })
      if (!res.ok) throw new Error(String(res.status))
      const { path } = (await res.json()) as { path: string }
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- مخطّطٌ يخرج إلى Safari، لا صفحة
      window.location.href = `x-safari-${window.location.origin}${path}`
    } catch {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- ملفٌّ لا صفحة
      window.location.href = HREF
    }
  }

  return (
    <a
      href={HREF}
      onClick={onClick}
      className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/wallet/apple-wallet-ar.svg" alt={T.card.wallet.addApple} className="h-12 w-auto" />
    </a>
  )
}
