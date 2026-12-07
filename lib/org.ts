// بيانات المنشأة — naf-terms.md §١٦-١٥. تُحفظ في جدول الإعدادات بمفتاح واحد،
// وتظهر في ترويسة الخطابات وتذييلها وفي متغيّر القالب {{company}}.
// دوال صافية تُختبر في tests/org.test.ts.
import { T } from "@/lib/terms"

export const ORG_KEY = "org"

export const ORG_FIELDS = ["nameAr", "nameEn", "cr", "vat", "address", "phone", "email", "website"] as const
export type OrgField = (typeof ORG_FIELDS)[number]
export type Org = Record<OrgField, string>

export const EMPTY_ORG: Org = { nameAr: "", nameEn: "", cr: "", vat: "", address: "", phone: "", email: "", website: "" }

/** ما خُزّن، أو الفارغ. حقلٌ ناقص أو بغير نوعه يُقرأ فارغاً. */
export function parseOrg(value: string | null | undefined): Org {
  if (!value) return { ...EMPTY_ORG }
  try {
    const raw = JSON.parse(value) as Record<string, unknown>
    const org = { ...EMPTY_ORG }
    for (const f of ORG_FIELDS) if (typeof raw[f] === "string") org[f] = (raw[f] as string).trim()
    return org
  } catch {
    return { ...EMPTY_ORG }
  }
}

/** اسم المنشأة في الخطاب: ما أُدخل، وإلا الاسم المسجّل «شركة ناف القانونية». */
export function companyName(org: Org): string {
  return org.nameAr || T.card.org
}

/**
 * سطور تذييل الخطاب: ما أُدخل وحده، فلا يُطبع سطرٌ فارغ. الأرقام والروابط
 * تُعاد منفصلة ليعزلها من يرسمها (bdi) — CLAUDE.md §٢.
 */
export function orgFooter(org: Org): { label?: string; value: string }[] {
  const lines: { label?: string; value: string }[] = []
  if (org.nameAr) lines.push({ value: org.nameAr })
  if (org.cr) lines.push({ label: T.org.footer.cr, value: org.cr })
  if (org.vat) lines.push({ label: T.org.footer.vat, value: org.vat })
  if (org.address) lines.push({ value: org.address })
  for (const v of [org.phone, org.email, org.website]) if (v) lines.push({ value: v })
  return lines
}

/** الموقع الإلكتروني رابطٌ يبدأ بـ https:// أو فارغ. */
export function isOrgWebsite(v: string): boolean {
  if (!v) return true
  try {
    return new URL(v).protocol === "https:"
  } catch {
    return false
  }
}
