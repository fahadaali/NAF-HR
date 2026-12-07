"use client"

import * as React from "react"

import { applyAppearance, parseAppearance, type AppearancePrefs, type ThemeChoice } from "@/lib/appearance"

/**
 * المظهر من حساب القارئ في المركز — naf-appearance.md في السجلّ.
 *
 * - عند التحميل يُطبَّق ما في رمز الدخول (`initial`).
 * - عند العودة إلى الصفحة يُقرأ الحساب ثانيةً: قارئٌ غيّر الوضع في منصةٍ أخرى
 *   يجد هذه على اختياره الجديد.
 * - الوضع الجديد يُطبَّق فوراً ثم يُكتب؛ إن فشلت الكتابة بقي مطبّقاً في هذه
 *   الصفحة، والقراءة التالية تعيد ما في الحساب. لا نسخة خاصة بالمنصة.
 */
export function useAccountAppearance(initial: AppearancePrefs) {
  const [prefs, setPrefs] = React.useState(initial)

  // مرّةً عند التركيب: التخطيط يبقى بين الصفحات، و`initial` لقطةُ الرمز —
  // إعادة تطبيقها مع كل تنقّل تمحو اختياراً أحدث منها.
  const first = React.useRef(initial)
  React.useEffect(() => {
    applyAppearance(first.current)
  }, [])

  React.useEffect(() => {
    async function refresh() {
      if (document.visibilityState !== "visible") return
      const res = await fetch("/api/appearance", { cache: "no-store" }).catch(() => null)
      if (!res?.ok) return
      const next = parseAppearance(await res.json().catch(() => null))
      setPrefs(next)
      applyAppearance(next)
    }
    document.addEventListener("visibilitychange", refresh)
    return () => document.removeEventListener("visibilitychange", refresh)
  }, [])

  const setTheme = React.useCallback((theme: ThemeChoice) => {
    setPrefs((p) => {
      const next = { ...p, theme }
      applyAppearance(next)
      return next
    })
    void fetch("/api/appearance", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme }),
    }).catch(() => null)
  }, [])

  return { theme: prefs.theme, setTheme }
}
