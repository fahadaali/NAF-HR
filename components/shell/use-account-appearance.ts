"use client"

import * as React from "react"

import {
  applySnapshotAppearance,
  commitTheme,
  flushPendingTheme,
  readCachedAppearance,
  syncAccountAppearance,
  type AppearancePrefs,
  type ThemeChoice,
} from "@/lib/appearance"

/** يكتب الوضع إلى الحساب عبر خادم المنصة؛ true فقط إن أقرّ المركز — `fetch` لا يرفض عند ردّ 502. */
async function writeTheme(theme: ThemeChoice): Promise<boolean> {
  try {
    const res = await fetch("/api/appearance", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme }),
    })
    return res.ok
  } catch {
    return false
  }
}

/**
 * المظهر من حساب القارئ في المركز — naf-appearance.md في السجلّ.
 *
 * - `initial` لقطةُ رمز الدخول: قيمةٌ وقت الإصدار لا مصدر. تُطبَّق لمتصفّحٍ لا
 *   نسخة فيه فقط. والتخطيط يبقى بين الصفحات، وإعادة تطبيقها كانت تمحو اختياراً
 *   أحدث منها.
 * - الحساب يُقرأ عند التركيب وعند العودة إلى الصفحة (قارئٌ غيّر الوضع في منصةٍ
 *   أخرى يجد هذه على اختياره الجديد)، ويمرّ على `syncAccountAppearance`: ردٌّ
 *   ناقص يُهمل، واختيارٌ لم يقرّه الحساب بعد يبقى مطبّقاً ويُعاد إرساله.
 * - الاختيار الجديد: `commitTheme` يطبّقه فوراً ويعلّقه ثم يكتبه. لا نسخة خاصة
 *   بالمنصة: المعلّق طابورُ كتابة يُمحى بإقرار الحساب.
 */
export function useAccountAppearance(initial: AppearancePrefs) {
  const [prefs, setPrefs] = React.useState(initial)
  const prefsRef = React.useRef(prefs)
  prefsRef.current = prefs

  const first = React.useRef(initial)
  React.useEffect(() => {
    const start = applySnapshotAppearance(first.current) ?? readCachedAppearance()
    setPrefs(start)

    async function refresh() {
      if (document.visibilityState !== "visible") return
      const res = await fetch("/api/appearance", { cache: "no-store" }).catch(() => null)
      const body = res?.ok ? await res.json().catch(() => null) : null
      const next = body ? syncAccountAppearance(body, writeTheme) : null
      if (next) setPrefs(next)
      else void flushPendingTheme(writeTheme)
    }
    void refresh()
    document.addEventListener("visibilitychange", refresh)
    return () => document.removeEventListener("visibilitychange", refresh)
  }, [])

  const setTheme = React.useCallback((theme: ThemeChoice) => {
    setPrefs(commitTheme(prefsRef.current, theme, writeTheme))
  }, [])

  return { theme: prefs.theme, setTheme }
}
