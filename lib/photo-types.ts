// صيغ صورة الموظف وحدّها — مشتركة بين الخادم (lib/photo.ts) وحقول الرفع في الواجهة.
// HEIC/HEIF من كاميرا الآيفون، وWebP من الهواتف الحديثة. تُحوَّل قبل الحفظ إلى JPEG أو PNG
// (lib/photo.ts)، فتظهر في كل متصفح — HEIC لا يعرضه Chrome ولا أندرويد.
// AVIF ليس هنا: ربط Cloudflare Images لا يقرؤه إلا في خطة Enterprise.
export const PHOTO_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
]
/** للحقل accept: الأنواع وامتداداتها، فبعض المتصفحات لا يعرف نوع HEIC فيرسله بلا نوع. */
export const PHOTO_ACCEPT = [...PHOTO_TYPES, ".heic", ".heif"].join(",")
export const PHOTO_MAX = 8 * 1024 * 1024
