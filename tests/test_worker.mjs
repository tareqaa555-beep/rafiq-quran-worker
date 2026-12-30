// اختبار شامل: fetch handlers + محادثة البوت الكاملة مع D1 حقيقي (node:sqlite) وطلغرام/Gemini وهمي
import assert from "node:assert/strict";
import worker from "../worker.js";
import { loadDb, makeD1 } from "./helpers.mjs";

const db = loadDb();
const env = {
  DB: makeD1(db),
  BOT_TOKEN: "123456:TESTTOKEN",
  BOT_USERNAME: "Rafiqqwran_bot",
  ADMIN_TG: "980014796",
  WEBHOOK_SECRET: "rq-hook-test",
  CRON_KEY: "rq-cron-test",
  GEMINI_API_KEY: "test-key",
  GEMINI_MODEL: "gemini-3.1-flash-lite",
  TG_DRY: "0",
};

let tgCalls = [];
let aiCalls = [];
let tafsirCalls = 0;
let geminiReply = null;
const tafsirText = "تفسير ميسر تجريبي للآية";
const fileBytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);

const jsonRes = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });

globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.startsWith("https://api.telegram.org/bot")) {
    if (u.includes("/file/bot")) return new Response(fileBytes, { status: 200 });
    const method = u.split("/").pop();
    let body = null;
    try { body = init.body ? JSON.parse(init.body) : null; } catch (e) { body = null; }
    tgCalls.push({ method, body });
    if (method === "getMe") return jsonRes({ ok: true, result: { id: 1, username: "Rafiqqwran_bot" } });
    if (method === "getFile") return jsonRes({ ok: true, result: { file_path: "voice/file_1.oga" } });
    if (method === "sendMessage" || method === "editMessageText") return jsonRes({ ok: true, result: { message_id: 100, chat: { id: body ? body.chat_id : 0 } } });
    return jsonRes({ ok: true, result: {} });
  }
  if (u.includes("generativelanguage.googleapis.com")) {
    let body = null;
    try { body = JSON.parse(init.body); } catch (e) { body = null; }
    const model = (u.match(/models\/([^:]+):generateContent/) || [])[1] || "";
    aiCalls.push({ model, body });
    const txt = typeof geminiReply === "function" ? geminiReply(body) : geminiReply;
    if (txt === null || txt === undefined) return jsonRes({ error: { message: "mock failure" } }, 500);
    return jsonRes({ candidates: [{ content: { parts: [{ text: txt }] } }] });
  }
  if (u.includes("api.alquran.cloud")) {
    tafsirCalls++;
    return jsonRes({ data: { text: tafsirText } });
  }
  throw new Error("unexpected fetch: " + u);
};

function makeCtx() {
  const tasks = [];
  return {
    waitUntil(p) { tasks.push(p); },
    async done() { await Promise.all(tasks.splice(0)); },
  };
}

let updateSeq = 1;
function msgUpdate(uid, text, extra = {}) {
  const message = {
    message_id: updateSeq,
    from: { id: uid, first_name: extra.first_name || "طارق", last_name: extra.last_name || "" },
    chat: { id: uid, type: "private" },
    date: Math.floor(Date.now() / 1000),
    text,
  };
  if (extra.voice) message.voice = extra.voice;
  return { update_id: updateSeq++, message };
}
function cbUpdate(uid, data) {
  return {
    update_id: updateSeq++,
    callback_query: {
      id: "cb" + updateSeq,
      from: { id: uid, first_name: "طارق" },
      message: { message_id: 50, chat: { id: uid } },
      data,
    },
  };
}
async function sendUpdate(upd, secret = env.WEBHOOK_SECRET, envObj = env) {
  tgCalls = [];
  const c = makeCtx();
  const res = await worker.fetch(new Request("https://rafiq-quran.example/telegram/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": secret },
    body: JSON.stringify(upd),
  }), envObj, c);
  const body = await res.json();
  await c.done();
  return { status: res.status, body };
}
async function httpGet(path, envObj = env) {
  const c = makeCtx();
  const res = await worker.fetch(new Request("https://rafiq-quran.example" + path), envObj, c);
  await c.done();
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch (e) { body = text; }
  return { status: res.status, body };
}
const sentMessages = () => tgCalls.filter((c) => c.method === "sendMessage").map((c) => c.body);
const edits = () => tgCalls.filter((c) => c.method === "editMessageText").map((c) => c.body);
function lastSend() { const a = sentMessages(); assert.ok(a.length > 0, "expected sendMessage"); return a[a.length - 1]; }
function lastEdit() { const a = edits(); assert.ok(a.length > 0, "expected editMessageText"); return a[a.length - 1]; }
const userRow = (uid) => db.prepare("SELECT * FROM users WHERE tg_id=?").get(uid);
const userSdata = (uid) => JSON.parse(userRow(uid).sdata || "{}");
const userWeak = (uid) => JSON.parse(userRow(uid).weak || "[]");

