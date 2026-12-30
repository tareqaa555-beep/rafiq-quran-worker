# رفيق القرآن — Cloudflare Worker + D1

نسخة جافاسكربت كاملة من بوت تلغرام «رفيق القرآن» (`@Rafiqqwran_bot`) الذي كان يعمل على Reverhost (FastAPI + Postgres)، لنقله إلى Cloudflare Workers مع قاعدة D1.

كل السلوك والقوائم والرسائل العربية منقولة حرفياً من `bot.py` / `tg.py` / `ai.py` / `qdata.py` / `db.py`.

## الملفات

| الملف | الوصف |
|---|---|
| `worker.js` | كل البوت: webhook تلغرام، `/health`، `/cron`، معالج `scheduled` كل دقيقة، بيانات السور، طبقة D1، طبقة Telegram (fetch)، وGemini (fetch). |
| `schema.sql` | جداول D1: `users`, `events`, `halaqas`, `halaqa_members`, `tafsir`, `meta`, `quran`. |
| `quran.sql.gz` | 6236 آية بصيغة `INSERT` لجدول `quran(n, surah, ayah, text, page, juz)` (مضغوطة gzip). |
| `wrangler.toml` | إعداد العامل: ربط D1 باسم `DB` + cron كل دقيقة. **بدّل `database_id` بعد إنشاء القاعدة.** |
| `tests/` | اختبارات محلية بـ `node:sqlite` (تطابق منطق `tests/test_logic.py`) + اختبار كامل للـ Worker + مطابقة مع `difflib` في بايثون. |
| `.github/workflows/ci.yml` | تشغيل الاختبارات + `wrangler deploy --dry-run`، ونشر النتيجة في `report.txt`. |

## المسارات

- `POST /telegram/webhook` — يستقبل تحديثات تلغرام (يتحقق من هيدر `X-Telegram-Bot-Api-Secret-Token` = `WEBHOOK_SECRET`) ويعالجها في `ctx.waitUntil`.
- `GET /health` — يرجع `{"ok":true,"ayahs":6236,"bot":"Rafiqqwran_bot"}`.
- `GET /cron?key=CRON_KEY` — يشغّل `cron_minute` (تذكيرات الورد والختمة) + التقرير الأسبوعي للحلقات (بشرط الخميس 20:00 بتوقيت عدن ومرة واحدة يومياً).
- `GET /cron?key=CRON_KEY&what=weekly` — يصدر تقارير الحلقات فوراً (force).
- `GET /cron?key=CRON_KEY&what=setup` — `getMe` + `setMyCommands` + `setWebhook` تلقائياً على نطاق العامل الحالي.
- `GET /` — صفحة HTML بسيطة.
- `scheduled` (cron `* * * * *`) — نفس عمل `/cron`: تذكيرات كل دقيقة، وتقرير الحلقات كل خميس 20:00 (توقيت عدن UTC+3).

## متغيرات البيئة (فيها أسرار — لا ترفعها للمستودع)

| الاسم | مثال/القيمة | سر؟ |
|---|---|---|
| `BOT_TOKEN` | توكن البوت من BotFather | ✔ |
| `WEBHOOK_SECRET` | سر هيدر الويبهوك (نفسه في `setWebhook`) | ✔ |
| `CRON_KEY` | مفتاح حماية `/cron?key=` | ✔ |
| `GEMINI_API_KEY` | مفتاح Google AI Studio | ✔ |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` | لا (لكن يمكن جعله سراً) |
| `BOT_USERNAME` | `Rafiqqwran_bot` | لا |
| `ADMIN_TG` | `980014796` | لا |
| `TG_DRY` | `1` يمنع أي اتصال حقيقي بتلغرام (للاختبار) | لا |

القيم الفعلية محفوظة على الجسر في `/home/tareq/agents/ship/rafiq-deploy/rafiq.env` — **لا توضع في الكود ولا في هذا المستودع**.

## خطوات النشر

المتطلبات: Node.js 20+ و[Wrangler](https://developers.cloudflare.com/workers/wrangler/) (عبر `npx wrangler@4`).

### 0) توكن Cloudflare API

أنشئ API Token من Cloudflare Dashboard بصلاحيات: **Workers Scripts: Edit** و **D1: Edit** (و **Account: Read**)، ثم:

```bash
export CLOUDFLARE_API_TOKEN="..."
export CLOUDFLARE_ACCOUNT_ID="..."
```

كل أوامر wrangler أدناه تستعمل هذا التوكن تلقائياً (لا حاجة لتسجيل دخول المتصفح).

### 1) إنشاء قاعدة D1

```bash
npx wrangler d1 create rafiq-db
```

أو عبر REST:

```bash
curl -sS -X POST "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/d1/database" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"rafiq-db"}'
```

انسخ `uuid`/`database_id` من الناتج وضعه في `wrangler.toml` مكان `00000000-0000-0000-0000-000000000000`.

### 2) الجداول + الآيات

```bash
npx wrangler d1 execute rafiq-db --remote --file=schema.sql
gunzip -c quran.sql.gz > quran.sql
npx wrangler d1 execute rafiq-db --remote --file=quran.sql
```

أو استخدم **D1 Import API** للملف المضغوط مباشرة (أسرع للبيانات الكبيرة):

```bash
curl -sS -X POST "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/d1/database/$D1_DATABASE_ID/import" \
  -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  -F "file=@quran.sql.gz"
