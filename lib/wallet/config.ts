// إعدادات المحفظة من أسرار Wrangler. لا شيء منها في الكود ولا في wrangler.jsonc:
//   wrangler secret put APPLE_PASS_CERT   …إلخ
// ما لم تكتمل أسرار منصةٍ لا يظهر زرّها، وتبقى بقية البطاقة تعمل.

export interface WalletEnv {
  PUBLIC_ORIGIN?: string
  APPLE_PASS_TYPE_ID?: string
  APPLE_TEAM_ID?: string
  APPLE_PASS_CERT?: string // PEM — شهادة Pass Type ID
  APPLE_PASS_KEY?: string // PEM — مفتاحها الخاص
  APPLE_PASS_KEY_PASSPHRASE?: string
  APPLE_WWDR_CERT?: string // PEM — شهادة Apple WWDR الوسيطة (G4)
  APNS_KEY_ID?: string
  APNS_KEY?: string // PEM (.p8) — مفتاح APNs بصيغة PKCS#8
  APNS_HOST?: string // api.push.apple.com افتراضياً؛ api.sandbox.push.apple.com للتجربة
  APNS_RELAY_URL?: string // وسيط HTTP/2 اختياري إن تعذّر APNs من Workers
  APNS_RELAY_TOKEN?: string
  GOOGLE_WALLET_ISSUER_ID?: string
  GOOGLE_WALLET_SA?: string // JSON حساب الخدمة كاملاً
  FILES?: R2Bucket // تصاميم الفئات (شريط Apple) — lib/card-design.ts
  IMAGES?: ImagesBinding // صورة الموظف المصغّرة في Apple Wallet — lib/wallet/sync.ts
}

export interface AppleConfig {
  passTypeId: string
  teamId: string
  certPem: string
  keyPem: string
  keyPassphrase?: string
  wwdrPem: string
}

export interface ApnsConfig {
  teamId: string
  keyId: string
  keyPem: string
  topic: string
  host: string
  relayUrl?: string
  relayToken?: string
}

export interface GoogleConfig {
  issuerId: string
  clientEmail: string
  privateKeyPem: string
}

/** أسرار PEM قد تُحفظ بأسطرٍ مهرّبة \n — تُعاد أسطراً. */
const pem = (v: string) => v.replace(/\\n/g, "\n").trim()

export function appleConfig(env: WalletEnv): AppleConfig | null {
  const { APPLE_PASS_TYPE_ID, APPLE_TEAM_ID, APPLE_PASS_CERT, APPLE_PASS_KEY, APPLE_WWDR_CERT } = env
  if (!env.PUBLIC_ORIGIN || !APPLE_PASS_TYPE_ID || !APPLE_TEAM_ID || !APPLE_PASS_CERT || !APPLE_PASS_KEY || !APPLE_WWDR_CERT) return null
  return {
    passTypeId: APPLE_PASS_TYPE_ID,
    teamId: APPLE_TEAM_ID,
    certPem: pem(APPLE_PASS_CERT),
    keyPem: pem(APPLE_PASS_KEY),
    keyPassphrase: env.APPLE_PASS_KEY_PASSPHRASE || undefined,
    wwdrPem: pem(APPLE_WWDR_CERT),
  }
}

export function apnsConfig(env: WalletEnv): ApnsConfig | null {
  if (!env.APPLE_TEAM_ID || !env.APPLE_PASS_TYPE_ID) return null
  if (!env.APNS_RELAY_URL && (!env.APNS_KEY_ID || !env.APNS_KEY)) return null
  return {
    teamId: env.APPLE_TEAM_ID,
    keyId: env.APNS_KEY_ID ?? "",
    keyPem: env.APNS_KEY ? pem(env.APNS_KEY) : "",
    topic: env.APPLE_PASS_TYPE_ID,
    host: env.APNS_HOST || "api.push.apple.com",
    relayUrl: env.APNS_RELAY_URL || undefined,
    relayToken: env.APNS_RELAY_TOKEN || undefined,
  }
}

export function googleConfig(env: WalletEnv): GoogleConfig | null {
  if (!env.PUBLIC_ORIGIN || !env.GOOGLE_WALLET_ISSUER_ID || !env.GOOGLE_WALLET_SA) return null
  try {
    const sa = JSON.parse(env.GOOGLE_WALLET_SA) as { client_email?: string; private_key?: string }
    if (!sa.client_email || !sa.private_key) return null
    return { issuerId: env.GOOGLE_WALLET_ISSUER_ID, clientEmail: sa.client_email, privateKeyPem: pem(sa.private_key) }
  } catch {
    return null
  }
}

export function publicOrigin(env: WalletEnv): string | null {
  return env.PUBLIC_ORIGIN ? env.PUBLIC_ORIGIN.replace(/\/+$/, "") : null
}