let checks = 0;
const ok = (name) => { checks++; console.log("ok -", name); };

// ---------- 1) HTTP ----------
{
  const r = await httpGet("/health");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true, ayahs: 6236, bot: "Rafiqqwran_bot" });
  assert.equal((await httpGet("/cron")).status, 403);
  assert.equal((await httpGet("/cron?key=wrong")).status, 403);
  const c = await httpGet("/cron?key=rq-cron-test");
  assert.equal(c.status, 200);
  assert.deepEqual(c.body, { ok: true });
  const root = await httpGet("/");
  assert.equal(root.status, 200);
  assert.match(root.body, /https:\/\/t\.me\/Rafiqqwran_bot/);
  assert.equal((await httpGet("/nope")).status, 404);
  ok("GET /health و /cron (403/200) و / و 404");
}
{
  const r = await sendUpdate(msgUpdate(1001, "/start"), "bad-secret");
  assert.equal(r.status, 403);
  const badReq = await worker.fetch(new Request("https://rafiq-quran.example/telegram/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": "rq-hook-test" },
    body: "not json",
  }), env, makeCtx());
  assert.equal(badReq.status, 400);
  ok("الويبهوك: سر خاطئ 403 و JSON غير صالح 400");
}

// ---------- 2) /start ----------
{
  const r = await sendUpdate(msgUpdate(1001, "/start"));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true });
  const m = lastSend();
  assert.match(m.text, /🕌 <b>رفيق القرآن<\/b>/);
  assert.match(m.text, /ابدأ بوردك اليومي من 📖 <b>ورد اليوم<\/b>/);
  assert.equal(m.parse_mode, "HTML");
  assert.equal(JSON.parse(m.reply_markup).inline_keyboard.length, 4);
  assert.equal(userRow(1001).name, "طارق");
  ok("/start يرحب ويسجّل المستخدم");
}

// ---------- 3) الورد ----------
{
  await sendUpdate(cbUpdate(1001, "w:day"));
  const e = lastEdit();
  assert.match(e.text, /📖 <b>وردك اليومي<\/b>/);
  assert.match(e.reply_markup, /w:pd:15/);
  assert.deepEqual(userSdata(1001), { onboard: true, onboard_done: true });
  ok("w:day: شاشة أول مرة (onboarding)");
}
{
  await sendUpdate(cbUpdate(1001, "w:pd:5"));
  const e = lastEdit();
  assert.match(e.text, /⏰ متى يذكّرك البوت بورد الحفظ؟/);
  assert.match(e.reply_markup, /w:rem:06:00/);
  ok("w:pd:5 يحفظ عدد الآيات ويسأل عن التذكير");
}
{
  await sendUpdate(cbUpdate(1001, "w:rem:06:00"));
  const e = lastEdit();
  assert.match(e.text, /^📖 <b>ورد اليوم<\/b>\n<b>سورة الفاتحة<\/b>/);
  assert.match(e.text, /<b>1\.<\/b> /);
  assert.match(e.text, /<b>5\.<\/b> /);
  assert.doesNotMatch(e.text, /<b>6\.<\/b>/);
  const row = userRow(1001);
  assert.equal(row.hifz_rem, "06:00");
  assert.equal(row.state, null);
  assert.equal(row.per_day, 5);
  ok("w:rem:06:00 يحفظ التذكير ويعرض ورد اليوم (5 آيات)");
}
{
  await sendUpdate(cbUpdate(1001, "w:done"));
  const m = lastSend();
  assert.match(m.text, /✅ <b>بارك الله فيك!<\/b>/);
  assert.match(m.text, /حفظت اليوم 5 آية/);
  assert.match(m.text, /🔥 سلسلتك: 1 يوم  •  \+10 نقطة/);
  assert.match(m.text, /🗺️ وصلت إلى: الفاتحة 6/);
  const row = userRow(1001);
  assert.equal(row.next_verse, 6);
  assert.equal(row.points, 10);
  assert.equal(row.streak, 1);
  assert.equal(row.best, 1);
  assert.equal(row.hifz_last, worker.__test.today());
  const ev = db.prepare("SELECT * FROM events WHERE tg_id=?").get(1001);
  assert.equal(ev.points, 10);
  assert.equal(ev.verses, 5);
  ok("w:done يسجّل الحفظ والنقاط والسلسلة");
}
{
  await sendUpdate(cbUpdate(1001, "w:done"));
  assert.match(lastSend().text, /✅ سبق سجّلت وردك اليوم/);
  ok("w:done ثانية: لا يكرر التسجيل");
}
{
  await sendUpdate(cbUpdate(1001, "w:audio"));
  assert.ok(tgCalls.some((c) => c.method === "sendChatAction" && c.body.action === "upload_audio"));
  const audios = tgCalls.filter((c) => c.method === "sendAudio").map((c) => c.body);
  assert.equal(audios.length, 5);
  assert.match(audios[0].audio, /\/ar\.alafasy\/6\.mp3$/);
  assert.match(audios[0].caption, /سورة الفاتحة — آية 6 • مشاري العفاسي/);
  assert.match(audios[4].audio, /\/ar\.alafasy\/10\.mp3$/);
  ok("w:audio يرسل 5 تلاوات بروابط islamic.network");
}

