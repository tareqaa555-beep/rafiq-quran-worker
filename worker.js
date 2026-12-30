// رفيق القرآن — Cloudflare Worker (ES module) + D1
// نسخة جافاسكربت من بوت بايثون (app.py, bot.py, qdata.py, db.py, tg.py, ai.py, config.py)
// الذي كان يعمل على Reverhost (FastAPI + Postgres). كل السلوك والرسائل العربية محفوظة كما هي.

const TOTAL = 6236;
const TOTAL_PAGES = 604;
const MAX_HALAQA = 10;
const RECITER_NAME = "مشاري العفاسي";
const AUDIO_URL = "https://cdn.islamic.network/quran/audio/128/ar.alafasy/{n}.mp3";
const TAFSIR_URL = "https://api.alquran.cloud/v1/ayah/{n}/ar.muyassar";
const GEMINI_API = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent";
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const COMMANDS = [["start", "ابدأ"], ["menu", "القائمة الرئيسية"], ["help", "المساعدة"], ["id", "معرّف حسابك"]];

// بيانات السور (مولّدة من data/quran.json.gz): الأسماء المختصرة بدون «سُورَةُ» والتشكيل
const SURAH_NAMES = ["الفاتحة","البقرة","ال عمران","النساء","المائدة","الأنعام","الأعراف","الأنفال","التوبة","يونس","هود","يوسف","الرعد","إبراهيم","الحجر","النحل","الإسراء","الكهف","مريم","طه","الأنبياء","الحج","المؤمنون","النور","الفرقان","الشعراء","النمل","القصص","العنكبوت","الروم","لقمان","السجدة","الأحزاب","سبإ","فاطر","يس","الصافات","ص","الزمر","غافر","فصلت","الشورى","الزخرف","الدخان","الجاثية","الأحقاف","محمد","الفتح","الحجرات","ق","الذاريات","الطور","النجم","القمر","الرحمن","الواقعة","الحديد","المجادلة","الحشر","الممتحنة","الصف","الجمعة","المنافقون","التغابن","الطلاق","التحريم","الملك","القلم","الحاقة","المعارج","نوح","الجن","المزمل","المدثر","القيامة","الإنسان","المرسلات","النبإ","النازعات","عبس","التكوير","الانفطار","المطففين","الانشقاق","البروج","الطارق","الأعلى","الغاشية","الفجر","البلد","الشمس","الليل","الضحى","الشرح","التين","العلق","القدر","البينة","الزلزلة","العاديات","القارعة","التكاثر","العصر","الهمزة","الفيل","قريش","الماعون","الكوثر","الكافرون","النصر","المسد","الإخلاص","الفلق","الناس"];
// أول رقم آية عام لكل سورة (فهرس 0 = سورة 1)
const SURAH_FIRST = [1,8,294,494,670,790,955,1161,1236,1365,1474,1597,1708,1751,1803,1902,2030,2141,2251,2349,2484,2596,2674,2792,2856,2933,3160,3253,3341,3410,3470,3504,3534,3607,3661,3706,3789,3971,4059,4134,4219,4273,4326,4415,4474,4511,4546,4584,4613,4631,4676,4736,4785,4847,4902,4980,5076,5105,5127,5151,5164,5178,5189,5200,5218,5230,5242,5272,5324,5376,5420,5448,5476,5496,5552,5592,5623,5673,5713,5759,5801,5830,5849,5885,5910,5932,5949,5968,5994,6024,6044,6059,6080,6091,6099,6107,6126,6131,6139,6147,6158,6169,6177,6180,6189,6194,6198,6205,6208,6214,6217,6222,6226,6231];
// 604 حرفاً: charCodeAt(page-1) - 48 = رقم الجزء
const PAGE_JUZ = "1111111111111111111112222222222222222222233333333333333333333344444444444444444445555555555555555555566666666666666666666777777777777777777778888888888888888888899999999999999999999::::::::::::::::::::;;;;;;;;;;;;;;;;;;;;<<<<<<<<<<<<<<<<<<<<====================>>>>>>>>>>>>>>>>>>>>????????????????????@@@@@@@@@@@@@@@@@@@@AAAAAAAAAAAAAAAAAAAABBBBBBBBBBBBBBBBBBBBCCCCCCCCCCCCCCCCCCCCDDDDDDDDDDDDDDDDDDDDEEEEEEEEEEEEEEEEEEEEFFFFFFFFFFFFFFFFFFFFGGGGGGGGGGGGGGGGGGGGHHHHHHHHHHHHHHHHHHHHIIIIIIIIIIIIIIIIIIIIIJJJJJJJJJJJJJJJJJJJKKKKKKKKKKKKKKKKKKKKLLLLLLLLLLLLLLLLLLLLMMMMMMMMMMMMMMMMMMMMNNNNNNNNNNNNNNNNNNNNNNN";

// ================== الإعدادات (من متغيرات البيئة/الأسرار) ==================
const CFG_BY_ENV = new WeakMap();
function cfg(env) {
  let c = CFG_BY_ENV.get(env);
  if (c) return c;
  c = {
    BOT_TOKEN: env.BOT_TOKEN || "",
    BOT_USERNAME: String(env.BOT_USERNAME || "RafiqQuranBot").replace(/^@/, ""),
    ADMIN_TG: parseInt(env.ADMIN_TG || "980014796", 10) || 0,
    WEBHOOK_SECRET: env.WEBHOOK_SECRET === undefined ? "rq-hook-2026" : String(env.WEBHOOK_SECRET),
    CRON_KEY: env.CRON_KEY === undefined ? "rq-cron-2026" : String(env.CRON_KEY),
    TG_DRY: String(env.TG_DRY || "0") === "1",
    GEMINI_API_KEY: env.GEMINI_API_KEY || "",
    GEMINI_MODEL: env.GEMINI_MODEL || "gemini-2.5-flash-lite",
  };
  CFG_BY_ENV.set(env, c);
  return c;
}

// ================== الوقت والتواريخ (توقيت عدن UTC+3، نص ISO YYYY-MM-DD) ==================
const ADEN_MS = 3 * 3600 * 1000;
const pad2 = (n) => String(n).padStart(2, "0");
const isoDate = (y, m, d) => `${y}-${pad2(m)}-${pad2(d)}`;
const nowAdDate = () => new Date(Date.now() + ADEN_MS);
function today() {
  const d = nowAdDate();
  return isoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}
function currentHm() {
  const d = nowAdDate();
  return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}
const currentHour = () => nowAdDate().getUTCHours();
const dayNum = (s) => Math.floor(Date.parse(s + "T00:00:00Z") / 86400000);
const fromDayNum = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const addDays = (s, k) => fromDayNum(dayNum(s) + k);
const diffDays = (a, b) => dayNum(a) - dayNum(b);
const weekday = (s) => (new Date(s + "T00:00:00Z").getUTCDay() + 6) % 7; // الإثنين=0 مثل Python
function weekStart(d) {
  d = d || today();
  return addDays(d, -weekday(d));
}
const dateOrdinal = (s) => dayNum(s) + 719163; // مثل date.toordinal() في بايثون (1970-01-01 = 719163)

