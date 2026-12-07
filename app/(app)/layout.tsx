import { PlatformShell } from "@/components/shell/platform-shell"
import { navFor } from "@/components/shell/nav"
import { requireUser } from "@/lib/auth/session"
import { getEnv } from "@/lib/db"
import { T } from "@/lib/terms"

export const dynamic = "force-dynamic"

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser()
  const issuer = getEnv().AUTH_ISSUER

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
      groups={navFor(user.role)}
      platformsHref={`${issuer}/`}
    >
      {children}
    </PlatformShell>
  )
}
