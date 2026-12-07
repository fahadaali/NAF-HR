import { describe, expect, it } from "vitest"

import { letterDocument } from "@/lib/letters"
import { EMPTY_ORG, companyName, isOrgWebsite, orgFooter, parseOrg } from "@/lib/org"
import { DEFAULT_EXPIRY_SETTINGS, normalizeRecipients, normalizeStages, parseExpirySettings } from "@/lib/notify-settings"
import { stageOf } from "@/lib/expiry"

describe("بيانات المنشأة — §١٦-١٥", () => {
  it("المخزَّن الفاسد أو الناقص يُقرأ فارغاً، واسم الخطاب يعود إلى الاسم المسجّل", () => {
    expect(parseOrg(null)).toEqual(EMPTY_ORG)
    expect(parseOrg("{bad")).toEqual(EMPTY_ORG)
    expect(parseOrg(JSON.stringify({ nameAr: " ناف ", cr: 7 }))).toEqual({ ...EMPTY_ORG, nameAr: "ناف" })
    expect(companyName(EMPTY_ORG)).toBe("شركة ناف القانونية")
    expect(companyName({ ...EMPTY_ORG, nameAr: "منشأة" })).toBe("منشأة")
  })

  it("التذييل لا يطبع سطراً فارغاً، والأرقام معزولة في الوثيقة", () => {
    expect(orgFooter(EMPTY_ORG)).toEqual([])
    const lines = orgFooter({ ...EMPTY_ORG, nameAr: "ناف", cr: "1010123456", phone: "+966 11 000 0000" })
    expect(lines).toEqual([{ value: "ناف" }, { label: "س.ت", value: "1010123456" }, { value: "+966 11 000 0000" }])
    const html = letterDocument({ ref: "HR-1", typeName: "t", body: "b", issuedAt: "x", verifyUrl: "u", qrSvg: "", logoUrl: "l", orgLines: lines })
    expect(html).toContain("س.ت <bdi>1010123456</bdi>")
    expect(letterDocument({ ref: "HR-1", typeName: "t", body: "b", issuedAt: "x", verifyUrl: "u", qrSvg: "", logoUrl: "l" })).not.toContain('class="org"')
  })

  it("الموقع الإلكتروني https أو فارغ", () => {
    expect(isOrgWebsite("")).toBe(true)
    expect(isOrgWebsite("https://naflaw.sa")).toBe(true)
    expect(isOrgWebsite("http://naflaw.sa")).toBe(false)
    expect(isOrgWebsite("naflaw.sa")).toBe(false)
  })
})

describe("إعدادات الإشعارات — §١٦-١٦", () => {
  it("المراحل من الست تنازلياً بلا تكرار، والمستلمون بريدٌ صالح", () => {
    expect(normalizeStages(["7", "90", "7", "5", "0"])).toEqual([90, 7, 0])
    expect(normalizeRecipients([" A@B.co ", "a@b.co", "bad"])).toEqual(["a@b.co"])
  })

  it("المبذور ما لم يُحفظ شيء، وما فسد يعود إليه", () => {
    expect(parseExpirySettings(null)).toEqual(DEFAULT_EXPIRY_SETTINGS)
    expect(parseExpirySettings(JSON.stringify({ enabled: false, stages: [], recipients: ["x@y.z"] }))).toEqual({
      enabled: false,
      stages: [60, 30, 7, 0],
      recipients: ["x@y.z"],
    })
  })

  it("المرحلة تُحسب من المراحل المحفوظة", () => {
    const today = "2026-12-04"
    expect(stageOf(today, "2027-02-27", [90, 14, 0])).toBe(90) // 85 يوماً
    expect(stageOf(today, "2026-12-15", [0, 90, 14])).toBe(14) // 11 يوماً، والترتيب لا يهمّ
    expect(stageOf(today, "2027-02-27")).toBeNull() // المبذورة: أوسعها 60
  })
})
