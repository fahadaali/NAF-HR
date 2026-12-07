"use server"

import { revalidatePath } from "next/cache"
import { and, eq, isNull, ne, or } from "drizzle-orm"

import { audit } from "@/lib/audit"
import { assertPermission } from "@/lib/auth/session"
import { meetsTextContrast } from "@/lib/contrast"
import { getDb, getEnv, schema } from "@/lib/db"
import { newId, nowEpoch } from "@/lib/ids"
import { done, fail, str, type FormState } from "@/lib/forms"
import { formatNumber, isolate } from "@/lib/format"
import { DESIGN_MAX, DESIGN_MAX_MB, DESIGN_SPECS, DESIGN_SURFACES, designKey, pngSize, scaledSize, scaleKey, type DesignSurface } from "@/lib/card-design"
import { isAcceptedPhoto, storePhoto } from "@/lib/photo"
import { scanImage, ScanUnavailable } from "@/lib/scan"
import type { ScannedContact } from "@/lib/card"
import { enqueueWalletUpdate } from "@/lib/wallet/queue"
import { T } from "@/lib/terms"

const C = T.card
const A = C.admin

/* ── بطاقتي ── */

export async function saveMyCard(_: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("self")
  const photo = formData.get("photo")
  const hasUpload = photo instanceof File && photo.size > 0
  if (hasUpload && !isAcceptedPhoto(photo)) return fail("", { photo: C.edit.photoInvalid })
  const db = getDb()
  const before = await db.query.employees.findFirst({ where: eq(schema.employees.id, user.employee.id) })
  if (!before) return fail(T.errors.notFound)
  // صيغة مقبولة لم تُقرأ صورةً (ملف تالف أو امتداد مضلِّل): تُرفض ولا يُحفظ غيرها
  const uploaded = hasUpload ? await storePhoto(before.id, formData) : null
  if (hasUpload && !uploaded) return fail("", { photo: C.edit.photoInvalid })

  const values = {
    cardNameAr: str(formData, "cardNameAr").slice(0, 80) || null,
    cardNameEn: str(formData, "cardNameEn").slice(0, 80) || null,
    cardShowMobile: formData.get("cardShowMobile") === "on" ? 1 : 0,
    photoKey: uploaded ?? before.photoKey,
  }
  await db.update(schema.employees).set(values).where(eq(schema.employees.id, before.id))
  await audit({
    actorId: user.userId,
    action: "card.update",
    entity: "employee",
    entityId: before.id,
    before: { cardNameAr: before.cardNameAr, cardNameEn: before.cardNameEn, cardShowMobile: before.cardShowMobile, photoKey: before.photoKey },
    after: values,
  })
  await enqueueWalletUpdate([before.id])
  revalidatePath("/card")
  return done(T.success.saved)
}

/* ── المسح ── */

export type ScanState = { ok: boolean; message?: string; results: ScannedContact[]; nonce?: number }

const SCAN_TYPES = ["image/png", "image/jpeg", "image/webp"]
const SCAN_MAX = 5 * 1024 * 1024

/** يقرأ حتى 10 صور ويعيد ما قُرئ للمراجعة. لا يُحفظ شيء هنا. */
export async function scanCards(_: ScanState, formData: FormData): Promise<ScanState> {
  await assertPermission("self")
  const files = formData.getAll("images").filter((f): f is File => f instanceof File && f.size > 0)
  if (files.length === 0) return { ok: false, message: T.errors.required, results: [] }
  if (files.length > 10) return { ok: false, message: C.scan.tooMany, results: [] }
  if (files.some((f) => f.size > SCAN_MAX || !SCAN_TYPES.includes(f.type))) {
    return { ok: false, message: C.scan.badImage, results: [] }
  }

  const results: ScannedContact[] = []
  let failed = 0
  try {
    for (const f of files) {
      const r = await scanImage(new Uint8Array(await f.arrayBuffer()), f.type)
      if (r) results.push(r)
      else failed++
    }
  } catch (e) {
    if (e instanceof ScanUnavailable) {
      console.warn("scan unavailable", e.message)
      return { ok: false, message: C.scan.unavailable, results }
    }
    throw e
  }
  return {
    ok: results.length > 0,
    message: failed ? C.scan.failed(isolate(formatNumber(failed))) : undefined,
    results,
    nonce: Date.now(),
  }
}

const CONTACT_FIELDS = ["name", "title", "company", "phone", "email", "website"] as const