// ================== بيانات القرآن (qdata) ==================
const AR_DIAC = /[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g;
const NORM_MAP = { "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ى": "ي", "ة": "ه", "ؤ": "و", "ئ": "ي" };

function shortSurah(num) {
  return SURAH_NAMES[num - 1] || String(num);
}
function refOfAyah(a) {
  return `${shortSurah(a.s)} ${a.i}`;
}
function normalize(t) {
  t = String(t || "").replace(/\ufeff/g, "");
  t = t.replace(AR_DIAC, "");
  t = t.replace(/[أإآٱىةؤئ]/g, (ch) => NORM_MAP[ch] || ch);
  t = t.replace(/[^\p{L}\p{N}_\s]/gu, " ");
  return t.replace(/\s+/g, " ").trim();
}
function words(t) {
  const n = normalize(t);
  return n ? n.split(" ") : [];
}
function surahStartByName(q) {
  q = String(q || "").trim();
  if (/^\d+$/.test(q) && +q >= 1 && +q <= 114) return +q;
  const nq = normalize(q).replace(/سوره/g, "").replace(/سورة/g, "").trim();
  if (!nq) return null;
  for (let i = 0; i < SURAH_NAMES.length; i++) {
    const n = normalize(SURAH_NAMES[i]);
    if (nq === n || (nq.length >= 3 && (n.startsWith(nq) || n.includes(nq)))) return i + 1;
  }
  return null;
}
function firstAyahOfSurah(num) {
  return SURAH_FIRST[num - 1] || null;
}
function khatmaPages(dayIndex, days) {
  if (dayIndex < 0 || dayIndex >= days) return null;
  let a = Math.floor(dayIndex * TOTAL_PAGES / days) + 1;
  let b = Math.floor((dayIndex + 1) * TOTAL_PAGES / days);
  if (b < a) b = a;
  return [a, b];
}
function juzOfPage(p) {
  const c = PAGE_JUZ.charCodeAt(p - 1);
  return c ? c - 48 : 1;
}
function ayahOfDay(d) {
  d = d || today();
  return ((dateOrdinal(d) * 37) % TOTAL) + 1;
}

async function getAyah(env, n) {
  const r = await env.DB.prepare("SELECT n, surah, ayah, text, page, juz FROM quran WHERE n=?").bind(n).first();
  if (!r) return null;
  return { n: r.n, s: r.surah, i: r.ayah, t: r.text, p: r.page, j: r.juz };
}
async function getAyahs(env, nums) {
  const uniq = [...new Set(nums)].filter((n) => Number.isInteger(n) && n >= 1 && n <= TOTAL);
  const map = new Map();
  if (!uniq.length) return map;
  const ph = uniq.map(() => "?").join(",");
  const r = await env.DB.prepare(`SELECT n, surah, ayah, text, page, juz FROM quran WHERE n IN (${ph})`).bind(...uniq).all();
  for (const row of (r.results || [])) map.set(row.n, { n: row.n, s: row.surah, i: row.ayah, t: row.text, p: row.page, j: row.juz });
  return map;
}

// ================== التشابه (منقول حرفياً عن difflib.SequenceMatcher.ratio) ==================
function seqMatcherRatio(a, b) {
  const b2j = new Map();
  for (let j = 0; j < b.length; j++) {
    let arr = b2j.get(b[j]);
    if (!arr) { arr = []; b2j.set(b[j], arr); }
    arr.push(j);
  }
  const findLongestMatch = (alo, ahi, blo, bhi) => {
    let besti = alo, bestj = blo, bestsize = 0;
    let j2len = new Map();
    for (let i = alo; i < ahi; i++) {
      const newj2len = new Map();
      const js = b2j.get(a[i]);
      if (js) {
        for (const j of js) {
          if (j < blo) continue;
          if (j >= bhi) break;
          const k = (j2len.get(j - 1) || 0) + 1;
          newj2len.set(j, k);
          if (k > bestsize) { besti = i - k + 1; bestj = j - k + 1; bestsize = k; }
        }
      }
      j2len = newj2len;
    }
    while (besti > alo && bestj > blo && a[besti - 1] === b[bestj - 1]) { besti--; bestj--; bestsize++; }
    while (besti + bestsize < ahi && bestj + bestsize < bhi && a[besti + bestsize] === b[bestj + bestsize]) bestsize++;
    return [besti, bestj, bestsize];
  };
  const matching = [];
  const queue = [[0, a.length, 0, b.length]];
  while (queue.length) {
    const [alo, ahi, blo, bhi] = queue.pop();
    const [i, j, k] = findLongestMatch(alo, ahi, blo, bhi);
    if (k) {
      matching.push([i, j, k]);
      if (alo < i && blo < j) queue.push([alo, i, blo, j]);
      if (i + k < ahi && j + k < bhi) queue.push([i + k, ahi, j + k, bhi]);
    }
  }
  matching.sort((x, y) => (x[0] - y[0]) || (x[1] - y[1]) || (x[2] - y[2]));
  let i1 = 0, j1 = 0, k1 = 0, matches = 0;
  for (const [i2, j2, k2] of matching) {
    if (i1 + k1 === i2 && j1 + k1 === j2) k1 += k2;
    else { matches += k1; i1 = i2; j1 = j2; k1 = k2; }
  }
  matches += k1;
  const total = a.length + b.length;
  if (total === 0) return 1.0;
  return (2.0 * matches) / total;
}
function similarity(a, b) {
  const wa = words(a), wb = words(b);
  if (!wb.length) return 0.0;
  return seqMatcherRatio(wa, wb);
}

// ================== قاعدة البيانات D1 (db.py) ==================
const USER_COLS = new Set(["name", "per_day", "next_verse", "hifz_rem", "hifz_last", "khatma_start", "khatma_days", "khatma_rem", "khatma_last", "points", "streak", "best", "last_done", "weak", "state", "sdata", "halaqa"]);

const dbFirst = async (env, sql, params = []) => await env.DB.prepare(sql).bind(...params).first();
const dbAll = async (env, sql, params = []) => { const r = await env.DB.prepare(sql).bind(...params).all(); return r.results || []; };
const dbRun = async (env, sql, params = []) => await env.DB.prepare(sql).bind(...params).run();

function parseJsonArr(text, def) {
  try { const v = JSON.parse(text); return Array.isArray(v) ? v : def; } catch (e) { return def; }
}
function parseJsonObj(text, def) {
  try { const v = JSON.parse(text); return (v && typeof v === "object" && !Array.isArray(v)) ? v : def; } catch (e) { return def; }
}
function hydrateUser(row) {
  if (!row) return null;
  row.weak = parseJsonArr(row.weak, []);
  row.sdata = parseJsonObj(row.sdata, {});
  return row;
}
async function dbGetUser(env, tgId, name) {
  let row = await dbFirst(env, "SELECT * FROM users WHERE tg_id=?", [tgId]);
  if (row === null || row === undefined) {
    await dbRun(env, "INSERT INTO users(tg_id, name) VALUES (?, ?) ON CONFLICT(tg_id) DO NOTHING", [tgId, name || ""]);
    row = await dbFirst(env, "SELECT * FROM users WHERE tg_id=?", [tgId]);
  } else if (name && !row.name) {
    await dbUpdUser(env, tgId, { name });
    row.name = name;
  }
  return hydrateUser(row);
}
async function dbUpdUser(env, tgId, fields) {
  const sets = [], args = [];
  for (const k of Object.keys(fields)) {
    if (!USER_COLS.has(k)) continue;
    let v = fields[k];
    if (k === "weak" || k === "sdata") v = JSON.stringify(v === undefined ? null : v);
    sets.push(`${k}=?`);
    args.push(v === undefined ? null : v);
  }
  if (!sets.length) return;
  args.push(tgId);
  await dbRun(env, `UPDATE users SET ${sets.join(", ")} WHERE tg_id=?`, args);
}
async function dbAddEvent(env, tgId, day, points = 0, verses = 0, khatma = 0) {
  await dbRun(env,
    "INSERT INTO events(tg_id, day, points, verses, khatma) VALUES (?,?,?,?,?) " +
    "ON CONFLICT(tg_id, day) DO UPDATE SET points=events.points+excluded.points, verses=events.verses+excluded.verses, khatma=events.khatma+excluded.khatma",
    [tgId, day, points, verses, khatma]);
}
async function dbMetaGet(env, k) {
  const r = await dbFirst(env, "SELECT v FROM meta WHERE k=?", [k]);
  return r ? r.v : null;
}
async function dbMetaSet(env, k, v) {
  await dbRun(env, "INSERT INTO meta(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", [k, String(v)]);
}

// ================== تلغرام (tg.py) ==================
function esc(s) {
  return String(s === null || s === undefined ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function replyMarkupJson(markup) {
  if (!markup) return null;
  if (typeof markup === "string") return markup;
  return JSON.stringify(markup);
}
const btn = (text, extra) => Object.assign({ text }, extra || {});
const kb = (rows) => ({ inline_keyboard: rows });

async function tgApi(env, method, data, timeoutMs) {
  const c = cfg(env);
  data = data || {};
  if (c.TG_DRY || !c.BOT_TOKEN) {
    console.log("TG_DRY", method, JSON.stringify(data).slice(0, 500));
    if (method === "sendMessage" || method === "editMessageText") return { ok: true, result: { message_id: 1, chat: { id: data.chat_id || 0 } } };
    if (method === "getMe") return { ok: true, result: { id: 1, username: c.BOT_USERNAME || "rafiq_test_bot" } };
    return { ok: true, result: {} };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${c.BOT_TOKEN}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(timeoutMs || 60000),
    });
    const j = await res.json();
    if (!j.ok) console.warn("TG", method, "failed:", JSON.stringify(j).slice(0, 400));
    return j;
  } catch (e) {
    console.error("TG", method, "error:", String(e));
    return { ok: false, description: String(e) };
  }
}
async function sendMessage(env, chatId, text, replyMarkup, parseMode = "HTML", preview = false) {
  const data = { chat_id: chatId, text: (text || "").slice(0, 4096), parse_mode: parseMode, disable_web_page_preview: !preview };
  const m = replyMarkupJson(replyMarkup);
  if (m) data.reply_markup = m;
  return await tgApi(env, "sendMessage", data);
}
async function editMessage(env, chatId, messageId, text, replyMarkup, parseMode = "HTML") {
  const data = { chat_id: chatId, message_id: messageId, text: (text || "").slice(0, 4096), parse_mode: parseMode, disable_web_page_preview: true };
  const m = replyMarkupJson(replyMarkup);
  if (m) data.reply_markup = m;
  return await tgApi(env, "editMessageText", data);
}
async function answerCb(env, cbId, text = "", alert = false) {
  return await tgApi(env, "answerCallbackQuery", { callback_query_id: cbId, text: String(text).slice(0, 200), show_alert: alert });
}
async function sendAudio(env, chatId, audioUrl, caption = "", replyMarkup) {
  const data = { chat_id: chatId, audio: audioUrl, caption: String(caption).slice(0, 1024), parse_mode: "HTML" };
  const m = replyMarkupJson(replyMarkup);
  if (m) data.reply_markup = m;
  return await tgApi(env, "sendAudio", data, 90000);
}
async function sendChatAction(env, chatId, action = "typing") {
  return await tgApi(env, "sendChatAction", { chat_id: chatId, action });
}
async function tgFormatError() { return null; }
async function tgGetMe(env) { return await tgApi(env, "getMe", {}); }
async function tgSetCommands(env, cmds) {
  return await tgApi(env, "setMyCommands", { commands: cmds.map(([command, description]) => ({ command, description })) });
}
async function tgSetWebhook(env, url, secret) {
  return await tgApi(env, "setWebhook", { url, secret_token: secret, allowed_updates: ["message", "callback_query"] });
}

function bytesToBase64(u8) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < u8.length; i += chunk) {
    bin += String.fromCharCode.apply(null, u8.subarray(i, Math.min(i + chunk, u8.length)));
  }
  return btoa(bin);
}
async function tgDownloadFile(env, fileId) {
  const c = cfg(env);
  if (c.TG_DRY || !c.BOT_TOKEN) return null;
  try {
    const r = await tgApi(env, "getFile", { file_id: fileId }, 60000);
    const path = ((r || {}).result || {}).file_path;
    if (!path) return null;
    const resp = await fetch(`https://api.telegram.org/file/bot${c.BOT_TOKEN}/${path}`, { signal: AbortSignal.timeout(120000) });
    if (resp.status !== 200) return null;
    const bytes = new Uint8Array(await resp.arrayBuffer());
    const low = path.toLowerCase();
    let mime = "audio/ogg";
    if (low.endsWith(".mp3")) mime = "audio/mpeg";
    else if (low.endsWith(".m4a")) mime = "audio/mp4";
    else if (low.endsWith(".wav")) mime = "audio/wav";
    return { bytes, mime };
  } catch (e) {
    console.error("download_file failed:", String(e));
    return null;
  }
}

