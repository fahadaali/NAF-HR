// بريد تنبيه انتهاء الوثائق — استثناء قوالب البريد في CLAUDE.md §1.
//
// قيم حرفية وخصائص اتجاه فيزيائية عن قصد: عملاء البريد لا يقرؤون متغيرات CSS،
// والقديم منها لا يقرأ الخصائص المنطقية. القالب عربي، فالجهة اليمنى تُكتب
// صراحةً (border-right وtext-align: right) حيث تستعمل الواجهة inline-start.
// لا تتسرب هذه القيم إلى الواجهة. الاستيراد نسبيّ: يُحزم مع worker.ts.
import { formatDate, formatNumber } from "./format"
import { T } from "./terms"
import { daysUntil, type ExpiryRow } from "./expiry"

const D = T.dashboard.hr
const A = T.dashboard.alert

// ألوان القالب تعكس القيم الفاتحة لرموز naf-theme.css (v2.48.1) وتتغيّر معها:
// INK = --foreground · MUTED = --muted-foreground · LINE = --border
// PRIMARY = --primary (لا --mark-navy) · PAPER = --card · PAGE = --background.
// الانحناء: 10px تحكّم و20px بطاقة كسلّم --radius-*.
const INK = "#1b1e24"
const MUTED = "#5f636a"
const LINE = "#d2d4d7"
const PRIMARY = "#222f3f"
const PAPER = "#fdfdfe"
const PAGE = "#e4e6e9"

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

/** عزل الاتجاه للأرقام والتواريخ داخل النص العربي. */
const bdi = (s: string) => `<bdi dir="ltr" style="unicode-bidi:isolate">${esc(s)}</bdi>`

function leftText(today: string, date: string): string {
  const n = daysUntil(today, date)
  if (n < 0) return esc(D.expired)
  if (n === 0) return esc(A.today)
  return esc(D.daysLeft(n, "⁨" + formatNumber(n) + "⁩"))
}

export function expiryEmail(input: { rows: ExpiryRow[]; today: string; origin?: string }): { subject: string; html: string; text: string } {
  const { rows, today } = input
  const subject = A.subject(formatNumber(rows.length))
  const cell = `padding:10px 12px;border-bottom:1px solid ${LINE};text-align:right;vertical-align:top;`
  const head = `padding:8px 12px;border-bottom:2px solid ${LINE};text-align:right;color:${MUTED};font-weight:600;font-size:13px;`

  const body = rows
    .map(
      (r) => `<tr>
  <td style="${cell}">${esc(r.employeeName)}</td>
  <td style="${cell}">${esc(r.title ?? D.kinds[r.kind])}</td>
  <td style="${cell}">${bdi(formatDate(r.date))}</td>
  <td style="${cell}">${leftText(today, r.date)}</td>
</tr>`,
    )
    .join("\n")

  const link = input.origin
    ? `<p style="margin:24px 0 0"><a href="${esc(input.origin)}/" style="display:inline-block;background:${PRIMARY};color:${PAPER};text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:600">${esc(A.open)}</a></p>`
    : ""

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:24px 12px;background:${PAGE};font-family:'IBM Plex Sans Arabic',Tahoma,Arial,sans-serif;color:${INK};direction:rtl">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;margin:0 auto;background:${PAPER};border-radius:20px;border-right:4px solid ${PRIMARY}">
<tr><td style="padding:24px;text-align:right">
  <h1 style="margin:0 0 8px;font-size:20px;line-height:1.6;color:${INK}">${esc(A.heading)}</h1>
  <p style="margin:0 0 20px;font-size:14px;line-height:1.9;color:${MUTED}">${esc(A.intro)}</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px;line-height:1.7">
    <thead><tr>
      <th style="${head}">${esc(A.employee)}</th>
      <th style="${head}">${esc(A.document)}</th>
      <th style="${head}">${esc(A.expiresOn)}</th>
      <th style="${head}">${esc(A.left)}</th>
    </tr></thead>
    <tbody>${body}</tbody>
  </table>
  ${link}
  <p style="margin:24px 0 0;font-size:12px;line-height:1.8;color:${MUTED}">${esc(A.footer)}</p>
</td></tr>
</table>
</body>
</html>`

  const text = [
    A.heading,
    "",
    A.intro,
    "",
    ...rows.map((r) => {
      const n = daysUntil(today, r.date)
      const left = n < 0 ? D.expired : n === 0 ? A.today : D.daysLeft(n, formatNumber(n))
      return `- ${r.employeeName} · ${r.title ?? D.kinds[r.kind]} · ${formatDate(r.date)} · ${left}`
    }),
    "",
    input.origin ? `${A.open}: ${input.origin}/` : "",
    A.footer,
  ].join("\n")

  return { subject, html, text }
}
