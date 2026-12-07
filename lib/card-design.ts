// تصاميم فئات البطاقة: ثلاث صور لكل فئة، صورةٌ لكل سطح بمقاسه — CLAUDE.md §1، الحالة الثالثة
// للون يختاره صاحب المحتوى. الصورة بيانات تُحفظ مع الفئة، ولا تظهر إلا في المحفظتين والبطاقة
// المطبوعة ومعاينة «بطاقتي» ومصغّرات قائمة الفئات ونافذة القصّ. دوال صافية تُختبر في
// tests/card-design.test.ts، ويستوردها الخادم والمتصفّح معاً.

import { CR80 } from "./print-card-size"

export type DesignSurface = "print" | "apple" | "google"
export const DESIGN_SURFACES: DesignSurface[] = ["print", "apple", "google"]

export interface DesignSpec {
  /** المقاس المحفوظ بالبكسل */
  width: number
  height: number
  /** نسخٌ أصغر تُحفظ معه بمقاييسها — Apple وحدها */
  scales?: number[]
}

// المطبوع: صفحة CR80 مع هامش القصّ (59.98 × 91.6 ملم) بدقة 300 نقطة في البوصة على الأقل —
// تُقرَّب إلى الأعلى (709 × 1082)، كما سُجّل في naf-terms.md.
const DPI = 300
const MM_PER_INCH = 25.4
const pageMm = { width: CR80.width + CR80.bleed * 2, height: CR80.height + CR80.bleed * 2 }

export const DESIGN_SPECS: Record<DesignSurface, DesignSpec> = {
  print: { width: Math.ceil((pageMm.width / MM_PER_INCH) * DPI), height: Math.ceil((pageMm.height / MM_PER_INCH) * DPI) },
  // Apple HIG › Wallet: strip.png ‏375 × 144 نقطة لبطاقة المتجر، بـ @2x و@3x. المحفوظ @3x، ومعه @1x و@2x.
  apple: { width: 1125, height: 432, scales: [1, 2, 3] },
  // Google Wallet › brand guidelines: heroImage ‏1032 × 812.
  google: { width: 1032, height: 812 },
}

/** حدّ ملف التصميم المرفوع، وصيغه — ‹N› في card.admin.design.formats. */
export const DESIGN_MAX_MB = 8
export const DESIGN_MAX = DESIGN_MAX_MB * 1024 * 1024
export const DESIGN_TYPES = ["image/png", "image/jpeg"]
export const DESIGN_ACCEPT = DESIGN_TYPES.join(",")

/** مقاس نسخةٍ بمقياسها من @3x. */
export function scaledSize(spec: DesignSpec, scale: number): { width: number; height: number } {
  const top = Math.max(...(spec.scales ?? [1]))
  return { width: Math.round((spec.width * scale) / top), height: Math.round((spec.height * scale) / top) }
}

/** مقاسا ملف PNG من ترويسة IHDR، أو null إن لم يكن PNG. */
export function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (bytes.length < 24 || sig.some((b, i) => bytes[i] !== b)) return null
  // IHDR أول قطعة: الطول (4) ثم النوع (4) ثم العرض والارتفاع
  if (String.fromCharCode(...bytes.subarray(12, 16)) !== "IHDR") return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return { width: view.getUint32(16), height: view.getUint32(20) }
}

/** أكبر مستطيلٍ بنسبة السطح يتّسع داخل الصورة، أو null إن صغر عن المقاس المطلوب — لا تُكبَّر صورة صغيرة. */
export function maxCrop(img: { width: number; height: number }, spec: DesignSpec): { width: number; height: number } | null {
  const ratio = spec.width / spec.height
  const width = img.width / img.height > ratio ? img.height * ratio : img.width
  const height = width / ratio
  if (width + 0.5 < spec.width || height + 0.5 < spec.height) return null
  return { width, height }
}

export type GuideKind = "trim" | "safe" | "zoneLogo" | "zoneIdentity" | "zoneContacts" | "nameBand"

/** دليلٌ على الإطار، بنسبٍ من 0 إلى 1 من عرضه وارتفاعه. */
export interface Guide {
  kind: GuideKind
  x: number
  y: number
  w: number
  h: number
}

/**
 * أدلّة الإطار لكل سطح. المطبوع: خط القصّ (هامش 3 ملم) والمنطقة الآمنة (3 ملم داخله)، ومناطق
 * ما ترسمه المنصة فوق التصميم من lib/print-card.ts. المناطق تقريبية: ارتفاع الاسم والتواصل
 * يتبع طول النص، وتصميم الوجهين يضع الاسم وسط الوجه والتواصل على الظهر. منطقة التواصل تخصّ
 * الطباعة بوجه واحد. Apple: الحقل الأساسي (الاسم) يُرسم فوق الشريط — موضعه بيد Apple، فالشريط
 * المرسوم هنا تقريبٌ لوسطه لا قياس. Google: لا شيء يُرسم فوق صورتها.
 */
export function guidesFor(surface: DesignSurface, withLogo: boolean): Guide[] {
  if (surface === "google") return []
  if (surface === "apple") return [{ kind: "nameBand", x: 0.04, y: 0.25, w: 0.92, h: 0.5 }]

  const { width: W, height: H } = pageMm
  const b = CR80.bleed
  const s = CR80.bleed + CR80.safe
  const box = (kind: GuideKind, x: number, y: number, w: number, h: number): Guide => ({ kind, x: x / W, y: y / H, w: w / W, h: h / H })
  // من lib/print-card.ts: الشعار 16 ملم أعلى المنطقة الآمنة (12 بوجه واحد)، والرمز 21 ملم مع التواصل أسفلها.
  const logoMm = 16
  const contactsMm = 33
  const top = withLogo ? s + logoMm : s
  const bottom = H - s - contactsMm
  return [
    box("trim", b, b, W - b * 2, H - b * 2),
    box("safe", s, s, W - s * 2, H - s * 2),
    ...(withLogo ? [box("zoneLogo", s, s, W - s * 2, logoMm)] : []),
    box("zoneIdentity", s, top, W - s * 2, bottom - top),
    box("zoneContacts", s, bottom, W - s * 2, contactsMm),
  ]
}

/** حصّة الصفحة من الوجه المقصوص: لعرض التصميم المطبوع بلا هامش القصّ في المعاينة. */
export const PRINT_BLEED_SCALE = { x: pageMm.width / CR80.width, y: pageMm.height / CR80.height }

/** مفتاح R2 لتصميم سطح. نسخ Apple تحت المفتاح نفسه بلاحقة المقياس. */
export function designKey(categoryId: string, surface: DesignSurface, version: number): string {
  return `designs/${categoryId}/${surface}/${version}`
}
export const scaleKey = (key: string, scale: number) => `${key}@${scale}x`

/** رابط التصميم العام. الإصدار من المفتاح فيتغيّر الرابط مع كل رفع. */
export function designUrl(origin: string, categoryId: string, surface: DesignSurface, key: string): string {
  const v = key.split("/").pop() ?? ""
  return `${origin}/api/public/card-design/${encodeURIComponent(categoryId)}/${surface}?v=${encodeURIComponent(v)}`
}