/** يحفظ ما راجعه الموظف. الحقول متوازية: الصف i من كل حقل جهةٌ واحدة. */
export async function saveScanned(_: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("self")
  const cols = Object.fromEntries(CONTACT_FIELDS.map((f) => [f, formData.getAll(f).map((v) => String(v).trim().slice(0, 200))]))
  const n = cols.name.length
  const rows = Array.from({ length: n }, (_, i) =>
    Object.fromEntries(CONTACT_FIELDS.map((f) => [f, cols[f][i] || null])) as Record<(typeof CONTACT_FIELDS)[number], string | null>,
  ).filter((r) => r.name || r.company)
  if (!rows.length) return fail(C.contacts.nameOrCompany)
  await getDb()
    .insert(schema.collectedContacts)
    .values(rows.map((r) => ({ id: newId("cnt_"), employeeId: user.employee.id, source: "scan", ...r })))
  revalidatePath("/card")
  return done(C.scan.saved(isolate(formatNumber(rows.length))))
}

export async function addContact(_: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("self")
  const row = Object.fromEntries(CONTACT_FIELDS.map((f) => [f, str(formData, f).slice(0, 200) || null]))
  if (!row.name && !row.company) return fail("", { name: C.contacts.nameOrCompany })
  await getDb()
    .insert(schema.collectedContacts)
    .values({ id: newId("cnt_"), employeeId: user.employee.id, source: "manual", notes: str(formData, "notes").slice(0, 500) || null, ...row })
  revalidatePath("/card")
  return done(T.success.created)
}

/** يحذف الموظف جهة اتصال جمعها هو. */
export async function removeContact(id: string): Promise<FormState> {
  const user = await assertPermission("self")
  await getDb()
    .delete(schema.collectedContacts)
    .where(and(eq(schema.collectedContacts.id, id), eq(schema.collectedContacts.employeeId, user.employee.id)))
  revalidatePath("/card")
  return done(C.contacts.removed)
}

/* ── الإدارة ── */

const HEX = /^#[0-9A-Fa-f]{6}$/

export async function setCardActive(employeeId: string, active: boolean): Promise<FormState> {
  const user = await assertPermission("cards.manage")
  await getDb().update(schema.employees).set({ cardActive: active ? 1 : 0 }).where(eq(schema.employees.id, employeeId))
  await audit({ actorId: user.userId, action: active ? "card.enable" : "card.disable", entity: "employee", entityId: employeeId })
  await enqueueWalletUpdate([employeeId])
  revalidatePath("/cards")
  return done(active ? C.admin.enabled : C.admin.disabled)
}

export async function setCardCategory(employeeId: string, _: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("cards.manage")
  const categoryId = str(formData, "categoryId") || null
  const db = getDb()
  if (categoryId && !(await db.query.cardCategories.findFirst({ where: eq(schema.cardCategories.id, categoryId) }))) {
    return fail(T.errors.notFound)
  }
  await db.update(schema.employees).set({ cardCategoryId: categoryId }).where(eq(schema.employees.id, employeeId))
  await audit({ actorId: user.userId, action: "card.category", entity: "employee", entityId: employeeId, after: { categoryId } })
  await enqueueWalletUpdate([employeeId])
  revalidatePath("/cards")
  return done(T.success.saved)
}

