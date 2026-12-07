import type { Metadata } from "next"
import { headers } from "next/headers"
import { notFound } from "next/navigation"
import { Download, Mail, Phone, Send } from "lucide-react"

import { NafLogo } from "@/components/naf-logo"
import { ThemeToggle } from "@/components/ui/theme-toggle"
import { buttonVariants } from "@/components/ui/button"
import { cardBySlug, logScan } from "@/lib/card-server"
import { telHref, whatsappHref } from "@/lib/card"
import { formatPhone } from "@/lib/format"
import { cn } from "@/lib/utils"
import { T } from "@/lib/terms"

export const dynamic = "force-dynamic"

// البطاقة تُشارك خارج ناف، فلا تُفهرس: من أراد صاحبها يصل إليه برابطه.
export const metadata: Metadata = { robots: { index: false, follow: false } }

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ lang?: string }> }

export default async function PublicCardPage({ params, searchParams }: Props) {
  const { slug } = await params
  const en = (await searchParams).lang === "en"
  const L = en ? T.card.public.en : T.card.public.ar
  const found = await cardBySlug(decodeURIComponent(slug))

  if (!found) notFound()

  const { employee, card } = found
  await logScan(employee.id, "page_open", await headers())

  const name = (en && card.nameEn) || card.nameAr
  const title = (en && card.titleEn) || card.titleAr
  const dept = (en && card.departmentEn) || card.departmentAr
  const callNumber = card.mobile ?? card.workPhone
  const whatsapp = card.mobile ? whatsappHref(card.mobile) : null
  const base = `/c/${encodeURIComponent(card.slug)}`

  return (
    <main lang={en ? "en" : "ar"} dir={en ? "ltr" : "rtl"} className="min-h-dvh bg-surface-deep flex flex-col items-center gap-6 px-4 py-8">
      <NafLogo className="h-10" onSurface="deep" />

      <article className="w-full max-w-sm rounded-xl bg-card text-card-foreground p-6 flex flex-col items-center gap-5 text-center" style={{ boxShadow: "var(--shadow-elevated)" }}>
        {card.hasPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element -- صورة من R2 عبر مسارٍ عام، بلا تحسين Next
          <img src={`${base}/photo`} alt="" className="size-28 rounded-full object-cover border border-border" />
        ) : (
          <div aria-hidden="true" className="size-28 rounded-full bg-muted text-muted-foreground flex items-center justify-center text-4xl font-bold">
            {name.trim().charAt(0)}
          </div>
        )}

        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold">{name}</h1>
          {title && <p className="text-muted-foreground">{title}</p>}
          {dept && <p className="text-sm text-muted-foreground">{dept}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3 w-full">
          {callNumber && (
            <a href={telHref(callNumber)} className={cn(buttonVariants({ variant: "outline" }), "gap-2")}>
              <Phone aria-hidden="true" />
              {L.call}
            </a>
          )}
          {whatsapp && (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: "outline" }), "gap-2")}>
              <Send aria-hidden="true" className="rtl:-scale-x-100" />
              {L.whatsapp}
            </a>
          )}
          <a href={`mailto:${card.email}`} className={cn(buttonVariants({ variant: "outline" }), "gap-2")}>
            <Mail aria-hidden="true" />
            {L.email}
          </a>
          <a href={en ? `${base}/vcard?lang=en` : `${base}/vcard`} className={cn(buttonVariants(), "gap-2 col-span-2")}>
            <Download aria-hidden="true" />
            {L.save}
          </a>
        </div>

        <dl className="w-full grid gap-3 text-start border-t border-border pt-4">
          {card.workPhone && <Row label={L.workPhone} value={formatPhone(card.workPhone)} />}
          {card.mobile && <Row label={L.mobile} value={formatPhone(card.mobile)} />}
          <Row label={L.email} value={card.email} />
        </dl>
      </article>

      <div className="flex items-center gap-4">
        <a href={en ? base : `${base}?lang=en`} lang={en ? "ar" : "en"} className="text-surface-deep-foreground underline underline-offset-4 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
          {L.switchLang}
        </a>
        <ThemeToggle className="bg-card" />
      </div>
    </main>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium break-all">
        <bdi dir="ltr">{value}</bdi>
      </dd>
    </div>
  )
}