// ---------- 4) التسميع ----------
{
  await sendUpdate(cbUpdate(1001, "t:0"));
  const e = lastEdit();
  assert.match(e.text, /🎯 <b>تسميع<\/b> \(1 من 5\)/);
  assert.match(e.text, /سورة الفاتحة — آية 6/);
  assert.match(e.text, /أول الكلمات: ﴿/);
  const sd = userSdata(1001);
  assert.deepEqual(sd.q, [6, 7, 8, 9, 10]);
  assert.equal(sd.i, 0);
  assert.equal(sd.pass, 0);
  assert.equal(userRow(1001).state, "tasmi");
  ok("t:0 يبدأ التسميع على آيات الورد");
}
{
  await sendUpdate(cbUpdate(1001, "t:show"));
  const m = lastSend();
  assert.match(m.text, /<b>سورة الفاتحة — آية 6<\/b>\n﴿/);
  ok("t:show يعرض الآية كاملة");
}
{
  await sendUpdate(cbUpdate(1001, "t:fill"));
  const m = lastSend();
  assert.match(m.text, /✍️ <b>أكمل الآية<\/b> \(سورة الفاتحة — 6\)/);
  assert.match(m.text, /اكتب بقية الآية:/);
  assert.equal(userRow(1001).state, "fill");
  const sd = userSdata(1001);
  assert.ok(sd.rest.length > 0);
  assert.equal(sd.n, 6);
  // إجابة صحيحة
  await sendUpdate(msgUpdate(1001, sd.rest));
  assert.match(lastSend().text, /✅ <b>صح!<\/b> ﴿/);
  assert.equal(userRow(1001).state, "tasmi");
  assert.equal(userSdata(1001).pass, 1);
  ok("t:fill ثم إجابة صحيحة");
}
{
  await sendUpdate(cbUpdate(1001, "t:fill"));
  const sd = userSdata(1001);
  await sendUpdate(msgUpdate(1001, "كلام خطأ تماماً"));
  const m = lastSend();
  assert.match(m.text, /❌ ليست هي\. الصحيح: ﴿/);
  assert.match(m.reply_markup, /🎯 سمّعها بصوتك/);
  assert.match(m.reply_markup, /t:retry/);
  assert.deepEqual(userWeak(1001), [6]);
  assert.equal(userRow(1001).state, "tasmi");
  ok("t:fill ثم إجابة خاطئة تضاف لقائمة المراجعة");
}
{
  // التسميع الكتابي: خطأ ثم صح
  await sendUpdate(msgUpdate(1001, "كلام غير صحيح للآية"));
  let m = lastSend();
  assert.match(m.text, /🔁 <b>أعد المحاولة<\/b> \(النتيجة \d+ من 100\)/);
  assert.match(m.text, /<b>سورة الفاتحة — آية 6<\/b>/);
  assert.deepEqual(userWeak(1001), [6]);
  const ayah6 = db.prepare("SELECT text FROM quran WHERE n=6").get().text;
  await sendUpdate(msgUpdate(1001, ayah6));
  m = lastSend();
  assert.match(m.text, /✅ <b>أحسنت!<\/b> تسميعك صحيح \(100 من 100\)/);
  assert.deepEqual(userWeak(1001), []);
  assert.equal(userSdata(1001).pass, 2);
  ok("التسميع الكتابي: خطأ يضيف للمراجعة وصحيح يزيلها (100/100)");
}
{
  await sendUpdate(cbUpdate(1001, "t:next"));
  const e = lastEdit();
  assert.match(e.text, /🎯 <b>تسميع<\/b> \(2 من 5\)/);
  assert.match(e.text, /سورة الفاتحة — آية 7/);
  ok("t:next ينتقل للآية التالية");
}
{
  await sendUpdate(cbUpdate(1001, "t:end"));
  const m = lastSend();
  assert.match(m.text, /🏁 <b>انتهى التسميع<\/b>\nصحّ تسميعك 2 من 5 آية\./);
  assert.match(m.text, /🔥 سلسلتك: 1 يوم  •  \+30 نقطة/);
  const row = userRow(1001);
  assert.equal(row.state, null);
  assert.deepEqual(userSdata(1001), {});
  assert.equal(row.points, 40);
  ok("t:end ينهي التسميع ويضيف 15 نقطة لكل آية ناجحة");
}