export async function saveCategory(id: string | null, _: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("cards.manage")
  const nameAr = str(formData, "nameAr")
  const bgColor = str(formData, "bgColor").toUpperCase()
  const fgColor = str(formData, "fgColor").toUpperCase()
  const errors: Record<string, string> = {}
  if (!nameAr) errors.nameAr = T.errors.required
  if (!HEX.test(bgColor)) errors.bgColor = C.admin.badColor
  if (!HEX.test(fgColor)) errors.fgColor = C.admin.badColor
  // الحالة الثالثة للون يختاره صاحب المحتوى (CLAUDE.md §1): يُرفض الحفظ تحت 4.5:1.
  // بطاقة المحفظة بلا وضع داكن، فيُقاس مرّةً واحدة.
  if (!errors.bgColor && !errors.fgColor && !meetsTextContrast(fgColor, bgColor)) errors.fgColor = C.admin.lowContrast
  if (Object.keys(errors).length) return fail("", errors)

  const db = getDb()
  const values = { nameAr, bgColor, fgColor }
  if (id === null) {
    const all = await db.select({ id: schema.cardCategories.id }).from(schema.cardCategories)
    if (all.length >= 5) return fail(C.admin.maxCategories)
    const newCat = newId("cat_")
    await db.insert(schema.cardCategories).values({ id: newCat, ...values, sortOrder: all.length, isDefault: all.length ? 0 : 1 })
    await audit({ actorId: user.userId, action: "card_category.create", entity: "card_category", entityId: newCat, after: values })
    revalidatePath("/cards")
    revalidatePath("/settings/cards")
    return done(T.success.created)
  }
  const before = await db.query.cardCategories.findFirst({ where: eq(schema.cardCategories.id, id) })
  if (!before) return fail(T.errors.notFound)
  await db.update(schema.cardCategories).set(values).where(eq(schema.cardCategories.id, id))
  await audit({ actorId: user.userId, action: "card_category.update", entity: "card_category", entityId: id, before, after: values })
  // لون الفئة على بطاقات المحفظة: حدّث كل من فيها، ومن بلا فئة إن كانت الافتراضية
  await enqueueWalletUpdate(await categoryMembers(before))
  revalidatePath("/cards")
  revalidatePath("/settings/cards")
  return done(T.success.saved)
}

/** موظفو الفئة: من اختيرت لهم، ومن بلا فئة إن كانت الافتراضية. */
async function categoryMembers(category: { id: string; isDefault: number }): Promise<string[]> {
  const rows = await getDb()
    .select({ id: schema.employees.id })
    .from(schema.employees)
    .where(
      category.isDefault
        ? or(eq(schema.employees.cardCategoryId, category.id), isNull(schema.employees.cardCategoryId))
        : eq(schema.employees.cardCategoryId, category.id),
    )
  return rows.map((r) => r.id)
}

/* ── تصاميم الفئة ── */

const DESIGN_COLUMN = { print: "printDesignKey", apple: "appleStripKey", google: "googleHeroKey" } as const
const isSurface = (v: string): v is DesignSurface => (DESIGN_SURFACES as string[]).includes(v)

/** صورة PNG بالمقاس المطلوب تماماً، أو null. القصّ في المتصفّح يخرجها بمقاسها، فما سواه مرفوض. */
async function exactPng(value: FormDataEntryValue | null, size: { width: number; height: number }): Promise<ArrayBuffer | null> {
  if (!(value instanceof File) || value.size === 0 || value.size > DESIGN_MAX) return null
  const bytes = await value.arrayBuffer()
  const got = pngSize(new Uint8Array(bytes))
  return got && got.width === size.width && got.height === size.height ? bytes : null
}

/**
 * يحفظ تصميم سطحٍ لفئة. يصل مقصوصاً من أداة القصّ PNG بمقاس سطحه (design)، ولـ Apple معه
 * نسختاه الأصغر (design@1x وdesign@2x). وللمطبوع خيار الشعار (logo: on | off).
 */
export async function saveCategoryDesign(categoryId: string, surface: string, _: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("cards.manage")
  if (!isSurface(surface)) return fail(T.errors.notFound)
  const db = getDb()
  const before = await db.query.cardCategories.findFirst({ where: eq(schema.cardCategories.id, categoryId) })
  if (!before) return fail(T.errors.notFound)

  const spec = DESIGN_SPECS[surface]
  const top = Math.max(...(spec.scales ?? [1]))
  const files: [string, ArrayBuffer][] = []
  const key = designKey(categoryId, surface, nowEpoch())
  const main = await exactPng(formData.get("design"), spec)
  if (!main) return fail(A.design.badFile(isolate(formatNumber(DESIGN_MAX_MB))))
  files.push([surface === "apple" ? scaleKey(key, top) : key, main])
  for (const scale of (spec.scales ?? []).filter((x) => x !== top)) {
    const extra = await exactPng(formData.get(`design@${scale}x`), scaledSize(spec, scale))
    if (!extra) return fail(A.design.badFile(isolate(formatNumber(DESIGN_MAX_MB))))
    files.push([scaleKey(key, scale), extra])
  }
  for (const [k, bytes] of files) await getEnv().FILES.put(k, bytes, { httpMetadata: { contentType: "image/png" } })

  const values: Partial<typeof schema.cardCategories.$inferInsert> = { [DESIGN_COLUMN[surface]]: key }
  if (surface === "print") values.printDesignLogo = str(formData, "logo") === "off" ? 0 : 1
  await db.update(schema.cardCategories).set(values).where(eq(schema.cardCategories.id, categoryId))
  await audit({ actorId: user.userId, action: "card_category.design", entity: "card_category", entityId: categoryId, before: { [surface]: before[DESIGN_COLUMN[surface]] }, after: { surface, ...values } })
  // المطبوع لا يمسّ المحفظتين
  if (surface !== "print") await enqueueWalletUpdate(await categoryMembers(before))
  revalidatePath("/cards")
  revalidatePath("/settings/cards")
  revalidatePath("/card")
  return done(A.design.saved)
}

