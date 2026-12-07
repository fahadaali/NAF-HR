// مصدر صورة البطاقة بلا اعتماد على Next: يأخذ حاوية R2 معاملاً، فيعمل من مسارات Next
// (lib/photo.ts › cardPhoto) ومن بناء بطاقة المحفظة (lib/wallet/sync.ts) معاً.
// الاستيراد نسبيّ عن قصد كبقية lib/wallet.

/** حدّ صورة حساب المركز حين تُجلب للبطاقة: ما فوقه لا يُعرض. */
const ACCOUNT_PICTURE_MAX = 2 * 1024 * 1024
const ACCOUNT_PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]

/** صورة حساب المركز: رابط https وحده يُحفظ، فلا يُجلب عنوان داخلي ولا مخطط آخر. */
export function accountPictureUrl(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === "https:" ? url.toString() : null
  } catch {
    return null
  }
}

export interface PhotoBytes {
  bytes: ArrayBuffer
  contentType: string
}

/**
 * صورة البطاقة: ما رفعه الموظف أو الموارد البشرية أولاً، وإلا صورة حسابه في المركز
 * (naf-id) كما حُفظت عند آخر دخول. null إن لم تكن صورة.
 */
export async function readCardPhoto(
  files: R2Bucket,
  employee: { photoKey: string | null; accountPicture: string | null },
): Promise<PhotoBytes | null> {
  if (employee.photoKey) {
    const object = await files.get(employee.photoKey)
    if (object) {
      return { bytes: await object.arrayBuffer(), contentType: object.httpMetadata?.contentType ?? "image/jpeg" }
    }
  }
  const url = accountPictureUrl(employee.accountPicture)
  if (!url) return null
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000), cf: { cacheTtl: 300 } })
    const contentType = res.headers.get("content-type")?.split(";")[0].trim() ?? ""
    // صيغ نقطية وحدها: SVG يُخدم من نطاق المنصة فقد يحمل نصاً برمجياً
    if (!res.ok || !ACCOUNT_PICTURE_TYPES.includes(contentType)) return null
    const bytes = await res.arrayBuffer()
    if (bytes.byteLength === 0 || bytes.byteLength > ACCOUNT_PICTURE_MAX) return null
    return { bytes, contentType }
  } catch (e) {
    console.warn("photo.account fetch failed", String(e))
    return null
  }
}