// ================== الذكاء (ai.py) ==================
const aiAvailable = (env) => !!cfg(env).GEMINI_API_KEY;
function aiExtractText(j) {
  try {
    const parts = j.candidates[0].content.parts;
    return parts.map((p) => p.text || "").join("").trim();
  } catch (e) { return ""; }
}
async function aiGenerate(env, prompt, opts = {}) {
  const c = cfg(env);
  if (!aiAvailable(env)) return null;
  const parts = [];
  if (opts.audio) parts.push({ inlineData: { mimeType: opts.mime || "audio/ogg", data: bytesToBase64(opts.audio) } });
  parts.push({ text: prompt });
  const body = { contents: [{ role: "user", parts }], generationConfig: { temperature: opts.temperature === undefined ? 0.4 : opts.temperature } };
  if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
  if (opts.jsonMode) body.generationConfig.responseMimeType = "application/json";
  const models = [];
  for (const m of [c.GEMINI_MODEL, "gemini-2.5-flash"]) if (m && !models.includes(m)) models.push(m);
  for (const model of models) {
    try {
      const r = await fetch(GEMINI_API.replace("{model}", model), {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": c.GEMINI_API_KEY },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(opts.timeout || 90000),
      });
      if (r.status === 200) return aiExtractText(await r.json()) || null;
      console.warn("gemini", model, r.status, (await r.text()).slice(0, 300));
    } catch (e) {
      console.warn("gemini", model, "call failed:", String(e).slice(0, 120));
    }
  }
  return null;
}
function parseAiJson(txt) {
  if (!txt) return null;
  let t = String(txt).trim();
  t = t.replace(/^```(json)?/, "").trim().replace(/```/g, "").trim();
  try { return JSON.parse(t); } catch (e) { /* continue */ }
  const m = t.match(/[\{\[][\s\S]*[\}\]]/);
  if (m) { try { return JSON.parse(m[0]); } catch (e) { return null; } }
  return null;
}
async function aiCheckRecitation(env, ayahText, audioBytes, mime = "audio/ogg") {
  if (!aiAvailable(env)) return null;
  const sys = ("أنت مصحح تسميع قرآن كريم، لطيف ومشجع. تستمع لمقطع صوتي لطالب يحفظ الآية، " +
    "وتقارنها بالنص المطلوب. لا تحاسب على اختلاف اللهجات أو مخارج الحروف البسيطة، " +
    "بل على الكلمات المنسية أو المبدلة أو ترتيب الآية. أعد JSON فقط.");
  const prompt = (
    "الآية المطلوبة (بالرسم العثماني):\n" + ayahText + "\n\n" +
    "استمع للمقطع الصوتي وأعد JSON بهذا الشكل:\n" +
    "{\"score\": رقم من 0 إلى 100, \"wrong\": [الكلمات التي أخطأ أو نسي فيها، نصاً], " +
    "\"missing\": true/false إن كانت التلاوة ناقصة, \"note\": \"جملة قصيرة مشجعة أو تصحيح بالعربية\"}\n" +
    "إذا كان المقطع لا يحتوي تلاوة قرآنية أو غير مسموع، اجعل score=-1 وnote يوضح ذلك."
  );
  const txt = await aiGenerate(env, prompt, { system: sys, audio: audioBytes, mime, jsonMode: true });
  const j = parseAiJson(txt);
  if (!j || typeof j !== "object" || Array.isArray(j)) return null;
  let sc = parseInt(parseFloat(j.score === undefined ? 0 : j.score), 10);
  j.score = Number.isFinite(sc) ? sc : 0;
  let w = j.wrong || [];
  if (typeof w === "string") w = [w];
  j.wrong = (Array.isArray(w) ? w : []).slice(0, 12).map((x) => String(x));
  j.note = String(j.note || "").slice(0, 500);
  return j;
}
async function aiWordMeaning(env, word, ayahText, surahName) {
  if (!aiAvailable(env)) return null;
  const sys = ("أنت معلم قرآن ميسّر. تشرح معنى كلمة في آية شرحاً قصيراً واضحاً بالفصحى السهلة، " +
    "من تفسير الميسر دون اختراع.");
  const prompt = (`في قوله تعالى: ${ayahText} (سورة ${surahName})\n` +
    `ما معنى كلمة «${word}» في هذه الآية؟ اشرح في سطرين أو ثلاثة، بلا مقدمات.`);
  const txt = await aiGenerate(env, prompt, { system: sys, temperature: 0.3 });
  return txt ? txt.trim().slice(0, 1200) : null;
}
async function tafsirOf(env, n) {
  try {
    const r = await dbFirst(env, "SELECT text FROM tafsir WHERE n=?", [n]);
    if (r) return r.text;
  } catch (e) { console.error("tafsir cache read failed", String(e)); }
  try {
    const resp = await fetch(TAFSIR_URL.replace("{n}", String(n)), { signal: AbortSignal.timeout(25000) });
    const j = await resp.json();
    const text = ((j || {}).data || {}).text || "";
    if (text) {
      try {
        await dbRun(env, "INSERT INTO tafsir(n, text) VALUES (?,?) ON CONFLICT(n) DO UPDATE SET text=excluded.text", [n, text]);
      } catch (e) { console.error("tafsir cache write failed", String(e)); }
      return text;
    }
  } catch (e) { console.warn("tafsir fetch failed:", String(e)); }
  return null;
}

// ================== البوت (bot.py) ==================
function mainText(u) {
  const streak = u.streak || 0;
  let line = `🕌 <b>رفيق القرآن</b>\n\nأهلاً ${esc(u.name || "")} 👋\n`;
  if (streak) line += `🔥 سلسلتك: ${streak} يوم\n`;
  line += "\nاختر من القائمة:";
  return line;
}
function mainKb() {
  return kb([
    [btn("📖 ورد اليوم", { callback_data: "w:day" }), btn("🎯 تسميع", { callback_data: "t:0" })],
    [btn("💡 تفسير وتدبر", { callback_data: "f:day" }), btn("🕋 ختمة", { callback_data: "k:day" })],
    [btn("🏆 نقاطي", { callback_data: "p:me" }), btn("👥 حلقتي", { callback_data: "h:menu" })],
    [btn("⚙️ الإعدادات", { callback_data: "s:menu" })],
  ]);
}
async function versesHtml(env, nums) {
  const amap = await getAyahs(env, nums);
  const lines = [];
  let prev = null;
  for (const n of nums) {
    const a = amap.get(n);
    if (!a) continue;
    if (a.s !== prev) {
      lines.push(`\n<b>سورة ${esc(shortSurah(a.s))}</b>`);
      prev = a.s;
    }
    lines.push(`<b>${a.i}.</b> ${esc(a.t)}`);
  }
  return lines.join("\n").trim();
}
function rangeOf(start, count) {
  const lo = Math.max(1, start), hi = Math.min(TOTAL, start + count - 1);
  if (hi < lo) return [];
  const out = [];
  for (let n = lo; n <= hi; n++) out.push(n);
  return out;
}
function dayNums(u) {
  return rangeOf(u.next_verse === null || u.next_verse === undefined ? 1 : u.next_verse, u.per_day || 5);
}
async function dayText(env, u, header = "📖 <b>ورد اليوم</b>") {
  const nums = dayNums(u);
  if (!nums.length) return "🎉 <b>ما بقي شيء من ورد الحفظ!</b>\nأنت وصلت آخر آية في المصحف. شكراً لك، وبارك الله في حفظك.";
  let body = await versesHtml(env, nums);
  if (body.length > 3600) body = body.slice(0, 3600) + "…";
  return `${header}\n${body}`;
}
function dayKb(nums) {
  const rows = [];
  if (nums.length) {
    rows.push([btn("🎧 استمع للورد", { callback_data: "w:audio" }), btn("🎯 تسميع", { callback_data: "t:0" })]);
    rows.push([btn("✅ قرأت وردي اليوم", { callback_data: "w:done" })]);
  }
  rows.push([btn("🏠 القائمة", { callback_data: "m:menu" })]);
  return kb(rows);
}
async function touchDone(env, u, pts, verses = 0, khatma = 0) {
  const t = today();
  let streak = u.streak || 0;
  const last = u.last_done;
  if (last === t) {
    // نفس اليوم
  } else if (last === addDays(t, -1)) {
    streak = streak + 1;
  } else {
    streak = 1;
  }
  const best = Math.max(u.best || 0, streak);
  await dbUpdUser(env, u.tg_id, { points: (u.points || 0) + pts, streak, best, last_done: t });
  await dbAddEvent(env, u.tg_id, t, pts, verses, khatma);
  return [streak, pts];
}
function addWeak(weak, n) {
  weak = (weak || []).filter((x) => x !== n);
  weak.push(n);
  return weak.slice(-30);
}
function dropWeak(weak, n) {
  return (weak || []).filter((x) => x !== n);
}

