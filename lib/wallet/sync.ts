// إصدار بطاقات المحفظة وتحديثها. يأخذ قاعدة البيانات والبيئة معاملين فيعمل من
// مسارات Next ومن مستهلك الطابور في worker.ts معاً.
// الاستيراد نسبيّ عن قصد: يُحزم مع worker.ts خارج Next.

import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm"
import type { DrizzleD1Database } from "drizzle-orm/d1"

import * as schema from "../db/schema"
import { DEFAULT_CARD_COLORS, publicCard, type PublicCard } from "../card"
import { isDark } from "../color"
import { T } from "../terms"
import { appleConfig, apnsConfig, googleConfig, publicOrigin, type WalletEnv } from "./config"
import { buildPkpass, newAuthToken, type PassContent } from "./apple"
import { pushPassUpdate } from "./apns"
import { designUrl, scaleKey } from "../card-design"
import { readCardPhoto } from "../photo-source"
import { accessToken, callbackUrlOf, genericObject, patchObject, saveUrl, syncClass } from "./google"

export type Db = DrizzleD1Database<typeof schema>
export type Platform = "apple" | "google"

const W = T.card.wallet
const nowSec = () => Math.floor(Date.now() / 1000)

export interface CardData {
  employee: typeof schema.employees.$inferSelect
  card: PublicCard
  bg: string
  fg: string
  categoryId: string | null
  /** مفتاحا تصميم الفئة في R2 للمحفظتين */
  appleStripKey: string | null
  googleHeroKey: string | null
  /** البطاقة تُعرض؟ موظف نشط وبطاقته مفعّلة */
  active: boolean
  news: string | null
}

/** ما تحتاجه المحفظة عن موظف: بيانات بطاقته وألوان فئته وآخر إشعارٍ يخصّه. */
export async function cardData(db: Db, employeeId: string): Promise<CardData | null> {
  const employee = await db.query.employees.findFirst({ where: eq(schema.employees.id, employeeId) })
  if (!employee) return null
  const dept = employee.departmentId
    ? await db.query.departments.findFirst({ where: eq(schema.departments.id, employee.departmentId) })
    : null
  const card = publicCard(employee, dept ? { nameAr: dept.nameAr, nameEn: dept.nameEn ?? null } : null)
  if (!card) return null
  const category =
    (employee.cardCategoryId
      ? await db.query.cardCategories.findFirst({ where: eq(schema.cardCategories.id, employee.cardCategoryId) })
      : null) ?? (await db.query.cardCategories.findFirst({ where: eq(schema.cardCategories.isDefault, 1) }))
  const news = await db
    .select({ message: schema.walletNotifications.message })
    .from(schema.walletNotifications)
    .where(category ? or(isNull(schema.walletNotifications.categoryId), eq(schema.walletNotifications.categoryId, category.id)) : isNull(schema.walletNotifications.categoryId))
    .orderBy(desc(schema.walletNotifications.createdAt))
    .limit(1)
  return {
    employee,
    card,
    bg: category?.bgColor ?? DEFAULT_CARD_COLORS.bg,
    fg: category?.fgColor ?? DEFAULT_CARD_COLORS.fg,
    categoryId: category?.id ?? null,
    appleStripKey: category?.appleStripKey ?? null,
    googleHeroKey: category?.googleHeroKey ?? null,
    active: employee.status === "active" && employee.cardActive === 1,
    news: news[0]?.message ?? null,
  }
}

/**
 * بطاقة الموظف على منصة: تُنشأ عند أول طلب برقم تسلسلي ورمز مصادقة عشوائيين.
 * القراءة مرتّبة بالرقم التسلسلي، فلو أنشأ طلبان متزامنان بطاقتين عاد الاثنان — وكل طلبٍ بعدهما —
 * إلى البطاقة نفسها.
 */
export async function ensurePass(db: Db, employeeId: string, platform: Platform) {
  const find = () =>
    db.query.passes.findFirst({
      where: and(eq(schema.passes.employeeId, employeeId), eq(schema.passes.platform, platform)),
      orderBy: asc(schema.passes.serial),
    })
  const existing = await find()
  if (existing) return existing
  await db.insert(schema.passes).values({
    serial: `${platform === "apple" ? "a" : "g"}${newAuthToken().slice(0, 20)}`,
    employeeId,
    platform,
    authToken: newAuthToken(),
    updatedAt: nowSec(),
  })
  return (await find())!
}

