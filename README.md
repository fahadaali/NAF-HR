# منصة الموارد البشرية وبطاقات العمل — ناف

منصة داخلية لشركة ناف القانونية: ملف الموظف، والإجازات، والحضور والانصراف،
والطلبات والخطابات، والرواتب، وبطاقات العمل الرقمية في Apple Wallet وGoogle Wallet.

- **الدخول** عبر مركز الهوية `naf-id` بحزمة `naf-auth` (`v3.5.0`). المنصة
  هي مصدر بيانات الموظفين؛ والداخل يُطابَق بسجلّ موظف بالبريد.
- **التصميم** من سجلّ `fahadaali/naf-ui` على الإصدار في `.naf-version`.
  اقرأ `CLAUDE.md` قبل أي تعديل في الواجهة.
- **الاستضافة** كلها على Cloudflare: Workers (عبر OpenNext) وD1 وKV وR2 وWorkers AI وImages (تحويل صور الموظفين إلى JPEG عند الرفع).

## التشغيل المحلي

```bash
npm install
cp .dev.vars.example .dev.vars        # واضبط DEV_USER_EMAIL
npx wrangler d1 migrations apply naf-hr --local
npx wrangler d1 execute naf-hr --local --file scripts/seed-dev.sql
npm run dev
```

`next dev` لا يمرّ ببوّابة `worker.ts`، فيُعامَل `DEV_USER_EMAIL` كأنه داخلٌ
من المركز، ودوره من جدول `members`. هذا في التطوير وحده.

## النشر

1. أنشئ الموارد: `wrangler d1 create naf-hr` و`wrangler kv namespace create AUTH_KV`
   و`wrangler r2 bucket create naf-hr-files`، وضع المعرّفات في `wrangler.jsonc`.
2. سجّل المنصة في لوحة `naf-id` (المنصات): المعرّف `naf-hr`، والرابط
   `https://<النطاق>/auth/callback`، واحفظ السرّ المعروض مرة واحدة.
3. `wrangler secret put AUTH_CLIENT_SECRET`
4. `npx wrangler d1 migrations apply naf-hr --remote`
5. `npm run deploy`

## سحب عناصر السجلّ

```bash
node scripts/naf-sync.mjs <item> [item...]
```

بديلٌ عن `shadcn add`: الاعتماديات غير المسبوقة بـ `@naf/` في السجلّ تُحلّ
إلى سجلّ shadcn الافتراضي فيفشل التثبيت.
