import { and, eq } from "drizzle-orm"

import { getDb, getEnv, schema } from "@/lib/db"
import type { WalletEnv } from "@/lib/wallet/config"
import { verifyPassLink } from "@/lib/wallet/link"
import { applePass, cardData, pkpassResponse } from "@/lib/wallet/sync"

/** بطاقة Apple Wallet برابطٍ موقّع قصير العمر — يفتحه Safari خارج التطبيق المثبّت. انظر lib/wallet/link.ts. */
export async function GET(request: Request, { params }: { params: Promise<{ serial: string }> }) {
  const { serial } = await params
  const url = new URL(request.url)
  const db = getDb()
  const pass = await db.query.passes.findFirst({
    where: and(eq(schema.passes.serial, serial), eq(schema.passes.platform, "apple")),
  })
  if (!pass || !(await verifyPassLink(serial, pass.authToken, Number(url.searchParams.get("e")), url.searchParams.get("s") ?? ""))) {
    return new Response(null, { status: 404 })
  }
  const d = await cardData(db, pass.employeeId)
  if (!d?.active) return new Response(null, { status: 404 })
  const built = await applePass(db, getEnv() as CloudflareEnv & WalletEnv, serial)
  if (!built) return new Response(null, { status: 404 })
  return pkpassResponse(built.bytes, d.card.slug)
}
