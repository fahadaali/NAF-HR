#!/usr/bin/env bash
# أمر النشر في Cloudflare Workers Builds (Settings › Builds › Deploy command):
#   npm run cf:deploy
# يسبقه أمر البناء: npx opennextjs-cloudflare build
#
# تحديثات القاعدة تُطبَّق قبل الكود متى وُجدت القاعدة، فلا يعمل كودٌ جديد على
# جداول قديمة. في أول نشر لا قاعدة بعد: النشر يُنشئها ثم تُطبَّق التحديثات.
set -euo pipefail

if npx wrangler d1 info naf-hr >/dev/null 2>&1; then
  npx wrangler d1 migrations apply naf-hr --remote
  npx wrangler deploy
else
  npx wrangler deploy
  npx wrangler d1 migrations apply naf-hr --remote
fi
