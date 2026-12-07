// Google Wallet: فئة عامة واحدة لبطاقات ناف، وكائنٌ لكل موظف. الحفظ برابط
// JWT موقّع، والتحديث بـ PATCH، والإشعار بـ addMessage.
// الاستيراد نسبيّ: تُحزم مع worker.ts خارج Next.

import type { PublicCard } from "../card"
import type { GoogleConfig } from "./config"
import { signJwt } from "./jwt"

const API = "https://walletobjects.googleapis.com/walletobjects/v1"

export const classIdOf = (cfg: GoogleConfig) => `${cfg.issuerId}.naf_business_card`
export const objectIdOf = (cfg: GoogleConfig, serial: string) => `${cfg.issuerId}.${serial.replace(/[^\w.-]/g, "_")}`

const ar = (value: string) => ({ defaultValue: { language: "ar", value } })

export interface GoogleContent {
  card: PublicCard
  serial: string
  origin: string
  bg: string
  logoUrl: string
  /** صورة الفئة لـ Google (heroImage)، رابط عام */
  heroUrl?: string | null
  org: string
  labels: { email: string; workPhone: string; mobile: string; link: string }
  active: boolean
}

/** رابط إشعار الحفظ والحذف — app/api/public/wallet/google/callback */
export const callbackUrlOf = (origin: string) => `${origin}/api/public/wallet/google/callback`

export function genericClass(cfg: GoogleConfig, origin: string) {
  return { id: classIdOf(cfg), callbackOptions: { url: callbackUrlOf(origin) } }
}

/**
 * يضبط رابط الإشعار في الفئة إن كانت موجودة، أو ينشئها به. الفئة التي في رابط
 * الحفظ لا تُحدِّث فئةً موجودة، فيلزم هذا مرةً عند تغيّر الرابط.
 */
export async function syncClass(cfg: GoogleConfig, token: string, origin: string): Promise<"patched" | "inserted"> {
  const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" }
  const cls = genericClass(cfg, origin)
  const res = await fetch(`${API}/genericClass/${encodeURIComponent(cls.id)}`, { method: "PATCH", headers, body: JSON.stringify(cls) })
  if (res.ok) return "patched"
  if (res.status !== 404) throw new Error(`google class ${res.status}`)
  const ins = await fetch(`${API}/genericClass`, { method: "POST", headers, body: JSON.stringify(cls) })
  if (!ins.ok) throw new Error(`google class insert ${ins.status}`)
  return "inserted"
}

export function genericObject(c: GoogleContent, cfg: GoogleConfig) {
  const { card, labels: L } = c
  const url = `${c.origin}/c/${card.slug}`
  const text = [
    { id: "email", header: L.email, body: card.email },
    card.workPhone ? { id: "work_phone", header: L.workPhone, body: card.workPhone } : null,
    card.mobile ? { id: "mobile", header: L.mobile, body: card.mobile } : null,
  ].filter(Boolean)
  return {
    id: objectIdOf(cfg, c.serial),
    classId: classIdOf(cfg),
    state: c.active ? "ACTIVE" : "INACTIVE",
    // لون الفئة بيانات بصيغة Google نفسها، لا رمز واجهة
    hexBackgroundColor: c.bg,
    logo: { sourceUri: { uri: c.logoUrl }, contentDescription: ar(c.org) },
    // صورة الفئة تحت بيانات البطاقة بعرضها. وبلا صورة تُحذف في التحديث — patchObject
    ...(c.heroUrl ? { heroImage: { sourceUri: { uri: c.heroUrl }, contentDescription: ar(c.org) } } : {}),
    cardTitle: ar(c.org),
    header: ar(card.nameAr),
    ...(card.titleAr ? { subheader: ar(card.titleAr) } : {}),
    textModulesData: text,
    linksModuleData: { uris: [{ id: "card", uri: url, description: L.link }] },
    barcode: { type: "QR_CODE", value: url },
  }
}

/** رابط «الحفظ في Google Wallet». يضمّ الفئة فتُنشأ عند أول حفظ إن لم توجد. */
export async function saveUrl(object: ReturnType<typeof genericObject>, cfg: GoogleConfig, origin: string): Promise<string> {
  const jwt = await signJwt("RS256", cfg.privateKeyPem, {
    iss: cfg.clientEmail,
    aud: "google",
    typ: "savetowallet",
    iat: Math.floor(Date.now() / 1000),
    origins: [origin],
    payload: { genericClasses: [genericClass(cfg, origin)], genericObjects: [object] },
  })
  return `https://pay.google.com/gp/v/save/${jwt}`
}

/** رمز وصول OAuth لحساب الخدمة. */
export async function accessToken(cfg: GoogleConfig): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const assertion = await signJwt("RS256", cfg.privateKeyPem, {
    iss: cfg.clientEmail,
    scope: "https://www.googleapis.com/auth/wallet_object.issuer",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  })
  if (!res.ok) throw new Error(`google token ${res.status}`)
  return ((await res.json()) as { access_token: string }).access_token
}

/**
 * يحدّث الكائن إن كان محفوظاً. 404 يعني أن الموظف لم يضف البطاقة بعد —
 * ليس خطأً، فالرابط ينشئه بأحدث بياناته عند الحفظ.
 */
export async function patchObject(object: ReturnType<typeof genericObject>, token: string, message?: string): Promise<"updated" | "absent"> {
  const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" }
  // في PATCH يبقى الحقل الغائب على قيمته، وnull يمحوه: فتُمحى صورة فئةٍ حُذف تصميمها.
  const body = "heroImage" in object ? object : { ...object, heroImage: null }
  const res = await fetch(`${API}/genericObject/${encodeURIComponent(object.id)}`, { method: "PATCH", headers, body: JSON.stringify(body) })
  if (res.status === 404) return "absent"
  if (!res.ok) throw new Error(`google patch ${res.status}`)
  if (message) {
    const m = await fetch(`${API}/genericObject/${encodeURIComponent(object.id)}/addMessage`, {
      method: "POST",
      headers,
      body: JSON.stringify({ message: { header: object.cardTitle.defaultValue.value, body: message, messageType: "TEXT_AND_NOTIFY" } }),
    })
    if (!m.ok) throw new Error(`google message ${m.status}`)
  }
  return "updated"
}