async function handleUpdate(env, upd) {
  try {
    if (upd && upd.callback_query) await onCb(env, upd.callback_query);
    else if (upd && upd.message) await onMsg(env, upd.message);
  } catch (e) {
    console.error("handle_update failed", String(e && e.stack || e));
  }
}

async function onMsg(env, msg) {
  const chatId = msg.chat.id;
  const frm = msg.from || {};
  const uid = frm.id || chatId;
  const name = [frm.first_name, frm.last_name].filter(Boolean).join(" ").trim();
  const u = await dbGetUser(env, uid, name);
  const text = String(msg.text || "").trim();
  const voice = msg.voice || msg.audio;

  if (text.startsWith("/start")) {
    const idx = text.search(/\s/);
    const payload = idx === -1 ? "" : text.slice(idx).trim();
    if (payload.startsWith("h_")) await halaqaJoin(env, chatId, uid, payload.slice(2));
    await sendWelcome(env, chatId, u);
    return;
  }
  if (text === "/menu" || text === "/help" || text === "/start@") {
    await sendMessage(env, chatId, mainText(u), mainKb());
    return;
  }
  if (text === "/id") {
    await sendMessage(env, chatId, `معرّفك: <code>${uid}</code>`);
    return;
  }

  const state = u.state;
  const sdata = u.sdata || {};

  if (voice) {
    if (state === "tasmi") await tasmiVoice(env, chatId, u, voice, sdata);
    else await sendMessage(env, chatId, "🎙️ للاستماع والتسميع اضغط 🎯 تسميع من القائمة.", mainKb());
    return;
  }

  if (!text) return;

  if (state === "tasmi") await tasmiText(env, chatId, u, text, sdata);
  else if (state === "fill") await fillAnswer(env, chatId, u, text, sdata);
  else if (state === "word") await wordAnswer(env, chatId, u, text, sdata);
  else if (state === "halaqa_name") await halaqaCreate(env, chatId, u, text);
  else if (state === "halaqa_code") await halaqaJoin(env, chatId, uid, text);
  else if (state === "surah") await surahChosen(env, chatId, u, text);
  else await sendMessage(env, chatId, mainText(u), mainKb());
}

async function sendWelcome(env, chatId, u) {
  const isNew = !(u.hifz_rem || u.khatma_start);
  let txt = ("🕌 <b>رفيق القرآن</b>\n" +
    "خويّك في حفظ كتاب الله وتلاوته.\n\n" +
    "• 📖 <b>ورد اليوم</b>: آيات قليلة تحفظها كل يوم مع صوت القارئ.\n" +
    "• 🎯 <b>تسميع</b>: أرسل تلاوتك صوتاً ونصححها لك.\n" +
    "• 💡 <b>تفسير وتدبر</b>: معنى آية اليوم والتفسير الميسر.\n" +
    "• 🕋 <b>ختمة</b>: جدول 30 أو 60 يوماً.\n" +
    "• 🏆 <b>نقاط</b> وسلسلة أيام ولوحة صدارة.\n" +
    "• 👥 <b>حلقة</b>: اجتمعوا معاً وتصلكم تقارير التقدم.\n");
  if (isNew) txt += "\nابدأ بوردك اليومي من 📖 <b>ورد اليوم</b>.";
  await sendMessage(env, chatId, txt, mainKb());
}

function thirdPart(data) {
  return data.split(":").slice(2).join(":");
}

async function onCb(env, cb) {
  const data = cb.data || "";
  const msg = cb.message || {};
  const chatId = (msg.chat || {}).id;
  const mid = msg.message_id;
  const frm = cb.from || {};
  const uid = frm.id;
  const name = [frm.first_name, frm.last_name].filter(Boolean).join(" ").trim();
  const u = await dbGetUser(env, uid, name);
  await answerCb(env, cb.id);

  try {
    if (data === "m:menu") {
      await editMessage(env, chatId, mid, mainText(u), mainKb());
      return;
    }
    // --- الورد
    if (data === "w:day") {
      await askPlan(env, chatId, u, mid);
      return;
    }
    if (data.startsWith("w:pd:")) {
      const n = parseInt(data.split(":")[2], 10);
      await dbUpdUser(env, uid, { per_day: n });
      u.per_day = n;
      const sdata = u.sdata || {};
      if (sdata.onboard) await askReminder(env, chatId, mid, "hifz");
      else await editMessage(env, chatId, mid, await dayText(env, u), dayKb(dayNums(u)));
      return;
    }
    if (data.startsWith("w:rem:")) {
      const val = thirdPart(data);
      const v = val === "off" ? null : val;
      await dbUpdUser(env, uid, { hifz_rem: v });
      u.hifz_rem = v;
      await dbUpdUser(env, uid, { state: null, sdata: {} });
      await editMessage(env, chatId, mid, await dayText(env, u), dayKb(dayNums(u)));
      return;
    }
    if (data === "w:audio") {
      const nums = dayNums(u);
      await sendChatAction(env, chatId, "upload_audio");
      const amap = await getAyahs(env, nums.slice(0, 10));
      for (const n of nums.slice(0, 10)) {
        const a = amap.get(n);
        if (!a) continue;
        await sendAudio(env, chatId, AUDIO_URL.replace("{n}", String(n)), `سورة ${esc(shortSurah(a.s))} — آية ${a.i} • ${RECITER_NAME}`);
      }
      return;
    }
    if (data === "w:done") {
      await wDone(env, chatId, uid);
      return;
    }
    if (data === "w:askrem") {
      await askReminder(env, chatId, mid, "hifz");
      return;
    }
    if (data === "w:surah") {
      await dbUpdUser(env, uid, { state: "surah" });
      await editMessage(env, chatId, mid, "📿 اكتب اسم السورة أو رقمها لتبدأ الورد منها (مثلاً: الكهف أو 18):",
        kb([[btn("🏠 إلغاء", { callback_data: "m:menu" })]]));
      return;
    }
    // --- التسميع
    if (data === "t:0" || data.startsWith("t:go:")) {
      let sdata;
      if (data === "t:0") {
        let nums = dayNums(u);
        if (!nums.length) {
          nums = (u.weak || []).slice().reverse().slice(0, 5);
          if (!nums.length) nums = rangeOf((u.next_verse === null || u.next_verse === undefined ? 1 : u.next_verse) - 10, 5);
        } else {
          nums = nums.slice(0, 5);
        }
        if (!nums.length) {
          await sendMessage(env, chatId, "ابدأ وردك أولاً من 📖 ورد اليوم.");
          return;
        }
        sdata = { q: nums, i: 0, pass: 0 };
      } else {
        sdata = u.sdata || {};
        sdata.i = parseInt(data.split(":")[2], 10) || 0;
      }
      await tShow(env, chatId, uid, sdata, mid);
      return;
    }
    if (data === "t:show") {
      const sdata = u.sdata || {};
      const n = (sdata.q || [0])[sdata.i || 0];
      const a = await getAyah(env, n);
      if (!a) return;
      await sendMessage(env, chatId, `<b>سورة ${esc(shortSurah(a.s))} — آية ${a.i}</b>\n﴿${esc(a.t)}﴾`);
      return;
    }
    if (data === "t:fill") {
      const sdata = u.sdata || {};
      const q = sdata.q || [];
      const i = sdata.i || 0;
      if (!q.length) return;
      const n = q[i];
      const a = await getAyah(env, n);
      if (!a) return;
      const ws = a.t.split(/\s+/);
      const keep = Math.max(1, Math.trunc(ws.length * 0.45));
      const prefix = ws.slice(0, keep).join(" ");
      const rest = ws.slice(keep).join(" ");
      await dbUpdUser(env, uid, { state: "fill", sdata: { n, rest, i, q, pass: sdata.pass || 0 } });
      await sendMessage(env, chatId, `✍️ <b>أكمل الآية</b> (سورة ${esc(shortSurah(a.s))} — ${a.i})\n\n﴿${esc(prefix)} … ﴾\n\nاكتب بقية الآية:`);
      return;
    }
    if (data === "t:next") {
      const sdata = u.sdata || {};
      const q = sdata.q || [];
      const i = (sdata.i || 0) + 1;
      if (i >= q.length) {
        await tFinish(env, chatId, uid, sdata);
        return;
      }
      sdata.i = i;
      await tShow(env, chatId, uid, sdata, null);
      return;
    }
    if (data === "t:retry") {
      const sdata = u.sdata || {};
      await tShow(env, chatId, uid, sdata, null);
      return;
    }
    if (data === "t:end") {
      await tFinish(env, chatId, uid, u.sdata || {});
      return;
    }
    // --- التفسير
    if (data === "f:day") {
      await sendTafsir(env, chatId, ayahOfDay(), null);
      return;
    }
    if (data === "f:rand") {
      await sendTafsir(env, chatId, Math.floor(Math.random() * TOTAL) + 1, null);
      return;
    }
    if (data.startsWith("f:audio:")) {
      const n = parseInt(data.split(":")[2], 10);
      const a = await getAyah(env, n);
      if (!a) return;
      await sendAudio(env, chatId, AUDIO_URL.replace("{n}", String(n)), `سورة ${esc(shortSurah(a.s))} — آية ${a.i} • ${RECITER_NAME}`);
      return;
    }
    if (data === "f:word") {
      const sdata = u.sdata || {};
      if (!sdata.fasl) {
        const n = ayahOfDay();
        await dbUpdUser(env, uid, { state: "word", sdata: { n } });
        const a = await getAyah(env, n);
        if (!a) return;
        await sendMessage(env, chatId, `🔤 اكتب الكلمة التي تريد معناها في آية اليوم (سورة ${esc(shortSurah(a.s))} — ${a.i}):`);
      }
      return;
    }
    // --- الختمة
    if (data === "k:day") {
      await khatmaShow(env, chatId, u, mid);
      return;
    }
    if (data.startsWith("k:set:")) {
      const days = parseInt(data.split(":")[2], 10);
      const t = today();
      await dbUpdUser(env, uid, { khatma_start: t, khatma_days: days, khatma_last: null });
      u.khatma_start = t; u.khatma_days = days; u.khatma_last = null;
      await askReminder(env, chatId, mid, "khatma");
      return;
    }
    if (data.startsWith("k:rem:")) {
      const val = thirdPart(data);
      const v = val === "off" ? null : val;
      await dbUpdUser(env, uid, { khatma_rem: v });
      u.khatma_rem = v;
      await khatmaShow(env, chatId, u, mid);
      return;
    }
    if (data === "k:done") {
      await kDone(env, chatId, u);
      return;
    }
    if (data === "k:plan") {
      await khatmaPlan(env, chatId, u);
      return;
    }
    if (data === "k:askrem") {
      await askReminder(env, chatId, mid, "khatma");
      return;
    }
    // --- النقاط
    if (data === "p:me") {
      await pointsShow(env, chatId, uid, mid);
      return;
    }
    // --- الحلقة
    if (data === "h:menu") {
      await halaqaMenu(env, chatId, uid, mid);
      return;
    }
    if (data === "h:new") {
      await dbUpdUser(env, uid, { state: "halaqa_name" });
      await editMessage(env, chatId, mid, "👥 اكتب اسماً لحلقتك (مثلاً: حلقة العائلة):",
        kb([[btn("🏠 إلغاء", { callback_data: "m:menu" })]]));
      return;
    }
    if (data === "h:join") {
      await dbUpdUser(env, uid, { state: "halaqa_code" });
      await editMessage(env, chatId, mid, "🔗 اكتب رمز الحلقة (6 أحرف/أرقام):",
        kb([[btn("🏠 إلغاء", { callback_data: "m:menu" })]]));
      return;
    }
    if (data === "h:link") {
      const h = await dbFirst(env, "SELECT * FROM halaqas WHERE id=?", [u.halaqa]);
      if (h) {
        const link = `https://t.me/${cfg(env).BOT_USERNAME}?start=h_${h.code}`;
        await sendMessage(env, chatId, `🔗 رابط الدعوة لحلقة «${esc(h.name)}»:\n${link}\n\nالرمز: <code>${h.code}</code>`);
      }
      return;
    }
    if (data === "h:leave") {
      await dbRun(env, "DELETE FROM halaqa_members WHERE halaqa=? AND tg_id=?", [u.halaqa, uid]);
      await dbUpdUser(env, uid, { halaqa: null });
      await halaqaMenu(env, chatId, uid, mid);
      return;
    }
    // --- الإعدادات
    if (data === "s:menu") {
      await settingsMenu(env, chatId, uid, mid);
      return;
    }
    if (data === "s:perday") {
      await editMessage(env, chatId, mid, "📖 كم آية تحفظ في اليوم؟",
        kb([[btn("3 آيات", { callback_data: "w:pd:3" }), btn("5 آيات", { callback_data: "w:pd:5" })],
            [btn("10 آيات", { callback_data: "w:pd:10" }), btn("15 آية", { callback_data: "w:pd:15" })],
            [btn("🏠 رجوع", { callback_data: "s:menu" })]]));
      return;
    }
    if (data === "s:rem") {
      await askReminder(env, chatId, mid, "hifz");
      return;
    }
    if (data === "s:surah") {
      await dbUpdUser(env, uid, { state: "surah" });
      await editMessage(env, chatId, mid, "📿 اكتب اسم السورة أو رقمها لتبدأ الورد منها:", kb([[btn("🏠 إلغاء", { callback_data: "m:menu" })]]));
      return;
    }
  } catch (e) {
    console.error("callback failed:", data, String(e && e.stack || e));
  }
}

