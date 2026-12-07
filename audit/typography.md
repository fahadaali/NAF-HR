# جرد الخطوط — `naf-hr`

## العائلات

| العائلة | من أين | المواضع |
|---|---|---|
| IBM Plex Sans Arabic (400/500/600/700) | `app/naf-font.css` من السجلّ، مستضافة في `public/fonts` | الواجهة كلها |
| `"IBM Plex Sans Arabic", sans-serif` | سلسلة مكتوبة | `payslip.ts` `letters.ts` `print-card.ts` — **يخالف 2.0**: سلسلة المستندات صارت `'IBM Plex Sans Arabic', Tahoma, Arial, sans-serif` |
| `'IBM Plex Sans Arabic',Tahoma,Arial,sans-serif` | سلسلة مكتوبة | `expiry-email.ts` — مطابق لـ 2.0 |
| خط رمز الريال | `app/naf-currency.css` من السجلّ | `Money` |

`print-card.ts` يحمّل الخط بـ `@font-face` من أصل المنصة — مستند مطبوع، فهو مقبول.

## المقاسات (أصناف Tailwind)

| المقاس | العدد |
|---|---|
| `text-sm` | 106 |
| `text-lg` | 11 |
| `text-2xl` | 5 |
| `text-xs` | 4 ⚑ |
| `text-base` | 4 ⚑ |
| `text-3xl` | 4 ⚑ |
| `text-xl` | 3 ⚑ |
| `text-4xl` | 1 ⚑ |

⚑ = أقل من خمس مرات (تكرّر بين ٣ و٤ — ليس أقل من ثلاث، عدا `text-4xl`). كلها من السلّم؛ لا `text-[…]`.

المستندات المطبوعة بمقاسات px وpt مكتوبة (`15px` `13px` `20px` `16px` `12px` و`5.5pt`–`13pt`) — داخل استثناء المستندات.

## الأوزان

| الوزن | العدد |
|---|---|
| `font-medium` | 43 |
| `font-semibold` | 14 |
| `font-bold` | 14 |
| `font-normal` | 1 |

كلها ضمن 400/500/600/700.

## ارتفاع السطر

لا `leading-*` في الواجهة. المستندات: `line-height` 1.4 و1.5 و1.9 و2 (مكتوبة، داخل الاستثناء).
لا يوجد نصّ طويل يستحق `leading-prose` و`max-w-page-reading` في 2.0 إلا **نصّ الخطاب** في معاينة `letters` (مطبوع، خارج الواجهة).
