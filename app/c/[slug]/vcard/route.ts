import { cardBySlug, logScan, originOf } from "@/lib/card-server"
import { vcard } from "@/lib/card"
import { getEnv } from "@/lib/db"
import { T } from "@/lib/terms"

const PHOTO_LIMIT = 256 * 1024

/** ملف جهة الاتصال. الصورة تُضمَّن إن صغرت، فبعض الهواتف يرفض الملف الكبير. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const found = await cardBySlug(decodeURIComponent(slug))
  if (!found) return new Response(null, { status: 404 })
  const { employee, card } = found

  let photo: { type: string; base64: string } | undefined
  if (employee.photoKey) {
    const object = await getEnv().FILES.get(employee.photoKey)
    if (object && object.size <= PHOTO_LIMIT) {
      const bytes = new Uint8Array(await object.arrayBuffer())
      let bin = ""
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      photo = { type: object.httpMetadata?.contentType === "image/png" ? "PNG" : "JPEG", base64: btoa(bin) }
    }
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