// ---------- 5) التفسير ومعنى الكلمة ----------
{
  tafsirCalls = 0;
  await sendUpdate(cbUpdate(1001, "f:day"));
  assert.ok(tgCalls.some((c) => c.method === "sendChatAction" && c.body.action === "typing"));
  const m = lastSend();
  assert.match(m.text, /💡 <b>آية وتدبر<\/b>/);
  assert.match(m.text, /<b>التفسير الميسر:<\/b>\nتفسير ميسر تجريبي للآية/);
  assert.ok(m.text.includes(tafsirText));
  assert.equal(db.prepare("SELECT COUNT(*) c FROM tafsir").get().c, 1);
  assert.equal(tafsirCalls, 1);
  await sendUpdate(cbUpdate(1001, "f:day"));
  assert.equal(tafsirCalls, 1); // من الكاش
  ok("f:day يجلب التفسير ويخزنه في tafsir ثم يستخدم الكاش");
}
{
  await sendUpdate(cbUpdate(1001, "f:word"));
  let m = lastSend();
  assert.match(m.text, /🔤 اكتب الكلمة التي تريد معناها في آية اليوم/);
  assert.equal(userRow(1001).state, "word");
  geminiReply = "الرحمن: ذو الرحمة الواسعة.";
  aiCalls = [];
  await sendUpdate(msgUpdate(1001, "الرحمن"));
  m = lastSend();
  assert.match(m.text, /🔤 <b>معنى «الرحمن»<\/b>/);
  assert.match(m.text, /ذو الرحمة الواسعة/);
  assert.equal(userRow(1001).state, null);
  assert.equal(aiCalls.length, 1);
  assert.equal(aiCalls[0].model, "gemini-3.1-flash-lite");
  assert.match(aiCalls[0].body.systemInstruction.parts[0].text, /معلم قرآن ميسّر/);
  assert.match(aiCalls[0].body.contents[0].parts[0].text, /الرحمن/);
  assert.equal(aiCalls[0].body.generationConfig.temperature, 0.3);
  ok("معنى كلمة عبر Gemini (gemini-3.1-flash-lite)");
}
{
  // بدون مفتاح Gemini
  const envNoAi = Object.assign({}, env, { GEMINI_API_KEY: "" });
  await sendUpdate(cbUpdate(1001, "f:word"), env.WEBHOOK_SECRET, envNoAi);
  await sendUpdate(msgUpdate(1001, "العالمين"), env.WEBHOOK_SECRET, envNoAi);
  assert.match(lastSend().text, /ما قدرت أجيب المعنى الآن، جرّب بعد شوي\./);
  ok("غياب GEMINI_API_KEY يرجع رسالة العذر");
}

// ---------- 6) التسميع الصوتي ----------
{
  await sendUpdate(cbUpdate(1001, "t:0"));
  assert.equal(userRow(1001).state, "tasmi");
  // نجاح 92
  geminiReply = JSON.stringify({ score: 92, wrong: [], missing: false, note: "تلاوة جيدة" });
  aiCalls = [];
  await sendUpdate(msgUpdate(1001, "", { voice: { file_id: "FILE1", duration: 3 } }));
  let m = lastSend();
  assert.match(m.text, /✅ <b>أحسنت!<\/b> تسميعك صحيح \(92 من 100\)/);
  assert.match(m.text, /تلاوة جيدة/);
  assert.equal(aiCalls.length, 1);
  assert.equal(aiCalls[0].model, "gemini-3.1-flash-lite");
  const part = aiCalls[0].body.contents[0].parts[0];
  assert.equal(part.inlineData.mimeType, "audio/ogg");
  assert.equal(part.inlineData.data, Buffer.from(fileBytes).toString("base64"));
  assert.equal(aiCalls[0].body.generationConfig.responseMimeType, "application/json");
  assert.ok(tgCalls.some((c) => c.method === "getFile" && c.body.file_id === "FILE1"));
  assert.equal(userSdata(1001).pass, 1);
  ok("تسميع صوتي: getFile + تنزيل الملف + Gemini JSON (92/100)");
}
{
  geminiReply = JSON.stringify({ score: -1, wrong: [], missing: true, note: "الصوت غير واضح" });
  await sendUpdate(msgUpdate(1001, "", { voice: { file_id: "FILE2" } }));
  const m = lastSend();
  assert.match(m.text, /🤔 ما سمعت تلاوة قرآنية واضحة في التسجيل\.\nالصوت غير واضح\nأعد إرسال تلاوة الآية\./);
  ok("تسميع صوتي: score=-1 رسالة واضحة");
}
{
  geminiReply = JSON.stringify({ score: 50, wrong: ["استقيم", "الصراط"], missing: false, note: "راجع الكلمات" });
  await sendUpdate(msgUpdate(1001, "", { voice: { file_id: "FILE3" } }));
  const m = lastSend();
  assert.match(m.text, /🔁 <b>أعد المحاولة<\/b> \(النتيجة 50 من 100\)/);
  assert.match(m.text, /أخطأت في: «استقيم»، «الصراط»/);
  assert.match(m.text, /راجع الكلمات/);
  assert.deepEqual(userWeak(1001), [6]);
  ok("تسميع صوتي: رسوب 50 يضيف للمراجعة مع الكلمات الخاطئة");
}
{
  geminiReply = null; // فشل النموذجين
  aiCalls = [];
  await sendUpdate(msgUpdate(1001, "", { voice: { file_id: "FILE4" } }));
  assert.equal(aiCalls.length, 2);
  assert.deepEqual(aiCalls.map((c) => c.model), ["gemini-3.1-flash-lite", "gemini-2.5-flash"]);
  assert.match(lastSend().text, /🎙️ وصل الصوت، لكن ما قدرت أسمعه الآن\. جرّب مرة ثانية بعد شوي أو اكتب الآية\./);
  ok("فشل Gemini: fallback إلى gemini-2.5-flash ثم رسالة العذر");
}
{
  await sendUpdate(cbUpdate(1001, "t:end"));
  const m = lastSend();
  assert.match(m.text, /🏁 <b>انتهى التسميع<\/b>\nصحّ تسميعك 1 من 5 آية\./);
  assert.match(m.text, /\+15 نقطة/);
  assert.equal(userRow(1001).points, 55);
  assert.equal(userRow(1001).state, null);
  ok("t:end بعد الصوتي: +15 نقطة (المجموع 55)");
}

