// رابطٌ قصير العمر لتنزيل بطاقة Apple Wallet بلا جلسة.
//
// لماذا: التطبيق المثبّت على الشاشة الرئيسية في iOS (وضع standalone) لا يعرض ورقة
// «إضافة إلى Apple Wallet» — يحفظ ‎.pkpass في «الملفات» مهما كانت الترويسات. فيُفتح
// الرابط في Safari نفسه (‎x-safari-https://‎)، وSafari لا يحمل كوكي جلسة التطبيق:
// تخزينه منفصل. فيحمل الرابط إذنه معه — توقيعٌ بمفتاح البطاقة نفسها (رمز المصادقة
// المخزّن معها، سرٌّ لا يغادر الخادم إلا داخل البطاقة) ينتهي بعد خمس دقائق.
// الاستيراد نسبيّ: لا يعتمد على Next.

const TTL_SECONDS = 5 * 60

const enc = new TextEncoder()

function b64url(bytes: ArrayBuffer): string {
  let s = ""
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

async function sign(authToken: string, serial: string, exp: number): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(authToken), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(`wallet-link:${serial}:${exp}`)))
}

/** مسار الرابط الموقّع، نسبياً إلى أصل المنصة. */
export async function signedPassPath(serial: string, authToken: string, now = Math.floor(Date.now() / 1000)): Promise<string> {
  const exp = now + TTL_SECONDS
  return `/api/public/wallet-pass/${encodeURIComponent(serial)}?e=${exp}&s=${await sign(authToken, serial, exp)}`
}

/** هل التوقيع صحيح ولم ينتهِ؟ مقارنةٌ ثابتة الزمن. */
export async function verifyPassLink(
  serial: string,
  authToken: string,
  exp: number,
  sig: string,
  now = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!Number.isInteger(exp) || exp < now || exp > now + TTL_SECONDS) return false
  const expected = await sign(authToken, serial, exp)
  if (expected.length !== sig.length) return false
  let diff = 0
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i)
  return diff === 0
}
