"use client"

// تصاميم فئة البطاقة: صورةٌ لكل سطح (المطبوع، شريط Apple، صورة Google)، تُقصّ هنا يدوياً
// بنسبة سطحها وتُرفع بمقاسه تماماً — lib/card-design.ts وCLAUDE.md §1 (الحالة الثالثة).
// ألوان الفئة وصورها بيانات تُعرض كما ستظهر على البطاقة، لا رموز واجهة: مسموحة هنا في
// المصغّرات ونافذة القصّ وحدها. الأدلّة فوق الصورة رموز: خط القصّ --destructive، والمنطقة
// الآمنة --info كما في معاينة الطباعة، والمناطق --primary.

import * as React from "react"
import { CircleAlert, Crop, Trash2, TriangleAlert, Upload, ZoomIn, ZoomOut } from "lucide-react"

import { Alert } from "@/components/ui/alert"
import { FormMessage } from "@/components/common/action-form"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { removeCategoryDesign, saveCategoryDesign } from "@/lib/actions/card"
import {
  DESIGN_ACCEPT,
  DESIGN_MAX,
  DESIGN_MAX_MB,
  DESIGN_SPECS,
  DESIGN_SURFACES,
  DESIGN_TYPES,
  guidesFor,
  maxCrop,
  scaledSize,
  type DesignSurface,
  type Guide,
} from "@/lib/card-design"
import { initialFormState, type FormState } from "@/lib/forms"
import { formatNumber, isolate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { T } from "@/lib/terms"

const D = T.card.admin.design
const X = T.card.admin.crop

export interface DesignCategory {
  id: string
  bgColor: string
  fgColor: string
  printLogo: boolean
  /** رابط كل تصميم موجود، أو null */
  urls: Record<DesignSurface, string | null>
}

const LABEL: Record<DesignSurface, string> = { print: D.print, apple: D.apple, google: D.google }

function sizeText(surface: DesignSurface): string {
  const { width, height } = DESIGN_SPECS[surface]
  // علامة LRM أول العزل: لا حرف قويّ في «العرض × الارتفاع»، فبدونها ينقلب ترتيب البعدين في السياق العربي
  return isolate(`\u200E${formatNumber(width)} × ${formatNumber(height)}`)
}

function hintOf(surface: DesignSurface): string {
  const size = sizeText(surface)
  return surface === "print" ? D.printHint(size) : surface === "apple" ? D.appleHint(size) : D.googleHint(size)
}

const ratioOf = (surface: DesignSurface) => `${DESIGN_SPECS[surface].width} / ${DESIGN_SPECS[surface].height}`

export function CategoryDesigns({ category, sampleName }: { category: DesignCategory; sampleName: string }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 className="font-semibold">{D.title}</h3>
        <p className="text-sm text-muted-foreground">{D.hint}</p>
      </div>
      <div className="grid gap-3 @workspace-grid:grid-cols-3">
        {DESIGN_SURFACES.map((surface) => (
          <SurfaceDesign key={surface} surface={surface} category={category} sampleName={sampleName} />
        ))}
      </div>
    </section>
  )
}

function SurfaceDesign({ surface, category, sampleName }: { surface: DesignSurface; category: DesignCategory; sampleName: string }) {
  const url = category.urls[surface]
  const [message, setMessage] = React.useState<FormState | null>(null)
  const [pending, startTransition] = React.useTransition()

  const remove = () =>
    startTransition(async () => {
      setMessage(await removeCategoryDesign(category.id, surface))
    })

  return (
    <div className="rounded-md border border-border p-3 flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-semibold">{LABEL[surface]}</h4>
        <p className="text-xs text-muted-foreground">{hintOf(surface)}</p>
      </div>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- تصميم الفئة من R2، بيانات لا أصل من أصول الواجهة
        <img
          src={url}
          alt={LABEL[surface]}
          className={cn("rounded-sm border border-border object-cover", surface === "print" ? "w-16" : "w-full")}
          style={{ aspectRatio: ratioOf(surface), backgroundColor: category.bgColor }}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{D.empty}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <DesignDialog surface={surface} category={category} sampleName={sampleName} replace={Boolean(url)} onDone={setMessage} />
        {url && (
          <Button type="button" variant="outline" size="sm" className="gap-2" onClick={remove} disabled={pending}>
            {pending ? <Spinner aria-hidden="true" /> : <Trash2 aria-hidden="true" />}
            {D.remove}
          </Button>
        )}
      </div>
      <FormMessage state={message ?? undefined} />
    </div>
  )
}

/* ── نافذة الرفع والقصّ ── */

interface Loaded {
  img: HTMLImageElement
  base: { width: number; height: number }
  zoomMax: number
}

