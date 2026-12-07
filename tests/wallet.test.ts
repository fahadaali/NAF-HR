import { generateKeyPairSync, createPublicKey, createVerify, createHash } from "node:crypto"
import { describe, expect, it } from "vitest"
import forge from "node-forge"
import { unzipSync } from "fflate"

import { buildPkpass, passJson, rgb, signManifest, type PassContent } from "../lib/wallet/apple"
import { genericObject, objectIdOf } from "../lib/wallet/google"
import { signJwt } from "../lib/wallet/jwt"
import { appleConfig, googleConfig } from "../lib/wallet/config"
import type { PublicCard } from "../lib/card"

/** سلطة تجريبية تقوم مقام Apple WWDR، وشهادة Pass Type موقّعة منها. */
function testCerts() {
  const caKeys = forge.pki.rsa.generateKeyPair(2048)
  const ca = forge.pki.createCertificate()
  ca.publicKey = caKeys.publicKey
  ca.serialNumber = "01"
  ca.validity.notBefore = new Date(Date.now() - 86400000)
  ca.validity.notAfter = new Date(Date.now() + 86400000 * 365)
  ca.setSubject([{ name: "commonName", value: "Test WWDR" }])
  ca.setIssuer([{ name: "commonName", value: "Test WWDR" }])
  ca.setExtensions([{ name: "basicConstraints", cA: true }])
  ca.sign(caKeys.privateKey, forge.md.sha256.create())

  const keys = forge.pki.rsa.generateKeyPair(2048)
  const cert = forge.pki.createCertificate()
  cert.publicKey = keys.publicKey
  cert.serialNumber = "02"
  cert.validity.notBefore = ca.validity.notBefore
  cert.validity.notAfter = ca.validity.notAfter
  cert.setSubject([{ name: "commonName", value: "Pass Type ID: pass.sa.naflaw.test" }])
  cert.setIssuer(ca.subject.attributes)
  cert.sign(caKeys.privateKey, forge.md.sha256.create())
  return {
    certPem: forge.pki.certificateToPem(cert),
    keyPem: forge.pki.privateKeyToPem(keys.privateKey),
    wwdrPem: forge.pki.certificateToPem(ca),
  }
}

const certs = testCerts()
const cfg = { passTypeId: "pass.sa.naflaw.test", teamId: "TEAM123456", ...certs }

const card: PublicCard = {
  slug: "sara",
  nameAr: "سارة العتيبي",
  nameEn: "Sara",
  titleAr: "محامية",
  titleEn: null,
  departmentAr: "التقاضي",
  departmentEn: null,
  email: "sara@naflaw.sa",
  workPhone: "0112345678",
  mobile: null,
  hasPhoto: false,
}
const content: PassContent = {
  card,
  serial: "a123",
  authToken: "t".repeat(32),
  origin: "https://hr.example",
  bg: "#233143",
  fg: "#FFFFFF",
  org: "شركة ناف القانونية",
  description: "بطاقة العمل",
  labels: { title: "المسمى", department: "القسم", email: "البريد", workPhone: "هاتف العمل", mobile: "الجوال", link: "البطاقة", news: "إشعار" },
  news: "اجتماع عام الأحد",
}