// ---------- الورد ----------
async function askPlan(env, chatId, u, mid) {
  const sdata = u.sdata || {};
  const fresh = !sdata.onboard_done && !u.hifz_rem && !u.hifz_last;
  if (fresh) {
    await dbUpdUser(env, u.tg_id, { sdata: { onboard: true, onboard_done: true } });
    const txt = ("📖 <b>وردك اليومي</b>\nكم آية تحفظ في اليوم؟\n" +
      "(تقدر تغيّرها وقت ما تشاء من ⚙️ الإعدادات)");
    const rows = [[btn("3 آيات", { callback_data: "w:pd:3" }), btn("5 آيات", { callback_data: "w:pd:5" })],
                  [btn("10 آيات", { callback_data: "w:pd:10" }), btn("15 آية", { callback_data: "w:pd:15" })]];
    if (mid) await editMessage(env, chatId, mid, txt, kb(rows));
    else await sendMessage(env, chatId, txt, kb(rows));
    return;
  }
  const txt = await dayText(env, u);
  if (mid) await editMessage(env, chatId, mid, txt, dayKb(dayNums(u)));
  else await sendMessage(env, chatId, txt, dayKb(dayNums(u)));
}

async function askReminder(env, chatId, mid, kind) {
  const title = kind === "hifz" ? "⏰ متى يذكّرك البوت بورد الحفظ؟" : "⏰ متى يذكّرك البوت بورد الختمة؟";
  const p = kind === "hifz" ? "w:rem:" : "k:rem:";
  const rows = [[btn("🌅 6:00 صباحاً", { callback_data: p + "06:00" }), btn("🕛 12:00 ظهراً", { callback_data: p + "12:00" })],
                [btn("🌇 6:00 مساءً", { callback_data: p + "18:00" }), btn("🌙 9:00 مساءً", { callback_data: p + "21:00" })],
                [btn("🔇 بدون تذكير", { callback_data: p + "off" })]];
  if (mid) await editMessage(env, chatId, mid, title, kb(rows));
  else await sendMessage(env, chatId, title, kb(rows));
}

async function wDone(env, chatId, uid) {
  const u = await dbGetUser(env, uid);
  const t = today();
  if (u.hifz_last === t) {
    await sendMessage(env, chatId, "✅ سبق سجّلت وردك اليوم. ورد جديد يوصلك بكرة بإذن الله 🌿", mainKb());
    return;
  }
  const nums = dayNums(u);
  if (!nums.length) {
    await sendMessage(env, chatId, "🎉 ختمت ورد الحفظ كله!", mainKb());
    return;
  }
  let nxt = Math.min(TOTAL, (u.next_verse || 1) + nums.length);
  if (nxt >= TOTAL) nxt = TOTAL + 1;
  await dbUpdUser(env, uid, { next_verse: nxt, hifz_last: t });
  const [streak, pts] = await touchDone(env, u, 10, nums.length);
  const dest = await getAyah(env, Math.min(nxt, TOTAL));
  const refStr = dest ? refOfAyah(dest) : "";
  const txt = (`✅ <b>بارك الله فيك!</b>\nحفظت اليوم ${nums.length} آية.\n` +
    `🔥 سلسلتك: ${streak} يوم  •  +${pts} نقطة\n` +
    `🗺️ وصلت إلى: ${esc(refStr)}\n\n` +
    "🎯 جرّب تسميعها الآن بصوتك، أو ارجع بكرة للورد الجديد.");
  await sendMessage(env, chatId, txt, kb([[btn("🎯 تسميع ورد اليوم", { callback_data: "t:0" }), btn("🏠 القائمة", { callback_data: "m:menu" })]]));
}

async function surahChosen(env, chatId, u, text) {
  const sn = surahStartByName(text);
  if (!sn) {
    await sendMessage(env, chatId, "ما لقيت السورة. اكتب اسمها أو رقمها مرة ثانية (مثلاً: يس أو 36).");
    return;
  }
  const first = firstAyahOfSurah(sn);
  await dbUpdUser(env, u.tg_id, { next_verse: first, state: null });
  if (u.hifz_last === today()) await dbUpdUser(env, u.tg_id, { hifz_last: null });
  u.next_verse = first;
  u.hifz_last = null;
  if (!u.hifz_rem) {
    await askReminder(env, chatId, null, "hifz");
    return;
  }
  await sendMessage(env, chatId, `📿 تمام، وردك يبدأ من سورة ${esc(shortSurah(sn))}.`, mainKb());
  await sendMessage(env, chatId, await dayText(env, u), dayKb(dayNums(u)));
}

// ---------- التسميع ----------
async function tShow(env, chatId, uid, sdata, mid) {
  const q = sdata.q || [];
  const i = sdata.i || 0;
  if (!q.length || i >= q.length) {
    await tFinish(env, chatId, uid, sdata);
    return;
  }
  const n = q[i];
  const a = await getAyah(env, n);
  if (!a) return;
  const ws = a.t.split(/\s+/);
  const hint = ws.slice(0, Math.max(1, Math.min(4, ws.length))).join(" ");
  await dbUpdUser(env, uid, { state: "tasmi", sdata });
  const txt = (`🎯 <b>تسميع</b> (${i + 1} من ${q.length})\n` +
    `سورة ${esc(shortSurah(a.s))} — آية ${a.i}\n\n` +
    `أول الكلمات: ﴿${esc(hint)} …﴾\n\n` +
    "🎙️ أرسل تلاوتك رسالة صوتية، أو اكتب الآية كتابةً.\n" +
    "لا تحفظها الآن؟ اضغط أظهر الآية ثم اقرأها، وراجعها.");
  const rows = [[btn("👁 أظهر الآية", { callback_data: "t:show" }), btn("✍️ أكمل الآية", { callback_data: "t:fill" })],
                [btn("⏹ إنهاء التسميع", { callback_data: "t:end" })]];
  if (mid) await editMessage(env, chatId, mid, txt, kb(rows));
  else await sendMessage(env, chatId, txt, kb(rows));
}

