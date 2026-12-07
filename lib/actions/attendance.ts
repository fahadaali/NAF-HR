"use server"

import { revalidatePath } from "next/cache"
import { and, eq } from "drizzle-orm"

import { audit } from "@/lib/audit"
import { assertPermission } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { newId, nowEpoch } from "@/lib/ids"
import { CHAINS } from "@/lib/approvals-core"
import { startApproval } from "@/lib/approvals"
import { lateEarly, matchOffice, minutesOf } from "@/lib/attendance"
import { closeDay } from "@/lib/attendance-close"
import { payrollFrozen } from "@/lib/payroll-server"
import { activeOffices, isWorkingDay, shiftFor } from "@/lib/attendance-server"
import { done, fail, isDate, str, type FormState } from "@/lib/forms"
import { formatNumber, isolate } from "@/lib/format"
import { riyadhEpoch, riyadhMinutesOfDay, todayRiyadh } from "@/lib/time"
import { T } from "@/lib/terms"

const A = T.attendance

function coord(formData: FormData, key: string, limit: number): number | null {
  const v = str(formData, key)
  if (v === "") return null
  const n = Number(v)
  return Number.isFinite(n) && Math.abs(n) <= limit ? n : null
}

/**
 * تسجيل الحضور أو الانصراف. الوقت وقت الخادم لا الجهاز. الموقع يُطابَق
 * بأقرب مكتب، وما خرج عن النطاق — أو جاء بلا موقع — يُقبل موسوماً.
 */
export async function punch(_: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("self")
  const kind = str(formData, "kind") === "out" ? "out" : "in"
  const lat = coord(formData, "lat", 90)
  const lng = coord(formData, "lng", 180)
  const accuracyRaw = coord(formData, "accuracy", 1e6)
  const accuracy = accuracyRaw === null ? null : Math.round(accuracyRaw)

  const db = getDb()
  const employee = user.employee
  const today = todayRiyadh()
  const now = nowEpoch()
  const minute = riyadhMinutesOfDay(now)
  const shift = await shiftFor(employee)
  const [working, offices, record] = await Promise.all([
    isWorkingDay(shift, today),
    activeOffices(),
    db.query.attendanceRecords.findFirst({
      where: and(eq(schema.attendanceRecords.employeeId, employee.id), eq(schema.attendanceRecords.date, today)),
    }),
  ])
  const match = matchOffice(lat, lng, offices)
  const outside = match.inside ? 0 : 1

  if (kind === "in") {
    if (record?.checkIn) return fail(A.alreadyIn)
    // من حضر في راحةٍ أو عطلة لا يُحسب عليه تأخير
    const lateMinutes = working ? lateEarly(shift, minute, null).lateMinutes : 0
    const values = {
      checkIn: now,
      inLat: lat,
      inLng: lng,
      inAccuracyM: accuracy,
      inLocationId: match.office?.id ?? null,
      inOutside: outside,
      lateMinutes,
      status: "present",
      source: "mobile",
    }
    if (record) await db.update(schema.attendanceRecords).set(values).where(eq(schema.attendanceRecords.id, record.id))
    else await db.insert(schema.attendanceRecords).values({ id: newId("att_"), employeeId: employee.id, date: today, ...values })
  } else {
    if (!record?.checkIn) return fail(A.notIn)
    if (record.checkOut) return fail(A.alreadyOut)
    const earlyMinutes = working ? lateEarly(shift, null, minute).earlyMinutes : 0
    await db
      .update(schema.attendanceRecords)
      .set({
        checkOut: now,
        outLat: lat,
        outLng: lng,
        outAccuracyM: accuracy,
        outLocationId: match.office?.id ?? null,
        outOutside: outside,
        earlyMinutes,
      })
      .where(eq(schema.attendanceRecords.id, record.id))
  }

  revalidatePath("/attendance")
  revalidatePath("/")
  const message = kind === "in" ? A.checkedIn : A.checkedOut
  if (lat === null) return done(`${message}. ${A.noLocation}`)
  if (!match.inside && match.distanceM !== null) {
    return done(`${message} — ${A.outside}، ${A.distance(isolate(formatNumber(match.distanceM)))}`)
  }
  return done(message)
}

const TIME = /^\d{2}:\d{2}$/

