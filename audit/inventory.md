# جرد المنصة — `naf-hr`

تاريخ الجرد: 2026-12-07 · الغرض: الترحيل من سجلّ `v1.74.1` إلى نظام التصميم 2.0 (`v2.48.1`، آخر إصدار في السجلّ اليوم).
المرحلة ١ من `link-platform`. **لم يُعدَّل أي كود في هذه المرحلة.**

## الإطار

| البند | القيمة |
|---|---|
| الإطار | Next.js `16.5.0` (App Router) · React `19.3.1` |
| الاستضافة | Cloudflare Workers عبر OpenNext · D1 · KV · R2 |
| التنسيق | Tailwind `4.3.3` بلا `tailwind.config` — الرموز كلها من `app/naf-theme.css` |
| الأيقونات | `lucide-react` `1.27.0` مثبّت بدقة — يطابق `registry.json` في السجلّ |
| الدخول | `naf-auth` `v3.4.0` |
| إصدار السجلّ المثبّت | `.naf-version` = `v1.74.1`، و`components.json` يسحب من `v1.74.1` |
| الفرع الافتراضي | `claude/awesome-feynman-jwh1yb` — **لا يوجد `main`**، ولم يصدر للمنصة أي إصدار |

## مطابقة ملفات السجلّ (مع `v1.74.1`)

| الملف في المنصة | الحال |
|---|---|
| `app/naf-theme.css` · `app/naf-app-shell.css` · `app/naf-font.css` · `app/naf-currency.css` | مطابق حرفياً |
| `lib/format.ts` · `lib/utils.ts` | مطابق حرفياً |
| `CLAUDE.md` · `naf-terms.md` · `naf-icons.md` | مطابق لـ `v1.74.1` — **قديم** عن 2.0 |
| `components/ui/{button,input,card,dialog,table,badge,alert,select,textarea,theme-toggle,app-shell}.tsx` · `components/money.tsx` · `components/naf-logo.tsx` | يختلف بمسار الاستيراد وحده (`@/lib/utils` بدل `@/registry/naf/lib/utils`) |

**لا ثيم محلي موازٍ.** لا `tailwind.config`، ولا رموز معرّفة خارج `naf-theme.css`.

## المكوّنات المحلية مجمّعة بوظيفتها

| المكوّن المحلي | وظيفته | مقابله في السجلّ 2.0 |
|---|---|---|
| `components/shell/platform-shell.tsx` | الهيكل: `Sidebar` + `SidebarNav` + شعار في اللوحة | `Rail` + `SectionPanel` + `AppHeader` — **يُعاد تركيبه** |
| `components/shell/nav.ts` · `nav-icons.ts` | الأقسام ومجموعاتها الخمس | مفاتيح `SectionPanel` الأربعة |
| `components/common/page-header.tsx` | عنوان الصفحة وأزرارها | `naf-page-header` |
| `components/common/field.tsx` · `controls.tsx` | تسمية + حقل + رسالة | `field` |
| `components/common/status-badge.tsx` | شارة الحالة بأيقونتها | `badge` (تبقى خريطة الحالات محلية) |
| `components/common/empty-state.tsx` | الشاشة الفارغة | لا مقابل — يبقى |
| `components/common/action-form.tsx` | نموذج إجراء خادمي برسالة نتيجة | `naf-notice` للرسالة جزئياً — يحتاج قراراً |
| `components/common/days.tsx` | عدد أيام كسري | `formatDecimal`/`formatCount` في `naf-format` 2.0 |
| `components/common/forbidden.tsx` | صفحة غير مسموحة | لا مقابل — يبقى |
| `components/card/*` · `components/attendance/*` · `components/payroll/*` | شاشات المجال | لا مقابل — تبقى |

## الوضع الداكن

مدعوم. `ThemeToggle` بثلاث حالات داخل `AccountMenu`، والاختيار في `localStorage` (`naf-theme`) عبر سطر إقلاع في `app/layout.tsx`.
في 2.0 يصير الاختيار في حساب `naf-id` ويُطبَّق بـ `applyAppearance` — راجع `audit/shell-mapping.md`.

## الشعار

`components/naf-logo.tsx` من السجلّ، و`public/brand/*`. يظهر اليوم في **رأس اللوحة الجانبية** — في 2.0 الشعار في الشريط وحده.

## الإيموجي

**صفر** في `app` و`components` و`lib`.

## مخالفات الاتجاه

**صفر**: لا `ml-` `mr-` `pl-` `pr-` `left-` `right-` `text-left` `text-right` `border-l/r` `rounded-l/r` `float-left/right`.
(البريد `lib/expiry-email.ts` يكتب `border-right` عمداً — استثناء البريد.)

## التنسيق اليدوي للأرقام والتواريخ

| الموضع | ما فيه |
|---|---|
| `lib/time.ts:12` و`:32` · `lib/leave.ts:29` · `lib/expiry.ts:36` | `toISOString().slice(0, 10)` مفتاحَ يوم — في 2.0 `formatDateKey` |
| `app/api/payroll/[month]/bank/route.ts:43` | `(net / 100).toFixed(2)` في ملف CSV للبنك — بيانات لملف بنكي لا عرض |

## ملخّص رقمي

| البند | العدد |
|---|---|
| ملفات المصدر (`app` `components` `lib`) | ~150 · 16,805 سطراً |
| قيم hex خارج ملفات الثيم | 40 — كلها في البريد والمستندات المطبوعة وبيانات المحفظة |
| قيم عشوائية بين أقواس في Tailwind | 0 (عدا `data-[state=selected]`، محدِّد لا قيمة) |
| `style={{…}}` | 3 — ألوان فئة البطاقة (بيانات) ×2، و`boxShadow: var(--shadow-elevated)` ×1 |
| مخالفات الاتجاه | 0 |
| إيموجي | 0 |
| أيقونات من غير Lucide | 0 |
| تنسيق يدوي | 5 مواضع |
| مصطلحات في `lib/terms.ts` معلّمة `// P` (مقترحة غير مسجّلة) | **497** |
| مكوّنات محلية لها مقابل في سجلّ 2.0 | 4 (الهيكل، رأس الصفحة، الحقل، الشارة) |
