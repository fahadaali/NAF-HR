"use server"

import { revalidatePath } from "next/cache"
import { and, eq } from "drizzle-orm"

import { audit } from "@/lib/audit"
import { assertPermission } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { newId, nowEpoch } from "@/lib/ids"
import { done, fail, str, type FormState } from "@/lib/forms"
import { GOSI_CLASSES, netOf, RUN_MOVES, type GosiRates, type RunStatus } from "@/lib/payroll"
import { computeRun, gosiRates, refreshTotal, saveGosiRates } from "@/lib/payroll-server"
import { T } from "@/lib/terms"

const P = T.payroll
const MONTH = /^\d{4}-\d{2}$/

/** ريالات من النموذج → هللات. */
function halalas(formData: FormData, key: string): number | null {
  const v = str(formData, key)
  if (v === "") return 0
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null
}

async function runByMonth(month: string) {
  return getDb().query.payrollRuns.findFirst({ where: eq(schema.payrollRuns.month, month) })
}

export async function createRun(_: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("payroll.manage")
  const month = str(formData, "month")
  if (!MONTH.test(month)) return fail("", { month: T.errors.required })
  if (await runByMonth(month)) return fail("", { month: P.exists })
  const id = newId("run_")
  await getDb().insert(schema.payrollRuns).values({ id, month, createdBy: user.employee.id })
  const count = await computeRun(id, month)
  if (count === 0) {
    await getDb().delete(schema.payrollRuns).where(eq(schema.payrollRuns.id, id))
    return fail(P.noEmployees)
  }
  await audit({ actorId: user.userId, action: "payroll.create", entity: "payroll_run", entityId: id, after: { month, count } })
  revalidatePath("/payroll")
  return done(T.success.created)
}

export async function regenerateRun(runId: string): Promise<FormState> {
  const user = await assertPermission("payroll.manage")
  const run = await getDb().query.payrollRuns.findFirst({ where: eq(schema.payrollRuns.id, runId) })
  if (!run) return fail(T.errors.notFound)
  if (run.status !== "draft") return fail(P.locked)
  const count = await computeRun(run.id, run.month)
  await audit({ actorId: user.userId, action: "payroll.regenerate", entity: "payroll_run", entityId: run.id, after: { count } })
  revalidatePath(`/payroll/${run.month}`)
  return done(P.regenerated)
}

/** تعديل الخصومات المقترحة لبندٍ في مسودة. */
export async function editItem(itemId: string, _: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("payroll.manage")
  const db = getDb()
  const item = await db.query.payrollItems.findFirst({ where: eq(schema.payrollItems.id, itemId) })
  if (!item) return fail(T.errors.notFound)
  const run = await db.query.payrollRuns.findFirst({ where: eq(schema.payrollRuns.id, item.runId) })
  if (!run || run.status !== "draft") return fail(P.locked)

  const absence = halalas(formData, "absence")
  const late = halalas(formData, "late")
  const unpaid = halalas(formData, "unpaid")
  const errors: Record<string, string> = {}
  if (absence === null) errors.absence = T.errors.required
  if (late === null) errors.late = T.errors.required
  if (unpaid === null) errors.unpaid = T.errors.required
  if (Object.keys(errors).length) return fail("", errors)

  const next = { ...item, absenceDeduction: absence!, lateDeduction: late!, unpaidLeaveDeduction: unpaid! }
  const after = {
    absenceDeduction: absence!,
    lateDeduction: late!,
    unpaidLeaveDeduction: unpaid!,
    net: netOf(next),
    edited: 1,
  }
  await db.update(schema.payrollItems).set(after).where(eq(schema.payrollItems.id, itemId))
  await refreshTotal(run.id)
  await audit({
    actorId: user.userId,
    action: "payroll.item.edit",
    entity: "payroll_item",
    entityId: itemId,
    before: { absenceDeduction: item.absenceDeduction, lateDeduction: item.lateDeduction, unpaidLeaveDeduction: item.unpaidLeaveDeduction },
    after,
  })
  revalidatePath(`/payroll/${run.month}`)
  return done(T.success.saved)
}

/**
 * نقل المسير خطوةً: مسودة ← مراجعة ← معتمد ← مقفل، أو إعادته من المراجعة إلى المسودة.
 * من أرسل المسير للمراجعة لا يعتمده.
 */
