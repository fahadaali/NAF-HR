import { eq } from "drizzle-orm"

import { can } from "@/lib/auth/roles"
import { getCurrentUser } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { formatDate } from "@/lib/format"
import { letterDocument } from "@/lib/letters"
import { orgFooter, parseOrg } from "@/lib/org"
import { qrSvg } from "@/lib/qr"
import { riyadhClock } from "@/lib/time"

/** وثيقة الخطاب للطباعة: لصاحبه وللموارد البشرية. */
export async function GET(request: Request, { params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params
  const user = await getCurrentUser()
  if (!user) return new Response(null, { status: 401 })

  const letter = await getDb().query.letters.findFirst({ where: eq(schema.letters.ref, ref) })
  if (!letter) return new Response(null, { status: 404 })
  if (letter.employeeId !== user.employee.id && !can(user.role, "requests.manage")) {
    return new Response(null, { status: 403 })
  }

  const origin = new URL(request.url).origin
  const verifyUrl = `${origin}/verify/${encodeURIComponent(letter.ref)}`
  const html = letterDocument({
    ref: letter.ref,
    typeName: letter.typeName,
    body: letter.body,
    issuedAt: formatDate(riyadhClock(letter.issuedAt)),
    verifyUrl,
    qrSvg: qrSvg(verifyUrl),
    logoUrl: `${origin}/brand/naf-logo.svg`,
    // بيانات المنشأة كما كانت وقت الإصدار؛ خطابٌ صدر قبلها بلا تذييل لها
    orgLines: orgFooter(parseOrg(letter.org)),
  })
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" },
  })
}
