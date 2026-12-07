"use server"

import { revalidatePath } from "next/cache"
import { and, eq, sql } from "drizzle-orm"

import { audit } from "@/lib/audit"
import { assertPermission } from "@/lib/auth/session"
import { getDb, getEnv, schema } from "@/lib/db"
import { newId } from "@/lib/ids"
import { CHAINS } from "@/lib/approvals-core"
import { skipPending, startApproval } from "@/lib/approvals"
import { done, fail, isDate, str, type FormState } from "@/lib/forms"
import { formatAmount, formatNumber, isolate } from "@/lib/format"
import { checkLeave, countLeaveDays, type LeaveError } from "@/lib/leave"
import { annualBalance, holidaySet, leaveTypes, liveLeaves, sickUsedBefore } from "@/lib/leave-data"
import { T } from "@/lib/terms"

const E = T.leaves.errors
const FILE_TYPES = ["application/pdf", "image/png", "image/jpeg"]

function days(n: number): string {
  return isolate(Number.isInteger(n) ? formatNumber(n) : formatAmount(n))
}

function leaveErrorMessage(err: LeaveError): { field: string; message: string } {
  switch (err.code) {
    case "range":
      return { field: "endDate", message: E.range }
    case "noDays":
      return { field: "endDate", message: E.noDays }
    case "gender":
      return { field: "leaveTypeId", message: E.gender }
    case "service":
      return { field: "leaveTypeId", message: E.service(days(err.years)) }
    case "once":
      return { field: "leaveTypeId", message: E.once }
    case "maxPerRequest":
      return { field: "endDate", message: E.maxPerRequest(days(err.max)) }
    case "balance":
      return { field: "endDate", message: E.balance(days(err.available)) }
    case "sickExhausted":
      return { field: "endDate", message: E.sickExhausted(days(err.remaining)) }
    case "overlap":
      return { field: "startDate", message: E.overlap }
    case "attachment":
      return { field: "attachment", message: E.attachment }
  }
}

/** طلب إجازة: يُتحقَّق منه ثم يدخل مسار المدير فالموارد البشرية. */
export async function submitLeave(_: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("self")
  const leaveTypeId = str(formData, "leaveTypeId")
  const startDate = str(formData, "startDate")
  const endDate = str(formData, "endDate")
  const reason = str(formData, "reason") || null
  const file = formData.get("attachment")
  const attachment = file instanceof File && file.size > 0 ? file : null

  const missing: Record<string, string> = {}
  if (!leaveTypeId) missing.leaveTypeId = T.errors.required
  if (!isDate(startDate)) missing.startDate = T.errors.required
  if (!isDate(endDate)) missing.endDate = T.errors.required
  if (Object.keys(missing).length) return fail("", missing)
  if (attachment && attachment.size > 10 * 1024 * 1024) return fail("", { attachment: T.errors.fileTooLarge })
  if (attachment && !FILE_TYPES.includes(attachment.type)) return fail("", { attachment: T.errors.unsupportedDoc })

  const types = await leaveTypes()
  const type = types.find((t) => t.id === leaveTypeId)
  if (!type) return fail("", { leaveTypeId: T.errors.required })

  const employee = user.employee
  const [holidays, live] = await Promise.all([holidaySet(startDate, endDate), liveLeaves(employee.id)])
  const count = countLeaveDays(startDate, endDate, holidays, type.excludeHolidays === 1)
  const sickIds = new Set(types.filter((t) => t.kind === "sick").map((t) => t.id))

  const err = checkLeave({
    rule: type,
    start: startDate,
    end: endDate,
    days: count,
    employee: { gender: employee.gender, hireDate: employee.hireDate },
    hasAttachment: Boolean(attachment),
    available:
      type.kind === "annual" ? (await annualBalance(employee, type, Number(startDate.slice(0, 4)), live)).available : undefined,
    alreadyTaken: type.kind === "once" ? live.some((l) => l.leaveTypeId === type.id) : undefined,
    sickUsedBefore: type.kind === "sick" ? sickUsedBefore(live, sickIds, startDate).usedBefore : undefined,
    existing: live,
  })
  if (err) {
    const { field, message } = leaveErrorMessage(err)
    return fail("", { [field]: message })
  }

  const id = newId("lv_")
  let attachmentKey: string | null = null
  if (attachment) {
    attachmentKey = `leave/${employee.id}/${id}`
    await getEnv().FILES.put(attachmentKey, attachment.stream(), {
      httpMetadata: { contentType: attachment.type },
      customMetadata: { filename: encodeURIComponent(attachment.name) },
    })
  }

  await getDb().insert(schema.leaveRequests).values({
    id,
    employeeId: employee.id,
    leaveTypeId: type.id,
    startDate,
    endDate,
    days: count,
    reason,
    attachmentKey,
  })
  await startApproval("leave", id, employee, CHAINS.manager_hr)
  await audit({ actorId: user.userId, action: "leave.request", entity: "leave", entityId: id, after: { type: type.id, startDate, endDate, days: count } })
  revalidatePath("/leaves")
  return done(T.success.sent)
}

