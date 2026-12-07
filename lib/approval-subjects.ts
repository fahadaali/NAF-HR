import "server-only"
import { and, eq, gte, inArray, isNull, lte } from "drizzle-orm"

import type { SubjectType } from "@/lib/approvals"
import { getDb, schema } from "@/lib/db"
import { sickPayTiers } from "@/lib/leave"
import { liveLeaves, sickUsedBefore } from "@/lib/leave-data"
import { issueLetter } from "@/lib/letters-server"
import { applyCorrection } from "@/lib/attendance-server"
import { formatTime, isolate } from "@/lib/format"
import { epochDate } from "@/lib/time"
import { T } from "@/lib/terms"

// ما يعرفه محرّك الاعتماد عن كل نوع موضوع: صاحبه، ووصفه في الطابور،
// وما يحدث عند البتّ النهائي فيه.

export interface SubjectSummary {
  employeeId: string
  employeeName: string
  title: string
  startDate?: string
  endDate?: string
  days?: number
  text?: string | null
  attachmentHref?: string
  createdAt: number
}

export async function subjectEmployees(type: SubjectType, ids: string[]): Promise<Map<string, string>> {
  const db = getDb()
  if (!ids.length) return new Map()
  if (type === "attendance_correction") {
    const rows = await db
      .select({ id: schema.attendanceCorrections.id, employeeId: schema.attendanceCorrections.employeeId })
      .from(schema.attendanceCorrections)
      .where(inArray(schema.attendanceCorrections.id, ids))
    return new Map(rows.map((r) => [r.id, r.employeeId]))
  }
  const rows =
    type === "leave"
      ? await db
          .select({ id: schema.leaveRequests.id, employeeId: schema.leaveRequests.employeeId })
          .from(schema.leaveRequests)
          .where(inArray(schema.leaveRequests.id, ids))
      : await db
          .select({ id: schema.requests.id, employeeId: schema.requests.employeeId })
          .from(schema.requests)
          .where(inArray(schema.requests.id, ids))
  return new Map(rows.map((r) => [r.id, r.employeeId]))
}

export async function describeSubjects(type: SubjectType, ids: string[]): Promise<Map<string, SubjectSummary>> {
  const db = getDb()
  const out = new Map<string, SubjectSummary>()
  if (!ids.length) return out

  if (type === "leave") {
    const rows = await db
      .select({ leave: schema.leaveRequests, typeName: schema.leaveTypes.nameAr, employeeName: schema.employees.nameAr })
      .from(schema.leaveRequests)
      .innerJoin(schema.leaveTypes, eq(schema.leaveTypes.id, schema.leaveRequests.leaveTypeId))
      .innerJoin(schema.employees, eq(schema.employees.id, schema.leaveRequests.employeeId))
      .where(inArray(schema.leaveRequests.id, ids))
    for (const r of rows) {
      out.set(r.leave.id, {
        employeeId: r.leave.employeeId,
        employeeName: r.employeeName,
        title: r.typeName,
        startDate: r.leave.startDate,
        endDate: r.leave.endDate,
        days: r.leave.days,
        text: r.leave.reason,
        attachmentHref: r.leave.attachmentKey ? `/api/files/leave/${r.leave.id}` : undefined,
        createdAt: r.leave.createdAt,
      })
    }
  } else if (type === "attendance_correction") {
    const rows = await db
      .select({ c: schema.attendanceCorrections, employeeName: schema.employees.nameAr })
      .from(schema.attendanceCorrections)
      .innerJoin(schema.employees, eq(schema.employees.id, schema.attendanceCorrections.employeeId))
      .where(inArray(schema.attendanceCorrections.id, ids))
    const A = T.attendance
    for (const r of rows) {
      const times = [
        r.c.checkIn !== null ? `${A.in} ${isolate(formatTime(epochDate(r.c.checkIn)))}` : null,
        r.c.checkOut !== null ? `${A.out} ${isolate(formatTime(epochDate(r.c.checkOut)))}` : null,
      ].filter(Boolean)
      out.set(r.c.id, {
        employeeId: r.c.employeeId,
        employeeName: r.employeeName,
        title: A.correction.subject,
        startDate: r.c.date,
        endDate: r.c.date,
        text: [times.join(" · "), r.c.reason].filter(Boolean).join("\n"),
        createdAt: r.c.createdAt,
      })
    }
  } else {
    const rows = await db
      .select({ request: schema.requests, typeName: schema.requestTypes.nameAr, employeeName: schema.employees.nameAr })
      .from(schema.requests)
      .innerJoin(schema.requestTypes, eq(schema.requestTypes.id, schema.requests.requestTypeId))
      .innerJoin(schema.employees, eq(schema.employees.id, schema.requests.employeeId))
      .where(inArray(schema.requests.id, ids))
    for (const r of rows) {
      out.set(r.request.id, {
        employeeId: r.request.employeeId,
        employeeName: r.employeeName,
        title: r.typeName,
        text: [r.request.addressee, r.request.details].filter(Boolean).join(" — ") || null,
        createdAt: r.request.createdAt,
      })
    }
  }
  return out
}

