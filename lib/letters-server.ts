import "server-only"
import { eq } from "drizzle-orm"

import { getDb, schema } from "@/lib/db"
import { randomHex } from "@/lib/ids"
import { letterVariables, renderTemplate } from "@/lib/letters"
import { companyName } from "@/lib/org"
import { getOrg } from "@/lib/settings-server"
import { todayRiyadh } from "@/lib/time"

/** رقم مرجعي: HR-السنة-ستة محارف. يُعاد التوليد عند التصادم. */
async function newRef(): Promise<string> {
  const db = getDb()
  const year = todayRiyadh().slice(0, 4)
  for (;;) {
    const ref = `HR-${year}-${randomHex(3).toUpperCase()}`
    const exists = await db.query.letters.findFirst({ where: eq(schema.letters.ref, ref) })
    if (!exists) return ref
  }
}

/**
 * يُصدر خطاب طلبٍ اعتُمد. نصّ الخطاب يُحفظ كما صدر: تعديل القالب أو ملف
 * الموظف بعده لا يغيّر خطاباً صادراً.
 */
export async function issueLetter(requestId: string, issuedBy: string): Promise<string | null> {
  const db = getDb()
  const request = await db.query.requests.findFirst({ where: eq(schema.requests.id, requestId) })
  if (!request || request.letterRef) return request?.letterRef ?? null
  const [type, employee, salary, org] = await Promise.all([
    db.query.requestTypes.findFirst({ where: eq(schema.requestTypes.id, request.requestTypeId) }),
    db.query.employees.findFirst({ where: eq(schema.employees.id, request.employeeId) }),
    db.select().from(schema.salaryComponents).where(eq(schema.salaryComponents.employeeId, request.employeeId)),
    getOrg(),
  ])
  if (!type || type.kind !== "letter" || !type.template || !employee) return null

  const vars = letterVariables(employee, {
    addressee: request.addressee,
    salaryHalalas: salary.reduce((sum, c) => sum + c.amount, 0),
    company: companyName(org),
  })
  const ref = await newRef()
  await db.insert(schema.letters).values({
    ref,
    requestId,
    employeeId: employee.id,
    employeeName: employee.nameAr,
    typeName: type.nameAr,
    body: renderTemplate(type.template, vars),
    org: JSON.stringify(org),
    issuedBy,
  })
  await db.update(schema.requests).set({ letterRef: ref }).where(eq(schema.requests.id, requestId))
  return ref
}
