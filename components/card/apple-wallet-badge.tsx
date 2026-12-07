"use client"

import { useEffect, useRef, type MouseEvent } from "react"

import { T } from "@/lib/terms"

const HREF = "/api/wallet/apple/pass"

/** أقلّ من عمر الرابط الموقّع (خمس دقائق)، فيبقى الرابط في اليد صالحاً دائماً. */
const REFRESH_MS = 4 * 60 * 1000

/**
 * هل الصفحة في iOS خارج Safari؟
 *
 * التطبيق المثبّت على الشاشة الرئيسية — ومعه متصفّحات التطبيقات — لا يعرض ورقة
 * «إضافة إلى Apple Wallet»: يعرض ‎.pkpass ملفاً في معاينةٍ بزرّ «مشاركة». ولا يكفي
 * سؤال `navigator.standalone` ولا `display-mode`: المنصة تُفتح من تطبيق المركز وهي
 * خارج نطاقه، فلا يصفها أيٌّ منهما. والفارق الثابت في معرّف المتصفّح: Safari يحمل
 * «Safari/»، وما سواه من عروض WebKit في iOS لا يحمله.
 */
function iosOutsideSafari(): boolean {
  const ua = navigator.userAgent
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  if (!ios) return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true || matchMedia("(display-mode: standalone)").matches || !/Safari\//.test(ua)
}

/**
 * شارة Apple الرسمية كما وردت بلا تعديل — naf-terms.md §١٦-٧.
 *
 * خارج Safari في iOS يُفتح رابطٌ موقّع قصير العمر في Safari نفسه بمخطّط ‎x-safari-https‎
 * (iOS 17 فما بعد) — انظر lib/wallet/link.ts. والرابط يُجلب مسبقاً ويُجدَّد، لأن iOS لا يفتح
 * تطبيقاً آخر إلا في لمسة المستخدم نفسها: انتظارُ طلبٍ بعد اللمسة يُسقط الإذن.
 */
export function AppleWalletBadge() {
  const signed = useRef<string | null>(null)

  useEffect(() => {
    if (!iosOutsideSafari()) return
    let alive = true
    const load = async () => {
      try {
        const res = await fetch("/api/wallet/apple/link", { method: "POST" })
        if (res.ok && alive) signed.current = ((await res.json()) as { path: string }).path
      } catch {
        /* يبقى الرابط العادي */
      }
    }
    void load()
    const timer = setInterval(load, REFRESH_MS)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])

  function onClick(e: MouseEvent<HTMLAnchorElement>) {
    if (!signed.current) return
    e.preventDefault()
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- مخطّطٌ يخرج إلى Safari، لا صفحة
    window.location.href = `x-safari-${window.location.origin}${signed.current}`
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
