import { getCurrentUser } from "@/lib/auth/session"
import { getDb } from "@/lib/db"
import { signedPassPath } from "@/lib/wallet/link"
import { cardData, ensurePass } from "@/lib/wallet/sync"

/** رابطٌ موقّع لبطاقة الموظف نفسه، يفتحه التطبيق المثبّت في Safari. انظر lib/wallet/link.ts. */
export async function POST() {
  const user = await getCurrentUser()
  if (!user) return new Response(null, { status: 401 })
  const db = getDb()
  const d = await cardData(db, user.employee.id)
  if (!d?.active) return new Response(null, { status: 404 })
  const pass = await ensurePass(db, user.employee.id, "apple")
  return Response.json({ path: await signedPassPath(pass.serial, pass.authToken) }, { headers: { "cache-control": "no-store" } })
}
