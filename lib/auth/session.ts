import "server-only"
import { cache } from "react"
import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"
import { eq } from "drizzle-orm"

import { getDb, getEnv, schema } from "@/lib/db"
import { parseAppearance, type AppearancePrefs } from "@/lib/appearance"
import { accountPictureUrl } from "@/lib/photo"
import { can, isRole, type Permission, type Role } from "./roles"

// تُحقن في worker.ts بعد تحقّق naf-auth. لا تُقرأ إلا من هنا.
const USER_HEADER = "x-naf-user"

export interface CurrentUser {
  /** sub من naf-id */
  userId: string
  role: Role
  email: string
  name: string | null
  /** صورة العضو من المركز (مطالبة picture) — فارغة تظهر أول حرف من الاسم. */
  picture: string | null
  /** سجلّ المظهر من رمز الدخول، بعد parseAppearance. لقطةٌ وقت إصدار الرمز. */
  appearance: AppearancePrefs
  /** سجلّ الموظف المرتبط بالبريد — المنصة هي مصدر بيانات الموظفين */
  employee: typeof schema.employees.$inferSelect
}

interface Identity {
  id: string
  role: string
  email: string | null
  name: string | null
  picture?: string | null
  appearance?: unknown
}

async function readIdentity(): Promise<Identity | null> {
  const raw = (await headers()).get(USER_HEADER)
  if (raw) {
    try {
      return JSON.parse(decodeURIComponent(raw)) as Identity
    } catch {
      return null
    }
  }

  // `next dev` لا يمرّ بالبوّابة. في التطوير وحده يُعامَل بريدٌ محدّد كأنه داخل.
  if (process.env.NODE_ENV === "development") {
    const env = getEnv() as CloudflareEnv & { DEV_USER_EMAIL?: string; DEV_USER_ROLE?: string }
    // كوكي naf-dev-user يبدّل المستخدم لتجربة الأدوار دون إعادة تشغيل الخادم — في التطوير وحده.
    const devEmail = (await cookies()).get("naf-dev-user")?.value || env.DEV_USER_EMAIL
    if (devEmail) {
      // الدور من جدول الأعضاء كما في الإنتاج، وإلا DEV_USER_ROLE.
      const member = await getDb().query.members.findFirst({
        where: eq(schema.members.email, devEmail.toLowerCase()),
      })
      return {
        id: member?.userId ?? `dev:${devEmail}`,
        role: member?.role ?? env.DEV_USER_ROLE ?? "employee",
        email: devEmail,
        name: null,
      }
    }
  }
  return null
}

/** المستخدم الحالي أو null. مخبّأ لكل طلب. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const identity = await readIdentity()
  if (!identity?.email) return null

  const db = getDb()
  const email = identity.email.toLowerCase()
  const employee = await db.query.employees.findFirst({
    where: eq(schema.employees.email, email),
  })
  if (!employee || employee.status !== "active") return null

  // صورة الحساب في المركز هي صورة البطاقة الافتراضية: تُحفظ مع الموظف لأن البطاقة العامة
  // تُفتح بلا جلسة. تُكتب حين تتغيّر وحدها، لا في كل طلب.
  const picture = accountPictureUrl(identity.picture)
  if (picture && picture !== employee.accountPicture) {
    await db.update(schema.employees).set({ accountPicture: picture }).where(eq(schema.employees.id, employee.id))
    employee.accountPicture = picture
  }

  return {
    userId: identity.id,
    role: isRole(identity.role) ? identity.role : "employee",
    email,
    name: identity.name,
    picture: identity.picture ?? null,
    appearance: parseAppearance(identity.appearance),
    employee,
  }
})

/** للصفحات: يعيد المستخدم أو يحوّل إلى صفحة الرفض. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser()
  if (!user) redirect("/denied?r=not_member")
  return user
}

/**
 * للصفحات: يعيد المستخدم وهل يملك الصلاحية. الصفحة تعرض <Forbidden /> عند
 * عدمها — لا تحويل إلى /denied، فتلك لأربعة رموز منع الدخول وحدها.
 */
export async function userWith(permission: Permission): Promise<{ user: CurrentUser; allowed: boolean }> {
  const user = await requireUser()
  return { user, allowed: can(user.role, permission) }
}

export class ForbiddenError extends Error {
  constructor() {
    super("forbidden")
  }
}

/** لإجراءات الخادم ومسارات API: يرمي بدل التحويل. */
export async function assertPermission(permission: Permission): Promise<CurrentUser> {
  const user = await getCurrentUser()
  if (!user || !can(user.role, permission)) throw new ForbiddenError()
  return user
}
