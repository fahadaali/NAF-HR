import { can } from "@/lib/auth/roles"
import { getCurrentUser } from "@/lib/auth/session"
import { contactsOf } from "@/lib/contacts"
import { toCsv } from "@/lib/csv"
import { formatDate } from "@/lib/format"
import { epochDate } from "@/lib/time"
import { T } from "@/lib/terms"

const F = T.card.contacts

/** تصدير جهات الاتصال CSV: جهاتي، أو كلها بـ ?all=1 لمن يدير البطاقات. */
export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return new Response(null, { status: 401 })
  const all = new URL(request.url).searchParams.get("all") === "1"
  if (all && !can(user.role, "cards.manage")) return new Response(null, { status: 403 })

  const rows = await contactsOf(all ? null : user.employee.id)
  const csv = toCsv([
    [F.name, F.jobTitle, F.company, F.phone, F.email, F.website, F.notes, F.source, ...(all ? [F.owner] : []), T.fields.createdAt],
    ...rows.map(({ c, owner }) => [
      c.name,
      c.title,
      c.company,
      c.phone,
      c.email,
      c.website,
      c.notes,
      c.source === "manual" ? F.manual : F.scan,
      ...(all ? [owner] : []),
      formatDate(epochDate(c.createdAt)),
    ]),
  ])
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="contacts${all ? "-all" : ""}.csv"`,
      "cache-control": "no-store",
    },
  })
}