/** طلب تصحيح يمرّ بمحرّك الاعتماد: المدير المباشر ثم الموارد البشرية. */
export async function requestCorrection(_: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("self")
  const date = str(formData, "date")
  const kindRaw = str(formData, "kind")
  const kind = kindRaw === "check_in" || kindRaw === "check_out" ? kindRaw : "both"
  const inTime = str(formData, "inTime")
  const outTime = str(formData, "outTime")
  const reason = str(formData, "reason")

  const errors: Record<string, string> = {}
  if (!isDate(date)) errors.date = T.errors.required
  else if (date > todayRiyadh()) errors.date = A.correction.future
  if (kind !== "check_out" && !TIME.test(inTime)) errors.inTime = T.errors.required
  if (kind !== "check_in" && !TIME.test(outTime)) errors.outTime = T.errors.required
  if (kind === "both" && TIME.test(inTime) && TIME.test(outTime) && minutesOf(outTime) <= minutesOf(inTime)) {
    errors.outTime = T.attendance.shifts.endBeforeStart
  }
  if (!reason) errors.reason = T.errors.required
  if (Object.keys(errors).length) return fail("", errors)
  if (await payrollFrozen(date.slice(0, 7))) return fail("", { date: A.correction.payrollClosed })

  const id = newId("cor_")
  await getDb()
    .insert(schema.attendanceCorrections)
    .values({
      id,
      employeeId: user.employee.id,
      date,
      kind,
      checkIn: kind !== "check_out" ? riyadhEpoch(date, inTime) : null,
      checkOut: kind !== "check_in" ? riyadhEpoch(date, outTime) : null,
      reason,
    })
  await startApproval("attendance_correction", id, user.employee, CHAINS.manager_hr)
  await audit({ actorId: user.userId, action: "attendance.correction", entity: "attendance_correction", entityId: id, after: { date, kind } })
  revalidatePath("/attendance")
  return done(T.success.sent)
}

/* ── الإدارة: المواقع والدوام والإقفال ── */

export async function saveLocation(id: string | null, _: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("attendance.manage")
  const name = str(formData, "name")
  const lat = coord(formData, "lat", 90)
  const lng = coord(formData, "lng", 180)
  const radius = Number(str(formData, "radiusM"))

  const errors: Record<string, string> = {}
  if (!name) errors.name = T.errors.required
  if (lat === null) errors.lat = A.locations.pickFirst
  if (lng === null) errors.lng = A.locations.pickFirst
  if (!Number.isFinite(radius) || radius < 10 || radius > 5000) errors.radiusM = T.errors.required
  if (Object.keys(errors).length) return fail("", errors)

  const values = {
    name,
    lat: lat as number,
    lng: lng as number,
    radiusM: Math.round(radius),
    active: id === null || formData.get("active") === "on" ? 1 : 0,
  }
  const db = getDb()
  if (id) {
    const before = await db.query.officeLocations.findFirst({ where: eq(schema.officeLocations.id, id) })
    if (!before) return fail(T.errors.notFound)
    await db.update(schema.officeLocations).set(values).where(eq(schema.officeLocations.id, id))
    await audit({ actorId: user.userId, action: "location.update", entity: "office_location", entityId: id, before, after: values })
  } else {
    const newLoc = newId("loc_")
    await db.insert(schema.officeLocations).values({ id: newLoc, ...values })
    await audit({ actorId: user.userId, action: "location.create", entity: "office_location", entityId: newLoc, after: values })
  }
  revalidatePath("/settings/locations")
  return done(id ? T.success.saved : T.success.created)
}

export async function saveShift(id: string | null, _: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("attendance.manage")
  const name = str(formData, "name")
  const startTime = str(formData, "startTime")
  const endTime = str(formData, "endTime")
  const grace = Number(str(formData, "graceMinutes") || "0")
  const days = formData
    .getAll("workDays")
    .map(Number)
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)

  const errors: Record<string, string> = {}
  if (!name) errors.name = T.errors.required
  if (!TIME.test(startTime)) errors.startTime = T.errors.required
  if (!TIME.test(endTime)) errors.endTime = T.errors.required
  else if (TIME.test(startTime) && minutesOf(endTime) <= minutesOf(startTime)) errors.endTime = A.shifts.endBeforeStart
  if (!Number.isFinite(grace) || grace < 0 || grace > 240) errors.graceMinutes = T.errors.required
  if (days.length === 0) errors.workDays = T.errors.required
  if (Object.keys(errors).length) return fail("", errors)

  const db = getDb()
  const after = { name, startTime, endTime, graceMinutes: Math.round(grace), workDays: JSON.stringify([...new Set(days)].sort()) }
  if (id === null) {
    // أول دوامٍ يُضاف يصير الافتراضي لمن لم يُسنَد له دوام
    const any = await db.query.shifts.findFirst()
    const newShift = newId("shf_")
    await db.insert(schema.shifts).values({ id: newShift, ...after, isDefault: any ? 0 : 1 })
    await audit({ actorId: user.userId, action: "shift.create", entity: "shift", entityId: newShift, after })
    revalidatePath("/settings/shifts")
    return done(T.success.created)
  }
  const before = await db.query.shifts.findFirst({ where: eq(schema.shifts.id, id) })
  if (!before) return fail(T.errors.notFound)
  await db.update(schema.shifts).set(after).where(eq(schema.shifts.id, id))
  await audit({ actorId: user.userId, action: "shift.update", entity: "shift", entityId: id, before, after })
  revalidatePath("/settings/shifts")
  return done(T.success.saved)
}