// ---------- 7) الختمة ----------
{
  await sendUpdate(cbUpdate(1001, "k:day"));
  assert.match(lastEdit().text, /🕋 <b>الختمة<\/b>/);
  await sendUpdate(cbUpdate(1001, "k:set:30"));
  assert.match(lastEdit().text, /⏰ متى يذكّرك البوت بورد الختمة؟/);
  const row = userRow(1001);
  assert.equal(row.khatma_start, worker.__test.today());
  assert.equal(row.khatma_days, 30);
  await sendUpdate(cbUpdate(1001, "k:rem:21:00"));
  let e = lastEdit();
  assert.match(e.text, /🕋 <b>ختمتك — اليوم 1 من 30<\/b>/);
  assert.match(e.text, /📖 صفحات اليوم: <b>1–20<\/b> \(الجزء 1\)/);
  assert.match(e.text, /اقرأها على راحتك، وسجّل عند الانتهاء\./);
  assert.equal(userRow(1001).khatma_rem, "21:00");
  await sendUpdate(cbUpdate(1001, "k:done"));
  let m = lastSend();
  assert.match(m.text, /✅ <b>تقبّل الله!<\/b> أنجزت قراءة اليوم 1 من 30\./);
  assert.match(m.text, /\+15 نقطة/);
  assert.equal(userRow(1001).khatma_last, worker.__test.today());
  assert.equal(userRow(1001).points, 70);
  await sendUpdate(cbUpdate(1001, "k:done"));
  assert.equal(lastSend().text, "✅ سبق سجّلت قراءة اليوم.");
  await sendUpdate(cbUpdate(1001, "k:plan"));
  m = lastSend();
  assert.match(m.text, /📋 <b>برنامج الختمة \(30 يوماً\)<\/b>/);
  assert.match(m.text, /يوم 1 \(\d\d\/\d\d\): 1–20 ← اليوم/);
  assert.match(m.text, /يوم 2 \(\d\d\/\d\d\): 21–40/);
  ok("الختمة: اختيار 30 يوماً، تذكير، تسجيل القراءة، البرنامج");
}

