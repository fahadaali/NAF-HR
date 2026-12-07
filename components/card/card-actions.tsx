"use client"

import * as React from "react"
import { Copy, Download, EllipsisVertical, ExternalLink, Printer } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { downloadCardImage, type CardImageInput } from "@/lib/card-image"
import { T } from "@/lib/terms"

const C = T.card

/**
 * إجراءات «بطاقتي» تحت المعاينة مباشرةً (naf-terms.md §١٦): شارتا المحفظتين، ثم «تنزيل كصورة»،
 * ثم «المزيد» بالستّة الباقية.
 */
export function CardActions({
  url,
  svg,
  slug,
  image,
  wallets,
}: {
  url: string
  svg: string
  slug: string
  image: CardImageInput
  /** شارتا المحفظتين بنافذتي معاينتهما، أو لا شيء إن لم تُهيّأ المحفظة */
  wallets: React.ReactNode
}) {
  const [status, setStatus] = React.useState("")

  async function copy() {
    await navigator.clipboard.writeText(url)
    setStatus(C.copied)
    setTimeout(() => setStatus(""), 2000)
  }

  async function downloadQr() {
    const size = 1024
    // مقاسٌ صريح للرسم على اللوحة: بعض المتصفحات لا ترسم SVG بلا width وheight
    // ملف PNG يُنزَّل لا واجهة: أسود خالص على أبيض خالص عمداً، فماسح QR يحتاج أعلى تباين
    // ولا يقرأ الملف رموز المظهر — كرمز البطاقة المطبوعة في lib/print-card.ts.
    const source = svg
      .replace('fill="currentColor"', 'fill="#000000"')
      .replace("<svg ", `<svg width="${size}" height="${size}" `)
    const img = new Image()
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`
    await img.decode()
    const canvas = document.createElement("canvas")
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    ctx.fillStyle = "#FFFFFF"
    ctx.fillRect(0, 0, size, size)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(img, 0, 0, size, size)
    const a = document.createElement("a")
    a.href = canvas.toDataURL("image/png")
    a.download = `${slug}.png`
    a.click()
  }

  // ارتفاعٌ واحد للصفّ: الشارتان 48 بكسل (lg) فالزرّان lg معهما
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {wallets}
      <Button type="button" variant="outline" size="lg" onClick={() => downloadCardImage(image)} className="gap-2">
        <Download aria-hidden="true" />
        {C.downloadImage}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" size="icon-lg" aria-label={C.more}>
            <EllipsisVertical aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={copy}>
            <Copy aria-hidden="true" />
            {C.copyLink}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={downloadQr}>
            <Download aria-hidden="true" />
            {C.downloadQr}
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={url} target="_blank" rel="noopener noreferrer">
              <ExternalLink aria-hidden="true" className="rtl:-scale-x-100" />
              {C.openPublic}
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={`/c/${slug}/vcard`}>
              <Download aria-hidden="true" />
              {C.downloadVcard}
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href="/print/cards?sides=2" target="_blank" rel="noopener">
              <Printer aria-hidden="true" />
              {`${C.print.preview}: ${C.print.two}`}
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href="/print/cards?sides=1" target="_blank" rel="noopener">
              <Printer aria-hidden="true" />
              {`${C.print.preview}: ${C.print.one}`}
            </a>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <span role="status" className="sr-only">
        {status}
      </span>
    </div>
  )
}
