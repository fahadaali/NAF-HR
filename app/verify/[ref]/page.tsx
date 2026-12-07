import { eq } from "drizzle-orm"
import { CircleAlert, FileCheck } from "lucide-react"

import { Card, CardContent } from "@/components/ui/card"
import { NafLogo } from "@/components/naf-logo"
import { getDb, schema } from "@/lib/db"
import { formatDate } from "@/lib/format"
import { riyadhClock } from "@/lib/time"
import { T } from "@/lib/terms"

export const dynamic = "force-dynamic"

const V = T.verify

/**
 * صفحة عامة يفتحها رمز QR في الخطاب. تقول هل الخطاب صادرٌ منا، ولمن،
 * ومتى — ولا تعرض نصّه: الراتب وبيانات الهوية لا تظهر لمن يمسح الرمز.
 */
export default async function VerifyPage({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params
  const letter = await getDb().query.letters.findFirst({ where: eq(schema.letters.ref, decodeURIComponent(ref)) })

  return (
    <main className="min-h-dvh bg-background flex flex-col items-center justify-center gap-6 p-4">
      <NafLogo className="h-12" />
      <Card className="w-full max-w-page-narrow">
        <CardContent className="pt-6 flex flex-col gap-4">
          <h1 className="text-xl font-bold">{V.title}</h1>
          {letter ? (
            <>
              <p className="flex items-center gap-2 font-medium text-success-strong">
                <FileCheck aria-hidden="true" size={20} />
                {V.valid}
              </p>
              <dl className="grid gap-3">
                <Item label={T.letters.ref}>
                  <bdi>{letter.ref}</bdi>
                </Item>
                <Item label={V.type}>{letter.typeName}</Item>
                <Item label={V.holder}>{letter.employeeName}</Item>
                <Item label={T.letters.issuedAt}>
                  <bdi>{formatDate(riyadhClock(letter.issuedAt))}</bdi>
                </Item>
              </dl>
            </>
          ) : (
            <p className="flex items-center gap-2 text-destructive-strong">
              <CircleAlert aria-hidden="true" size={20} />
              {V.invalid}
            </p>
          )}
        </CardContent>
      </Card>
    </main>
  )
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  )
}
