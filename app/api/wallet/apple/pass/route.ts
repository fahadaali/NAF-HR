import { getCurrentUser } from "@/lib/auth/session"
import { getDb, getEnv } from "@/lib/db"
import type { WalletEnv } from "@/lib/wallet/config"
import { applePass, cardData, ensurePass, pkpassResponse } from "@/lib/wallet/sync"

/** تنزيل بطاقة Apple Wallet للموظف نفسه. */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return new Response(null, { status: 401 })
  const db = getDb()
  const env = getEnv() as CloudflareEnv & WalletEnv
  const d = await cardData(db, user.employee.id)
  if (!d?.active) return new Response(null, { status: 404 })
  const pass = await ensurePass(db, user.employee.id, "apple")
  const built = await applePass(db, env, pass.serial)
  if (!built) return new Response(null, { status: 404 })
  return pkpassResponse(built.bytes, d.card.slug)
}
