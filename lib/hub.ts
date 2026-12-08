import "server-only"

// طلبات خادم المنصة إلى مركز الهوية naf-id — خادمٌ لخادم.
//
// عقدان من السجلّ، والتوثيق فيهما واحد: Basic base64(platformId:secret)
// بسرّ المنصة نفسه الذي يستعمله naf-auth. لا يطلب المتصفّح المركز مباشرة،
// ولا يصل السرّ إليه أبداً.
//   المظهر  naf-appearance.md في السجلّ  GET/PUT /api/appearance
//   الشريط  docs/naf-rail.md        GET /api/rail
//
// إن فشل الطلب يعود null: المظهر يبقى على ما في رمز الدخول، والشريط يُرسم
// بأوّله وآخره. لا تحفظ المنصة نسخةً تعوّض بها.

import { getEnv } from "@/lib/db"
import { parseAppearance, type AppearancePrefs, type ThemeChoice } from "@/lib/appearance"
import type { RailPlatform } from "@/components/ui/app-shell"

/** مهلة كل نداء — الهيكل لا ينتظر المركز أكثر منها. */
const TIMEOUT_MS = 3000

function hubRequest(path: string, init: RequestInit = {}): Promise<Response> | null {
  const env = getEnv() as CloudflareEnv & { AUTH_CLIENT_SECRET?: string }
  if (!env.AUTH_CLIENT_SECRET) return null
  const auth = btoa(`${env.PLATFORM_ID}:${env.AUTH_CLIENT_SECRET}`)
  return fetch(new URL(path, env.AUTH_ISSUER), {
    ...init,
    headers: { ...init.headers, Authorization: `Basic ${auth}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
}

/** سجلّ المظهر كما في الحساب الآن. */
export async function readAccountAppearance(sub: string): Promise<AppearancePrefs | null> {
  try {
    const res = await hubRequest(`/api/appearance?sub=${encodeURIComponent(sub)}`)
    if (!res?.ok) return null
    // الردّ في غلاف { appearance } — السجلّ داخله (naf-appearance.md).
    const body = (await res.json()) as { appearance?: unknown } | null
    return body && typeof body.appearance === "object" && body.appearance ? parseAppearance(body.appearance) : null
  } catch {
    return null
  }
}

/** يكتب الوضع وحده — المركز يرفض من منصةٍ أي حقل غيره. */
export async function writeAccountTheme(sub: string, theme: ThemeChoice): Promise<boolean> {
  try {
    const res = await hubRequest("/api/appearance", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sub, theme }),
    })
    return res?.ok ?? false
  } catch {
    return false
  }
}

function isRailPlatform(v: unknown): v is RailPlatform {
  const p = v as Record<string, unknown> | null
  return (
    !!p &&
    typeof p.id === "string" &&
    typeof p.name === "string" &&
    typeof p.href === "string" &&
    (p.icon == null || typeof p.icon === "string")
  )
}

/** المنصات التي يدخلها القارئ، بترتيب شبكة المركز. */
export async function readRailPlatforms(sub: string): Promise<RailPlatform[] | null> {
  try {
    const res = await hubRequest(`/api/rail?sub=${encodeURIComponent(sub)}`)
    if (!res?.ok) return null
    const data = (await res.json()) as { platforms?: unknown }
    return Array.isArray(data.platforms) ? data.platforms.filter(isRailPlatform) : null
  } catch {
    return null
  }
}
