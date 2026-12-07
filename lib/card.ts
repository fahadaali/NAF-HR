// البطاقة الرقمية: ما يظهر للعامة، وملف vCard. دوال صافية تُختبر في tests/card.test.ts.
// الحقول العامة بقرار ناف: الاسم والمسمى والقسم، وبريد العمل، وهاتف العمل، والجوال
// إن اختار الموظف إظهاره.

export interface CardSource {
  nameAr: string
  nameEn: string | null
  cardNameAr: string | null
  cardNameEn: string | null
  titleAr: string | null
  titleEn: string | null
  email: string
  workPhone: string | null
  mobile: string | null
  cardShowMobile: number
  cardSlug: string | null
  photoKey: string | null
  accountPicture: string | null
}

export interface PublicCard {
  slug: string
  nameAr: string
  nameEn: string | null
  titleAr: string | null
  titleEn: string | null
  departmentAr: string | null
  departmentEn: string | null
  email: string
  workPhone: string | null
  mobile: string | null
  hasPhoto: boolean
}

export function publicCard(e: CardSource, dept: { nameAr: string; nameEn: string | null } | null): PublicCard | null {
  if (!e.cardSlug) return null
  return {
    slug: e.cardSlug,
    nameAr: e.cardNameAr?.trim() || e.nameAr,
    nameEn: e.cardNameEn?.trim() || e.nameEn,
    titleAr: e.titleAr,
    titleEn: e.titleEn,
    departmentAr: dept?.nameAr ?? null,
    departmentEn: dept?.nameEn ?? null,
    email: e.email,
    workPhone: e.workPhone,
    mobile: e.cardShowMobile ? e.mobile : null,
    // المرفوعة أولاً، وإلا صورة حساب المركز — lib/photo.ts › cardPhoto
    hasPhoto: Boolean(e.photoKey || e.accountPicture),
  }
}

/** رقم سعودي بصيغة E.164 بلا «+» لروابط واتساب، أو null إن لم يكن رقماً سعودياً صالحاً. */
export function saudiDigits(value: string | null): string | null {
  if (!value) return null
  const d = value.replace(/\D/g, "").replace(/^00966|^966|^0/, "")
  return /^\d{9}$/.test(d) ? `966${d}` : null
}

/** رابط الاتصال: الرقم الدولي إن أمكن، وإلا الرقم كما هو. */
/**
 * ألوان البطاقة إن خلت الفئات: هي ألوان الفئة الافتراضية المبذورة في migrations/0005_cards.sql.
 * بياناتٌ تُرسل إلى Apple وGoogle وتُطبع، لا ألوان واجهة — فهي حرفية في مصدرٍ واحد تشترك فيه
 * المحفظة والطباعة فتتطابق البطاقتان. وتعكس القيم الفاتحة لـ--primary و--primary-foreground
 * (v2.49.0) لا --mark-navy: لون الهوية لا يصير لوحة (CLAUDE.md §1 و§6).
 */
export const DEFAULT_CARD_COLORS = { bg: "#222F3F", fg: "#FFFFFF" } as const

export function telHref(value: string): string {
  const d = saudiDigits(value)
  return `tel:${d ? `+${d}` : value.replace(/[^\d+]/g, "")}`
}

/** واتساب عبر api.whatsapp.com/send لا wa.me — naf-terms.md §«رسالة واتساب». */
export function whatsappHref(value: string): string | null {
  const d = saudiDigits(value)
  return d ? `https://api.whatsapp.com/send?phone=${d}` : null
}

const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1")

/** يطوي أسطر vCard عند 75 بايتاً كما يشترط RFC 6350، دون قطع حرفٍ متعدد البايتات. */
function fold(line: string): string {
  const enc = new TextEncoder()
  const out: string[] = []
  let cur = ""
  let size = 0
  for (const ch of line) {
    const n = enc.encode(ch).length
    if (size + n > (out.length ? 74 : 75)) {
      out.push(cur)
      cur = ""
      size = 0
    }
    cur += ch
    size += n
  }
  out.push(cur)
  return out.join("\r\n ")
}

/** ملف vCard 3.0 — أوسع الصيغ قبولاً في هواتف iOS وAndroid. */
export function vcard(c: PublicCard, opts: { org: string; url: string; photo?: { type: string; base64: string } }): string {
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:;${esc(c.nameAr)};;;`,
    `FN:${esc(c.nameAr)}`,
    c.nameEn ? `X-PHONETIC-FIRST-NAME:${esc(c.nameEn)}` : null,
    `ORG:${esc(opts.org)}${c.departmentAr ? `;${esc(c.departmentAr)}` : ""}`,
    c.titleAr ? `TITLE:${esc(c.titleAr)}` : null,
    `EMAIL;TYPE=INTERNET,WORK:${esc(c.email)}`,
    c.workPhone ? `TEL;TYPE=WORK,VOICE:${telHref(c.workPhone).slice(4)}` : null,
    c.mobile ? `TEL;TYPE=CELL:${telHref(c.mobile).slice(4)}` : null,
    `URL:${opts.url}`,
    opts.photo ? `PHOTO;ENCODING=b;TYPE=${opts.photo.type}:${opts.photo.base64}` : null,
    "END:VCARD",
  ].filter((l): l is string => l !== null)
  return lines.map(fold).join("\r\n") + "\r\n"
}

/* ── مسح البطاقات الورقية ── */

export interface ScannedContact {
  name: string
  title: string
  company: string
  phone: string
  email: string
  website: string
}

const FIELDS: (keyof ScannedContact)[] = ["name", "title", "company", "phone", "email", "website"]

/**
 * يقرأ ما أعاده نموذج الرؤية. النماذج تلفّ JSON أحياناً بنصٍّ أو بأسوار markdown،
 * فيُلتقط أول كائن، وكل حقلٍ ناقص يصير نصاً فارغاً يملؤه الموظف عند المراجعة.
 */
export function parseScan(raw: string): ScannedContact | null {
  const match = raw.match(/\{[\s\S]*\}/)
  if (!match) return null
  let obj: Record<string, unknown>
  try {
    obj = JSON.parse(match[0])
  } catch {
    return null
  }
  const out = {} as ScannedContact
  for (const f of FIELDS) {
    const v = obj[f]
    out[f] = typeof v === "string" ? v.trim().slice(0, 200) : Array.isArray(v) ? v.filter((x) => typeof x === "string").join(" / ").slice(0, 200) : ""
  }
  if (out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) out.email = ""
  return FIELDS.some((f) => out[f]) ? out : null
}

export const SCAN_PROMPT =
  'Extract the contact details from this business card image. Reply with one JSON object only, no prose, with these string keys: "name", "title", "company", "phone", "email", "website". Keep Arabic text in Arabic. Use "" for anything not on the card. If there are several phone numbers, join them with " / ".'
