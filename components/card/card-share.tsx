"use client"

import * as React from "react"
import { Copy, Download, ExternalLink } from "lucide-react"

import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { T } from "@/lib/terms"

const C = T.card

/**
 * الرابط العام ورمزه. ملف PNG يُرسم على خلفية بيضاء بقيم حرفية: صورةٌ تُطبع
 * وتُلصق خارج المنصة فلا تقرأ رموز المظهر، ويجب أن تُمسح في الوضعين —
 * استثناء الطباعة في CLAUDE.md §1.
 */
export function CardShare({ url, svg, fileName }: { url: string; svg: string; fileName: string }) {
  const [copied, setCopied] = React.useState(false)

  async function copy() {
    await navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function downloadPng() {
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
    a.download = `${fileName}.png`
    a.click()
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        className="size-48 rounded-lg bg-card text-foreground p-2 border border-border"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <p className="text-sm text-muted-foreground break-all text-center">
        <bdi dir="ltr">{url}</bdi>
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={copy} className="gap-2">
          <Copy aria-hidden="true" />
          {copied ? C.copied : C.copyLink}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={downloadPng} className="gap-2">
          <Download aria-hidden="true" />
          {C.downloadQr}
        </Button>
        <a href={url} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-2")}>
          <ExternalLink aria-hidden="true" className="rtl:-scale-x-100" />
          {C.openPublic}
        </a>
      </div>
      <span role="status" className="sr-only">
        {copied ? C.copied : ""}
      </span>
    </div>
  )
}