/** شريط Apple بمقاييسه الثلاثة من R2، أو null إن غاب أحدها — فتبقى البطاقة بلونها. */
async function appleStrip(env: WalletEnv, key: string | null): Promise<PassContent["strip"]> {
  if (!key || !env.FILES) return null
  const read = async (scale: number) => {
    const o = await env.FILES!.get(scaleKey(key, scale))
    return o ? new Uint8Array(await o.arrayBuffer()) : null
  }
  const [a, b, c] = await Promise.all([read(1), read(2), read(3)])
  return a && b && c ? { 1: a, 2: b, 3: c } : null
}

/** ضلع الصورة المصغّرة في Apple Wallet بالنقاط: 90 × 90 (naf-terms.md §١٦-٧). */
const THUMB_PT = 90

/**
 * صورة الموظف مربّعةً PNG بمقاييسها الثلاثة لبطاقة generic، أو null إن لم تكن صورة أو تعذّر
 * التحويل — فتبقى البطاقة بلا صورة. Apple لا تقبل غير PNG.
 */
async function appleThumbnail(env: WalletEnv, employee: CardData["employee"]): Promise<PassContent["thumbnail"]> {
  if (!env.FILES || !env.IMAGES) return null
  const photo = await readCardPhoto(env.FILES, employee)
  if (!photo) return null
  try {
    const at = async (scale: number) => {
      const edge = THUMB_PT * scale
      const r = await env.IMAGES!.input(new Response(photo.bytes).body!)
        .transform({ width: edge, height: edge, fit: "cover" })
        .output({ format: "image/png" })
      return new Uint8Array(await r.response().arrayBuffer())
    }
    const [a, b, c] = await Promise.all([at(1), at(2), at(3)])
    return { 1: a, 2: b, 3: c }
  } catch (e) {
    console.warn("wallet thumbnail", String(e))
    return null
  }
}

export function passContent(d: CardData, serial: string, authToken: string, origin: string): PassContent {
  return {
    card: d.card,
    serial,
    authToken,
    origin,
    bg: d.bg,
    fg: d.fg,
    org: T.card.org,
    description: W.description,
    labels: { title: W.jobTitle, department: W.department, email: T.card.public.ar.email, workPhone: T.card.public.ar.workPhone, mobile: T.card.public.ar.mobile, link: W.link, news: W.news },
    news: d.news,
    voided: !d.active,
  }
}

/** ملف ‎.pkpass‎ لرقمٍ تسلسلي — للتنزيل الأول ولطلب الجهاز بعد كل تحديث. */
export async function applePass(db: Db, env: WalletEnv, serial: string): Promise<{ bytes: Uint8Array; updatedAt: number } | null> {
  const cfg = appleConfig(env)
  const origin = publicOrigin(env)
  if (!cfg || !origin) return null
  const pass = await db.query.passes.findFirst({ where: and(eq(schema.passes.serial, serial), eq(schema.passes.platform, "apple")) })
  if (!pass) return null
  const d = await cardData(db, pass.employeeId)
  if (!d) return null
  const strip = await appleStrip(env, d.appleStripKey)
  // الصورة المصغّرة لـ generic وحده، فلا تُجلب مع الشريط
  const thumbnail = strip ? null : await appleThumbnail(env, d.employee)
  const content = { ...passContent(d, pass.serial, pass.authToken, origin), strip, thumbnail }
  return { bytes: buildPkpass(content, cfg), updatedAt: pass.updatedAt }
}

function googleObjectFor(d: CardData, serial: string, origin: string, cfg: NonNullable<ReturnType<typeof googleConfig>>) {
  return genericObject(
    {
      card: d.card,
      serial,
      origin,
      bg: d.bg,
      logoUrl: `${origin}/api/public/wallet/${isDark(d.bg) ? "logo-light" : "logo-dark"}@3x.png`,
      heroUrl: d.googleHeroKey && d.categoryId ? designUrl(origin, d.categoryId, "google", d.googleHeroKey) : null,
      org: T.card.org,
      labels: { email: T.card.public.ar.email, workPhone: T.card.public.ar.workPhone, mobile: T.card.public.ar.mobile, link: W.link },
      active: d.active,
    },
    cfg,
  )
}

export async function googleSaveUrl(db: Db, env: WalletEnv, employeeId: string): Promise<string | null> {
  const cfg = googleConfig(env)
  const origin = publicOrigin(env)
  if (!cfg || !origin) return null
  const d = await cardData(db, employeeId)
  if (!d?.active) return null
  const pass = await ensurePass(db, employeeId, "google")
  await ensureGoogleClass(db, cfg, origin)
  return saveUrl(googleObjectFor(d, pass.serial, origin, cfg), cfg, origin)
}

