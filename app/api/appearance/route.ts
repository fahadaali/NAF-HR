import { getCurrentUser } from "@/lib/auth/session"
import { isThemeChoice } from "@/lib/appearance"
import { readAccountAppearance, writeAccountTheme } from "@/lib/hub"

// متصفّح المنصة يطلب خادمها، وخادمها يطلب المركز — naf-appearance.md في السجلّ.
// لا يطلب المتصفّح المركز مباشرة، ولا تحفظ المنصة الوضع عندها.

/** السجلّ كما في الحساب الآن — يُقرأ عند العودة إلى الصفحة. */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return new Response(null, { status: 401 })
  const prefs = await readAccountAppearance(user.userId)
  if (!prefs) return new Response(null, { status: 502 })
  return Response.json(prefs, { headers: { "cache-control": "no-store" } })
}

/** يكتب الوضع وحده في الحساب. */
export async function PUT(request: Request) {
  const user = await getCurrentUser()
  if (!user) return new Response(null, { status: 401 })
  const body = (await request.json().catch(() => null)) as { theme?: unknown } | null
  if (!isThemeChoice(body?.theme)) return new Response(null, { status: 400 })
  const ok = await writeAccountTheme(user.userId, body.theme)
  return new Response(null, { status: ok ? 204 : 502 })
}
