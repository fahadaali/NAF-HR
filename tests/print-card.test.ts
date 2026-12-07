import { describe, expect, it } from "vitest"

import { luminance, logoFor, printCardsDocument } from "../lib/print-card"
import type { PublicCard } from "../lib/card"

const card: PublicCard = {
  slug: "sara",
  nameAr: "سارة <العتيبي>",
  nameEn: "Sara",
  titleAr: "محامية",
  titleEn: null,
  departmentAr: "التقاضي",
  departmentEn: null,
  email: "sara@naflaw.sa",
  workPhone: null,
  mobile: null,
  hasPhoto: false,
}
const input = { card, url: "https://hr.naflaw.sa/c/sara", qrSvg: '<svg><path fill="currentColor"/></svg>', bg: "#233143", fg: "#FFFFFF" }

describe("بطاقة الطباعة", () => {
  it("النصوع ونسخة الشعار", () => {
    expect(luminance("#FFFFFF")).toBeCloseTo(1)
    expect(luminance("#000000")).toBe(0)
    expect(logoFor("#233143", "o")).toBe("o/brand/naf-logo-dark.svg")
    expect(logoFor("#F5F5F5", "o")).toBe("o/brand/naf-logo.svg")
  })
  it("مقاس CR80 طولياً مع هامش القصّ، وعدد الصفحات بعدد الأوجه", () => {
    const two = printCardsDocument({ cards: [input, input], sides: 2, origin: "o" })
    expect(two).toContain("@page { size: 59.98mm 91.6mm; margin: 0; }")
    expect(two.match(/<section class="page/g)).toHaveLength(4)
    const one = printCardsDocument({ cards: [input, input], sides: 1, origin: "o" })
    expect(one.match(/<section class="page/g)).toHaveLength(2)
  })
  it("يهرّب الأسماء ويطبع الرمز بالأسود", () => {
    const doc = printCardsDocument({ cards: [input], sides: 2, origin: "o" })
    expect(doc).toContain("سارة &lt;العتيبي&gt;")
    expect(doc).toContain('fill="#000000"')
    expect(doc).not.toContain("currentColor")
  })
  it("التصميم المطبوع خلف الوجه الأمامي، والشعار بحسب الخيار", () => {
    const withLogo = printCardsDocument({ cards: [{ ...input, design: { url: "o/d.png", logo: true } }], sides: 2, origin: "o" })
    expect(withLogo).toContain("background-image:url('o/d.png')")
    expect(withLogo).toContain('class="logo"')
    const noLogo = printCardsDocument({ cards: [{ ...input, design: { url: "o/d.png", logo: false } }], sides: 1, origin: "o" })
    expect(noLogo).not.toContain('<img class="logo"')
    expect(printCardsDocument({ cards: [input], sides: 2, origin: "o" })).not.toContain("background-image")
  })
})
