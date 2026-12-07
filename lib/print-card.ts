// بطاقة العمل البلاستيكية للطباعة — مقاس CR80 طولياً (53.98 × 85.6 ملم) مع هامش قصّ 3 ملم.
// الاتجاه الطولي قرار ناف للبطاقتين المطبوعة والرقمية.
//
// قيم حرفية عن قصد: الوثيقة تُفتح في نافذتها وتُرسل إلى طابعة بطاقات أو مطبعة،
// فلا تقرأ رموز المظهر وتبقى فاتحة مهما كان وضع القارئ — استثناء الطباعة في
// CLAUDE.md §1. ألوان الوجه الأمامي ألوان فئة البطاقة، وهي بيانات المحفظة نفسها
// فتتطابق البطاقتان. لا تتسرب هذه القيم إلى الواجهة.

import { escapeHtml } from "@/lib/letters"
import { formatPhone } from "@/lib/format"
import type { PublicCard } from "@/lib/card"
import { T } from "@/lib/terms"
import { isDark, luminance } from "@/lib/color"
import { CR80 } from "@/lib/print-card-size"
export { CR80 }

export { luminance }

export type PrintSides = 1 | 2


export interface PrintCardInput {
  card: PublicCard
  url: string
  qrSvg: string
  bg: string
  fg: string
  /** التصميم المطبوع للفئة: صورة تغطّي الصفحة بهامش قصّها، وهل ترسم المنصة الشعار فوقها */
  design?: { url: string; logo: boolean } | null
}

/** على خلفية داكنة تُستعمل النسخة البيضاء من الشعار. */
export function logoFor(bg: string, origin: string): string {
  return `${origin}/brand/${isDark(bg) ? "naf-logo-dark.svg" : "naf-logo.svg"}`
}

const P = T.card.print

function contacts(c: PublicCard): string {
  const rows = [
    c.workPhone ? `<div><span>${escapeHtml(P.workPhone)}</span><bdi dir="ltr">${escapeHtml(formatPhone(c.workPhone))}</bdi></div>` : "",
    c.mobile ? `<div><span>${escapeHtml(P.mobile)}</span><bdi dir="ltr">${escapeHtml(formatPhone(c.mobile))}</bdi></div>` : "",
    `<div><span>${escapeHtml(P.email)}</span><bdi dir="ltr">${escapeHtml(c.email)}</bdi></div>`,
  ]
  return `<div class="contacts">${rows.join("")}</div>`
}

function identity(c: PublicCard): string {
  return `<div class="identity">
    <div class="name">${escapeHtml(c.nameAr)}</div>
    ${c.nameEn ? `<div class="name-en" lang="en" dir="ltr">${escapeHtml(c.nameEn)}</div>` : ""}
    ${c.titleAr ? `<div class="title">${escapeHtml(c.titleAr)}</div>` : ""}
    ${c.departmentAr ? `<div class="dept">${escapeHtml(c.departmentAr)}</div>` : ""}
  </div>`
}

// الأسود الخالص على الأبيض الخالص عمداً: ماسح QR يحتاج أعلى تباين، فلا يُعكس هنا رمز.
function qr(svg: string): string {
  return svg.replace('fill="currentColor"', 'fill="#000000"')
}

