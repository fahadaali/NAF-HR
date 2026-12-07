import "server-only"

import { getEnv } from "@/lib/db"
import { nowEpoch } from "@/lib/ids"
import { PHOTO_MAX, PHOTO_TYPES } from "@/lib/photo-types"

/** أكبر ضلع للصورة المحفوظة. 800 تكفي البطاقة العامة (112) بكثافة عالية، وتُبقي الملف صغيراً لجهة الاتصال. */
const STORED_EDGE = 800

/** النوع من الملف، أو من امتداده حين يصل بلا نوع (HEIC في بعض المتصفحات). */
function photoType(file: File): string {
  if (file.type) return file.type
  const ext = file.name.toLowerCase().split(".").pop()
  return ext === "heic" ? "image/heic" : ext === "heif" ? "image/heif" : ""
}

/** ملف صورة صالح للرفع: نوعه مقبول وحجمه في الحد. الفارغ ليس صورة. */
export function isAcceptedPhoto(file: File): boolean {
  return file.size > 0 && file.size <= PHOTO_MAX && PHOTO_TYPES.includes(photoType(file))
}

/** يحوّل الصورة إلى JPEG بضلعٍ أقصى STORED_EDGE. يعيد null إن لم تُقرأ صورةً. */
async function normalizePhoto(file: File): Promise<ArrayBuffer | null> {
  const images = getEnv().IMAGES
  if (!images) {
    console.warn("photo.normalize: IMAGES binding missing")
    return null
  }
  try {
    const result = await images
      .input(file.stream())
      .transform({ width: STORED_EDGE, height: STORED_EDGE, fit: "scale-down" })
      .output({ format: "image/jpeg", quality: 85 })
    return await result.response().arrayBuffer()
  } catch (e) {
    console.warn("photo.normalize failed", String(e))
    return null
  }
}

/**
 * صورة موظف في R2، محوّلةً إلى JPEG. ما لا يطابق النوع والحجم، أو لا يُقرأ صورةً، يُتجاهل ويعود null.
 * من يحتاج التمييز بين «لا صورة» و«صورة مرفوضة» يتحقّق بـ isAcceptedPhoto قبلها.
 */
export async function storePhoto(employeeId: string, formData: FormData): Promise<string | null> {
  const file = formData.get("photo")
  if (!(file instanceof File) || !isAcceptedPhoto(file)) return null
  const bytes = await normalizePhoto(file)
  if (!bytes) return null
  const key = `photos/${employeeId}/${nowEpoch()}`
  await getEnv().FILES.put(key, bytes, { httpMetadata: { contentType: "image/jpeg" } })
  return key
}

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
export async function cardPhoto(employee: { photoKey: string | null; accountPicture: string | null }): Promise<PhotoBytes | null> {
  if (employee.photoKey) {
    const object = await getEnv().FILES.get(employee.photoKey)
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