// ---------- 8) النقاط والإعدادات ----------
{
  await sendUpdate(cbUpdate(1001, "p:me"));
  const e = lastEdit();
  assert.match(e.text, /🏆 <b>نقاطك<\/b>/);
  assert.match(e.text, /⭐ النقاط: 70/);
  assert.match(e.text, /🔥 السلسلة: 1 يوم \(أفضل: 1\)/);
  assert.match(e.text, /📖 حفظت: 5 آية من 6236/);
  assert.match(e.text, /🎯 للمراجعة: 1 آية/);
  assert.match(e.text, /🕋 الختمة: يوم 1 من 30/);
  assert.match(e.text, /🥇 أنت — 70 نقطة/);
  assert.match(e.text, /<b>لوحة الصدارة — هذا الأسبوع<\/b>/);
  ok("p:me: النقاط والسلسلة والحفظ والمراجعة ولوحة الصدارة");
}
{
  await sendUpdate(cbUpdate(1001, "s:menu"));
  const e = lastEdit();
  assert.match(e.text, /⚙️ <b>إعداداتك<\/b>/);
  assert.match(e.text, /📖 ورد الحفظ اليومي: 5 آيات/);
  assert.match(e.text, /⏰ تذكير الورد: 06:00/);
  assert.match(e.text, /🕋 تذكير الختمة: 21:00/);
  assert.match(e.text, /🗺️ تبدأ الورد من: الفاتحة 6/);
  ok("s:menu يعرض الإعدادات");
}
{
  await sendUpdate(cbUpdate(1001, "s:perday"));
  assert.match(lastEdit().text, /📖 كم آية تحفظ في اليوم؟/);
  // اختيار سورة الكهف
  await sendUpdate(cbUpdate(1001, "s:surah"));
  assert.match(lastEdit().text, /📿 اكتب اسم السورة أو رقمها لتبدأ الورد منها:/);
  assert.equal(userRow(1001).state, "surah");
  await sendUpdate(msgUpdate(1001, "الكهف"));
  const sents = sentMessages();
  assert.ok(sents.some((b) => /📿 تمام، وردك يبدأ من سورة الكهف\./.test(b.text)));
  const dayMsg = sents.find((b) => /^📖 <b>ورد اليوم<\/b>/.test(b.text));
  assert.ok(dayMsg, "day text");
  assert.match(dayMsg.text, /<b>سورة الكهف<\/b>/);
  assert.match(dayMsg.text, /<b>1\.<\/b> /);
  assert.match(dayMsg.text, /<b>5\.<\/b> /);
  assert.equal(userRow(1001).next_verse, 2141);
  assert.equal(userRow(1001).state, null);
  ok("s:surah + اسم السورة: الكهف تبدأ من الآية 2141");
}
{
  await sendUpdate(cbUpdate(1001, "s:surah"));
  await sendUpdate(msgUpdate(1001, "ككك"));
  assert.match(lastSend().text, /ما لقيت السورة\. اكتب اسمها أو رقمها مرة ثانية \(مثلاً: يس أو 36\)\./);
  assert.equal(userRow(1001).state, "surah");
  await sendUpdate(msgUpdate(1001, "36"));
  assert.ok(sentMessages().some((b) => /📿 تمام، وردك يبدأ من سورة يس\./.test(b.text)));
  assert.equal(userRow(1001).next_verse, 3706);
  ok("surah: اسم غير موجود ثم رقم 36 (يس 3706)");
}

// ---------- 9) القوائم والأوامر ----------
{
  await sendUpdate(msgUpdate(1001, "/menu"));
  assert.match(lastSend().text, /🕌 <b>رفيق القرآن<\/b>/);
  assert.match(lastSend().text, /🔥 سلسلتك: 1 يوم/);
  await sendUpdate(msgUpdate(1001, "/help"));
  assert.match(lastSend().text, /🕌 <b>رفيق القرآن<\/b>/);
  await sendUpdate(msgUpdate(1001, "/id"));
  assert.equal(lastSend().text, "معرّفك: <code>1001</code>");
  await sendUpdate(msgUpdate(1001, "/start"));
  assert.match(lastSend().text, /🕌 <b>رفيق القرآن<\/b>/);
  assert.doesNotMatch(lastSend().text, /ابدأ بوردك اليومي/); // ليس مستخدماً جديداً الآن
  await sendUpdate(cbUpdate(1001, "m:menu"));
  assert.match(lastEdit().text, /اختر من القائمة:/);
  ok("الأوامر /menu /help /id /start و m:menu");
}
{
  await sendUpdate(msgUpdate(1001, "", { voice: { file_id: "X" } }));
  assert.match(lastSend().text, /🎙️ للاستماع والتسميع اضغط 🎯 تسميع من القائمة\./);
  await sendUpdate(msgUpdate(1001, "مرحبا"));
  assert.match(lastSend().text, /اختر من القائمة:/);
  ok("صوت خارج التسميع ونص عادي يرجعان للقائمة");
}