async function sendTafsir(env, chatId, n, mid) {
  const a = await getAyah(env, n);
  if (!a) return;
  await sendChatAction(env, chatId, "typing");
  const tafsir = (await tafsirOf(env, n)) || "التفسير غير متوفر الآن.";
  const txt = (`💡 <b>آية وتدبر</b>\n` +
    `﴿${esc(a.t)}﴾\n` +
    `<b>سورة ${esc(shortSurah(a.s))} — آية ${a.i} • الجزء ${a.j}</b>\n\n` +
    `<b>التفسير الميسر:</b>\n${esc(tafsir.slice(0, 2500))}`);
  const rows = [[btn("💡 آية أخرى", { callback_data: "f:rand" }), btn("🔤 معنى كلمة", { callback_data: "f:word" })],
                [btn("🎧 تلاوة الآية", { callback_data: `f:audio:${n}` }), btn("🏠 القائمة", { callback_data: "m:menu" })]];
  if (mid) await editMessage(env, chatId, mid, txt, kb(rows));
  else await sendMessage(env, chatId, txt, kb(rows));
}

async function wordAnswer(env, chatId, u, text, sdata) {
  const n = sdata.n || ayahOfDay();
  const a = await getAyah(env, n);
  if (!a) return;
  await dbUpdUser(env, u.tg_id, { state: null, sdata: {} });
  await sendChatAction(env, chatId, "typing");
  const m = await aiWordMeaning(env, text, a.t, shortSurah(a.s));
  if (!m) {
    await sendMessage(env, chatId, "ما قدرت أجيب المعنى الآن، جرّب بعد شوي.", mainKb());
    return;
  }
  await sendMessage(env, chatId, `🔤 <b>معنى «${esc(text)}»</b>\nفي: ﴿${esc(a.t)}﴾\n\n${esc(m)}`,
    kb([[btn("💡 آية أخرى", { callback_data: "f:rand" }), btn("🏠 القائمة", { callback_data: "m:menu" })]]));
}

async function tasmiText(env, chatId, u, text, sdata) {
  const q = sdata.q || [];
  const i = sdata.i || 0;
  if (!q.length || i >= q.length) return;
  const n = q[i];
  const a = await getAyah(env, n);
  if (!a) return;
  const sim = similarity(text, a.t);
  await tasmiResult(env, chatId, u.tg_id, n, sdata, sim >= 0.85, Math.round(sim * 100), [], "");
}

async function tasmiVoice(env, chatId, u, voice, sdata) {
  const q = sdata.q || [];
  const i = sdata.i || 0;
  if (!q.length || i >= q.length) return;
  const n = q[i];
  const a = await getAyah(env, n);
  if (!a) return;
  await sendChatAction(env, chatId, "typing");
  const file = await tgDownloadFile(env, voice.file_id);
  if (!file || !file.bytes) {
    await sendMessage(env, chatId, "ما وصلني التسجيل، أعد إرساله.");
    return;
  }
  const res = await aiCheckRecitation(env, a.t, file.bytes, file.mime);
  if (!res) {
    await sendMessage(env, chatId, "🎙️ وصل الصوت، لكن ما قدرت أسمعه الآن. جرّب مرة ثانية بعد شوي أو اكتب الآية.");
    return;
  }
  const score = res.score === undefined ? 0 : res.score;
  if (score < 0) {
    await sendMessage(env, chatId, `🤔 ما سمعت تلاوة قرآنية واضحة في التسجيل.\n${esc(res.note || "")}\nأعد إرسال تلاوة الآية.`);
    return;
  }
  await tasmiResult(env, chatId, u.tg_id, n, sdata, score >= 85, score, res.wrong || [], res.note || "");
}

async function tasmiResult(env, chatId, uid, n, sdata, passed, score, wrong, note) {
  const a = await getAyah(env, n);
  if (!a) return;
  const u = await dbGetUser(env, uid);
  let weak = u.weak || [];
  let head;
  if (passed) {
    weak = dropWeak(weak, n);
    await dbUpdUser(env, uid, { weak });
    sdata.pass = (sdata.pass || 0) + 1;
    head = `✅ <b>أحسنت!</b> تسميعك صحيح (${score} من 100)`;
    if (note) head += `\n${esc(note)}`;
  } else {
    weak = addWeak(weak, n);
    await dbUpdUser(env, uid, { weak });
    const wl = wrong.length ? wrong.slice(0, 8).map((w) => `«${esc(w)}»`).join("، ") : "";
    head = `🔁 <b>أعد المحاولة</b> (النتيجة ${score} من 100)`;
    if (wl) head += `\nأخطأت في: ${wl}`;
    if (note) head += `\n${esc(note)}`;
  }
  const full = `<b>سورة ${esc(shortSurah(a.s))} — آية ${a.i}</b>\n﴿${esc(a.t)}﴾`;
  await dbUpdUser(env, uid, { sdata });
  const q = sdata.q || [];
  const i = sdata.i || 0;
  const more = i + 1 < q.length;
  if (passed) {
    const rows = more
      ? [[btn("➡️ الآية التالية", { callback_data: "t:next" })]]
      : [[btn("🏁 إنهاء التسميع", { callback_data: "t:end" })]];
    await sendMessage(env, chatId, `${head}\n\n${full}`, kb(rows));
  } else {
    const rows = [[btn("🔄 أعد التسميع", { callback_data: "t:retry" }), btn("➡️ تخطَّ الآية", { callback_data: "t:next" })]];
    await sendMessage(env, chatId, `${head}\n\n${full}`, kb(rows));
  }
}

async function tFinish(env, chatId, uid, sdata) {
  const passed = sdata.pass || 0;
  const q = sdata.q || [];
  await dbUpdUser(env, uid, { state: null, sdata: {} });
  if (passed) {
    const u = await dbGetUser(env, uid);
    let pts = 15 * passed + ((passed >= q.length && q.length) ? 10 : 0);
    const [streak, ptsOut] = await touchDone(env, u, pts);
    await sendMessage(env, chatId,
      `🏁 <b>انتهى التسميع</b>\nصحّ تسميعك ${passed} من ${q.length} آية.\n🔥 سلسلتك: ${streak} يوم  •  +${ptsOut} نقطة\n\nجزاك الله خيراً، وتقبّل منك.`,
      mainKb());
  } else {
    await sendMessage(env, chatId, "انتهى التسميع. لا بأس، المهم المحاولة 🌿\nجرّب آية وحدة بكرة وأرسلها صوتاً.", mainKb());
  }
}

async function fillAnswer(env, chatId, u, text, sdata) {
  const n = sdata.n;
  const rest = sdata.rest || "";
  const a = await getAyah(env, n);
  if (!a) return;
  const sim = similarity(text, rest);
  const passed = sim >= 0.8;
  if (passed) {
    const weak = dropWeak(u.weak || [], n);
    await dbUpdUser(env, u.tg_id, { weak, state: "tasmi", sdata: { q: sdata.q || [n], i: sdata.i || 0, pass: (sdata.pass || 0) + 1 } });
    const rows = [[btn("➡️ التالية", { callback_data: "t:next" })]];
    await sendMessage(env, chatId, `✅ <b>صح!</b> ﴿${esc(a.t)}﴾`, kb(rows));
  } else {
    const weak = addWeak(u.weak || [], n);
    await dbUpdUser(env, u.tg_id, { weak, state: "tasmi", sdata: { q: sdata.q || [n], i: sdata.i || 0, pass: sdata.pass || 0 } });
    await sendMessage(env, chatId, `❌ ليست هي. الصحيح: ﴿${esc(a.t)}﴾\n\nاقرأها مرة ثانية وجرّب تسميعها بصوتك 🎙️`,
      kb([[btn("🎯 سمّعها بصوتك", { callback_data: "t:retry" })]]));
  }
}

// ---------- الختمة ----------
async function khatmaShow(env, chatId, u, mid) {
  const start = u.khatma_start;
  if (!start) {
    const txt = ("🕋 <b>الختمة</b>\nخطة يومية تقرأ بها القرآن كاملاً.\nاختر المدة:\n" +
      "• 30 يوماً ≈ 20 صفحة يومياً\n• 60 يوماً ≈ 10 صفحات يومياً");
    const rows = [[btn("📚 30 يوماً", { callback_data: "k:set:30" }), btn("📚 60 يوماً", { callback_data: "k:set:60" })],
                  [btn("🏠 القائمة", { callback_data: "m:menu" })]];
    if (mid) await editMessage(env, chatId, mid, txt, kb(rows));
    else await sendMessage(env, chatId, txt, kb(rows));
    return;
  }
  const days = u.khatma_days || 30;
  let dIdx = diffDays(today(), start);
  if (dIdx >= days) {
    const txt = "🎉 <b>أتممت الختمة!</b> بارك الله فيك.\nهل تبدأ ختمة جديدة؟";
    const rows = [[btn("📚 30 يوماً", { callback_data: "k:set:30" }), btn("📚 60 يوماً", { callback_data: "k:set:60" })]];
    if (mid) await editMessage(env, chatId, mid, txt, kb(rows));
    else await sendMessage(env, chatId, txt, kb(rows));
    return;
  }
  if (dIdx < 0) dIdx = 0;
  const [a, b] = khatmaPages(dIdx, days);
  const j = juzOfPage(a);
  const doneToday = u.khatma_last === today();
  const txt = (`🕋 <b>ختمتك — اليوم ${dIdx + 1} من ${days}</b>\n` +
    `📖 صفحات اليوم: <b>${a}–${b}</b> (الجزء ${j})\n\n` +
    (doneToday ? "✅ سجّلت قراءة اليوم." : "اقرأها على راحتك، وسجّل عند الانتهاء."));
  const rows = [[btn("✅ قرأت اليوم", { callback_data: "k:done" })],
                [btn("📋 برنامجي", { callback_data: "k:plan" }), btn("⏰ تذكير", { callback_data: "k:askrem" })],
                [btn("🏠 القائمة", { callback_data: "m:menu" })]];
  if (mid) await editMessage(env, chatId, mid, txt, kb(rows));
  else await sendMessage(env, chatId, txt, kb(rows));
}