/** إقفال يومٍ يدوياً — لتدارك يوم فات الإقفالَ الآلي. */
export async function closeDayAction(_: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("attendance.manage")
  const date = str(formData, "date")
  if (!isDate(date)) return fail("", { date: T.errors.required })
  if (date >= todayRiyadh()) return fail("", { date: A.report.closeFuture })
  const counts = await closeDay(getDb(), date)
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  await audit({ actorId: user.userId, action: "attendance.close", entity: "attendance_day", entityId: date, after: counts })
  revalidatePath("/attendance/report")
  return done(A.report.closed(isolate(formatNumber(total))))
}

/* ── سجلّ الحضور: تعديل المسؤول — naf-terms.md §١٦-١٨ ── */

const DAY_STATUSES = ["present", "absent", "leave", "holiday", "weekend"] as const

/**
 * تعديل سجلّ حضورٍ أو إضافته ليومٍ ناقص. id فارغ لسجلّ جديد، ومعه الموظف واليوم.
 * السبب إلزامي، ويُعاد حساب التأخير والخروج المبكر من الدوام، ومصدر السجلّ
 * «admin» فلا يُخلط بتسجيل الجوال. ولا يُعدَّل شهرٌ اعتُمد مسيره، كطلب التصحيح.
 */
export async function saveAttendanceRecord(id: string | null, _: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("attendance.manage")
  const db = getDb()
  const before = id ? await db.query.attendanceRecords.findFirst({ where: eq(schema.attendanceRecords.id, id) }) : null
  if (id && !before) return fail(T.errors.notFound)

  const employeeId = before?.employeeId ?? str(formData, "employeeId")
  const date = before?.date ?? str(formData, "date")
  const inTime = str(formData, "inTime")
  const outTime = str(formData, "outTime")
  const statusRaw = str(formData, "status")
  const status = (DAY_STATUSES as readonly string[]).includes(statusRaw) ? statusRaw : "present"
  const reason = str(formData, "reason")

  const errors: Record<string, string> = {}
  if (!employeeId) errors.employeeId = T.errors.required
  if (!isDate(date)) errors.date = T.errors.required
  else if (date > todayRiyadh()) errors.date = A.correction.future
  if (inTime && !TIME.test(inTime)) errors.inTime = T.errors.required
  if (outTime && !TIME.test(outTime)) errors.outTime = T.errors.required
  if (status === "present" && !inTime) errors.inTime = T.errors.required
  if (TIME.test(inTime) && TIME.test(outTime) && minutesOf(outTime) <= minutesOf(inTime)) errors.outTime = A.shifts.endBeforeStart
  if (!reason) errors.reason = T.errors.required
  if (Object.keys(errors).length) return fail("", errors)
  if (await payrollFrozen(date.slice(0, 7))) return fail("", { date: A.correction.payrollClosed })

  const employee = await db.query.employees.findFirst({ where: eq(schema.employees.id, employeeId) })
  if (!employee) return fail("", { employeeId: T.errors.required })
  if (!before) {
    const exists = await db.query.attendanceRecords.findFirst({
      where: and(eq(schema.attendanceRecords.employeeId, employeeId), eq(schema.attendanceRecords.date, date)),
    })
    if (exists) return fail("", { date: A.log.exists })
  }

  const checkIn = inTime ? riyadhEpoch(date, inTime) : null
  const checkOut = outTime ? riyadhEpoch(date, outTime) : null
  const shift = await shiftFor(employee)
  const counts = status === "present" && (await isWorkingDay(shift, date))
  const { lateMinutes, earlyMinutes } = counts
    ? lateEarly(shift, checkIn !== null ? riyadhMinutesOfDay(checkIn) : null, checkOut !== null ? riyadhMinutesOfDay(checkOut) : null)
    : { lateMinutes: 0, earlyMinutes: 0 }
  // الجهة التي غيّرها المسؤول يسقط عنها وسم «خارج النطاق»: أقرّها إنسان، كالتصحيح المعتمد
  const values = {
    checkIn,
    checkOut,
    lateMinutes,
    earlyMinutes,
    status,
    source: "admin",
    ...(before && before.checkIn !== checkIn ? { inOutside: 0 } : {}),
    ...(before && before.checkOut !== checkOut ? { outOutside: 0 } : {}),
  }

  const recordId = before?.id ?? newId("att_")
  if (before) await db.update(schema.attendanceRecords).set(values).where(eq(schema.attendanceRecords.id, recordId))
  else await db.insert(schema.attendanceRecords).values({ id: recordId, employeeId, date, ...values })
  await audit({
    actorId: user.userId,
    action: before ? "attendance.edit" : "attendance.add",
    entity: "attendance_record",
    entityId: recordId,
    before: before ?? null,
    after: { ...values, employeeId, date, reason },
  })
  revalidatePath("/attendance/log")
  revalidatePath("/attendance/report")
  return done(id ? T.success.saved : T.success.created)
}
