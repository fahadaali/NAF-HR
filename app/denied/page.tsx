import { CircleAlert, CircleSlash, LogIn, ShieldX, type LucideIcon } from "lucide-react"

import { Page } from "@/components/ui/app-shell"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { NafLogo } from "@/components/naf-logo"
import { T } from "@/lib/terms"

// صفحة منع الدخول — أربعة رموز لا خامس لها (naf-terms.md «منع الدخول إلى منصة»).
// الحالتان التقنيتان وحدهما تحملان «تسجيل الدخول»: إعادة المحاولة لا تغيّر شيئاً في العضوية.
const REASONS: Record<string, { text: string; Icon: LucideIcon; tone: string; signIn?: boolean }> = {
  inactive: { text: T.denied.inactive, Icon: CircleSlash, tone: "text-muted-foreground" },
  not_member: { text: T.denied.not_member, Icon: ShieldX, tone: "text-destructive" },
  bad_state: { text: T.denied.bad_state, Icon: CircleAlert, tone: "text-destructive", signIn: true },
  auth_failed: { text: T.denied.auth_failed, Icon: CircleAlert, tone: "text-destructive", signIn: true },
}

export default async function DeniedPage({
  searchParams,
}: {
  searchParams: Promise<{ r?: string }>
}) {
  const { r } = await searchParams
  const reason = REASONS[r ?? ""] ?? REASONS.not_member
  const { Icon } = reason

  return (
    <main className="min-h-dvh grid place-items-center p-4">
      <Page width="narrow">
        <Card>
          <CardHeader className="items-center text-center gap-4">
            <NafLogo variant="full" />
            <CardTitle>{T.denied.title}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="flex items-center justify-center gap-2 text-center">
              <Icon size={20} className={reason.tone} aria-hidden="true" />
              <span>{reason.text}</span>
            </p>
          </CardContent>
          {reason.signIn && (
            <CardFooter className="justify-center">
              {/* رابطٌ عادي لا Link: تنقّلٌ كامل يمرّ بالبوّابة فيبدأ الدخول من جديد، وLink يجلب بـfetch فيأخذ 401. */}
              <Button asChild>
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- انظر التعليق أعلاه */}
                <a href="/">
                  <LogIn aria-hidden="true" className="rtl:-scale-x-100" />
                  {T.signIn}
                </a>
              </Button>
            </CardFooter>
          )}
        </Card>
      </Page>
    </main>
  )
}
