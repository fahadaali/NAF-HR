"use client"

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react"

import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { T } from "@/lib/terms"

const W = T.card.wallet
const P = W.preview

const ROUTE = { apple: "/api/wallet/apple/pass", google: "/api/wallet/google/save" } as const
const BADGE = { apple: "/brand/wallet/apple-wallet-ar.svg", google: "/brand/wallet/google-wallet-ar.svg" } as const

/** أقلّ من عمر الرابط الموقّع (خمس دقائق)، فيبقى الرابط في اليد صالحاً دائماً. */
const REFRESH_MS = 4 * 60 * 1000

export interface WalletCardPreview {
  name: string
  title: string | null
  department: string | null
  /** لونا فئة البطاقة كما تُرسل إلى المحفظة (‎#RRGGBB‎) — بيانات لا رموز واجهة */
  bg: string
  fg: string
  logo: string
  /** علامة ناف وحدها لـ Apple، ويُكتب اسم المنشأة بجانبها (naf-terms.md §١٦-٧) */
  mark: string
  /** صورة الموظف بجانب الاسم في Apple، حين لا شريط للفئة */
  photo: string | null
  /** شريط Apple أو صورة Google للفئة، إن وُجدت */
  image: string | null
  qr: string | null
}

/**
 * هل الصفحة في iOS خارج Safari؟ التطبيق المثبّت ومتصفّحات التطبيقات لا تعرض ورقة
 * «إضافة إلى Apple Wallet». والفارق الثابت في معرّف المتصفّح: Safari يحمل «Safari/».
 * و`standalone` و`display-mode` لا يصفان المنصة حين تُفتح من تطبيق المركز خارج نطاقه.
 */
function iosOutsideSafari(): boolean {
  const ua = navigator.userAgent
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  if (!ios) return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true || matchMedia("(display-mode: standalone)").matches || !/Safari\//.test(ua)
}

/**
 * رابط Apple الموقّع يُجلب مسبقاً ويُجدَّد: iOS لا يفتح Safari إلا في لمسة المستخدم نفسها،
 * وانتظارُ طلبٍ بعد اللمسة يُسقط الإذن. انظر lib/wallet/link.ts.
 */
function useSignedApplePath(enabled: boolean) {
  const signed = useRef<string | null>(null)
  useEffect(() => {
    if (!enabled || !iosOutsideSafari()) return
    let alive = true
    const load = async () => {
      try {
        const res = await fetch("/api/wallet/apple/link", { method: "POST" })
        if (res.ok && alive) signed.current = ((await res.json()) as { path: string }).path
      } catch {
        /* يبقى المسار العادي */
      }
    }
    void load()
    const timer = setInterval(load, REFRESH_MS)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [enabled])
  return signed
}

/** حقلٌ صغير: تسمية فوق قيمة، كحقول البطاقة في المحفظتين. */
function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs opacity-80">{label}</p>
      <p className="text-lg">{value}</p>
    </div>
  )
}

/** رمز QR على مربّعٍ فاتح في الوضعين، كما يرسمه Wallet. */
function QrTile({ svg }: { svg: string }) {
  return <div className="naf-light size-32 self-center rounded-md bg-card p-2 text-foreground" dangerouslySetInnerHTML={{ __html: svg }} />
}

/**
 * معاينة بطاقة Apple Wallet بتخطيطها: الشعار، ثم الشريط والاسم فوقه (أو الاسم كبيراً بلا شريط)،
 * ثم المسمى والقسم، ثم QR. الألوان والصور بيانات الفئة — حالة CLAUDE.md §1 المسجّلة.
 */
/**
 * اتجاه بطاقة Apple كما سترسمها المحفظة: يتبع لغة الجهاز لا لغة المنصة، فجهازٌ بالإنجليزية
 * يضع الشعار والاسم يساراً (naf-terms.md §١٦-٧). المعاينة لا تُرسم إلا في المتصفح حين تُفتح النافذة.
 */
function walletDir(): "rtl" | "ltr" {
  if (typeof navigator === "undefined") return "rtl"
  return navigator.language.toLowerCase().startsWith("ar") ? "rtl" : "ltr"
}