describe("Apple Wallet", () => {
  it("pass.json", () => {
    const p = passJson(content, cfg)
    expect(p.webServiceURL).toBe("https://hr.example/api/wallet/apple")
    expect(p.backgroundColor).toBe("rgb(35,49,67)")
    expect(p.barcodes[0].message).toBe("https://hr.example/c/sara")
    if (!("generic" in p)) throw new Error("generic expected")
    const keys = p.generic.backFields.map((f) => (f as { key: string }).key)
    expect(keys).toEqual(["email", "workPhone", "link", "news"])
    expect(p).not.toHaveProperty("voided")
    expect(passJson({ ...content, voided: true }, cfg).voided).toBe(true)
    expect(rgb("bad")).toBe("rgb(255,255,255)")
  })

  it("الشريط يحوّل البطاقة إلى storeCard ويُضمّ بمقاييسه", () => {
    const png = new Uint8Array([1, 2, 3])
    const strip = { 1: png, 2: png, 3: png }
    const p = passJson({ ...content, strip }, cfg)
    expect(p).toHaveProperty("storeCard")
    expect(p).not.toHaveProperty("generic")
    const files = unzipSync(buildPkpass({ ...content, strip }, cfg))
    expect(Object.keys(files)).toEqual(expect.arrayContaining(["strip.png", "strip@2x.png", "strip@3x.png"]))
    // storeCard لا يقبل صورة مصغّرة، فلا تُضمّ مع الشريط ولو وُجدت
    const both = unzipSync(buildPkpass({ ...content, strip, thumbnail: strip }, cfg))
    expect(Object.keys(both)).not.toContain("thumbnail.png")
  })

  it("التخطيط: العلامة واسم المنشأة، والقسم في الرأس، والمسمى وحده تحت الاسم، والصورة بجانبه", () => {
    const p = passJson(content, cfg)
    expect(p.logoText).toBe(content.org)
    if (!("generic" in p)) throw new Error("generic expected")
    expect(p.generic.headerFields.map((f) => f.key)).toEqual(["department"])
    expect(p.generic.secondaryFields.map((f) => f.key)).toEqual(["title"])
    expect(p.generic).not.toHaveProperty("auxiliaryFields")
    const png = new Uint8Array([4, 5, 6])
    const files = unzipSync(buildPkpass({ ...content, thumbnail: { 1: png, 2: png, 3: png } }, cfg))
    expect(Object.keys(files)).toEqual(expect.arrayContaining(["thumbnail.png", "thumbnail@2x.png", "thumbnail@3x.png"]))
  })

  it("pkpass: الملفات وتجزئات manifest", () => {
    const files = unzipSync(buildPkpass(content, cfg))
    expect(Object.keys(files).sort()).toEqual(
      ["icon.png", "icon@2x.png", "icon@3x.png", "logo.png", "logo@2x.png", "logo@3x.png", "manifest.json", "pass.json", "signature"].sort(),
    )
    const manifest = JSON.parse(new TextDecoder().decode(files["manifest.json"]))
    for (const [name, hash] of Object.entries(manifest)) {
      expect(createHash("sha1").update(files[name]).digest("hex")).toBe(hash)
    }
  })

  it("التوقيع PKCS#7 منفصل يحمل الشهادتين ويتحقق بمفتاح الموقّع", () => {
    const manifest = new TextEncoder().encode('{"pass.json":"x"}')
    const der = signManifest(manifest, cfg)
    const msg = forge.pkcs7.messageFromAsn1(forge.asn1.fromDer(forge.util.binary.raw.encode(der))) as forge.pkcs7.PkcsSignedData & {
      rawCapture: { authenticatedAttributes: forge.asn1.Asn1[]; signature: string }
    }
    expect(msg.certificates).toHaveLength(2)
    // الصفات الموقّعة تُعاد ترميزها SET OF ثم يُتحقق من التوقيع عليها
    const attrs = forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SET, true, msg.rawCapture.authenticatedAttributes)
    const signed = Buffer.from(forge.asn1.toDer(attrs).getBytes(), "binary")
    const v = createVerify("sha256")
    v.update(signed)
    expect(v.verify(createPublicKey(cfg.certPem), Buffer.from(msg.rawCapture.signature, "binary"))).toBe(true)
    // وmessageDigest يساوي SHA-256 للـ manifest
    const md = msg.rawCapture.authenticatedAttributes
      .map((a) => a.value as forge.asn1.Asn1[])
      .find((a) => forge.asn1.derToOid((a[0].value as string)) === forge.pki.oids.messageDigest)!
    const digest = ((md[1].value as forge.asn1.Asn1[])[0].value as string)
    expect(Buffer.from(digest, "binary").toString("hex")).toBe(createHash("sha256").update(manifest).digest("hex"))
  })

  it("الإعدادات: لا بطاقة بلا أسرار كاملة، وPEM المهرّب يُعاد أسطراً", () => {
    expect(appleConfig({ PUBLIC_ORIGIN: "x", APPLE_PASS_TYPE_ID: "p" })).toBeNull()
    const c = appleConfig({
      PUBLIC_ORIGIN: "x",
      APPLE_PASS_TYPE_ID: "p",
      APPLE_TEAM_ID: "t",
      APPLE_PASS_CERT: certs.certPem.replace(/\n/g, "\\n"),
      APPLE_PASS_KEY: certs.keyPem,
      APPLE_WWDR_CERT: certs.wwdrPem,
    })
    expect(c?.certPem).toBe(certs.certPem.trim())
  })
})

describe("JWT", () => {
  it("RS256 لـ Google وES256 لـ APNs يتحققان", async () => {
    const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 })
    const ec = generateKeyPairSync("ec", { namedCurve: "P-256" })
    for (const [alg, kp] of [["RS256", rsa], ["ES256", ec]] as const) {
      const pem = kp.privateKey.export({ type: "pkcs8", format: "pem" }).toString()
      const jwt = await signJwt(alg, pem, { iss: "x" }, alg === "ES256" ? { kid: "K1" } : {})
      const [h, p, s] = jwt.split(".")
      expect(JSON.parse(Buffer.from(h, "base64url").toString())).toMatchObject({ alg, typ: "JWT" })
      const v = createVerify("sha256")
      v.update(`${h}.${p}`)
      const ok = v.verify(
        alg === "ES256" ? { key: kp.publicKey, dsaEncoding: "ieee-p1363" } : kp.publicKey,
        Buffer.from(s, "base64url"),
      )
      expect(ok).toBe(true)
    }
  })
})

describe("Google Wallet", () => {
  it("الكائن والإعدادات", () => {
    const g = googleConfig({ PUBLIC_ORIGIN: "o", GOOGLE_WALLET_ISSUER_ID: "338", GOOGLE_WALLET_SA: JSON.stringify({ client_email: "sa@x", private_key: "k" }) })!
    expect(googleConfig({ PUBLIC_ORIGIN: "o", GOOGLE_WALLET_ISSUER_ID: "338", GOOGLE_WALLET_SA: "not json" })).toBeNull()
    const o = genericObject(
      { card, serial: "g1", origin: "https://hr.example", bg: "#233143", logoUrl: "https://hr.example/l.png", org: "ناف", labels: { email: "البريد", workPhone: "هاتف", mobile: "جوال", link: "البطاقة" }, active: false },
      g,
    )
    expect(o.id).toBe(objectIdOf(g, "g1"))
    expect(o.classId).toBe("338.naf_business_card")
    expect(o.state).toBe("INACTIVE")
    expect(o.textModulesData.map((t) => t!.id)).toEqual(["email", "work_phone"])
    expect(o.barcode.value).toBe("https://hr.example/c/sara")
  })
})
