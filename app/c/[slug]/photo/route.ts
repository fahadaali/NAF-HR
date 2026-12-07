import { cardBySlug } from "@/lib/card-server"
import { cardPhoto } from "@/lib/photo"

/** صورة الموظف على بطاقته العامة — عامة لأن البطاقة تُشارك خارج ناف. المرفوعة، وإلا صورة حساب المركز. */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const found = await cardBySlug(decodeURIComponent(slug))
  if (!found) return new Response(null, { status: 404 })
  const photo = await cardPhoto(found.employee)
  if (!photo) return new Response(null, { status: 404 })
  return new Response(photo.bytes, {
    headers: {
      "content-type": photo.contentType,
      "cache-control": "public, max-age=300",
      "x-content-type-options": "nosniff",
    },
  })
}
