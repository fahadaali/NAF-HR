// الوثائق المنتهية أو القريبة من الانتهاء، ومراحل تنبيهها.
// يأخذ قاعدة البيانات معاملاً فيعمل من لوحة التحكم ومن cron في worker.ts.
// الاستيراد نسبيّ عن قصد: يُحزم مع worker.ts خارج Next.
import { and, eq, isNotNull, lte } from "drizzle-orm"
import type { DrizzleD1Database } from "drizzle-orm/d1"

import * as schema from "./db/schema"
import { formatDateKey } from "./format"
import { DEFAULT_EXPIRY_SETTINGS } from "./notify-settings"

type Db = DrizzleD1Database<typeof schema>

/** نافذة اللوحة: ما ينتهي خلال ستين يوماً. */
export const EXPIRY_WINDOW = 60

/**
 * مراحل التنبيه بالبريد بالأيام قبل الانتهاء. صارت إعداداً في «الإعدادات ← الإشعارات»
 * (naf-terms.md §١٦-١٦)؛ هذه المبذورة، تُستعمل ما لم يُحفظ غيرها.
 */
export const EXPIRY_STAGES: readonly number[] = DEFAULT_EXPIRY_SETTINGS.stages
export type ExpiryStage = number

export type ExpiryKind = "id" | "passport" | "contract" | "document"

export interface ExpiryRow {
  employeeId: string
  employeeName: string
  kind: ExpiryKind
  /** معرّف المستند، أو معرّف الموظف لحقول ملفه */
  ref: string
  title?: string
  date: string
}

export function addDaysIso(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return formatDateKey(d)
}

export function daysUntil(today: string, date: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
}

/**
 * المرحلة التي بلغتها الوثيقة اليوم: أضيق مرحلةٍ لا يزيد ما بقي عنها، أو null
 * إن بقي أكثر من أوسعها. المنتهية مرحلتها 0. وإن فات الـcron أياماً فالمرحلة
 * المستحقة تُرسل في أول تشغيل بعدها، ولا تُرسل المراحل الأوسع التي تجاوزتها.
 */
export function stageOf(today: string, date: string, stages: readonly number[] = EXPIRY_STAGES): ExpiryStage | null {
  const left = daysUntil(today, date)
  let stage: ExpiryStage | null = null
  // من الأوسع إلى الأضيق، فيبقى آخر ما طابق أضيقها
  for (const s of [...stages].sort((a, b) => b - a)) if (left <= s) stage = s
  return stage
}

/** وثائق الموظفين النشطين المنتهية أو التي تنتهي حتى تاريخٍ معيّن، الأقرب أولاً. */
export async function collectExpiring(db: Db, until: string): Promise<ExpiryRow[]> {
  const active = eq(schema.employees.status, "active")
  const [people, docs] = await Promise.all([
    db
      .select({
        id: schema.employees.id,
        nameAr: schema.employees.nameAr,
        idExpiry: schema.employees.idExpiry,
        passportExpiry: schema.employees.passportExpiry,
        contractEnd: schema.employees.contractEnd,
      })
      .from(schema.employees)
      .where(active),
    db
      .select({
        id: schema.employeeDocuments.id,
        employeeId: schema.employeeDocuments.employeeId,
        title: schema.employeeDocuments.title,
        expiresOn: schema.employeeDocuments.expiresOn,
        employeeName: schema.employees.nameAr,
      })
      .from(schema.employeeDocuments)
      .innerJoin(schema.employees, eq(schema.employees.id, schema.employeeDocuments.employeeId))
      .where(and(active, isNotNull(schema.employeeDocuments.expiresOn), lte(schema.employeeDocuments.expiresOn, until))),
  ])

  const rows: ExpiryRow[] = []
  for (const p of people) {
    const fields: [ExpiryKind, string | null][] = [
      ["id", p.idExpiry],
      ["passport", p.passportExpiry],
      ["contract", p.contractEnd],
    ]
    for (const [kind, date] of fields) {
      if (date && date <= until) rows.push({ employeeId: p.id, employeeName: p.nameAr, kind, ref: p.id, date })
    }
  }
  for (const d of docs) {
    rows.push({ employeeId: d.employeeId, employeeName: d.employeeName, kind: "document", ref: d.id, title: d.title, date: d.expiresOn as string })
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date))
}
