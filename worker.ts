// بوّابة المنصة على Cloudflare Workers.
//
// كل طلب يمرّ من هنا قبل Next.js: naf-auth يتحقّق من الجلسة ويجدّدها،
// ويستقبل رمز العبور من naf-id، ويُنهي الجلسات بإشعار الخروج الخلفي.
// ثم تُحقن هوية الداخل في ترويسة داخلية تقرؤها الصفحات عبر lib/auth/session.ts.
//
// الترويسة الداخلية تُمحى من كل طلب وارد أولاً، فلا يستطيع متصفّحٌ أن
// يرسلها بنفسه: كل حركة المرور تمرّ بهذه البوّابة.
import {
  authenticate,
  createConfig,
  handleBackchannelLogout,
  handleCallback,
  handleLogout,
} from "naf-auth"

import { drizzle } from "drizzle-orm/d1"

import * as schema from "./lib/db/schema"
import { closeDay } from "./lib/attendance-close"
import { sendExpiryAlerts, type AlertEnv } from "./lib/expiry-alerts"
import { todayRiyadh } from "./lib/time"
import { syncEmployees } from "./lib/wallet/sync"
import type { WalletEnv } from "./lib/wallet/config"
import type { WalletJob } from "./lib/wallet/queue"

// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- الملف يُولَّد عند البناء فقد يغيب
// @ts-ignore: يُولَّد عند `opennextjs-cloudflare build`
import { default as nextHandler } from "./.open-next/worker.js"

// تقرؤها lib/auth/session.ts بالاسم نفسه. لا تُصدَّر: الوحدة الرئيسية في Workers لا تصدّر إلا المعالِجات
const USER_HEADER = "x-naf-user"

/** يطابق triggers.crons في wrangler.jsonc. */
const EXPIRY_CRON = "7 5 * * *"

const PUBLIC_PATHS = [
  "/auth/callback",
  "/auth/logout",
  "/auth/backchannel-logout",
  "/denied",
  "/health",
  "/favicon.ico",
  "/icon.svg",
  "/manifest.webmanifest",
]

const PUBLIC_PREFIXES = [
  "/_next/",
  "/brand/",
  "/c/", // صفحة البطاقة العامة وملف vCard
  "/verify/", // التحقق من صحة خطاب
  "/api/wallet/apple/v1/", // خدمة PassKit — تُصادَق برمز البطاقة لا بالجلسة
  "/api/public/",
]

function authConfig(env: CloudflareEnv) {
  return createConfig(env, {
    publicPaths: PUBLIC_PATHS,
    publicPrefixes: PUBLIC_PREFIXES,
    apiPrefixes: ["/api/"],
    onError: (code: string) => console.warn("naf-auth", code),
  })
}

const gateway = {
  async fetch(request: Request, env: CloudflareEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    const config = authConfig(env)

    if (url.pathname === "/auth/callback") return handleCallback(request, env, config)
    if (url.pathname === "/auth/logout") return handleLogout(request, env, config)
    if (url.pathname === "/auth/backchannel-logout" && request.method === "POST") {
      return handleBackchannelLogout(request, env, config)
    }
    if (url.pathname === "/health") return new Response("ok")

    const headers = new Headers(request.headers)
    headers.delete(USER_HEADER)

    const result = await authenticate(request, env, config)
    if (result.response) return result.response

    if (result.user) {
      const identity = {
        id: result.user.id,
        role: result.user.role,
        email: result.claims?.email ?? null,
        name: result.claims?.name ?? null,
        // صورة العضو وسجلّ مظهره من الرمز الموقّع — docs/naf-rail.md وnaf-appearance.md في السجلّ.
        picture: typeof result.claims?.picture === "string" ? result.claims.picture : null,
        appearance: result.claims?.appearance ?? null,
      }
      headers.set(USER_HEADER, encodeURIComponent(JSON.stringify(identity)))
    }

    return nextHandler.fetch(new Request(request, { headers }), env, ctx)
  },

  // cron ‏21:05 UTC = ‏00:05 بالرياض: الإقفال اليومي للحضور، فيُقفل اليوم الذي انتهى للتوّ.
  // cron ‏05:07 UTC = ‏08:07 بالرياض: تنبيه الموارد البشرية بالوثائق التي بلغت مراحل انتهائها.
  async scheduled(controller: ScheduledController, env: CloudflareEnv, ctx: ExecutionContext): Promise<void> {
    const now = new Date(controller.scheduledTime)
    const db = drizzle(env.DB, { schema })
    if (controller.cron === EXPIRY_CRON) {
      const today = todayRiyadh(now)
      ctx.waitUntil(
        sendExpiryAlerts(db, env as CloudflareEnv & AlertEnv, today)
          .then((r) => console.log("expiry.alerts", today, JSON.stringify(r)))
          .catch((e) => console.warn("expiry.alerts failed", String(e))),
      )
      return
    }
    const yesterday = todayRiyadh(new Date(now.getTime() - 24 * 60 * 60 * 1000))
    ctx.waitUntil(closeDay(db, yesterday).then((counts) => console.log("attendance.close", yesterday, counts)))
  },

  // تحديثات المحفظة: كل رسالة دفعةٌ حتى 50 موظفاً. ما فشل يُعاد بإعادة المحاولة في الطابور.
  async queue(batch: MessageBatch<WalletJob>, env: CloudflareEnv): Promise<void> {
    const db = drizzle(env.DB, { schema })
    for (const msg of batch.messages) {
      try {
        const report = await syncEmployees(db, env as CloudflareEnv & WalletEnv, msg.body.employeeIds, msg.body.message)
        console.log("wallet.sync", msg.body.employeeIds.length, JSON.stringify(report))
        msg.ack()
      } catch (e) {
        console.warn("wallet.sync failed", String(e))
        msg.retry()
      }
    }
  },
}

export default gateway
