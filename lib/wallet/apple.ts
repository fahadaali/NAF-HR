// بطاقة Apple Wallet: pass.json، ثم manifest بتجزئات SHA-1، ثم توقيع PKCS#7
// منفصل بشهادة Pass Type ID مع شهادة WWDR، ثم ضغطها zip. كله دوال صافية
// تُختبر في tests/wallet-apple.test.ts بشهادات مولّدة.
//
// ألوان البطاقة بيانات فئتها (‎#RRGGBB‎) محوّلة إلى rgb() كما تشترط Apple —
// ليست رموز واجهة.

import forge from "node-forge"
import { zipSync } from "fflate"

// الاستيراد نسبيّ: تُحزم مع worker.ts خارج Next.
import type { PublicCard } from "../card"
import { isDark } from "../color"
import type { AppleConfig } from "./config"
import { WALLET_PNG } from "./assets.generated"

export interface PassContent {
  card: PublicCard
  serial: string
  authToken: string
  origin: string
  bg: string
  fg: string
  org: string
  description: string
  labels: { title: string; department: string; email: string; workPhone: string; mobile: string; link: string; news: string }
  news?: string | null
  voided?: boolean
  /** شريط الفئة بمقاييسه (strip.png و@2x و@3x) — يحوّل البطاقة إلى نمط storeCard، فـ generic لا شريط له */
  strip?: { 1: Uint8Array; 2: Uint8Array; 3: Uint8Array } | null
  /** صورة الموظف مربّعةً PNG بمقاييسها، بجانب الاسم — في generic وحده، فـ storeCard لا يقبلها */
  thumbnail?: { 1: Uint8Array; 2: Uint8Array; 3: Uint8Array } | null
}

export function rgb(hex: string): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  if (!m) return "rgb(255,255,255)"
  return `rgb(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)})`
}

export function passJson(c: PassContent, cfg: Pick<AppleConfig, "passTypeId" | "teamId">) {
  const { card, labels: L } = c
  const url = `${c.origin}/c/${card.slug}`
  const back = [
    { key: "email", label: L.email, value: card.email, dataDetectorTypes: ["PKDataDetectorTypeLink"] },
    card.workPhone ? { key: "workPhone", label: L.workPhone, value: card.workPhone, dataDetectorTypes: ["PKDataDetectorTypePhoneNumber"] } : null,
    card.mobile ? { key: "mobile", label: L.mobile, value: card.mobile, dataDetectorTypes: ["PKDataDetectorTypePhoneNumber"] } : null,
    { key: "link", label: L.link, value: url, dataDetectorTypes: ["PKDataDetectorTypeLink"] },
    // حقل الإشعار: تغيّر قيمته مع changeMessage يُظهرها على شاشة القفل
    c.news ? { key: "news", label: L.news, value: c.news, changeMessage: "%@" } : null,
  ].filter(Boolean)
  // التخطيط مسجّل في naf-terms.md §١٦-٧: لا حقول في الرأس — Apple تباعد حروفها فتتفكّك
  // العربية، وتزاحم اسم المنشأة فيُقطع. والمسمى والقسم متجاوران تحت الاسم.
  const fields = {
    primaryFields: [{ key: "name", value: card.nameAr }],
    secondaryFields: [
      card.titleAr ? { key: "title", label: L.title, value: card.titleAr } : null,
      card.departmentAr ? { key: "department", label: L.department, value: card.departmentAr } : null,
    ].filter((f) => f !== null),
    backFields: back,
  }

  return {
    formatVersion: 1,
    passTypeIdentifier: cfg.passTypeId,
    teamIdentifier: cfg.teamId,
    serialNumber: c.serial,
    authenticationToken: c.authToken,
    webServiceURL: `${c.origin}/api/wallet/apple`,
    organizationName: c.org,
    // العلامة وحدها في موضع الشعار، واسم المنشأة نصٌّ ترسمه Apple بجانبها بلون المقدّمة
    logoText: c.org,
    description: c.description,
    backgroundColor: rgb(c.bg),
    foregroundColor: rgb(c.fg),
    labelColor: rgb(c.fg),
    sharingProhibited: false,
    ...(c.voided ? { voided: true } : {}),
    barcodes: [{ format: "PKBarcodeFormatQR", message: url, messageEncoding: "iso-8859-1" }],
    // الشريط في إرشادات Apple لبطاقة المتجر والقسيمة وحدهما؛ والحقل الأساسي يُرسم فوقه.
    // الحقول نفسها في النمطين، وبطاقة المتجر تتّسع لأربعة ثانويّة ومساعدة معاً ونحن نستعمل اثنين.
    ...(c.strip ? { storeCard: fields } : { generic: fields }),
  }
}

const enc = new TextEncoder()

function sha1Hex(bytes: Uint8Array): string {
  const md = forge.md.sha1.create()
  md.update(forge.util.binary.raw.encode(bytes))
  return md.digest().toHex()
}

/** توقيع PKCS#7 منفصل لملف manifest.json. */
export function signManifest(manifest: Uint8Array, cfg: Pick<AppleConfig, "certPem" | "keyPem" | "keyPassphrase" | "wwdrPem">): Uint8Array {
  const cert = forge.pki.certificateFromPem(cfg.certPem)
  const wwdr = forge.pki.certificateFromPem(cfg.wwdrPem)
  const key = cfg.keyPassphrase
    ? forge.pki.decryptRsaPrivateKey(cfg.keyPem, cfg.keyPassphrase)
    : forge.pki.privateKeyFromPem(cfg.keyPem)
  if (!key) throw new Error("apple pass key could not be read")

  const p7 = forge.pkcs7.createSignedData()
  p7.content = forge.util.createBuffer(forge.util.binary.raw.encode(manifest))
  p7.addCertificate(cert)
  p7.addCertificate(wwdr)
  p7.addSigner({
    key,
    certificate: cert,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- أنواع forge تعرّف value نصاً، والتاريخ مقبول فعلاً
      { type: forge.pki.oids.signingTime, value: new Date() as any },
    ],
  })
  p7.sign({ detached: true })
  return forge.util.binary.raw.decode(forge.asn1.toDer(p7.toAsn1()).getBytes())
}

/** ملف ‎.pkpass‎ كاملاً. */
export function buildPkpass(content: PassContent, cfg: AppleConfig): Uint8Array {
  const light = isDark(content.bg) ? "mark-light" : "mark-dark"
  const png = (name: string) => forge.util.binary.base64.decode(WALLET_PNG[name])
  const files: Record<string, Uint8Array> = {
    "pass.json": enc.encode(JSON.stringify(passJson(content, cfg))),
    "icon.png": png("icon.png"),
    "icon@2x.png": png("icon@2x.png"),
    "icon@3x.png": png("icon@3x.png"),
    "logo.png": png(`${light}.png`),
    "logo@2x.png": png(`${light}@2x.png`),
    "logo@3x.png": png(`${light}@3x.png`),
    ...(content.strip
      ? { "strip.png": content.strip[1], "strip@2x.png": content.strip[2], "strip@3x.png": content.strip[3] }
      : content.thumbnail
        ? { "thumbnail.png": content.thumbnail[1], "thumbnail@2x.png": content.thumbnail[2], "thumbnail@3x.png": content.thumbnail[3] }
        : {}),
  }
  const manifest = enc.encode(JSON.stringify(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, sha1Hex(v)]))))
  return zipSync({ ...files, "manifest.json": manifest, signature: signManifest(manifest, cfg) }, { level: 0 })
}

export function newAuthToken(): string {
  const b = new Uint8Array(24)
  crypto.getRandomValues(b)
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("")
}
