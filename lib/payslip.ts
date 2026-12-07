// قسيمة الراتب وثيقةُ طباعة تُكتب في نافذتها: لا ترث أنماط التطبيق ولا تقرأ var(--…)،
// وتبقى فاتحة أياً كان وضع القارئ — استثناء الطباعة في CLAUDE.md §١. القيم الحرفية هنا
// مطابقة لقيم خطاب الموارد البشرية في lib/letters.ts، ولا تتسرّب إلى الواجهة.
// وتعكس القيم الفاتحة لرموز naf-theme.css (v2.48.1) وتتغيّر معها: النص #1b1e24 = --foreground،
// والثانوي #5f636a = --muted-foreground، والفواصل #d2d4d7 = --border، والورق #fdfdfe = --card، والصفحة #e4e6e9 = --background، وانحناء أزرار الشريط 10px كانحناء التحكّم.
// المبالغ بصيغة الطباعة «12,400.00 ر.س» — §٨.
import { escapeHtml } from "./letters"
import { formatAmount, formatNumber } from "./format"
import { T } from "./terms"

const P = T.payroll
const money = (halalas: number) => `<bdi class="num">${formatAmount(halalas / 100)} ر.س</bdi>`

export interface PayslipInput {
  month: string // مُنسّق
  employeeName: string
  employeeNo: string
  title: string | null
  paidDays: number
  earnings: [string, number][]
  deductions: [string, number][]
  net: number
  logoUrl: string
}

export function payslipDocument(i: PayslipInput): string {
  const rows = (list: [string, number][]) =>
    list
      .filter(([, v]) => v !== 0)
      .map(([label, v]) => `<tr><td>${escapeHtml(label)}</td><td class="amt">${money(v)}</td></tr>`)
      .join("\n")
  const total = (list: [string, number][]) => list.reduce((a, [, v]) => a + v, 0)
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(P.payslip.title)} — ${escapeHtml(i.month)}</title>
<style>
  /* قيم حرفية عن قصد — انظر التعليق في lib/payslip.ts */
  @page { size: A4; margin: 20mm; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #fdfdfe; color: #1b1e24; font-family: "IBM Plex Sans Arabic", Tahoma, Arial, sans-serif; font-size: 15px; line-height: 1.9; }
  .page { max-width: 170mm; margin: 0 auto; padding-block: 12mm; }
  header { display: flex; justify-content: space-between; align-items: center; border-block-end: 1px solid #d2d4d7; padding-block-end: 6mm; margin-block-end: 8mm; }
  header img { height: 16mm; }
  h1 { font-size: 22px; font-weight: 700; margin: 0; }
  dl { display: grid; grid-template-columns: repeat(2, 1fr); gap: 2mm 8mm; margin: 0 0 8mm; }
  dt { font-size: 13px; color: #5f636a; }
  dd { margin: 0; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; margin-block-end: 6mm; }
  caption { text-align: start; font-weight: 700; padding-block-end: 2mm; }
  td { padding: 2mm 0; border-block-end: 1px solid #d2d4d7; }
  .amt { text-align: end; }
  tfoot td { font-weight: 700; border-block-end: none; }
  .net { display: flex; justify-content: space-between; font-size: 20px; font-weight: 700; border-block-start: 2px solid #1b1e24; padding-block-start: 4mm; }
  .num { font-variant-numeric: tabular-nums; }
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
    <h1>${escapeHtml(P.payslip.title)} · <bdi class="num">${escapeHtml(i.month)}</bdi></h1>
    <img src="${escapeHtml(i.logoUrl)}" alt="">
  </header>
  <dl>
    <div><dt>${escapeHtml(P.adjustments.employee)}</dt><dd>${escapeHtml(i.employeeName)}</dd></div>
    <div><dt>${escapeHtml(T.employee.f.employeeNo)}</dt><dd><bdi class="num">${escapeHtml(i.employeeNo)}</bdi></dd></div>
    <div><dt>${escapeHtml(T.employee.f.titleAr)}</dt><dd>${escapeHtml(i.title ?? "—")}</dd></div>
    <div><dt>${escapeHtml(P.paidDays)}</dt><dd><bdi class="num">${formatNumber(i.paidDays)}</bdi></dd></div>
  </dl>
  <table>
    <caption>${escapeHtml(P.payslip.earnings)}</caption>
    <tbody>${rows(i.earnings)}</tbody>
    <tfoot><tr><td>${escapeHtml(P.gross)}</td><td class="amt">${money(total(i.earnings))}</td></tr></tfoot>
  </table>
  <table>
    <caption>${escapeHtml(P.payslip.deductionsTitle)}</caption>
    <tbody>${rows(i.deductions)}</tbody>
    <tfoot><tr><td>${escapeHtml(P.payslip.totalDeductions)}</td><td class="amt">${money(total(i.deductions))}</td></tr></tfoot>
  </table>
  <div class="net"><span>${escapeHtml(P.net)}</span>${money(i.net)}</div>
</div>
</body>
</html>`
}
