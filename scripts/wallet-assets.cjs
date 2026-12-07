/* eslint-disable @typescript-eslint/no-require-imports -- سكربت Node يُشغَّل مباشرة خارج البناء */
// يولّد صور PNG لبطاقة Apple Wallet من شعارات public/brand دون تعديلها:
// node scripts/wallet-assets.cjs → lib/wallet/assets.generated.ts
// Apple تشترط PNG بمقاسات بعينها، والشعار عندنا SVG فقط.
const fs = require("fs")
const path = require("path")
const { chromium } = require("playwright")

const brand = (f) => "data:image/svg+xml;base64," + fs.readFileSync(path.join(__dirname, "../public/brand", f)).toString("base64")

const JOBS = [
  // الأيقونة: العلامة الملوّنة على أبيض — تظهر في الإشعارات وعلى شاشة القفل
  ...[[1, 29], [2, 58], [3, 87]].map(([s, n]) => ({ name: `icon${s > 1 ? `@${s}x` : ""}.png`, src: "naf-mark.svg", w: n, h: n, pad: 0.12, bg: "#FFFFFF" })),
  // الشعار: حدّه 160 × 50 نقطة، بنسختين لخلفية داكنة وفاتحة
  ...[1, 2, 3].flatMap((s) => [
    { name: `logo-light${s > 1 ? `@${s}x` : ""}.png`, src: "naf-logo-dark.svg", w: 160 * s, h: 50 * s, pad: 0, fitHeight: true },
    { name: `logo-dark${s > 1 ? `@${s}x` : ""}.png`, src: "naf-logo.svg", w: 160 * s, h: 50 * s, pad: 0, fitHeight: true },
  ]),
  // العلامة وحدها لشعار Apple Wallet، مصغّرةً بهامش 20% فلا تطغى على اسم المنشأة الذي يرسمه logoText (naf-terms.md §١٦-٧)
  ...[1, 2, 3].flatMap((s) => [
    { name: `mark-light${s > 1 ? `@${s}x` : ""}.png`, src: "naf-mark-dark.svg", w: 160 * s, h: 50 * s, pad: 0.2, fitHeight: true },
    { name: `mark-dark${s > 1 ? `@${s}x` : ""}.png`, src: "naf-mark.svg", w: 160 * s, h: 50 * s, pad: 0.2, fitHeight: true },
  ]),
]

;(async () => {
  const b = await chromium.launch()
  const p = await b.newPage()
  const out = {}
  for (const j of JOBS) {
    out[j.name] = await p.evaluate(async ({ j, url }) => {
      const img = new Image()
      img.src = url
      await img.decode()
      const big = document.createElement("canvas")
      big.width = big.height = 2160
      const g = big.getContext("2d")
      g.drawImage(img, 0, 0, 2160, 2160)
      const d = g.getImageData(0, 0, 2160, 2160).data
      let x0 = 2160, y0 = 2160, x1 = 0, y1 = 0
      for (let y = 0; y < 2160; y++) for (let x = 0; x < 2160; x++) if (d[(y * 2160 + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
      }
      const cw = x1 - x0 + 1, ch = y1 - y0 + 1
      const inner = { w: j.w * (1 - 2 * j.pad), h: j.h * (1 - 2 * j.pad) }
      const k = Math.min(inner.w / cw, inner.h / ch)
      const ow = j.fitHeight ? Math.ceil(cw * k) : j.w
      const c = document.createElement("canvas")
      c.width = ow
      c.height = j.h
      const o = c.getContext("2d")
      if (j.bg) { o.fillStyle = j.bg; o.fillRect(0, 0, ow, j.h) }
      o.imageSmoothingQuality = "high"
      o.drawImage(big, x0, y0, cw, ch, (ow - cw * k) / 2, (j.h - ch * k) / 2, cw * k, ch * k)
      return c.toDataURL("image/png").split(",")[1]
    }, { j, url: brand(j.src) })
  }
  await b.close()
  const body = Object.entries(out).map(([k, v]) => `  "${k}": "${v}",`).join("\n")
  fs.writeFileSync(
    path.join(__dirname, "../lib/wallet/assets.generated.ts"),
    `// مولَّد بـ scripts/wallet-assets.cjs — لا يُعدَّل يدوياً.\n// صور PNG بترميز base64 لملف pkpass.\nexport const WALLET_PNG: Record<string, string> = {\n${body}\n}\n`,
  )
  console.log(Object.keys(out).join(" "), fs.statSync(path.join(__dirname, "../lib/wallet/assets.generated.ts")).size)
})()