// ---------- 10) الحلقات ----------
let halaqaCode = null;
{
  await sendUpdate(msgUpdate(1002, "/start", { first_name: "سالم" }));
  assert.match(lastSend().text, /🕌 <b>رفيق القرآن<\/b>/);
  assert.equal(userRow(1002).name, "سالم");
  await sendUpdate(cbUpdate(1001, "h:menu"));
  assert.match(lastEdit().text, /👥 <b>حلقتي<\/b>/);
  assert.match(lastEdit().reply_markup, /h:new/);
  await sendUpdate(cbUpdate(1001, "h:new"));
  assert.match(lastEdit().text, /👥 اكتب اسماً لحلقتك/);
  assert.equal(userRow(1001).state, "halaqa_name");
  await sendUpdate(msgUpdate(1001, "حلقة التجربة"));
  const m = lastSend();
  assert.match(m.text, /👥 <b>أنشأت حلقة «حلقة التجربة»<\/b>/);
  const mm = /الرمز: <code>([A-Z0-9]{6})<\/code>/.exec(m.text);
  assert.ok(mm, "code");
  halaqaCode = mm[1];
  assert.match(m.text, new RegExp(`https://t\\.me/Rafiqqwran_bot\\?start=h_${halaqaCode}`));
  const h = db.prepare("SELECT * FROM halaqas WHERE code=?").get(halaqaCode);
  assert.equal(h.name, "حلقة التجربة");
  assert.equal(h.owner, 1001);
  assert.equal(userRow(1001).halaqa, h.id);
  assert.equal(userRow(1001).state, null);
  assert.equal(db.prepare("SELECT COUNT(*) c FROM halaqa_members WHERE halaqa=?").get(h.id).c, 1);
  ok("h:new + اسم الحلقة: إنشاء برمز 6 أحرف ورابط دعوة");
}
{
  await sendUpdate(cbUpdate(1001, "h:menu"));
  let e = lastEdit();
  assert.match(e.text, /👥 <b>حلقة التجربة<\/b> \(1\/10\)/);
  assert.match(e.text, new RegExp(`الرمز: <code>${halaqaCode}<\/code>`));
  assert.match(e.text, /• أنت: 70 نقطة • 5 آية • 1 يوم/);
  // انضمام سالم عبر /start h_CODE
  await sendUpdate(msgUpdate(1002, "/start h_" + halaqaCode, { first_name: "سالم" }));
  const sents = sentMessages();
  assert.ok(sents.some((b) => b.chat_id === 1002 && /✅ انضممت إلى حلقة «حلقة التجربة»\./.test(b.text)));
  assert.ok(sents.some((b) => b.chat_id === 1001 && /👥 عضو جديد انضم لحلقتك «حلقة التجربة»: سالم/.test(b.text)));
  assert.ok(sents.some((b) => b.chat_id === 1002 && /🕌 <b>رفيق القرآن<\/b>/.test(b.text)));
  assert.equal(userRow(1002).halaqa, userRow(1001).halaqa);
  // /start لنفس الرمز مرة ثانية
  await sendUpdate(msgUpdate(1002, "/start h_" + halaqaCode, { first_name: "سالم" }));
  assert.ok(sentMessages().some((b) => /أنت عضو في حلقة «حلقة التجربة»\./.test(b.text)));
  await sendUpdate(cbUpdate(1001, "h:menu"));
  e = lastEdit();
  assert.match(e.text, /\(2\/10\)/);
  assert.match(e.text, /• سالم: 0 نقطة • 0 آية • 0 يوم/);
  ok("الانضمام برابط h_، تحديث القائمة، إشعار صاحب الحلقة، ومنع التكرار");
}
{
  await sendUpdate(cbUpdate(1001, "h:link"));
  const m = lastSend();
  assert.match(m.text, new RegExp(`🔗 رابط الدعوة لحلقة «حلقة التجربة»:\\nhttps://t\\.me/Rafiqqwran_bot\\?start=h_${halaqaCode}\\n\\nالرمز: <code>${halaqaCode}<\/code>`));
  ok("h:link يعيد رابط الدعوة");
}
{
  tgCalls = [];
  const r = await httpGet("/cron?key=rq-cron-test&what=weekly");
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.equal(r.body.sent, 2);
  const reports = sentMessages();
  assert.equal(reports.length, 2);
  assert.match(reports[0].text, /📊 <b>تقرير حلقة «حلقة التجربة» الأسبوعي<\/b>/);
  assert.match(reports[0].text, /• طارق: 5 آية • 70 نقطة • 1 يوم/);
  assert.match(reports[0].text, /• سالم: 0 آية • 0 نقطة • 0 يوم/);
  assert.match(reports[0].text, /🌟 الأكثر اجتهاداً: <b>طارق<\/b>/);
  assert.equal(db.prepare("SELECT v FROM meta WHERE k='last_halaqa_report'").get().v, worker.__test.today());
  ok("/cron?what=weekly: تقرير أسبوعي لكل عضو مع الأكثر اجتهاداً");
}
{
  await sendUpdate(cbUpdate(1002, "h:leave"));
  assert.match(lastEdit().text, /👥 <b>حلقتي<\/b>/);
  assert.equal(userRow(1002).halaqa, null);
  assert.equal(db.prepare("SELECT COUNT(*) c FROM halaqa_members").get().c, 1);
  // انضمام برمز عبر h:join مع رمز خاطئ ثم صحيح بالأحرف الصغيرة
  await sendUpdate(cbUpdate(1002, "h:join"));
  assert.match(lastEdit().text, /🔗 اكتب رمز الحلقة \(6 أحرف\/أرقام\):/);
  assert.equal(userRow(1002).state, "halaqa_code");
  await sendUpdate(msgUpdate(1002, "ZZZZZZ"));
  assert.match(lastSend().text, /❌ ما فيه حلقة بهذا الرمز\. تأكد من الرمز وجرّب مرة ثانية\./);
  await sendUpdate(msgUpdate(1002, halaqaCode.toLowerCase()));
  assert.ok(sentMessages().some((b) => b.chat_id === 1002 && /✅ انضممت إلى حلقة «حلقة التجربة»\./.test(b.text)));
  assert.equal(db.prepare("SELECT COUNT(*) c FROM halaqa_members").get().c, 2);
  assert.equal(userRow(1002).state, null);
  ok("h:leave ثم h:join برمز (خاطئ ثم صحيح بأحرف صغيرة)");
}
{
  await sendUpdate(cbUpdate(1001, "w:surah"));
  assert.match(lastEdit().text, /📿 اكتب اسم السورة أو رقمها لتبدأ الورد منها \(مثلاً: الكهف أو 18\):/);
  assert.equal(userRow(1001).state, "surah");
  await sendUpdate(msgUpdate(1001, "الفاتحة"));
  assert.equal(userRow(1001).next_verse, 1);
  assert.equal(userRow(1001).state, null);
  ok("w:surah يعيد ضبط بداية الورد");
}

