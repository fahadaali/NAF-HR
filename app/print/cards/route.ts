import { and, eq, inArray } from "drizzle-orm"

import { can } from "@/lib/auth/roles"
import { getCurrentUser } from "@/lib/auth/session"
import { DEFAULT_CARD_COLORS } from "@/lib/card"
import { cardOf, categoryFor, originOf } from "@/lib/card-server"
import { getDb, schema } from "@/lib/db"
import { escapeHtml } from "@/lib/letters"
import { printCardsDocument, type PrintCardInput } from "@/lib/print-card"
import { qrSvg } from "@/lib/qr"
import { designUrl } from "@/lib/card-design"
import { T } from "@/lib/terms"

/**
 * ملف طباعة البطاقات البلاستيكية. الموارد البشرية تطبع دفعةً: موظفين بـ ?ids=
 * أو فئةً بـ ?category= أو كل البطاقات النشطة. الموظف يرى معاينة بطاقته وحدها.
 * ?sides=1 وجه واحد، وغيره وجهان.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return new Response(null, { status: 401 })
  const q = new URL(request.url).searchParams
  const sides = q.get("sides") === "1" ? 1 : 2
  const manage = can(user.role, "cards.manage")

  const db = getDb()
  const base = and(eq(schema.employees.status, "active"), eq(schema.employees.cardActive, 1))
  const ids = q.getAll("ids").flatMap((v) => v.split(",")).filter(Boolean)
  const category = q.get("category") ?? ""

  let employees: (typeof schema.employees.$inferSelect)[]
  if (!manage) {
    employees = user.employee.status === "active" && user.employee.cardActive ? [user.employee] : []
  } else if (ids.length) {
    employees = await db.select().from(schema.employees).where(and(base, inArray(schema.employees.id, ids.slice(0, 500))))
  } else if (category) {
    const def = await categoryFor(null)
    employees = (await db.select().from(schema.employees).where(base)).filter(
      (e) => e.cardCategoryId === category || (!e.cardCategoryId && def?.id === category),
    )
  } else {
    employees = await db.select().from(schema.employees).where(base)
  }
  employees.sort((a, b) => a.nameAr.localeCompare(b.nameAr, "ar"))

  const origin = originOf(request.headers)
  const cards: PrintCardInput[] = []
  for (const e of employees) {
    const card = await cardOf(e)
    if (!card) continue
    const cat = await categoryFor(e.cardCategoryId)
    const url = `${origin}/c/${card.slug}`
    cards.push({
      card,
      url,
      qrSvg: qrSvg(url),
      bg: cat?.bgColor ?? DEFAULT_CARD_COLORS.bg,
      fg: cat?.fgColor ?? DEFAULT_CARD_COLORS.fg,
      design: cat?.printDesignKey ? { url: designUrl(origin, cat.id, "print", cat.printDesignKey), logo: cat.printDesignLogo === 1 } : null,
    })
  }

  const body = cards.length
    ? printCardsDocument({ cards, sides, origin })
    : // صفحة فارغة بقيم حرفية — استثناء الطباعة كبقية هذه الوثيقة
      `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>${escapeHtml(T.card.print.title)}</title><p style="font-family:sans-serif;padding:2rem">${escapeHtml(T.card.print.empty)}</p></html>`
  return new Response(body, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" },
  })
}