function ApplePreview({ c }: { c: WalletCardPreview }) {
  return (
    <div dir={walletDir()} className="flex flex-col gap-4 overflow-hidden rounded-lg pb-6 text-start" style={{ backgroundColor: c.bg, color: c.fg }}>
      <div className="flex items-center gap-2 px-4 pt-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- علامة البطاقة نفسها */}
        <img src={c.mark} alt="" className="h-8 w-auto" />
        <p className="min-w-0 flex-1 truncate text-base font-medium">{T.card.org}</p>
      </div>
      {c.image ? (
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element -- شريط الفئة */}
          <img src={c.image} alt="" className="aspect-1125/432 w-full object-cover" />
          <p className="absolute bottom-3 start-4 text-3xl">{c.name}</p>
        </div>
      ) : (
        <div className="flex items-start gap-4 px-4 pt-2">
          <p className="min-w-0 flex-1 text-3xl">{c.name}</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- صورة الموظف، مربّعة بلا انحناء كما ترسمها Apple */}
          {c.photo && <img src={c.photo} alt="" className="size-20 shrink-0 object-cover" />}
        </div>
      )}
      <div className="mt-4 grid grid-cols-2 gap-4 px-4">
        {c.title && <Field label={W.jobTitle} value={c.title} />}
        {c.department && <Field label={W.department} value={c.department} />}
      </div>
      {c.qr && (
        <div className="mt-8 flex justify-center">
          <QrTile svg={c.qr} />
        </div>
      )}
    </div>
  )
}

/**
 * معاينة بطاقة Google Wallet بتخطيطها: شعارٌ دائري واسم المنشأة، ثم الاسم والمسمى،
 * ثم QR، ثم صورة الفئة بعرض البطاقة.
 */
function GooglePreview({ c }: { c: WalletCardPreview }) {
  return (
    <div className="flex flex-col gap-4 overflow-hidden rounded-lg" style={{ backgroundColor: c.bg, color: c.fg }}>
      <div className="flex items-center gap-3 px-4 pt-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- شعار البطاقة نفسه، دائرياً كما تقنّعه Google */}
        <img src={c.logo} alt="" className="size-10 rounded-full object-contain" />
        <p className="text-sm font-medium">{T.card.org}</p>
      </div>
      <div className="px-4">
        <p className="text-2xl font-semibold">{c.name}</p>
        {c.title && <p className="text-sm opacity-80">{c.title}</p>}
      </div>
      {c.qr && <QrTile svg={c.qr} />}
      {c.image ? (
        // eslint-disable-next-line @next/next/no-img-element -- صورة الفئة
        <img src={c.image} alt="" className="aspect-1032/812 w-full object-cover" />
      ) : (
        <div className="pb-4" />
      )}
    </div>
  )
}

/**
 * شارة المحفظة الرسمية — كما وردت بلا تعديل — تفتح معاينة البطاقة قبل الإضافة، بنمط ورقة المحفظتين:
 * «إلغاء» أعلى البداية، والعنوان في الوسط، و«إضافة» أعلى النهاية (قرار المالك، naf-terms.md §١٦-٧).
 * و«إضافة» تفعل ما كانت الشارة تفعله؛ ثم تظهر ورقة المحفظة الرسمية بتأكيدها.
 */
export function WalletAdd({ kind, preview }: { kind: "apple" | "google"; preview: WalletCardPreview }) {
  const signed = useSignedApplePath(kind === "apple")

  function onAdd(e: MouseEvent<HTMLAnchorElement>) {
    if (kind !== "apple" || !signed.current) return
    e.preventDefault()
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- مخطّطٌ يخرج إلى Safari، لا صفحة
    window.location.href = `x-safari-${window.location.origin}${signed.current}`
  }

  const badgeAlt = kind === "apple" ? W.addApple : W.addGoogle
  const title = P.title[kind]
  const body: ReactNode = kind === "apple" ? <ApplePreview c={preview} /> : <GooglePreview c={preview} />

  return (
    <Dialog>
      <DialogTrigger
        className={cn(
          kind === "apple" ? "rounded-sm" : "rounded-full",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- الشارة الرسمية كما وردت */}
        <img src={BADGE[kind]} alt={badgeAlt} className="h-12 w-auto" />
      </DialogTrigger>
      <DialogContent showClose={false}>
        <div className="flex items-center gap-2">
          <DialogClose className={buttonVariants({ variant: "ghost", size: "sm" })}>{P.cancel}</DialogClose>
          <DialogTitle className="flex-1 whitespace-nowrap text-center text-base">{title}</DialogTitle>
          <a href={ROUTE[kind]} onClick={onAdd} className={buttonVariants({ size: "sm" })}>
            {P.add}
          </a>
        </div>
        {body}
        <DialogDescription className="text-center">{P.hint}</DialogDescription>
      </DialogContent>
    </Dialog>
  )
}