```

(نفّذ `schema.sql` أولاً بنفس الطريقة أو عبر wrangler).

تحقق: `SELECT COUNT(*) FROM quran` = **6236**.

### 3) رفع الأسرار

```bash
npx wrangler secret put BOT_TOKEN
npx wrangler secret put WEBHOOK_SECRET
npx wrangler secret put CRON_KEY
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put GEMINI_MODEL      # gemini-3.1-flash-lite
npx wrangler secret put BOT_USERNAME      # Rafiqqwran_bot
npx wrangler secret put ADMIN_TG          # 980014796
```

(كل أمر يطلب القيمة تفاعلياً؛ أو عبر REST: `PUT /accounts/{account_id}/workers/scripts/rafiq-quran/secrets` بالجسم `{"name":"...","text":"...","type":"secret_text"}`).

### 4) النشر

```bash
npx wrangler deploy
```

سيعطيك رابطاً مثل `https://rafiq-quran.<subdomain>.workers.dev`. إن أردت ربط نطاق خاص (مثلاً نفس رابط Reverhost القديم) أضفه من إعدادات العامل/Route في الهضبة.

### 5) تسجيل الويبهوك

بعد النشر، شغّل مرة واحدة:

```bash
curl -s "https://rafiq-quran.<subdomain>.workers.dev/cron?key=$CRON_KEY&what=setup"
```

هذا يستدعي `getMe` و`setMyCommands` ويسجّل الويبهوك على `https://rafiq-quran.<subdomain>.workers.dev/telegram/webhook` بنفس `WEBHOOK_SECRET`. (أو يدوياً عبر `setWebhook` من تلغرام.)

ملاحظة: `setWebhook` على نفس التوكن يستبدل الويبهوك القديم تلقائياً، فيتوقف بوت Reverhost عن استقبال التحديثات دون حذف شيء.

### 6) التحقق

```bash
curl -s "https://rafiq-quran.<subdomain>.workers.dev/health"
# {"ok":true,"ayahs":6236,"bot":"Rafiqqwran_bot"}
```

ثم جرّب في تلغرام: `/start`، ثم «📖 ورد اليوم» ثم «✅ قرأت وردي اليوم»، ثم «🎯 تسميع». وتأكد من تذكير عبر `/cron?key=...` بعد ضبط وقت التذكير.

## الاختبارات

تحتاج Node.js 22+ (فيه `node:sqlite`):

```bash
node tests/test_logic.mjs        # منطق qdata + التشابه + الختمة + بيانات القرآن من D1 المحلي
python3 tests/parity.py > /tmp/py.json && node tests/parity.mjs /tmp/py.json   # مطابقة difflib و toordinal
node tests/test_worker.mjs       # اختبار كامل: fetch handlers + محادثة البوت الحقيقية مع D1 وطلغرام وهمي
```

أو `npm test`. في GitHub Actions تشتغل تلقائياً مع `wrangler deploy --dry-run`.

## ملاحظات وافتراضات

- **التواريخ**: نصوص ISO `YYYY-MM-DD` بتوقيت عدن (UTC+3 ثابت). `today()` و`ayah_of_day` تُحسبان بتوقيت عدن (بينما Python كان يستخدم توقيت الخادم في `ayah_of_day`؛ فرق محتمل بين 21:00–24:00 UTC).
- **`users.weak` و`users.sdata`**: أعمدة TEXT فيها JSON (مصفوفة/كائن).
- **آيات القرآن**: في جدول D1 `quran(n, surah, ayah, text, page, juz)` مع فهارس على `page` و`surah`؛ أسماء السور الـ114 وأول آية في كل سورة ورقم الجزء لكل صفحة مدمجة في `worker.js` (صغيرة الحجم).
- **`/health`** يرجع `ayahs: 6236` كثابت (نفس `qdata.TOTAL`)، للتحقق من البيانات فعلياً: `SELECT COUNT(*) FROM quran`.
- **التشابه** `similarity()` منقول حرفياً عن `difflib.SequenceMatcher.ratio()` (مع اختبار مطابقة مع بايثون).
- **المهام الدورية**: `scheduled` كل دقيقة كانت في الأصل حلقة كل 45 ثانية؛ التقرير الأسبوعي يعمل الخميس 20:00 عدن مرة واحدة (يعتمد على `meta.last_halaqa_report`).
- **الويبهوك**: الرد فوراً بـ 200 ثم المعالجة في `ctx.waitUntil` (المهلة ~30 ثانية بعد الرد على الخطة المجانية/المدفوعة). رسالة صوتية + Gemini قد تقترب من المهلة أحياناً.
- **حدود الخطة المجانية**: حد الاستدعاءات الفرعية للعامل الواحد (50) — يعمل مع عدد مستخدمين صغير؛ الخطط المدفوعة أعلى. وإن كان `cron_minute` يرسل تذكيرات كثيرة دفعة واحدة، قد يحتاج تقسيم المستخدمين لاحقاً.
- **`ADMIN_TG`** موجود في الإعدادات ولا يستخدمه منطق البوت (كما في الأصل).
- **`TG_DRY=1`** يمنع كل اتصال حقيقي بتلغرام (قيمته الافتراضية `0`).