// ---------- 11) التذكيرات (cron) + scheduled ----------
{
  const hm = worker.__test.currentHm();
  const td = worker.__test.today();
  db.prepare("UPDATE users SET hifz_rem=?, hifz_last=NULL, khatma_rem=?, khatma_last=NULL, khatma_start=?, khatma_days=30 WHERE tg_id=?").run(hm, hm, td, 1001);
  tgCalls = [];
  const r = await httpGet("/cron?key=rq-cron-test");
  assert.equal(r.status, 200);
  const msgs = sentMessages();
  const hifz = msgs.find((b) => /⏰ <b>حان وقت ورد اليوم<\/b>/.test(b.text));
  assert.ok(hifz, "hifz reminder");
  assert.match(hifz.text, /^⏰ <b>حان وقت ورد اليوم<\/b>\n<b>سورة الفاتحة<\/b>/);
  assert.match(hifz.text, /<b>1\.<\/b> /);
  const khat = msgs.find((b) => /⏰ <b>تذكير الختمة<\/b>/.test(b.text));
  assert.ok(khat, "khatma reminder");
  assert.match(khat.text, /⏰ <b>تذكير الختمة<\/b>\nاليوم 1 من 30: صفحات 1–20 \(الجزء 1\)\./);
  assert.match(khat.reply_markup, /k:done/);
  ok("cron_minute يرسل تذكير الورد وتذكير الختمة في وقتهما");
}
{
  db.prepare("UPDATE users SET hifz_rem=NULL, khatma_rem=NULL WHERE tg_id=?").run(1001);
  tgCalls = [];
  await worker.scheduled({}, env, {});
  assert.equal(tgCalls.length, 0);
  ok("scheduled handler يعمل بلا أخطاء (لا تذكيرات الآن)");
}
{
  tgCalls = [];
  const r = await httpGet("/cron?key=rq-cron-test&what=setup");
  assert.equal(r.status, 200);
  assert.equal(r.body.webhook, "https://rafiq-quran.example/telegram/webhook");
  assert.equal(r.body.username, "Rafiqqwran_bot");
  const sw = tgCalls.find((c) => c.method === "setWebhook");
  assert.ok(sw, "setWebhook");
  assert.equal(sw.body.url, "https://rafiq-quran.example/telegram/webhook");
  assert.equal(sw.body.secret_token, "rq-hook-test");
  assert.deepEqual(sw.body.allowed_updates, ["message", "callback_query"]);
  const cmds = tgCalls.find((c) => c.method === "setMyCommands");
  assert.ok(cmds);
  assert.deepEqual(cmds.body.commands.map((c) => c.command), ["start", "menu", "help", "id"]);
  assert.ok(tgCalls.some((c) => c.method === "getMe"));
  ok("/cron?what=setup: getMe + setMyCommands + setWebhook");
}
{
  // TG_DRY=1 لا يتصل بتلغرام إطلاقاً
  const dryEnv = Object.assign({}, env, { TG_DRY: "1" });
  const r = await sendUpdate(msgUpdate(1003, "/start", { first_name: "تجربة" }), env.WEBHOOK_SECRET, dryEnv);
  assert.equal(r.status, 200);
  assert.equal(tgCalls.length, 0);
  ok("TG_DRY=1 لا يرسل أي طلب لتلغرام");
}

console.log(`\nAll ${checks} worker test groups passed.`);