function DesignDialog({
  surface,
  category,
  sampleName,
  replace,
  onDone,
}: {
  surface: DesignSurface
  category: DesignCategory
  sampleName: string
  replace: boolean
  onDone: (s: FormState) => void
}) {
  const spec = DESIGN_SPECS[surface]
  const [open, setOpen] = React.useState(false)
  const [loaded, setLoaded] = React.useState<Loaded | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [zoom, setZoom] = React.useState(1)
  const [center, setCenter] = React.useState({ x: 0, y: 0 })
  const [withLogo, setWithLogo] = React.useState(category.printLogo)
  const [pending, startTransition] = React.useTransition()
  const frameRef = React.useRef<HTMLDivElement>(null)
  const drag = React.useRef<{ x: number; y: number } | null>(null)
  const inputId = React.useId()

  const reset = () => {
    if (loaded) URL.revokeObjectURL(loaded.img.src)
    setLoaded(null)
    setError(null)
    setZoom(1)
    setWithLogo(category.printLogo)
  }

  const crop = loaded ? { width: loaded.base.width / zoom, height: loaded.base.height / zoom } : null

  /** يُبقي الإطار داخل الصورة. */
  const clamp = React.useCallback(
    (c: { x: number; y: number }, z: number) => {
      if (!loaded) return c
      const w = loaded.base.width / z
      const h = loaded.base.height / z
      return {
        x: Math.min(Math.max(c.x, w / 2), loaded.img.naturalWidth - w / 2),
        y: Math.min(Math.max(c.y, h / 2), loaded.img.naturalHeight - h / 2),
      }
    },
    [loaded],
  )

  const choose = (file: File | undefined) => {
    setError(null)
    if (!file) return
    if (!DESIGN_TYPES.includes(file.type) || file.size > DESIGN_MAX) {
      setError(D.badFile(isolate(formatNumber(DESIGN_MAX_MB))))
      return
    }
    const img = new Image()
    img.onload = () => {
      const base = maxCrop({ width: img.naturalWidth, height: img.naturalHeight }, spec)
      if (!base) {
        URL.revokeObjectURL(img.src)
        setError(D.tooSmall(sizeText(surface)))
        return
      }
      setLoaded({ img, base, zoomMax: base.width / spec.width })
      setZoom(1)
      setCenter({ x: img.naturalWidth / 2, y: img.naturalHeight / 2 })
    }
    img.onerror = () => {
      URL.revokeObjectURL(img.src)
      setError(D.badFile(isolate(formatNumber(DESIGN_MAX_MB))))
    }
    img.src = URL.createObjectURL(file)
  }

  const setZoomClamped = (z: number) => {
    if (!loaded) return
    const next = Math.min(Math.max(z, 1), loaded.zoomMax)
    setZoom(next)
    setCenter((c) => clamp(c, next))
  }

  /** تحريك الإطار بفرقٍ بنقاط الشاشة: يُحوَّل إلى بكسلات الصورة بنسبة الإطار. */
  const move = (dx: number, dy: number) => {
    const frame = frameRef.current
    if (!frame || !crop) return
    const k = crop.width / frame.getBoundingClientRect().width
    setCenter((c) => clamp({ x: c.x - dx * k, y: c.y - dy * k }, zoom))
  }

  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 40 : 8
    // الإطار dir="ltr": اليمين يمين في الاتجاهين، فلا يُقلب السهم
    const map: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }
    const d = map[e.key]
    if (d) {
      e.preventDefault()
      move(d[0], d[1])
    } else if (e.key === "+" || e.key === "=") setZoomClamped(zoom * 1.1)
    else if (e.key === "-") setZoomClamped(zoom / 1.1)
  }

  /** يرسم ما داخل الإطار بمقاسٍ معيّن ويعيده ملف PNG. */
  const render = (size: { width: number; height: number }): Promise<File> =>
    new Promise((resolve, reject) => {
      if (!loaded || !crop) return reject(new Error("no image"))
      const canvas = document.createElement("canvas")
      canvas.width = size.width
      canvas.height = size.height
      const ctx = canvas.getContext("2d")
      if (!ctx) return reject(new Error("no canvas"))
      ctx.imageSmoothingQuality = "high"
      ctx.drawImage(loaded.img, center.x - crop.width / 2, center.y - crop.height / 2, crop.width, crop.height, 0, 0, size.width, size.height)
      canvas.toBlob((blob) => (blob ? resolve(new File([blob], "design.png", { type: "image/png" })) : reject(new Error("toBlob"))), "image/png")
    })

  const apply = () =>
    startTransition(async () => {
      const fd = new FormData()
      const top = Math.max(...(spec.scales ?? [1]))
      fd.set("design", await render(spec))
      for (const scale of (spec.scales ?? []).filter((s) => s !== top)) fd.set(`design@${scale}x`, await render(scaledSize(spec, scale)))
      if (surface === "print") fd.set("logo", withLogo ? "on" : "off")
      const result = await saveCategoryDesign(category.id, surface, initialFormState, fd)
      if (result.ok) {
        onDone(result)
        reset()
        setOpen(false)
      } else setError(result.message ?? T.errors.server)
    })

  const guides = guidesFor(surface, withLogo)
  const nameZone = guides.find((g) => g.kind === "zoneIdentity" || g.kind === "nameBand")

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (!o) reset()
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="gap-2">
          <Upload aria-hidden="true" />
          {replace ? D.replace : D.upload}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-dialog-wide" closeLabel={X.cancel}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Crop aria-hidden="true" className="size-5" />
            {X.title}: {LABEL[surface]}
          </DialogTitle>
          <DialogDescription>{hintOf(surface)}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-1">
          <label htmlFor={inputId} className="text-sm font-medium">
            {loaded ? D.replace : D.upload}
          </label>
          <input
            id={inputId}
            type="file"
            accept={DESIGN_ACCEPT}
            onChange={(e) => choose(e.target.files?.[0])}
            aria-describedby={`${inputId}-hint`}
            className="text-sm file:me-3 file:rounded-sm file:border file:border-border file:bg-card file:px-3 file:py-1 file:text-sm rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          />
          <p id={`${inputId}-hint`} className="text-xs text-muted-foreground">
            {D.formats(isolate(formatNumber(DESIGN_MAX_MB)))}
          </p>
        </div>

        {error && (
          <Alert variant="destructive">
            <CircleAlert aria-hidden="true" size={20} />
            <span>{error}</span>
          </Alert>
        )}

        {loaded && crop && (
          <div className="grid gap-4 shell:grid-cols-2">
            <div className="flex flex-col gap-2 items-center">
              <p className="text-sm text-muted-foreground">{X.hint}</p>
              <div
                ref={frameRef}
                dir="ltr"
                tabIndex={0}
                role="img"
                aria-label={`${X.title}: ${LABEL[surface]}`}
                onKeyDown={onKey}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  drag.current = { x: e.clientX, y: e.clientY }
                }}
                onPointerMove={(e) => {
                  if (!drag.current) return
                  move(e.clientX - drag.current.x, e.clientY - drag.current.y)
                  drag.current = { x: e.clientX, y: e.clientY }
                }}
                onPointerUp={() => (drag.current = null)}
                onPointerCancel={() => (drag.current = null)}
                className={cn(
                  "relative overflow-hidden rounded-sm border border-border touch-none cursor-grab select-none",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  surface === "print" ? "w-64" : "w-full",
                )}
                style={{ aspectRatio: ratioOf(surface), backgroundColor: category.bgColor }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- الصورة المختارة من جهاز المسؤول قبل رفعها */}
                <img
                  src={loaded.img.src}
                  alt=""
                  draggable={false}
                  className="absolute max-w-none pointer-events-none"
                  style={{
                    width: `${(loaded.img.naturalWidth / crop.width) * 100}%`,
                    height: `${(loaded.img.naturalHeight / crop.height) * 100}%`,
                    insetInlineStart: `${(-(center.x - crop.width / 2) / crop.width) * 100}%`,
                    top: `${(-(center.y - crop.height / 2) / crop.height) * 100}%`,
                  }}
                />
                {surface === "print" && <BleedShade trim={guides.find((g) => g.kind === "trim")!} />}
                {guides.map((g) => (
                  <GuideBox key={g.kind} guide={g} />
                ))}
                {nameZone && (
                  <span
                    className="absolute flex items-center justify-center text-center text-lg font-bold pointer-events-none"
                    dir="rtl"
                    style={{ ...boxStyle(nameZone), color: category.fgColor }}
                  >
                    {sampleName}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 w-full">
                <Button type="button" variant="ghost" size="icon-sm" onClick={() => setZoomClamped(zoom / 1.1)} disabled={zoom <= 1}>
                  <ZoomOut aria-hidden="true" />
                  <span className="sr-only">{X.zoomOut}</span>
                </Button>
                <input
                  type="range"
                  min={1}
                  max={loaded.zoomMax}
                  step={0.01}
                  value={zoom}
                  onChange={(e) => setZoomClamped(Number(e.target.value))}
                  aria-label={X.zoom}
                  disabled={loaded.zoomMax <= 1}
                  className="flex-1 accent-primary rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                />
                <Button type="button" variant="ghost" size="icon-sm" onClick={() => setZoomClamped(zoom * 1.1)} disabled={zoom >= loaded.zoomMax}>
                  <ZoomIn aria-hidden="true" />
                  <span className="sr-only">{X.zoomIn}</span>
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <Legend surface={surface} withLogo={withLogo} />
              {surface === "print" && (
                <fieldset className="flex flex-col gap-2" aria-describedby={`${inputId}-logo-hint`}>
                  <legend className="text-sm font-medium">{D.logo}</legend>
                  <div className="flex flex-wrap gap-4">
                    {[
                      { value: true, label: D.logoOn },
                      { value: false, label: D.logoOff },
                    ].map((o) => (
                      <label key={String(o.value)} className="flex items-center gap-2 text-sm">
                        <input
                          type="radio"
                          name={`${inputId}-logo`}
                          checked={withLogo === o.value}
                          onChange={() => setWithLogo(o.value)}
                          className="size-4 accent-primary"
                        />
                        {o.label}
                      </label>
                    ))}
                  </div>
                  <p id={`${inputId}-logo-hint`} className="text-xs text-muted-foreground">
                    {D.logoHint}
                  </p>
                </fieldset>
              )}
              <Alert variant="warning">
                <TriangleAlert aria-hidden="true" size={20} />
                <span>{D.legibility}</span>
              </Alert>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setOpen(false)
              reset()
            }}
          >
            {X.cancel}
          </Button>
          <Button type="button" className="gap-2" onClick={apply} disabled={!loaded || pending}>
            {pending ? <Spinner aria-hidden="true" /> : <Crop aria-hidden="true" />}
            {pending ? T.loading.saving : X.apply}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** موضع دليلٍ داخل الإطار. الإطار dir="ltr"، فبداية السطر يساره. */
