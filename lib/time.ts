// المنصة تعمل بتوقيت الرياض (UTC+3 بلا توقيت صيفي)، والخادم على UTC.
// هذه الدوال تُستعمل في الخادم وحده قبل تمرير القيمة إلى دوال naf-format.
import { formatDateKey } from "./format"

const RIYADH_OFFSET_MS = 3 * 60 * 60 * 1000

/**
 * لحظةٌ بالثواني → Date تُقرأ حقولها UTC (getUTCHours…) بتوقيت الرياض: للحساب
 * وحده (riyadhMinutesOfDay). لا تُمرَّر إلى دوال naf-format، فهي تحوّل إلى الرياض
 * بنفسها فتُزاح الساعة مرتين — استعمل epochDate للعرض.
 */
export function riyadhClock(epochSeconds: number): Date {
  return new Date(epochSeconds * 1000 + RIYADH_OFFSET_MS)
}

/** لحظةٌ بالثواني → Date للعرض: دوال naf-format تحوّلها إلى توقيت الرياض (CLAUDE.md §٨). */
export function epochDate(epochSeconds: number): Date {
  return new Date(epochSeconds * 1000)
}

/** تاريخ اليوم في الرياض بصيغة YYYY-MM-DD. */
export function todayRiyadh(now: Date = new Date()): string {
  return formatDateKey(now)
}

/** دقائق منذ منتصف الليل في الرياض للحظةٍ بالثواني. */
export function riyadhMinutesOfDay(epochSeconds: number): number {
  const d = riyadhClock(epochSeconds)
  return d.getUTCHours() * 60 + d.getUTCMinutes()
}

/** يوم الأسبوع في الرياض لتاريخ YYYY-MM-DD: 0 = الأحد. */
export function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay()
}

/** كل التواريخ من start إلى end شاملةً. */
export function eachDate(start: string, end: string): string[] {
  const out: string[] = []
  const d = new Date(`${start}T00:00:00Z`)
  const last = new Date(`${end}T00:00:00Z`)
  while (d <= last) {
    out.push(formatDateKey(d))
    d.setUTCDate(d.getUTCDate() + 1)
  }
  return out
}

/** تاريخ YYYY-MM-DD ووقت HH:MM بتوقيت الرياض → لحظة بالثواني. */
export function riyadhEpoch(date: string, hhmm: string): number {
  const [y, m, d] = date.split("-").map(Number)
  const [h, min] = hhmm.split(":").map(Number)
  return Math.floor((Date.UTC(y, m - 1, d, h, min) - RIYADH_OFFSET_MS) / 1000)
}
