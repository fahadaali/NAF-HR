// صورة البطاقة المنزّلة من «بطاقتي» («تنزيل كصورة»): البطاقة كما في معاينتها ورمز QR تحتها،
// ملف PNG يُرسم في المتصفح على لوحة canvas.
//
// قيم حرفية عن قصد: الملف يُشارك خارج المنصة فلا يقرأ رموز المظهر، ويبقى فاتحاً أيّاً كان
// وضع القارئ — استثناء الطباعة والمستندات المولّدة في CLAUDE.md §1، وألوان الفئة وتصميمها
// تحت حالتها الثالثة. الأبيض والأسود الخالصان لمربّع QR كرمز البطاقة المطبوعة، فالماسح يحتاج
// أعلى تباين. والخطّ العائلة المسجّلة من ملفاتها في public/fonts. لا تتسرب هذه القيم إلى الواجهة.

import { CR80, FONT_RANGES } from "@/lib/print-card-size"
import { PRINT_BLEED_SCALE } from "@/lib/card-design"

export interface CardImageInput {
  name: string
  title: string | null
  department: string | null
  /** الهواتف منسّقةً من naf-format، ثم البريد */
  contacts: string[]
  bg: string
  fg: string
  /** شعار PNG، أو null إن كان الشعار داخل تصميم الفئة */
  logo: string | null
  photo: string | null
  /** تصميم الوجه المطبوع بهامش قصّه، إن كان للفئة */
  design: string | null
  qr: string
  fileName: string
}

const FAMILY = "IBM Plex Sans Arabic"
const WHITE = "#FFFFFF"
const BLACK = "#000000"

/** مقياس الرسم: المعاينة على الشاشة بعرض 224 بكسل (w-56)، والصورة أربعة أضعافها. */
const S = 4
const CARD_W = 224 * S
const CARD_H = Math.round((CARD_W * CR80.height) / CR80.width)
const MARGIN = 16 * S
const QR = 112 * S
const RADIUS = 20 * S

async function loadFonts() {
  const faces = [400, 700].flatMap((weight) =>
    (["arabic", "latin"] as const).map(
      (subset) =>
        new FontFace(FAMILY, `url(/fonts/ibm-plex-sans-arabic-${subset}-${weight}-normal.woff2)`, {
          weight: String(weight),
          unicodeRange: FONT_RANGES[subset],
        }),
    ),
  )
  await Promise.all(faces.map(async (f) => document.fonts.add(await f.load())))
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/** يصغّر الخطّ حتى يتّسع النص للعرض. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, width: number) {
  let s = size
  ctx.font = `${weight} ${s}px "${FAMILY}"`
  while (s > 8 && ctx.measureText(text).width > width) {
    s -= 2
    ctx.font = `${weight} ${s}px "${FAMILY}"`
  }
  return s
}

export async function downloadCardImage(input: CardImageInput): Promise<void> {
  await loadFonts()
  const [logo, photo, design] = await Promise.all([
    input.logo ? loadImage(input.logo) : null,
    input.photo ? loadImage(input.photo) : null,
    input.design ? loadImage(input.design) : null,
  ])
  const qrSource = input.qr
    .replace('fill="currentColor"', `fill="${BLACK}"`)
    .replace("<svg ", `<svg width="${QR}" height="${QR}" `)
  const qr = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSource)}`)

  const canvas = document.createElement("canvas")
  canvas.width = CARD_W + MARGIN * 2
  canvas.height = MARGIN + CARD_H + MARGIN + QR + MARGIN
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  ctx.fillStyle = WHITE
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  // البطاقة: لون الفئة، ثم تصميمها بلا هامش القصّ مقصوصاً على حوافّها
  const x0 = MARGIN
  const y0 = MARGIN
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x0, y0, CARD_W, CARD_H, RADIUS)
  ctx.clip()
  ctx.fillStyle = input.bg
  ctx.fillRect(x0, y0, CARD_W, CARD_H)
  if (design) {
    const dw = CARD_W * PRINT_BLEED_SCALE.x
    const dh = CARD_H * PRINT_BLEED_SCALE.y
    ctx.drawImage(design, x0 + (CARD_W - dw) / 2, y0 + (CARD_H - dh) / 2, dw, dh)
  }
  ctx.restore()

  const cx = x0 + CARD_W / 2
  const inner = CARD_W - 20 * S * 2
  let y = y0 + 20 * S
  if (logo) {
    const k = Math.min(1, inner / ((logo.width / logo.height) * 56 * S))
    const h = 56 * S * k
    const w = (logo.width / logo.height) * h
    ctx.drawImage(logo, cx - w / 2, y, w, h)
    y += 56 * S + 12 * S
  }
  if (photo) {
    const d = 64 * S
    const side = Math.min(photo.width, photo.height)
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, y + d / 2, d / 2, 0, Math.PI * 2)
    ctx.clip()
    ctx.drawImage(photo, (photo.width - side) / 2, (photo.height - side) / 2, side, side, cx - d / 2, y, d, d)
    ctx.restore()
    y += d + 12 * S
  }

  ctx.fillStyle = input.fg
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"

  // جهات الاتصال في أسفل البطاقة، من اليسار
  const contactLine = 18 * S
  const contactsTop = y0 + CARD_H - 20 * S - contactLine * input.contacts.length
  ctx.direction = "ltr"
  input.contacts.forEach((line, i) => {
    fitFont(ctx, line, 400, 12 * S, inner)
    ctx.fillText(line, cx, contactsTop + contactLine * (i + 0.5))
  })

  // الهوية في وسط ما بقي، من اليمين
  ctx.direction = "rtl"
  const lines = [
    { text: input.name, weight: 700, size: 18 * S, height: 30 * S },
    input.title ? { text: input.title, weight: 400, size: 14 * S, height: 24 * S } : null,
    input.department ? { text: input.department, weight: 400, size: 12 * S, height: 20 * S } : null,
  ].filter((l) => l !== null)
  const blockH = lines.reduce((n, l) => n + l.height, 0)
  let ty = y + (contactsTop - y - blockH) / 2
  for (const l of lines) {
    fitFont(ctx, l.text, l.weight, l.size, inner)
    ctx.fillText(l.text, cx, ty + l.height / 2)
    ty += l.height
  }

  if (qr) {
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(qr, cx - QR / 2, y0 + CARD_H + MARGIN, QR, QR)
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
  if (!blob) return
  const href = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = href
  a.download = `${input.fileName}.png`
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}
