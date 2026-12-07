import { describe, expect, it } from "vitest"

import { parseScan, publicCard, saudiDigits, telHref, vcard, whatsappHref } from "../lib/card"

const base = {
  nameAr: "سارة العتيبي",
  nameEn: "Sara Alotaibi",
  cardNameAr: null,
  cardNameEn: null,
  titleAr: "محامية",
  titleEn: "Lawyer",
  email: "sara@naflaw.sa",
  workPhone: "0112345678",
  mobile: "0501234567",
  cardShowMobile: 0,
  cardSlug: "sara-alotaibi",
  photoKey: null,
  accountPicture: null,
}

describe("البطاقة العامة", () => {
  it("الجوال مخفي ما لم يختر الموظف إظهاره", () => {
    expect(publicCard(base, null)?.mobile).toBeNull()
    expect(publicCard({ ...base, cardShowMobile: 1 }, null)?.mobile).toBe("0501234567")
  })
  it("اسم العرض يغلب اسم الملف", () => {
    expect(publicCard({ ...base, cardNameAr: "م. سارة" }, null)?.nameAr).toBe("م. سارة")
    expect(publicCard({ ...base, cardNameAr: "  " }, null)?.nameAr).toBe("سارة العتيبي")
  })
  it("الصورة: المرفوعة أو صورة حساب المركز", () => {
    expect(publicCard(base, null)?.hasPhoto).toBe(false)
    expect(publicCard({ ...base, accountPicture: "https://app.naflaw.sa/p.jpg" }, null)?.hasPhoto).toBe(true)
    expect(publicCard({ ...base, photoKey: "photos/e/1" }, null)?.hasPhoto).toBe(true)
  })
  it("بلا رابط لا بطاقة", () => {
    expect(publicCard({ ...base, cardSlug: null }, null)).toBeNull()
  })
})

describe("الأرقام", () => {
  it("الصيغ السعودية", () => {
    expect(saudiDigits("0501234567")).toBe("966501234567")
    expect(saudiDigits("+966 50 123 4567")).toBe("966501234567")
    expect(saudiDigits("00966501234567")).toBe("966501234567")
    expect(saudiDigits("12345")).toBeNull()
  })
  it("الروابط", () => {
    expect(telHref("0501234567")).toBe("tel:+966501234567")
    expect(whatsappHref("0501234567")).toBe("https://api.whatsapp.com/send?phone=966501234567")
    expect(whatsappHref("+1 555 0100")).toBeNull()
  })
})

describe("vCard", () => {
  it("الحقول والطيّ", () => {
    const c = publicCard({ ...base, cardShowMobile: 1 }, { nameAr: "التقاضي", nameEn: "Litigation" })!
    const v = vcard(c, { org: "شركة ناف القانونية", url: "https://hr.naflaw.sa/c/sara-alotaibi" })
    expect(v).toContain("FN:سارة العتيبي\r\n")
    expect(v).toContain("ORG:شركة ناف القانونية;التقاضي")
    expect(v).toContain("TEL;TYPE=CELL:+966501234567")
    expect(v).toContain("TEL;TYPE=WORK,VOICE:+966112345678")
    for (const line of v.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  })
  it("يهرب الفواصل", () => {
    const c = publicCard({ ...base, titleAr: "شريك، محامٍ; مستشار" }, null)!
    expect(vcard(c, { org: "ناف", url: "u" })).toContain("TITLE:شريك، محامٍ\\; مستشار")
  })
})

describe("قراءة المسح", () => {
  it("يلتقط JSON داخل نص", () => {
    const r = parseScan('Here you go:\n```json\n{"name":"أحمد","title":"مدير","company":"شركة","phone":["050","011"],"email":"a@b.co","website":""}\n```')
    expect(r).toEqual({ name: "أحمد", title: "مدير", company: "شركة", phone: "050 / 011", email: "a@b.co", website: "" })
  })
  it("يسقط بريداً غير صالح، ويرفض الفارغ", () => {
    expect(parseScan('{"name":"x","email":"not an email"}')?.email).toBe("")
    expect(parseScan('{"name":""}')).toBeNull()
    expect(parseScan("no json")).toBeNull()
  })
})