/** يلغي صاحبُ الطلب طلبه ما دام قيد المراجعة. */
export async function cancelLeave(id: string): Promise<FormState> {
  const user = await assertPermission("self")
  const updated = await getDb()
    .update(schema.leaveRequests)
    .set({ status: "cancelled" })
    .where(
      and(
        eq(schema.leaveRequests.id, id),
        eq(schema.leaveRequests.employeeId, user.employee.id),
        eq(schema.leaveRequests.status, "pending"),
      ),
    )
    .returning({ id: schema.leaveRequests.id })
  if (!updated.length) return fail(T.approvals.alreadyDecided)
  await skipPending("leave", id)
  await audit({ actorId: user.userId, action: "leave.cancel", entity: "leave", entityId: id })
  revalidatePath("/leaves")
  return done(T.requests.cancelled)
}

/* ── إدارة الأنواع والعطلات والأرصدة: الموارد البشرية ── */

function num(formData: FormData, key: string): number | null {
  const v = str(formData, key)
  if (v === "") return null
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? n : NaN
}

export async function saveLeaveType(id: string, _: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("leaves.manage")
  const db = getDb()
  const before = await db.query.leaveTypes.findFirst({ where: eq(schema.leaveTypes.id, id) })
  if (!before) return fail(T.errors.notFound)

  const nameAr = str(formData, "nameAr")
  const annualDays = num(formData, "annualDays")
  const seniorDays = num(formData, "seniorDays")
  const seniorAfterYears = num(formData, "seniorAfterYears")
  const maxPerRequest = num(formData, "maxPerRequest")
  const minServiceYears = num(formData, "minServiceYears")
  const errors: Record<string, string> = {}
  if (!nameAr) errors.nameAr = T.errors.required
  for (const [k, v] of Object.entries({ annualDays, seniorDays, seniorAfterYears, maxPerRequest, minServiceYears })) {
    if (Number.isNaN(v)) errors[k] = T.errors.required
  }
  if (Object.keys(errors).length) return fail("", errors)

  const after = {
    nameAr,
    annualDays: annualDays ?? 0,
    seniorDays,
    seniorAfterYears,
    maxPerRequest,
    minServiceYears,
    paid: formData.get("paid") === "on" ? 1 : 0,
    requiresAttachment: formData.get("requiresAttachment") === "on" ? 1 : 0,
    active: formData.get("active") === "on" ? 1 : 0,
  }
  await db.update(schema.leaveTypes).set(after).where(eq(schema.leaveTypes.id, id))
  await audit({ actorId: user.userId, action: "leaveType.update", entity: "leave_type", entityId: id, before, after })
  revalidatePath("/settings/leave-types")
  return done(T.success.saved)
}

export async function addHoliday(_: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("leaves.manage")
  const date = str(formData, "date")
  const name = str(formData, "name")
  const errors: Record<string, string> = {}
  if (!isDate(date)) errors.date = T.errors.required
  if (!name) errors.name = T.errors.required
  if (Object.keys(errors).length) return fail("", errors)

  const inserted = await getDb()
    .insert(schema.holidays)
    .values({ date, name })
    .onConflictDoNothing()
    .returning({ date: schema.holidays.date })
  if (!inserted.length) return fail("", { date: E.duplicateHoliday })
  await audit({ actorId: user.userId, action: "holiday.add", entity: "holiday", entityId: date, after: { name } })
  revalidatePath("/settings/holidays")
  return done(T.success.created)
}

export async function removeHoliday(date: string): Promise<FormState> {
  const user = await assertPermission("leaves.manage")
  const db = getDb()
  const before = await db.query.holidays.findFirst({ where: eq(schema.holidays.date, date) })
  if (!before) return fail(T.errors.notFound)
  await db.delete(schema.holidays).where(eq(schema.holidays.date, date))
  await audit({ actorId: user.userId, action: "holiday.remove", entity: "holiday", entityId: date, before })
  revalidatePath("/settings/holidays")
  return done(T.success.updated)
}

/** تعديل يدوي للرصيد السنوي — للترحيل بموافقة (م110) أو للتسوية. يُسجَّل في التدقيق. */
export async function adjustBalance(
  employeeId: string,
  leaveTypeId: string,
  year: number,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await assertPermission("leaves.manage")
  const delta = Number(str(formData, "days"))
  const note = str(formData, "note") || null
  if (!Number.isFinite(delta) || delta === 0) return fail("", { days: T.errors.required })

  const db = getDb()
  await db
    .insert(schema.leaveBalances)
    .values({ employeeId, leaveTypeId, year, adjusted: delta })
    .onConflictDoUpdate({
      target: [schema.leaveBalances.employeeId, schema.leaveBalances.leaveTypeId, schema.leaveBalances.year],
      set: { adjusted: sql`${schema.leaveBalances.adjusted} + ${delta}` },
    })
  await audit({
    actorId: user.userId,
    action: "leaveBalance.adjust",
    entity: "employee",
    entityId: employeeId,
    after: { leaveTypeId, year, delta, note },
  })
  revalidatePath("/leaves/balances")
  return done(T.leaves.adjust.done)
}
