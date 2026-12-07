// الخطابات: ملء القالب ووثيقة الطباعة. دوال صافية تُختبر في tests/letters.test.ts.
import { formatAmount, formatDate } from "@/lib/format"
import { T } from "@/lib/terms"

export interface LetterEmployee {
  nameAr: string
  idNumber: string | null
  titleAr: string | null
  hireDate: string | null
  gender: string | null
  terminationDate?: string | null
}

/** المتغيّرات المتاحة في القوالب — تُعرض في شاشة أنواع الطلبات. */
export const LETTER_VARIABLES = [
  "addressee",
  "name",
  "idNumber",
  "title",
  "hireDate",
  "salary",
  "works",
  "earns",
  "request",
  "company",
  "endDate",
  "worked",
] as const

/**
 * قيم المتغيّرات. المبلغ بـ«ر.س» لا بالرمز: الخطاب وثيقة طباعة قد تُفتح ببرنامج
 * لا يحمّل خط الرمز — CLAUDE.md §8.
 */
export function letterVariables(
  employee: LetterEmployee,
  opts: { addressee: string | null; salaryHalalas: number; company: string },
): Record<string, string> {
  const female = employee.gender === "female"
  return {
    addressee: opts.addressee?.trim() || T.letters.toWhom,
    name: employee.nameAr,
    idNumber: employee.idNumber ?? "—",
    title: employee.titleAr ?? "—",
    hireDate: employee.hireDate ? formatDate(employee.hireDate) : "—",
    salary: `${formatAmount(opts.salaryHalalas / 100)} ر.س`,
    works: female ? "تعمل" : "يعمل",
    earns: female ? "وتتقاضى" : "ويتقاضى",
    request: female ? "طلبها" : "طلبه",
    company: opts.company,
    // شهادة الخبرة: تاريخ انتهاء الخدمة، أو «تاريخه» لمن على رأس العمل (§١٦-١٧)
    endDate: employee.terminationDate ? formatDate(employee.terminationDate) : T.letters.untilNow,
    worked: female ? "عملت" : "عمل",
  }
}

/** يملأ {{name}} في القالب. ما لا قيمة له يبقى ظاهراً ليُكتشف لا ليختفي. */
export function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (whole, key: string) => vars[key] ?? whole)
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

/**
 * وثيقة الخطاب للطباعة أو الحفظ PDF من المتصفح.
 *
 * استثناء الطباعة في CLAUDE.md §1: تُفتح في نافذتها بلا ورقة أنماط المنصة،
 * فلا تُقرأ فيها var(--…)، وتبقى فاتحة أياً كان وضع القارئ. القيم الحرفية
 * هنا وحدها ولا تتسرّب إلى الواجهة. الاتجاه RTL مكتوب بخصائص منطقية لأن
 * الطباعة من متصفح حديث تفهمها.
 */
export function letterDocument(input: {
  ref: string
  typeName: string
  body: string
  issuedAt: string
  verifyUrl: string
  qrSvg: string
  logoUrl: string
  /** بيانات المنشأة وقت الإصدار، من orgFooter. الفارغ لا يُطبع. */
  orgLines?: { label?: string; value: string }[]
}): string {
  const paragraphs = input.body
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("\n")
  const orgLines = (input.orgLines ?? [])
    .map((l) => `<span>${l.label ? `${escapeHtml(l.label)} ` : ""}<bdi>${escapeHtml(l.value)}</bdi></span>`)
    .join(" · ")
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(input.typeName)} — ${escapeHtml(input.ref)}</title>
<style>
  /* قيم حرفية عن قصد — انظر التعليق في lib/letters.ts */
  @page { size: A4; margin: 20mm; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #fdfdfe; color: #1b1e24; font-family: "IBM Plex Sans Arabic", Tahoma, Arial, sans-serif; font-size: 16px; line-height: 2; }
  .page { max-width: 170mm; margin: 0 auto; padding-block: 12mm; }
  header { display: flex; justify-content: space-between; align-items: center; border-block-end: 1px solid #d2d4d7; padding-block-end: 6mm; margin-block-end: 10mm; }
  header img { height: 16mm; }
  .meta { font-size: 13px; color: #5f636a; text-align: end; }
  h1 { font-size: 22px; font-weight: 700; text-align: center; margin-block: 0 8mm; }
  p { margin-block: 0 4mm; text-align: justify; }
  footer { display: flex; gap: 6mm; align-items: center; margin-block-start: 16mm; padding-block-start: 6mm; border-block-start: 1px solid #d2d4d7; font-size: 12px; color: #5f636a; }
  footer svg { width: 26mm; height: 26mm; flex: none; }
  .org { margin-block-start: 2mm; font-size: 11px; color: #5f636a; text-align: center; }
  bdi { unicode-bidi: isolate; }
  .actions { text-align: center; margin-block: 6mm; }
  .actions button { font: inherit; padding: 2mm 8mm; border: 1px solid #1b1e24; background: #fdfdfe; color: #1b1e24; border-radius: 10px; cursor: pointer; }
  @media print { .actions { display: none; } .page { padding: 0; } }
</style>
</head>
<body>
<div class="page">
  <div class="actions"><button type="button" onclick="window.print()">${escapeHtml(T.actions.print)}</button></div>
  <header>
    <img src="${escapeHtml(input.logoUrl)}" alt="">
    <div class="meta">
      <div>${escapeHtml(T.letters.ref)}: <bdi>${escapeHtml(input.ref)}</bdi></div>
      <div>${escapeHtml(T.letters.issuedAt)}: <bdi>${escapeHtml(input.issuedAt)}</bdi></div>
    </div>
  </header>
  <h1>${escapeHtml(input.typeName)}</h1>
  ${paragraphs}
  <footer>
    ${input.qrSvg}
    <div>${escapeHtml(T.letters.verifyHint)}<br><bdi>${escapeHtml(input.verifyUrl)}</bdi></div>
  </footer>
  ${orgLines ? `<div class="org">${orgLines}</div>` : ""}
</div>
</body>
</html>`
}
