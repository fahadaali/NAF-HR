import { eq } from "drizzle-orm"

import { DESIGN_SPECS, scaleKey, type DesignSurface } from "@/lib/card-design"
import { getDb, getEnv, schema } from "@/lib/db"

const COLUMN = { print: "printDesignKey", apple: "appleStripKey", google: "googleHeroKey" } as const

/**
 * تصميم سطحٍ لفئة. عامٌّ لأن Google تجلب صورتها من رابط عام، ووثيقة الطباعة تُفتح في نافذتها.
 * الرابط يحمل إصدار التصميم (?v=)، فيتغيّر مع كل رفع ويُخبَّأ طويلاً. لـ Apple يُخدم @3x للمصغّرات.
 */
export async function GET(_: Request, { params }: { params: Promise<{ category: string; surface: string }> }) {
  const { category, surface } = await params
  if (!(surface in COLUMN)) return new Response(null, { status: 404 })
  const s = surface as DesignSurface
  const row = await getDb().query.cardCategories.findFirst({ where: eq(schema.cardCategories.id, category) })
  const key = row?.[COLUMN[s]]
  if (!key) return new Response(null, { status: 404 })
  const scales = DESIGN_SPECS[s].scales
  const object = await getEnv().FILES.get(scales ? scaleKey(key, Math.max(...scales)) : key)
  if (!object) return new Response(null, { status: 404 })
  return new Response(object.body, {
    headers: {
      "content-type": "image/png",
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  })
}
