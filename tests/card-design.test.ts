import { describe, expect, it } from "vitest"

import { DESIGN_SPECS, designUrl, guidesFor, maxCrop, pngSize, scaledSize } from "../lib/card-design"

describe("تصاميم الفئة", () => {
  it("المقاسات: المطبوع CR80 بهامش قصّه بدقة 300، وApple ‏375×144 نقطة @3x، وGoogle ‏1032×812", () => {
    expect(DESIGN_SPECS.print).toEqual({ width: 709, height: 1082 })
    expect(DESIGN_SPECS.apple.width).toBe(1125)
    expect(DESIGN_SPECS.apple.height).toBe(432)
    expect(scaledSize(DESIGN_SPECS.apple, 1)).toEqual({ width: 375, height: 144 })
    expect(scaledSize(DESIGN_SPECS.apple, 2)).toEqual({ width: 750, height: 288 })
    expect(DESIGN_SPECS.google).toEqual({ width: 1032, height: 812 })
  })

  it("يقرأ مقاسي PNG من IHDR ويرفض غيره", () => {
    const png = new Uint8Array(24)
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
    new DataView(png.buffer).setUint32(16, 1125)
    new DataView(png.buffer).setUint32(20, 432)
    expect(pngSize(png)).toEqual({ width: 1125, height: 432 })
    expect(pngSize(new Uint8Array([0xff, 0xd8, 0xff]))).toBeNull()
  })

  it("أكبر إطار بنسبة السطح، ولا تُكبَّر صورة صغيرة", () => {
    const g = DESIGN_SPECS.google
    const wide = maxCrop({ width: 4000, height: 2000 }, g)!
    expect(wide.height).toBeCloseTo(2000)
    expect(wide.width / wide.height).toBeCloseTo(1032 / 812)
    expect(maxCrop({ width: 1000, height: 1000 }, g)).toBeNull()
    expect(maxCrop({ width: 1032, height: 812 }, g)?.width).toBeCloseTo(1032)
  })

  it("أدلّة المطبوع: القصّ والأمان والمناطق، ومنطقة الشعار تغيب «بدون شعار»", () => {
    const kinds = (logo: boolean) => guidesFor("print", logo).map((g) => g.kind)
    expect(kinds(true)).toEqual(["trim", "safe", "zoneLogo", "zoneIdentity", "zoneContacts"])
    expect(kinds(false)).not.toContain("zoneLogo")
    const trim = guidesFor("print", true)[0]
    expect(trim.x).toBeCloseTo(3 / 59.98)
    expect(trim.y).toBeCloseTo(3 / 91.6)
    expect(guidesFor("google", true)).toEqual([])
  })

  it("الرابط يحمل إصدار التصميم", () => {
    expect(designUrl("https://hr", "cat_1", "google", "designs/cat_1/google/1796")).toBe("https://hr/api/public/card-design/cat_1/google?v=1796")
  })
})
