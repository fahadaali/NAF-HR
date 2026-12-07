import { cookies } from "next/headers"

import { PlatformShell } from "@/components/shell/platform-shell"
import { navFor } from "@/components/shell/nav"
import { requireUser } from "@/lib/auth/session"
import { getEnv } from "@/lib/db"
import { readRailPlatforms } from "@/lib/hub"
import { T } from "@/lib/terms"

export const dynamic = "force-dynamic"

// = PANEL_COLLAPSED_COOKIE في components/ui/app-shell.tsx. لا يُستورد من هناك:
// الملف "use client"، فيصل الثابت إلى مكوّن الخادم مرجعَ عميلٍ لا نصّاً، ولا
// تُطوى اللوحة من أول رسم. يُنقل الثابت في السجلّ إلى ملفٍّ بلا "use client".
const PANEL_COLLAPSED_COOKIE = "naf-panel-collapsed"

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser()
  const env = getEnv()
  const [platforms, jar] = await Promise.all([readRailPlatforms(user.userId), cookies()])

  return (
    <PlatformShell
      user={{
        name: user.employee.nameAr || user.name,
        email: user.email,
        roleLabel: T.roles[user.role],
        avatarUrl: user.picture,
        appearance: user.appearance,
        profileHref: `/employees/${user.employee.id}`,
      }}
      nav={navFor(user.role)}
      platformId={env.PLATFORM_ID}
      platformsHref={`${env.AUTH_ISSUER}/`}
      platforms={platforms ?? []}
      defaultCollapsed={jar.get(PANEL_COLLAPSED_COOKIE)?.value === "1"}
    >
      {children}
    </PlatformShell>
  )
}
