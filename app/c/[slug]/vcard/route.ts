import { cardBySlug, logScan, originOf } from "@/lib/card-server"
import { vcard } from "@/lib/card"
import { cardPhoto, vcardPhoto } from "@/lib/photo"
import { T } from "@/lib/terms"

const PHOTO_LIMIT = 256 * 1024
// ما تقبله الهواتف في PHOTO. غيرها، أو ما تجاوز الحد، يُصغَّر PNG بشفافيته — lib/photo.ts › vcardPhoto
const VCARD_TYPES: Record<string, string> = { "image/jpeg": "JPEG", "image/png": "PNG", "image/gif": "GIF" }

/** ملف جهة الاتصال. الصورة تُضمَّن إن صغرت، فبعض الهواتف يرفض الملف الكبير. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const found = await cardBySlug(decodeURIComponent(slug))
  if (!found) return new Response(null, { status: 404 })
  const { employee, card } = found

  let photo: { type: string; base64: string } | undefined
  const stored = await cardPhoto(employee)
  const vcardType = stored && VCARD_TYPES[stored.contentType]
  let embed: { bytes: ArrayBuffer; type: string } | null = null
  if (stored && vcardType && stored.bytes.byteLength <= PHOTO_LIMIT) embed = { bytes: stored.bytes, type: vcardType }
  else if (stored) {
    const small = await vcardPhoto(stored)
    if (small && small.byteLength <= PHOTO_LIMIT) embed = { bytes: small, type: "PNG" }
  }
  if (embed) {
    const bytes = new Uint8Array(embed.bytes)
    let bin = ""
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    photo = { type: embed.type, base64: btoa(bin) }
  }

  await logScan(employee.id, "vcard_download", request.headers)
  // من الصفحة الإنجليزية يُطلب بـ ?lang=en، فيُكتب اسم الشركة الإنجليزي.
  const en = new URL(request.url).searchParams.get("lang") === "en"
  const body = vcard(card, { org: en ? T.card.orgEn : T.card.org, url: `${originOf(request.headers)}/c/${card.slug}`, photo })
  return new Response(body, {
    headers: {
      "content-type": "text/vcard; charset=utf-8",
      "content-disposition": `attachment; filename="${card.slug}.vcf"`,
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  })
}