/** الصفحات بالترتيب: لكل موظف وجهه الأمامي ثم الخلفي إن كانت البطاقة بوجهين. */
export function printCardsDocument(input: { cards: PrintCardInput[]; sides: PrintSides; origin: string }): string {
  const { width, height, bleed, safe } = CR80
  const pw = width + bleed * 2
  const ph = height + bleed * 2
  const inset = bleed + safe

  const pages = input.cards
    .map(({ card, url, qrSvg, bg, fg, design }) => {
      // التصميم بمقاس الصفحة مع هامش القصّ (lib/card-design.ts)، فيغطّيها كما هو. لون الفئة تحته
      // يبقى ظاهراً من أجزائه الشفافة. «بدون شعار»: الشعار في التصميم نفسه فلا يُرسم فوقه.
      const art = design ? `;background-image:url('${escapeHtml(design.url)}');background-size:cover;background-position:center` : ""
      const logoTag = design && !design.logo ? "" : `<img class="logo" src="${escapeHtml(logoFor(bg, input.origin))}" alt="">`
      if (input.sides === 1) {
        return `<section class="page front single" style="background:${bg};color:${fg}${art}">
  ${logoTag}
  ${identity(card)}
  <div class="qr small">${qr(qrSvg)}</div>
  ${contacts(card)}
</section>`
      }
      return `<section class="page front" style="background:${bg};color:${fg}${art}">
  ${logoTag}
  ${identity(card)}
</section>
<section class="page back">
  <div class="qr">${qr(qrSvg)}</div>
  ${contacts(card)}
  <div class="url"><bdi dir="ltr">${escapeHtml(url.replace(/^https?:\/\//, ""))}</bdi></div>
</section>`
    })
    .join("\n")

  const font = (w: number, s: string, range: string) =>
    `@font-face { font-family: "IBM Plex Sans Arabic"; font-weight: ${w}; src: url("${input.origin}/fonts/ibm-plex-sans-arabic-${s}-${w}-normal.woff2") format("woff2"); unicode-range: ${range}; }`
  const AR = "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC"
  const LAT = "U+0000-00FF, U+2010-205F, U+20AC"

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(P.title)}</title>
<style>
  /* قيم حرفية عن قصد — انظر رأس lib/print-card.ts */
  ${font(400, "arabic", AR)}
  ${font(700, "arabic", AR)}
  ${font(400, "latin", LAT)}
  ${font(700, "latin", LAT)}
  @page { size: ${pw}mm ${ph}mm; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: #e4e6e9; }
  body { font-family: "IBM Plex Sans Arabic", Tahoma, Arial, sans-serif; line-height: 1.5; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { position: relative; width: ${pw}mm; height: ${ph}mm; padding: ${inset}mm; overflow: hidden; background: #fdfdfe; color: #1b1e24; display: flex; flex-direction: column; break-after: page; margin: 6mm auto; }
  .page:last-child { break-after: auto; }
  .page { align-items: center; text-align: center; }
  .logo { height: 16mm; }
  .identity { margin-block: auto; }
  .name { font-size: 13pt; font-weight: 700; line-height: 1.4; }
  .name-en { font-size: 8pt; opacity: 0.85; }
  .title { font-size: 9pt; margin-block-start: 1.5mm; }
  .dept { font-size: 8pt; opacity: 0.85; }
  .contacts { font-size: 7.5pt; display: grid; gap: 1.2mm; }
  .contacts span { display: block; font-size: 6pt; opacity: 0.7; }
  .qr svg { width: 34mm; height: 34mm; display: block; background: #ffffff; }
  .back .qr { margin-block: auto 4mm; }
  .back .contacts { margin-block-end: auto; }
  .single .logo { height: 12mm; }
  .single .identity { margin-block: 3mm 2mm; }
  .single .name { font-size: 11.5pt; }
  .single .qr { margin-block: auto 2mm; }
  .single .qr svg { width: 21mm; height: 21mm; }
  .single .contacts { font-size: 6.5pt; gap: 0.6mm; }
  .single .contacts span { display: inline; font-size: 5.5pt; margin-inline-end: 1mm; }
  .url { font-size: 6.5pt; opacity: 0.7; }
  bdi { unicode-bidi: isolate; }
  /* على الشاشة فقط: خط القصّ وحدّ الأمان للمراجعة قبل الإرسال.
     القصّ يعكس --destructive والأمان --info بقيمتيهما الفاتحتين، و3.18mm انحناء بطاقة CR80 نفسها (ISO/IEC 7810) لا درجة من سلّم الواجهة. */
  .page::before, .page::after { content: ""; position: absolute; pointer-events: none; }
  .page::before { inset: ${bleed}mm; border: 0.2mm dashed #df3337; border-radius: 3.18mm; }
  .page::after { inset: ${inset}mm; border: 0.2mm dotted #1b7db4; }
  .actions { position: sticky; top: 0; display: flex; justify-content: center; gap: 4mm; padding: 4mm; background: #fdfdfe; border-block-end: 1px solid #d2d4d7; font-size: 11pt; }
  .actions button { font: inherit; padding: 1.5mm 6mm; border: 1px solid #1b1e24; background: #fdfdfe; color: #1b1e24; border-radius: 10px; cursor: pointer; }
  @media print {
    html, body { background: none; }
    .actions, .page::before, .page::after { display: none; }
    .page { margin: 0; }
  }
</style>
</head>
<body>
<div class="actions">
  <span>${escapeHtml(P.summary(input.cards.length, input.sides))}</span>
  <button type="button" onclick="window.print()">${escapeHtml(T.actions.print)}</button>
</div>
${pages}
</body>
</html>`
}