export async function moveRun(runId: string, to: RunStatus): Promise<FormState> {
  const user = await assertPermission("payroll.manage")
  const db = getDb()
  const run = await db.query.payrollRuns.findFirst({ where: eq(schema.payrollRuns.id, runId) })
  if (!run) return fail(T.errors.notFound)
  const from = run.status as RunStatus
  if (!RUN_MOVES[from]?.includes(to)) return fail(P.locked)
  if (to === "approved" && run.submittedBy === user.employee.id) return fail(P.selfApprove)

  const set: Partial<typeof schema.payrollRuns.$inferInsert> = { status: to }
  if (to === "review") set.submittedBy = user.employee.id
  if (to === "approved") set.approvedBy = user.employee.id
  if (to === "closed") set.closedAt = nowEpoch()
  if (to === "draft") {
    set.submittedBy = null
    set.approvedBy = null
  }
  const updated = await db
    .update(schema.payrollRuns)
    .set(set)
    .where(and(eq(schema.payrollRuns.id, runId), eq(schema.payrollRuns.status, from)))
    .returning({ id: schema.payrollRuns.id })
  if (!updated.length) return fail(P.locked)
  await audit({ actorId: user.userId, action: `payroll.${to}`, entity: "payroll_run", entityId: runId, before: { status: from }, after: { status: to } })
  revalidatePath(`/payroll/${run.month}`)
  revalidatePath("/payroll")
  revalidatePath("/payslips")
  return done({ review: P.submitted, approved: P.approved, closed: P.closed, draft: P.returned }[to])
}

/* ── البنود اليدوية ── */

export async function addAdjustment(_: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("payroll.manage")
  const month = str(formData, "month")
  const employeeId = str(formData, "employeeId")
  const kind = str(formData, "kind")
  const label = str(formData, "label")
  const amount = halalas(formData, "amount")
  const errors: Record<string, string> = {}
  if (!MONTH.test(month)) errors.month = T.errors.required
  if (!employeeId) errors.employeeId = T.errors.required
  if (kind !== "addition" && kind !== "deduction") errors.kind = T.errors.required
  if (!label) errors.label = T.errors.required
  if (!amount) errors.amount = T.errors.required
  if (Object.keys(errors).length) return fail("", errors)

  const run = await runByMonth(month)
  if (run && run.status !== "draft") return fail(P.locked)
  const id = newId("adj_")
  await getDb()
    .insert(schema.payrollAdjustments)
    .values({ id, employeeId, month, kind, label, amount: amount!, createdBy: user.employee.id })
  await audit({ actorId: user.userId, action: "payroll.adjustment.add", entity: "payroll_adjustment", entityId: id, after: { employeeId, month, kind, label, amount } })
  revalidatePath("/payroll/adjustments")
  return done(T.success.created)
}

export async function removeAdjustment(id: string): Promise<FormState> {
  const user = await assertPermission("payroll.manage")
  const db = getDb()
  const row = await db.query.payrollAdjustments.findFirst({ where: eq(schema.payrollAdjustments.id, id) })
  if (!row) return fail(T.errors.notFound)
  const run = await runByMonth(row.month)
  if (run && run.status !== "draft") return fail(P.locked)
  await db.delete(schema.payrollAdjustments).where(eq(schema.payrollAdjustments.id, id))
  await audit({ actorId: user.userId, action: "payroll.adjustment.remove", entity: "payroll_adjustment", entityId: id, before: row })
  revalidatePath("/payroll/adjustments")
  return done(P.adjustments.removed)
}

/* ── الإعدادات ── */

export async function saveGosiSettings(_: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("payroll.manage")
  const before = await gosiRates()
  const errors: Record<string, string> = {}
  const pct = (key: string) => {
    const n = Number(str(formData, key))
    if (!Number.isFinite(n) || n < 0 || n > 50) {
      errors[key] = T.errors.required
      return 0
    }
    return n
  }
  const cap = Number(str(formData, "cap"))
  if (!Number.isFinite(cap) || cap <= 0) errors.cap = T.errors.required
  const classes = {} as GosiRates["classes"]
  for (const c of GOSI_CLASSES) {
    if (c === "exempt") continue
    classes[c] = {
      pension: { employee: pct(`${c}.pension.employee`), employer: pct(`${c}.pension.employer`) },
      saned: { employee: pct(`${c}.saned.employee`), employer: pct(`${c}.saned.employer`) },
      hazards: { employee: pct(`${c}.hazards.employee`), employer: pct(`${c}.hazards.employer`) },
    }
  }
  if (Object.keys(errors).length) return fail("", errors)
  const after: GosiRates = { cap, classes }
  await saveGosiRates(after)
  await audit({ actorId: user.userId, action: "payroll.gosi.update", entity: "settings", entityId: "payroll.gosi", before, after })
  revalidatePath("/settings/payroll")
  return done(T.success.saved)
}