/** البتّ النهائي في موضوع. الشرط status = pending يمنع البتّ مرتين. */
export async function finalize(type: SubjectType, id: string, result: "approved" | "rejected", actorEmployeeId: string) {
  const db = getDb()
  if (type === "leave") {
    let payTiers: string | null = null
    if (result === "approved") {
      const leave = await db.query.leaveRequests.findFirst({ where: eq(schema.leaveRequests.id, id) })
      const leaveType = leave
        ? await db.query.leaveTypes.findFirst({ where: eq(schema.leaveTypes.id, leave.leaveTypeId) })
        : null
      if (leave && leaveType?.kind === "sick") {
        // الأدوار تُحسب على المعتمد وحده وقت الاعتماد — م117
        const live = (await liveLeaves(leave.employeeId)).filter((l) => l.status === "approved")
        const sickIds = new Set((await db.select({ id: schema.leaveTypes.id }).from(schema.leaveTypes).where(eq(schema.leaveTypes.kind, "sick"))).map((t) => t.id))
        const { usedBefore } = sickUsedBefore(live, sickIds, leave.startDate, leave.id)
        payTiers = JSON.stringify(sickPayTiers(usedBefore, leave.days))
      }
    }
    const updated = await db
      .update(schema.leaveRequests)
      .set({ status: result, ...(payTiers ? { payTiers } : {}) })
      .where(and(eq(schema.leaveRequests.id, id), eq(schema.leaveRequests.status, "pending")))
      .returning()
    const leave = updated[0]
    if (result === "approved" && leave && payTiers) {
      // اعتُمدت مرضيةٌ تسبق مرضياتٍ معتمدة قبلها: تُعاد أدوار اللاحقة فلا يتجاوز الأجر الكامل حدّه — م117
      const live = (await liveLeaves(leave.employeeId)).filter((l) => l.status === "approved")
      const sickIds = new Set((await db.select({ id: schema.leaveTypes.id }).from(schema.leaveTypes).where(eq(schema.leaveTypes.kind, "sick"))).map((t) => t.id))
      const later = live
        .filter((l) => sickIds.has(l.leaveTypeId) && l.id !== leave.id && l.startDate > leave.startDate)
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
      for (const l of later) {
        const { usedBefore } = sickUsedBefore(live, sickIds, l.startDate, l.id)
        await db
          .update(schema.leaveRequests)
          .set({ payTiers: JSON.stringify(sickPayTiers(usedBefore, l.days)) })
          .where(eq(schema.leaveRequests.id, l.id))
      }
    }
    if (result === "approved" && leave) {
      // إجازة اعتُمدت بعد إقفال أيامها: الغياب الذي كتبه الإقفال يصير إجازة، فلا يُخصم مرتين
      await db
        .update(schema.attendanceRecords)
        .set({ status: "leave" })
        .where(
          and(
            eq(schema.attendanceRecords.employeeId, leave.employeeId),
            gte(schema.attendanceRecords.date, leave.startDate),
            lte(schema.attendanceRecords.date, leave.endDate),
            eq(schema.attendanceRecords.status, "absent"),
            isNull(schema.attendanceRecords.checkIn),
          ),
        )
    }
    return
  }

  if (type === "attendance_correction") {
    const updated = await db
      .update(schema.attendanceCorrections)
      .set({ status: result })
      .where(and(eq(schema.attendanceCorrections.id, id), eq(schema.attendanceCorrections.status, "pending")))
      .returning()
    if (result === "approved" && updated[0]) await applyCorrection(updated[0])
    return
  }

  const updated = await db
    .update(schema.requests)
    .set({ status: result })
    .where(and(eq(schema.requests.id, id), eq(schema.requests.status, "pending")))
    .returning({ id: schema.requests.id })
  if (result === "approved" && updated.length) await issueLetter(id, actorEmployeeId)
}
