#!/usr/bin/env bash
# أمر النشر في Cloudflare Workers Builds (Settings › Builds › Deploy command):
#   npm run cf:deploy
# يسبقه أمر البناء: npx opennextjs-cloudflare build (وإن غاب بُني هنا)
# wrangler deploy يسلّم النشر إلى opennextjs-cloudflare deploy تلقائياً في مشاريع OpenNext.
#
# تحديثات القاعدة تُطبَّق قبل الكود متى وُجدت القاعدة، فلا يعمل كودٌ جديد على
# جداول قديمة. في أول نشر لا قاعدة بعد: النشر يُنشئها ثم تُطبَّق التحديثات.
set -euo pipefail

# إن لم يُبنَ التطبيق بـ OpenNext (أمر البناء فارغ أو next build وحده) يُبنى هنا،
# وإلا فشل النشر بـ «Could not find compiled Open Next config».
if [ ! -f .open-next/worker.js ] || [ ! -d .open-next/.build ]; then
  npx opennextjs-cloudflare build
fi

if npx wrangler d1 info naf-hr >/dev/null 2>&1; then
  npx wrangler d1 migrations apply naf-hr --remote
  npx wrangler deploy
else
  npx wrangler deploy
  npx wrangler d1 migrations apply naf-hr --remote
fi
