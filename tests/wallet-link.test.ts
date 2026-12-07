import { describe, expect, it } from "vitest"

import { signedPassPath, verifyPassLink } from "@/lib/wallet/link"

const parse = (path: string) => {
  const u = new URL(path, "https://hr.example")
  return { serial: decodeURIComponent(u.pathname.split("/").pop()!), e: Number(u.searchParams.get("e")), s: u.searchParams.get("s")! }
}

describe("رابط بطاقة Apple الموقّع", () => {
  const now = 1_800_000_000

  it("يصحّ بمفتاح بطاقته خلال خمس دقائق", async () => {
    const { serial, e, s } = parse(await signedPassPath("a123", "tok", now))
    expect(serial).toBe("a123")
    expect(await verifyPassLink(serial, "tok", e, s, now + 299)).toBe(true)
  })

  it("يُرفض بعد انتهائه، أو بمفتاح آخر، أو لبطاقة أخرى، أو بمدة ممدّدة", async () => {
    const { serial, e, s } = parse(await signedPassPath("a123", "tok", now))
    expect(await verifyPassLink(serial, "tok", e, s, now + 301)).toBe(false)
    expect(await verifyPassLink(serial, "other", e, s, now)).toBe(false)
    expect(await verifyPassLink("a999", "tok", e, s, now)).toBe(false)
    expect(await verifyPassLink(serial, "tok", e + 1000, s, now)).toBe(false)
    expect(await verifyPassLink(serial, "tok", NaN, s, now)).toBe(false)
  })
})