async function khatmaPlan(env, chatId, u) {
  const start = u.khatma_start;
  if (!start) return;
  const days = u.khatma_days || 30;
  const lines = [`📋 <b>برنامج الختمة (${days} يوماً)</b>`];
  const t = today();
  for (let i = 0; i < days; i++) {
    const [a, b] = khatmaPages(i, days);
    const d = addDays(start, i);
    const mark = d === t ? " ← اليوم" : (dayNum(d) < dayNum(t) ? " ✅" : "");
    lines.push(`يوم ${i + 1} (${d.slice(5, 7)}/${d.slice(8, 10)}): ${a}–${b}${mark}`);
  }
  let txt = lines.join("\n");
  if (txt.length > 4000) txt = lines.slice(0, Math.floor(days / 2)).join("\n") + "\n…";
  await sendMessage(env, chatId, txt);
}

async function kDone(env, chatId, u) {
  if (u.khatma_last === today()) {
    await sendMessage(env, chatId, "✅ سبق سجّلت قراءة اليوم.");
    return;
  }
  await dbUpdUser(env, u.tg_id, { khatma_last: today() });
  const [streak, pts] = await touchDone(env, u, 15, 0, 1);
  const days = u.khatma_days || 30;
  const dIdx = (u.khatma_start ? diffDays(today(), u.khatma_start) : 0) + 1;
  await sendMessage(env, chatId, `✅ <b>تقبّل الله!</b> أنجزت قراءة اليوم ${dIdx} من ${days}.\n🔥 سلسلتك: ${streak} يوم  •  +${pts} نقطة`,
    kb([[btn("🕋 الختمة", { callback_data: "k:day" }), btn("🏠 القائمة", { callback_data: "m:menu" })]]));
}

// ---------- النقاط ----------
async function pointsShow(env, chatId, uid, mid) {
  const u = await dbGetUser(env, uid);
  const s = weekStart();
  const rows = await dbAll(env,
    "SELECT e.tg_id, u.name, e.points FROM (" +
    "  SELECT tg_id, SUM(points) AS points FROM events WHERE day >= ? GROUP BY tg_id" +
    ") e JOIN users u ON u.tg_id=e.tg_id ORDER BY e.points DESC LIMIT 10", [s]);
  let lines = [];
  rows.forEach((r, idx) => {
    const i = idx + 1;
    const nm = r.tg_id === uid ? "أنت" : esc(r.name || "حافظ");
    const medal = i <= 3 ? ["🥇", "🥈", "🥉"][i - 1] : `${i}.`;
    lines.push(`${medal} ${nm} — ${r.points} نقطة`);
  });
  if (!lines.length) lines = ["لا نقاط بعد هذا الأسبوع."];
  const memorized = Math.max(0, (u.next_verse || 1) - 1);
  let kline = "لم تبدأ ختمة";
  if (u.khatma_start) {
    const dd = diffDays(today(), u.khatma_start);
    kline = `يوم ${Math.max(0, dd) + 1} من ${u.khatma_days || 30}`;
  }
  const txt = (`🏆 <b>نقاطك</b>\n` +
    `⭐ النقاط: ${u.points || 0}\n` +
    `🔥 السلسلة: ${u.streak || 0} يوم (أفضل: ${u.best || 0})\n` +
    `📖 حفظت: ${memorized} آية من 6236\n` +
    `🎯 للمراجعة: ${(u.weak || []).length} آية\n` +
    `🕋 الختمة: ${kline}\n\n` +
    `<b>لوحة الصدارة — هذا الأسبوع</b>\n` + lines.join("\n"));
  if (mid) {
    await editMessage(env, chatId, mid, txt, kb([[btn("🔄 تحديث", { callback_data: "p:me" }), btn("🏠 القائمة", { callback_data: "m:menu" })]]));
  } else {
    await sendMessage(env, chatId, txt, kb([[btn("🏠 القائمة", { callback_data: "m:menu" })]]));
  }
}