/** يحذف تصميم سطحٍ من الفئة فتعود إلى لونيها. الملف يبقى في R2 كالصور السابقة. */
export async function removeCategoryDesign(categoryId: string, surface: string): Promise<FormState> {
  const user = await assertPermission("cards.manage")
  if (!isSurface(surface)) return fail(T.errors.notFound)
  const db = getDb()
  const before = await db.query.cardCategories.findFirst({ where: eq(schema.cardCategories.id, categoryId) })
  if (!before) return fail(T.errors.notFound)
  const values: Partial<typeof schema.cardCategories.$inferInsert> = { [DESIGN_COLUMN[surface]]: null }
  if (surface === "print") values.printDesignLogo = 1
  await db.update(schema.cardCategories).set(values).where(eq(schema.cardCategories.id, categoryId))
  await audit({ actorId: user.userId, action: "card_category.design_remove", entity: "card_category", entityId: categoryId, before: { [surface]: before[DESIGN_COLUMN[surface]] } })
  if (surface !== "print") await enqueueWalletUpdate(await categoryMembers(before))
  revalidatePath("/cards")
  revalidatePath("/settings/cards")
  revalidatePath("/card")
  return done(A.design.removed)
}

export async function makeDefaultCategory(id: string): Promise<FormState> {
  const user = await assertPermission("cards.manage")
  const db = getDb()
  if (!(await db.query.cardCategories.findFirst({ where: eq(schema.cardCategories.id, id) }))) return fail(T.errors.notFound)
  await db.update(schema.cardCategories).set({ isDefault: 0 }).where(ne(schema.cardCategories.id, id))
  await db.update(schema.cardCategories).set({ isDefault: 1 }).where(eq(schema.cardCategories.id, id))
  await audit({ actorId: user.userId, action: "card_category.default", entity: "card_category", entityId: id })
  // من بلا فئة تتبدّل ألوانه مع الافتراضية
  const followers = await db.select({ id: schema.employees.id }).from(schema.employees).where(isNull(schema.employees.cardCategoryId))
  await enqueueWalletUpdate(followers.map((m) => m.id))
  revalidatePath("/cards")
  revalidatePath("/settings/cards")
  return done(T.success.saved)
}

/* ── إشعار المحفظة ── */

/** يرسل نصاً إلى بطاقات المحفظة: للجميع أو لفئة. تحفظه البطاقة في ظهرها ويظهر على شاشة القفل. */
export async function sendWalletNotification(_: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("cards.manage")
  const message = str(formData, "message")
  const categoryId = str(formData, "categoryId") || null
  if (!message) return fail("", { message: T.errors.required })
  if (message.length > 150) return fail("", { message: C.wallet.notify.tooLong })

  const db = getDb()
  const def = await db.query.cardCategories.findFirst({ where: eq(schema.cardCategories.isDefault, 1) })
  const active = await db
    .select({ id: schema.employees.id, categoryId: schema.employees.cardCategoryId })
    .from(schema.employees)
    .where(and(eq(schema.employees.status, "active"), eq(schema.employees.cardActive, 1)))
  const targets = categoryId ? active.filter((e) => (e.categoryId ?? def?.id ?? null) === categoryId) : active
  if (!targets.length) return fail(C.wallet.notify.none)

  const id = newId("wn_")
  await db.insert(schema.walletNotifications).values({ id, message, categoryId, sentBy: user.employee.id, recipients: targets.length })
  await audit({ actorId: user.userId, action: "wallet.notify", entity: "wallet_notification", entityId: id, after: { message, categoryId, recipients: targets.length } })
  await enqueueWalletUpdate(targets.map((t) => t.id), message)
  revalidatePath("/cards")
  return done(C.wallet.notify.sent(isolate(formatNumber(targets.length))))
}
