// قواعد الإجازات: دوال صافية بلا قاعدة بيانات، تُختبر في tests/leave.test.ts.
//
// المدد نفسها لا تُكتب هنا — تأتي من جدول leave_types (مبذورة من نصوص نظام
// العمل في migrations/0002_seed_types.sql) وتعدّلها الموارد البشرية.
// هنا طريقة الحساب وحدها، وكل قاعدة معها سندها.
import { formatDateKey } from "@/lib/format"
import { eachDate } from "@/lib/time"

export interface LeaveRule {
  kind: string
  annualDays: number
  seniorDays: number | null
  seniorAfterYears: number | null
  minServiceYears: number | null
  gender: string | null
  excludeHolidays: number
  maxPerRequest: number | null
  requiresAttachment: number
}

/** حدود أدوار الإجازة المرضية — نظام العمل م117: 30 بأجر كامل، 60 بثلاثة أرباعه، 30 بلا أجر. */
export const SICK_BANDS = { full: 30, threeQuarter: 60, unpaid: 30 } as const
export const SICK_TOTAL = SICK_BANDS.full + SICK_BANDS.threeQuarter + SICK_BANDS.unpaid

function toUtc(date: string): Date {
  return new Date(`${date}T00:00:00Z`)
}

function iso(d: Date): string {
  return formatDateKey(d)
}

/** يضيف سنوات إلى تاريخ YYYY-MM-DD؛ 29 فبراير يصير 28 في السنة غير الكبيسة. */
export function addYears(date: string, years: number): string {
  const [y, m, d] = date.split("-").map(Number)
  const target = new Date(Date.UTC(y + years, m - 1, d))
  if (target.getUTCMonth() !== m - 1) target.setUTCDate(0)
  return iso(target)
}

export function addDays(date: string, days: number): string {
  const d = toUtc(date)
  d.setUTCDate(d.getUTCDate() + days)
  return iso(d)
}

/** عدد الأيام شاملاً الطرفين. */
export function spanDays(start: string, end: string): number {
  return Math.round((toUtc(end).getTime() - toUtc(start).getTime()) / 86_400_000) + 1
}

/**
 * أيام الإجازة بالتقويم (قرار ناف). العطلات الرسمية لا تُحتسب من الإجازة التي
 * تمدّدها — اللائحة التنفيذية م24 (ثانياً/2): تُمدَّد السنوية بقدر أيام العطلة.
 */
export function countLeaveDays(
  start: string,
  end: string,
  holidays: ReadonlySet<string>,
  excludeHolidays: boolean,
): number {
  if (end < start) return 0
  const all = eachDate(start, end)
  return excludeHolidays ? all.filter((d) => !holidays.has(d)).length : all.length
}