function boxStyle(g: Guide): React.CSSProperties {
  return { insetInlineStart: `${g.x * 100}%`, top: `${g.y * 100}%`, width: `${g.w * 100}%`, height: `${g.h * 100}%` }
}

const GUIDE_CLASS: Record<Guide["kind"], string> = {
  trim: "border-2 border-dashed border-destructive",
  safe: "border border-dotted border-info",
  zoneLogo: "border border-dashed border-primary",
  zoneIdentity: "border border-dashed border-primary",
  zoneContacts: "border border-dashed border-primary",
  nameBand: "border border-dashed border-primary",
}

function GuideBox({ guide }: { guide: Guide }) {
  const zone = guide.kind.startsWith("zone")
  return (
    <div aria-hidden="true" className={cn("absolute pointer-events-none", GUIDE_CLASS[guide.kind])} style={boxStyle(guide)}>
      {zone && (
        <span dir="rtl" className="absolute top-0 end-0 m-1 rounded-sm bg-card px-1 text-xs text-foreground">
          {X[guide.kind as "zoneLogo" | "zoneIdentity" | "zoneContacts"]}
        </span>
      )}
    </div>
  )
}

/** يعتّم هامش القصّ — ما خارج خط القصّ يُقصّ بعد الطباعة. */
function BleedShade({ trim }: { trim: Guide }) {
  const strips: Guide[] = [
    { kind: "trim", x: 0, y: 0, w: 1, h: trim.y },
    { kind: "trim", x: 0, y: trim.y + trim.h, w: 1, h: 1 - trim.y - trim.h },
    { kind: "trim", x: 0, y: trim.y, w: trim.x, h: trim.h },
    { kind: "trim", x: trim.x + trim.w, y: trim.y, w: 1 - trim.x - trim.w, h: trim.h },
  ]
  return (
    <>
      {strips.map((s, i) => (
        <div key={i} aria-hidden="true" className="absolute bg-overlay pointer-events-none" style={boxStyle(s)} />
      ))}
    </>
  )
}

function Legend({ surface, withLogo }: { surface: DesignSurface; withLogo: boolean }) {
  const zone = "inline-block h-3 w-6 border border-dashed border-primary"
  const items: { key: string; swatch: string; label: string }[] =
    surface === "print"
      ? [
          { key: "trim", swatch: "inline-block h-3 w-6 border-2 border-dashed border-destructive", label: X.trim },
          { key: "bleed", swatch: "inline-block h-3 w-6 bg-overlay", label: X.bleed },
          { key: "safe", swatch: "inline-block h-3 w-6 border border-dotted border-info", label: X.safe },
          ...(withLogo ? [{ key: "logo", swatch: zone, label: X.zoneLogo }] : []),
          { key: "identity", swatch: zone, label: X.zoneIdentity },
          { key: "contacts", swatch: zone, label: X.zoneContacts },
        ]
      : surface === "apple"
        ? [{ key: "name", swatch: zone, label: X.nameBand }]
        : []
  if (!items.length) return null
  return (
    <ul className="grid gap-2 text-sm">
      {items.map((i) => (
        <li key={i.key} className="flex items-center gap-2">
          <span aria-hidden="true" className={cn(i.swatch, "rounded-sm")} />
          {i.label}
        </li>
      ))}
    </ul>
  )
}
