import { asc, eq } from "drizzle-orm"

import { can } from "@/lib/auth/roles"
import { getCurrentUser } from "@/lib/auth/session"
import { toCsv } from "@/lib/csv"
import { getDb, schema } from "@/lib/db"
import { T } from "@/lib/terms"

/**
 * ملف التحويل البنكي بصيغة عامة (قرار ناف حتى تُعتمد صيغة البنك أو مُدد).
 * المبلغ بالريال برقمين عشريين بلا فواصل آلاف: ملفٌ تقرؤه الأنظمة لا الناس.
 */
export async function GET(_: Request, { params }: { params: Promise<{ month: string }> }) {
  const { month } = await params
  const user = await getCurrentUser()
  if (!user || !can(user.role, "payroll.manage")) return new Response(null, { status: 403 })

  const db = getDb()
  const run = await db.query.payrollRuns.findFirst({ where: eq(schema.payrollRuns.month, month) })
  if (!run) return new Response(null, { status: 404 })
  if (run.status !== "approved" && run.status !== "closed") return new Response(null, { status: 409 })

  const rows = await db
    .select({ item: schema.payrollItems, e: schema.employees })
    .from(schema.payrollItems)
    .innerJoin(schema.employees, eq(schema.employees.id, schema.payrollItems.employeeId))
    .where(eq(schema.payrollItems.runId, run.id))
    .orderBy(asc(schema.employees.employeeNo))

  const paid = rows.filter((r) => r.item.net > 0)
  const missing = paid.filter((r) => !r.e.iban?.trim())
  if (missing.length) {
    const names = missing.map((r) => `${r.e.nameAr} (${r.e.employeeNo})`).join("\n")
    return new Response(`${T.payroll.bankMissingIban}\n\n${names}`, {
      status: 409,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    })
  }

  const F = T.employee.f
  // المبلغ في الملف قيمةٌ يقرؤها نظام البنك لا عرضٌ للقارئ: نقطة عشرية وخانتان بلا فواصل
  // ولا رمز عملة، فلا يمرّ بـ naf-format.
  const csv = toCsv([
    [F.employeeNo, F.nameAr, F.idNumber, F.iban, F.bankName, T.payroll.net],
    ...paid.map((r) => [r.e.employeeNo, r.e.nameAr, r.e.idNumber, r.e.iban, r.e.bankName, (r.item.net / 100).toFixed(2)]),
  ])
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="payroll-${month}-bank.csv"`,
      "cache-control": "no-store",
    },
  })
}