/** سنوات الخدمة الكاملة في تاريخ معيّن. */
export function serviceYears(hireDate: string, on: string): number {
  let years = Number(on.slice(0, 4)) - Number(hireDate.slice(0, 4))
  if (addYears(hireDate, years) > on) years -= 1
  return Math.max(0, years)
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/**
 * استحقاق الإجازة السنوية لسنة ميلادية. يُمنح كاملاً في أول يناير (قرار ناف)،
 * وبالتناسب في سنة التعيين.
 *
 * م109: «لا تقل عن واحد وعشرين يوماً، تُزاد إلى مدة لا تقل عن ثلاثين يوماً
 * إذا أمضى العامل … خمس سنوات متصلة». السنة التي يبلغ فيها الموظف المدة
 * تُقسم: ما قبل بلوغها بالمدة الأولى، وما بعده بالثانية — فلا ينقص عن النظام.
 * ومن انتهت خدمته يُمرَّر آخر يوم عمل له فيتناسب استحقاق سنته الأخيرة.
 */
export function annualEntitlement(rule: LeaveRule, hireDate: string | null, year: number, lastDay?: string | null): number {
  const yearStart = `${year}-01-01`
  const daysInYear = spanDays(yearStart, `${year}-12-31`)
  // من انتهت خدمته في السنة يُحسب له ما قضاه منها فقط — م111: «بالنسبة إلى المدة التي لم يحصل على إجازته عنها»
  const yearEnd = lastDay && lastDay < `${year}-12-31` ? lastDay : `${year}-12-31`
  const base = rule.annualDays

  if (yearEnd < yearStart) return 0
  if (!hireDate) return yearEnd === `${year}-12-31` ? base : round2((base * spanDays(yearStart, yearEnd)) / daysInYear)
  if (hireDate > yearEnd) return 0

  const from = hireDate > yearStart ? hireDate : yearStart
  const senior = rule.seniorDays ?? base
  const seniorFrom = rule.seniorAfterYears ? addYears(hireDate, rule.seniorAfterYears) : null

  let baseSpan = spanDays(from, yearEnd)
  let seniorSpan = 0
  if (seniorFrom && seniorFrom <= yearEnd) {
    if (seniorFrom <= from) {
      seniorSpan = baseSpan
      baseSpan = 0
    } else {
      seniorSpan = spanDays(seniorFrom, yearEnd)
      baseSpan -= seniorSpan
    }
  }
  return round2((base * baseSpan + senior * seniorSpan) / daysInYear)
}

export interface Balance {
  entitled: number
  carried: number
  adjusted: number
  used: number
  pending: number
  available: number
}

export function balance(parts: Omit<Balance, "available">): Balance {
  return { ...parts, available: round2(parts.entitled + parts.carried + parts.adjusted - parts.used - parts.pending) }
}

/**
 * ما استُعمل من الإجازة المرضية في سنتها. م117: «يقصد بالسنة الواحدة: السنة
 * التي تبدأ من تاريخ أول إجازة مرضية» — فتبدأ سنةٌ جديدة بأول إجازة بعد انقضائها.
 */
export function sickUsage(
  previous: ReadonlyArray<{ startDate: string; days: number }>,
  newStart: string,
): { windowStart: string; usedBefore: number } {
  const sorted = [...previous].filter((p) => p.startDate < newStart).sort((a, b) => (a.startDate < b.startDate ? -1 : 1))
  let windowStart: string | null = null
  let used = 0
  for (const p of sorted) {
    if (!windowStart || p.startDate >= addYears(windowStart, 1)) {
      windowStart = p.startDate
      used = 0
    }
    used += p.days
  }
  if (!windowStart || newStart >= addYears(windowStart, 1)) return { windowStart: newStart, usedBefore: 0 }
  return { windowStart, usedBefore: used }
}

/** توزيع أيام إجازة مرضية على أدوار الأجر الثلاثة، وما زاد عليها. */
export function sickPayTiers(usedBefore: number, days: number) {
  let cursor = usedBefore
  let remaining = days
  const take = (limit: number) => {
    const room = Math.max(0, limit - cursor)
    const n = Math.min(room, remaining)
    remaining -= n
    cursor += n
    return n
  }
  const full = take(SICK_BANDS.full)
  const threeQuarter = take(SICK_BANDS.full + SICK_BANDS.threeQuarter)
  const unpaid = take(SICK_TOTAL)
  return { full, threeQuarter, unpaid, beyond: remaining }
}

export type LeaveError =
  | { code: "range" }
  | { code: "noDays" }
  | { code: "gender" }
  | { code: "service"; years: number }
  | { code: "once" }
  | { code: "maxPerRequest"; max: number }
  | { code: "balance"; available: number }
  | { code: "sickExhausted"; remaining: number }
  | { code: "overlap" }
  | { code: "attachment" }

export interface LeaveCheck {
  rule: LeaveRule
  start: string
  end: string
  days: number
  employee: { gender: string | null; hireDate: string | null }
  hasAttachment: boolean
  /** للسنوية */
  available?: number
  /** للمرّة الواحدة: هل صُرفت من قبل (معتمدة أو قيد المراجعة)؟ */
  alreadyTaken?: boolean
  /** للمرضية */
  sickUsedBefore?: number
  /** إجازات الموظف القائمة (معتمدة أو قيد المراجعة) */
  existing: ReadonlyArray<{ startDate: string; endDate: string }>
}

/** أول مانع من قبول الطلب، أو null. */
export function checkLeave(c: LeaveCheck): LeaveError | null {
  if (c.end < c.start) return { code: "range" }
  if (c.days <= 0) return { code: "noDays" }
  if (c.rule.gender && c.employee.gender !== c.rule.gender) return { code: "gender" }
  if (c.rule.minServiceYears) {
    const years = c.employee.hireDate ? serviceYears(c.employee.hireDate, c.start) : 0
    if (years < c.rule.minServiceYears) return { code: "service", years: c.rule.minServiceYears }
  }
  if (c.rule.kind === "once" && c.alreadyTaken) return { code: "once" }
  if (c.rule.maxPerRequest && c.days > c.rule.maxPerRequest) return { code: "maxPerRequest", max: c.rule.maxPerRequest }
  if (c.rule.kind === "annual" && c.available !== undefined && c.days > c.available) {
    return { code: "balance", available: Math.max(0, c.available) }
  }
  if (c.rule.kind === "sick") {
    const remaining = SICK_TOTAL - (c.sickUsedBefore ?? 0)
    if (c.days > remaining) return { code: "sickExhausted", remaining: Math.max(0, remaining) }
  }
  if (c.existing.some((e) => e.startDate <= c.end && c.start <= e.endDate)) return { code: "overlap" }
  if (c.rule.requiresAttachment && !c.hasAttachment) return { code: "attachment" }
  return null
}
