// إعدادات الإشعارات — naf-terms.md §١٦-١٦. تنبيه انتهاء الوثائق: يُفعَّل ويُوقف،
// ومراحله من ستّ، ومستلمون يُضافون إلى من يملك إدارة الموظفين.
// دوال صافية؛ الاستيراد نسبيّ عن قصد لأن worker.ts يقرؤها خارج Next.

export const EXPIRY_SETTINGS_KEY = "notifications.expiry"

/** المراحل التي يختار منها المسؤول، بالأيام قبل الانتهاء. 0 يوم الانتهاء. */
export const EXPIRY_STAGE_CHOICES = [90, 60, 30, 14, 7, 0] as const

export interface ExpirySettings {
  enabled: boolean
  /** تنازلياً، بلا تكرار، من EXPIRY_STAGE_CHOICES. */
  stages: number[]
  recipients: string[]
}

/** المبذور: ما كان في الشيفرة قبل أن يصير إعداداً (قرار ناف). */
export const DEFAULT_EXPIRY_SETTINGS: ExpirySettings = { enabled: true, stages: [60, 30, 7, 0], recipients: [] }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isEmail(v: string): boolean {
  return EMAIL.test(v)
}

/** المراحل الصالحة تنازلياً بلا تكرار. */
export function normalizeStages(values: unknown[]): number[] {
  const allowed = new Set<number>(EXPIRY_STAGE_CHOICES)
  return [...new Set(values.map(Number).filter((n) => allowed.has(n)))].sort((a, b) => b - a)
}

/** المستلمون: بريدٌ صالح بأحرف صغيرة، بلا تكرار. */
export function normalizeRecipients(values: string[]): string[] {
  return [...new Set(values.map((v) => v.trim().toLowerCase()).filter(isEmail))]
}

/** ما خُزّن، أو المبذور. ما فسد منه يعود إلى قيمته المبذورة. */
export function parseExpirySettings(value: string | null | undefined): ExpirySettings {
  if (!value) return { ...DEFAULT_EXPIRY_SETTINGS }
  try {
    const raw = JSON.parse(value) as Partial<Record<keyof ExpirySettings, unknown>>
    const stages = Array.isArray(raw.stages) ? normalizeStages(raw.stages) : []
    return {
      enabled: typeof raw.enabled === "boolean" ? raw.enabled : DEFAULT_EXPIRY_SETTINGS.enabled,
      stages: stages.length ? stages : [...DEFAULT_EXPIRY_SETTINGS.stages],
      recipients: Array.isArray(raw.recipients) ? normalizeRecipients(raw.recipients.filter((r): r is string => typeof r === "string")) : [],
    }
  } catch {
    return { ...DEFAULT_EXPIRY_SETTINGS }
  }
}
