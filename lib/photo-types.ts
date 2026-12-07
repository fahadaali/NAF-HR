// صيغ صورة الموظف وحدّها — مشتركة بين الخادم (lib/photo.ts) وحقول الرفع في الواجهة.
// HEIC/HEIF من كاميرا الآيفون، وAVIF وWebP من الهواتف الحديثة. تُحوَّل كلها إلى JPEG
// قبل الحفظ، فتظهر في كل متصفح وتقبلها الهواتف في جهة الاتصال — HEIC لا يعرضه Chrome ولا أندرويد.
export const PHOTO_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/heic",
  "image/heif",
]
/** للحقل accept: الأنواع وامتداداتها، فبعض المتصفحات لا يعرف نوع HEIC فيرسله بلا نوع. */
export const PHOTO_ACCEPT = [...PHOTO_TYPES, ".heic", ".heif"].join(",")
export const PHOTO_MAX = 8 * 1024 * 1024
