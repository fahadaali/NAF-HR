"use server"

import { revalidatePath } from "next/cache"
import { and, eq } from "drizzle-orm"

import { audit } from "@/lib/audit"
import { assertPermission } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { newId } from "@/lib/ids"
import { CHAINS, parseChain } from "@/lib/approvals-core"
import { skipPending, startApproval } from "@/lib/approvals"
import { issueLetter } from "@/lib/letters-server"
import { done, fail, str, type FormState } from "@/lib/forms"
import { T } from "@/lib/terms"

export async function submitRequest(_: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("self")
  const requestTypeId = str(formData, "requestTypeId")
  const addressee = str(formData, "addressee") || null
  const details = str(formData, "details") || null

  const db = getDb()
  const type = requestTypeId
    ? await db.query.requestTypes.findFirst({
        where: and(eq(schema.requestTypes.id, requestTypeId), eq(schema.requestTypes.active, 1)),
      })
    : null
  if (!type) return fail("", { requestTypeId: T.errors.required })
  // الطلب الداخلي بلا تفاصيل لا يقول ما يُطلب
  if (type.kind === "general" && !details) return fail("", { details: T.errors.required })

  // الإصدار الآلي للخطابات وحدها: الطلب الداخلي لا خطاب له (§١٦-١٧)
  const auto = type.kind === "letter" && type.autoIssue === 1
  const id = newId("req_")
  await db.insert(schema.requests).values({
    id,
    employeeId: user.employee.id,
    requestTypeId: type.id,
    addressee: type.kind === "letter" ? addressee : null,
    details,
    status: auto ? "approved" : "pending",
  })
  if (auto) {
    const ref = await issueLetter(id, user.employee.id)
    await audit({ actorId: user.userId, action: "request.autoIssue", entity: "request", entityId: id, after: { type: type.id, letter: ref } })
    revalidatePath("/requests")
    return done(T.requests.issued)
  }
  await startApproval("request", id, user.employee, parseChain(type.approvalChain))
  await audit({ actorId: user.userId, action: "request.submit", entity: "request", entityId: id, after: { type: type.id } })
  revalidatePath("/requests")
  return done(T.success.sent)
}

export async function cancelRequest(id: string): Promise<FormState> {
  const user = await assertPermission("self")
  const updated = await getDb()
    .update(schema.requests)
    .set({ status: "cancelled" })
    .where(
      and(eq(schema.requests.id, id), eq(schema.requests.employeeId, user.employee.id), eq(schema.requests.status, "pending")),
    )
    .returning({ id: schema.requests.id })
  if (!updated.length) return fail(T.approvals.alreadyDecided)
  await skipPending("request", id)
  await audit({ actorId: user.userId, action: "request.cancel", entity: "request", entityId: id })
  revalidatePath("/requests")
  return done(T.requests.cancelled)
}

/** حفظ نوع طلب. id فارغ لنوعٍ جديد. */
export async function saveRequestType(id: string | null, _: FormState, formData: FormData): Promise<FormState> {
  const user = await assertPermission("requests.manage")
  const nameAr = str(formData, "nameAr")
  const kind = str(formData, "kind") === "letter" ? "letter" : "general"
  const template = str(formData, "template") || null
  const chainKey = str(formData, "chain")
  const chain = CHAINS[chainKey] ?? CHAINS.manager_hr

  const errors: Record<string, string> = {}
  if (!nameAr) errors.nameAr = T.errors.required
  if (kind === "letter" && !template) errors.template = T.errors.required
  if (Object.keys(errors).length) return fail("", errors)

  const values = {
    nameAr,
    kind,
    template: kind === "letter" ? template : null,
    approvalChain: JSON.stringify(chain),
    autoIssue: kind === "letter" && formData.get("autoIssue") === "on" ? 1 : 0,
    active: formData.get("active") === "on" ? 1 : 0,
  }
  const db = getDb()
  if (id) {
    const before = await db.query.requestTypes.findFirst({ where: eq(schema.requestTypes.id, id) })
    if (!before) return fail(T.errors.notFound)
    await db.update(schema.requestTypes).set(values).where(eq(schema.requestTypes.id, id))
    await audit({ actorId: user.userId, action: "requestType.update", entity: "request_type", entityId: id, before, after: values })
  } else {
    const newTypeId = newId("rt_")
    await db.insert(schema.requestTypes).values({ id: newTypeId, ...values })
    await audit({ actorId: user.userId, action: "requestType.create", entity: "request_type", entityId: newTypeId, after: values })
  }
  revalidatePath("/settings/request-types")
  return done(id ? T.success.saved : T.success.created)
}