const CLASS_KEY = "wallet.google.callback"

/**
 * يضبط رابط الإشعار في فئة Google مرةً لكل رابط ويحفظه في الإعدادات. إن تعذّر
 * يبقى رابط الحفظ عاملاً ويُعاد في الحفظ التالي — الإشعار وحده ما يتأخر.
 */
async function ensureGoogleClass(db: Db, cfg: NonNullable<ReturnType<typeof googleConfig>>, origin: string) {
  const url = callbackUrlOf(origin)
  const done = await db.query.settings.findFirst({ where: eq(schema.settings.key, CLASS_KEY) })
  if (done?.value === url) return
  try {
    await syncClass(cfg, await accessToken(cfg), origin)
    await db
      .insert(schema.settings)
      .values({ key: CLASS_KEY, value: url })
      .onConflictDoUpdate({ target: schema.settings.key, set: { value: url } })
  } catch (e) {
    console.warn("google class", String(e))
  }
}

export interface SyncReport {
  apple: { pushed: number; gone: number; failed: number }
  google: { updated: number; absent: number; failed: number }
}

/**
 * يعالج دفعةً من الطابور: يرفع وسم التحديث لبطاقات Apple ويُشعر أجهزتها،
 * ويحدّث كائنات Google — ومعها نص الإشعار إن وُجد.
 */
export async function syncEmployees(db: Db, env: WalletEnv, employeeIds: string[], message?: string): Promise<SyncReport> {
  const report: SyncReport = { apple: { pushed: 0, gone: 0, failed: 0 }, google: { updated: 0, absent: 0, failed: 0 } }
  if (!employeeIds.length) return report
  const passes = await db.select().from(schema.passes).where(inArray(schema.passes.employeeId, employeeIds))
  if (!passes.length) return report

  // Google أولاً: إن تعذّر رمز الدخول أُعيدت الدفعة كلها قبل أن تُشعَر أجهزة Apple، فلا تُكرَّر إشعاراتها
  const google = passes.filter((p) => p.platform === "google")
  const gcfg = googleConfig(env)
  const origin = publicOrigin(env)
  if (google.length && gcfg && origin) {
    const token = await accessToken(gcfg)
    for (const p of google) {
      const d = await cardData(db, p.employeeId)
      if (!d) continue
      try {
        const r = await patchObject(googleObjectFor(d, p.serial, origin, gcfg), token, d.active ? message : undefined)
        if (r === "updated") report.google.updated++
        else report.google.absent++
      } catch (e) {
        report.google.failed++
        console.warn("google wallet", String(e))
      }
    }
    await db.update(schema.passes).set({ updatedAt: nowSec() }).where(inArray(schema.passes.serial, google.map((p) => p.serial)))
  }
  const apple = passes.filter((p) => p.platform === "apple")
  if (apple.length) {
    await db.update(schema.passes).set({ updatedAt: nowSec() }).where(inArray(schema.passes.serial, apple.map((p) => p.serial)))
    const apns = apnsConfig(env)
    const regs = await db
      .select({ pushToken: schema.appleRegistrations.pushToken })
      .from(schema.appleRegistrations)
      .where(inArray(schema.appleRegistrations.serial, apple.map((p) => p.serial)))
    const tokens = [...new Set(regs.map((r) => r.pushToken))]
    if (apns && tokens.length) {
      const r = await pushPassUpdate(apns, tokens)
      report.apple = { pushed: r.sent, gone: r.gone.length, failed: r.failed }
      if (r.gone.length) await db.delete(schema.appleRegistrations).where(inArray(schema.appleRegistrations.pushToken, r.gone))
    }
  }

  return report
}

export function walletStatus(env: WalletEnv) {
  return { apple: Boolean(appleConfig(env)), apns: Boolean(apnsConfig(env)), google: Boolean(googleConfig(env)), origin: publicOrigin(env) }
}

/**
 * ردّ ‎.pkpass — inline لا attachment: Safari يفتح البطاقة في Wallet بالحالين، وغيره من
 * سياقات WebKit يعامل المرفق تنزيلاً. والتطبيق المثبّت لا يعرضها أبداً — انظر link.ts.
 */
export function pkpassResponse(bytes: Uint8Array, slug: string): Response {
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": "application/vnd.apple.pkpass",
      "content-disposition": `inline; filename="${slug}.pkpass"`,
      "cache-control": "no-store",
    },
  })
}