// ---------- الحلقات ----------
function randInt(n) {
  const arr = new Uint32Array(1);
  const limit = Math.floor(0xFFFFFFFF / n) * n;
  let x;
  do { crypto.getRandomValues(arr); x = arr[0]; } while (x >= limit);
  return x % n;
}
async function genCode(env) {
  for (let t = 0; t < 20; t++) {
    let code = "";
    for (let k = 0; k < 6; k++) code += CODE_CHARS[randInt(CODE_CHARS.length)];
    const exists = await dbFirst(env, "SELECT 1 FROM halaqas WHERE code=?", [code]);
    if (!exists) return code;
  }
  const b = new Uint8Array(3);
  crypto.getRandomValues(b);
  return Array.from(b).map((x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();
}

async function halaqaCreate(env, chatId, u, text) {
  const uid = u.tg_id;
  if (u.halaqa) {
    await sendMessage(env, chatId, "أنت في حلقة بالفعل. غادرها أولاً إذا أردت إنشاء غيرها.", mainKb());
    return;
  }
  const name = text.trim().slice(0, 60);
  const code = await genCode(env);
  await dbRun(env, "INSERT INTO halaqas(code, name, owner) VALUES (?,?,?)", [code, name, uid]);
  const row = await dbFirst(env, "SELECT id FROM halaqas WHERE code=?", [code]);
  const hid = row.id;
  await dbRun(env, "INSERT INTO halaqa_members(halaqa, tg_id) VALUES (?,?) ON CONFLICT(halaqa, tg_id) DO NOTHING", [hid, uid]);
  await dbUpdUser(env, uid, { halaqa: hid, state: null });
  const link = `https://t.me/${cfg(env).BOT_USERNAME}?start=h_${code}`;
  await sendMessage(env, chatId,
    `👥 <b>أنشأت حلقة «${esc(name)}»</b>\n` +
    `الرمز: <code>${code}</code>\n` +
    `رابط الدعوة:\n${link}\n\n` +
    `شارك الرابط مع أهلك وأصدقائك (حتى ${MAX_HALAQA} أعضاء)، ويصلكم تقرير كل خميس بتقدم كل واحد.`,
    mainKb());
}

async function halaqaMenu(env, chatId, uid, mid) {
  const u = await dbGetUser(env, uid);
  const hid = u.halaqa;
  if (!hid) {
    const txt = ("👥 <b>حلقتي</b>\nاجتمع مع أهلك أو أصدقائك على الحفظ.\n" +
      `حتى ${MAX_HALAQA} أعضاء، ويصلكم تقرير كل خميس بتقدم كل واحد.`);
    const rows = [[btn("➕ إنشاء حلقة", { callback_data: "h:new" }), btn("🔗 انضم برمز", { callback_data: "h:join" })],
                  [btn("🏠 القائمة", { callback_data: "m:menu" })]];
    if (mid) await editMessage(env, chatId, mid, txt, kb(rows));
    else await sendMessage(env, chatId, txt, kb(rows));
    return;
  }
  const h = await dbFirst(env, "SELECT * FROM halaqas WHERE id=?", [hid]);
  if (!h) {
    await dbUpdUser(env, uid, { halaqa: null });
    await halaqaMenu(env, chatId, uid, mid);
    return;
  }
  const mem = await dbAll(env,
    "SELECT m.tg_id, u.name FROM halaqa_members m JOIN users u ON u.tg_id=m.tg_id WHERE m.halaqa=? ORDER BY m.joined, m.rowid", [hid]);
  const s = weekStart();
  const lines = [];
  for (const m of mem) {
    const ev = (await dbFirst(env,
      "SELECT COALESCE(SUM(points),0) p, COALESCE(SUM(verses),0) v, COUNT(*) d FROM events WHERE tg_id=? AND day>=?",
      [m.tg_id, s])) || { p: 0, v: 0, d: 0 };
    const nm = m.tg_id === uid ? "أنت" : esc(m.name || "عضو");
    lines.push(`• ${nm}: ${ev.p} نقطة • ${ev.v} آية • ${ev.d} يوم`);
  }
  const txt = (`👥 <b>${esc(h.name)}</b> (${mem.length}/${MAX_HALAQA})\n` +
    `الرمز: <code>${h.code}</code>\n\n` +
    `<b>تقدم هذا الأسبوع</b>\n` + lines.join("\n"));
  const rows = [[btn("🔗 رابط الدعوة", { callback_data: "h:link" })],
                [btn("🔄 تحديث", { callback_data: "h:menu" }), btn("🚪 مغادرة", { callback_data: "h:leave" })],
                [btn("🏠 القائمة", { callback_data: "m:menu" })]];
  if (mid) await editMessage(env, chatId, mid, txt, kb(rows));
  else await sendMessage(env, chatId, txt, kb(rows));
}

async function halaqaJoin(env, chatId, uid, code) {
  code = String(code || "").trim().toUpperCase();
  const h = await dbFirst(env, "SELECT * FROM halaqas WHERE code=?", [code]);
  if (!h) {
    await sendMessage(env, chatId, "❌ ما فيه حلقة بهذا الرمز. تأكد من الرمز وجرّب مرة ثانية.", mainKb());
    return;
  }
  const u = await dbGetUser(env, uid);
  if (u.halaqa === h.id) {
    await dbUpdUser(env, uid, { state: null });
    await sendMessage(env, chatId, `أنت عضو في حلقة «${esc(h.name)}».`, mainKb());
    return;
  }
  if (u.halaqa) {
    await sendMessage(env, chatId, "أنت في حلقة أخرى. غادرها أولاً من 👥 حلقتي ثم انضم.", mainKb());
    return;
  }
  const cntRow = await dbFirst(env, "SELECT COUNT(*) AS c FROM halaqa_members WHERE halaqa=?", [h.id]);
  const cnt = cntRow ? cntRow.c : 0;
  if (cnt >= MAX_HALAQA) {
    await sendMessage(env, chatId, "الحلقة مكتملة (10 أعضاء). اطلب من صاحبها يوسّعها أو ينشئ غيرها.", mainKb());
    return;
  }
  await dbRun(env, "INSERT INTO halaqa_members(halaqa, tg_id) VALUES (?,?) ON CONFLICT(halaqa, tg_id) DO NOTHING", [h.id, uid]);
  await dbUpdUser(env, uid, { halaqa: h.id, state: null });
  await sendMessage(env, chatId, `✅ انضممت إلى حلقة «${esc(h.name)}».\nشوف أعضاءها وتقدمهم من 👥 حلقتي.`, mainKb());
  if (h.owner && h.owner !== uid) {
    try {
      await sendMessage(env, h.owner, `👥 عضو جديد انضم لحلقتك «${esc(h.name)}»: ${esc(u.name || "")}`);
    } catch (e) { /* ignore */ }
  }
}

// ---------- الإعدادات ----------
async function settingsMenu(env, chatId, uid, mid) {
  const u = await dbGetUser(env, uid);
  const rem = u.hifz_rem || "بدون";
  const krem = u.khatma_rem || "بدون";
  const dest = await getAyah(env, Math.min(u.next_verse || 1, TOTAL));
  const refStr = dest ? refOfAyah(dest) : "";
  const txt = (`⚙️ <b>إعداداتك</b>\n` +
    `📖 ورد الحفظ اليومي: ${u.per_day || 5} آيات\n` +
    `⏰ تذكير الورد: ${rem}\n` +
    `🕋 تذكير الختمة: ${krem}\n` +
    `🗺️ تبدأ الورد من: ${esc(refStr)}`);
  const rows = [[btn("📖 عدد الآيات", { callback_data: "s:perday" }), btn("⏰ تذكير الورد", { callback_data: "s:rem" })],
                [btn("📿 أبدأ من سورة", { callback_data: "s:surah" }), btn("🕋 تذكير الختمة", { callback_data: "k:askrem" })],
                [btn("🏠 القائمة", { callback_data: "m:menu" })]];
  if (mid) await editMessage(env, chatId, mid, txt, kb(rows));
  else await sendMessage(env, chatId, txt, kb(rows));
}

// ---------- المهام الدورية ----------
async function cronMinute(env) {
  const hmNow = currentHm();
  const users = (await dbAll(env, "SELECT * FROM users WHERE hifz_rem=? OR khatma_rem=?", [hmNow, hmNow])).map(hydrateUser);
  const t = today();
  for (const u of users) {
    try {
      if (u.hifz_rem === hmNow && u.hifz_last !== t && (u.next_verse || 1) <= TOTAL) {
        const txt = await dayText(env, u, "⏰ <b>حان وقت ورد اليوم</b>");
        await sendMessage(env, u.tg_id, txt, dayKb(dayNums(u)));
      }
      if (u.khatma_rem === hmNow && u.khatma_start && u.khatma_last !== t) {
        const days = u.khatma_days || 30;
        const dIdx = diffDays(t, u.khatma_start);
        if (dIdx >= 0 && dIdx < days) {
          const [a, b] = khatmaPages(dIdx, days);
          await sendMessage(env, u.tg_id,
            `⏰ <b>تذكير الختمة</b>\nاليوم ${dIdx + 1} من ${days}: صفحات ${a}–${b} (الجزء ${juzOfPage(a)}).`,
            kb([[btn("✅ قرأت اليوم", { callback_data: "k:done" })]]));
        }
      }
    } catch (e) {
      console.error("reminder failed for", u.tg_id, String(e));
    }
  }
}

async function weeklyHalaqaReports(env, force = false) {
  const t = today();
  const key = t;
  if (!force) {
    if (weekday(t) !== 3 || currentHour() !== 20) return 0;
    if ((await dbMetaGet(env, "last_halaqa_report")) === key) return 0;
  }
  const halaqas = await dbAll(env, "SELECT * FROM halaqas");
  const s = weekStart(t);
  let sent = 0;
  for (const h of halaqas) {
    const mem = await dbAll(env, "SELECT m.tg_id, u.name FROM halaqa_members m JOIN users u ON u.tg_id=m.tg_id WHERE m.halaqa=?", [h.id]);
    if (mem.length < 2) continue;
    const stats = [], lines = [];
    for (const m of mem) {
      const ev = (await dbFirst(env,
        "SELECT COALESCE(SUM(points),0) p, COALESCE(SUM(verses),0) v, COALESCE(SUM(khatma),0) k, COUNT(*) d FROM events WHERE tg_id=? AND day>=?",
        [m.tg_id, s])) || {};
      stats.push([ev.p || 0, m.tg_id]);
      lines.push(`• ${esc(m.name || "عضو")}: ${ev.v || 0} آية • ${ev.p || 0} نقطة • ${ev.d || 0} يوم`);
    }
    stats.sort((a, b) => (b[0] - a[0]) || (b[1] - a[1]));
    let top = null;
    if (stats.length && stats[0][0] > 0) {
      const found = mem.find((m) => m.tg_id === stats[0][1]);
      if (found) top = found.name;
    }
    let txt = `📊 <b>تقرير حلقة «${esc(h.name)}» الأسبوعي</b>\n` + lines.join("\n");
    if (top) txt += `\n\n🌟 الأكثر اجتهاداً: <b>${esc(top)}</b>`;
    for (const m of mem) {
      try {
        await sendMessage(env, m.tg_id, txt);
        sent++;
      } catch (e) { /* ignore */ }
    }
  }
  await dbMetaSet(env, "last_halaqa_report", key);
  return sent;
}

// ================== HTTP ==================
function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8" } });
}
function rootHtml(env) {
  const c = cfg(env);
  return "<html dir='rtl'><head><meta charset='utf-8'><title>رفيق القرآن</title></head>" +
    "<body style='font-family:sans-serif;text-align:center;padding:40px'>" +
    "<h1>رفيق القرآن</h1><p>بوت تلغرام للحفظ والمراجعة.</p>" +
    `<p><a href='https://t.me/${c.BOT_USERNAME}'>افتح البوت في تلغرام</a></p></body></html>`;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    let path = url.pathname.replace(/\/+$/, "");
    if (!path) path = "/";
    try {
      if (request.method === "GET" && path === "/") {
        return new Response(rootHtml(env), { headers: { "content-type": "text/html; charset=utf-8" } });
      }
      if (request.method === "GET" && path === "/health") {
        return jsonResponse({ ok: true, ayahs: TOTAL, bot: cfg(env).BOT_USERNAME });
      }
      if (request.method === "GET" && path === "/cron") {
        const c = cfg(env);
        const key = url.searchParams.get("key") || "";
        if (c.CRON_KEY && key !== c.CRON_KEY) return jsonResponse({ ok: false }, 403);
        const what = url.searchParams.get("what") || "minute";
        if (what === "weekly") {
          const n = await weeklyHalaqaReports(env, true);
          return jsonResponse({ ok: true, sent: n });
        }
        if (what === "setup") {
          const me = await tgGetMe(env);
          const uname = ((me || {}).result || {}).username;
          await tgSetCommands(env, COMMANDS);
          const hook = `${url.origin}/telegram/webhook`;
          const rw = await tgSetWebhook(env, hook, c.WEBHOOK_SECRET);
          return jsonResponse({ ok: true, username: uname || c.BOT_USERNAME, webhook: hook, setWebhook: rw });
        }
        await cronMinute(env);
        return jsonResponse({ ok: true });
      }
      if (request.method === "POST" && path === "/telegram/webhook") {
        const c = cfg(env);
        if (c.WEBHOOK_SECRET) {
          const got = request.headers.get("x-telegram-bot-api-secret-token") || "";
          if (got !== c.WEBHOOK_SECRET) return jsonResponse({ ok: false, error: "forbidden" }, 403);
        }
        let upd;
        try { upd = await request.json(); } catch (e) { return jsonResponse({ ok: false }, 400); }
        if (ctx && ctx.waitUntil) ctx.waitUntil(handleUpdate(env, upd));
        else await handleUpdate(env, upd);
        return jsonResponse({ ok: true });
      }
      return new Response("Not Found", { status: 404 });
    } catch (e) {
      console.error("fetch error", String(e && e.stack || e));
      return jsonResponse({ ok: false, error: String(e) }, 500);
    }
  },

  async scheduled(event, env, ctx) {
    try {
      await cronMinute(env);
      await weeklyHalaqaReports(env, false);
    } catch (e) {
      console.error("scheduled failed", String(e && e.stack || e));
    }
  },

  // للاختبارات المحلية فقط
  __test: { similarity, words, normalize, shortSurah, surahStartByName, khatmaPages, juzOfPage, firstAyahOfSurah, rangeOf, addWeak, dropWeak, mainKb, dayKb, mainText, ayahOfDay, today, currentHm, weekday, weekStart, khatmaPlanText: null },
};
