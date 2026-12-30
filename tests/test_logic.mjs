// اختبارات منطق JS المكافئة لـ tests/test_logic.py (مع بيانات القرآن من D1 محلي عبر node:sqlite)
import assert from "node:assert/strict";
import worker from "../worker.js";
import { loadDb } from "./helpers.mjs";

const t = worker.__test;
const db = loadDb();
const one = (sql, ...a) => db.prepare(sql).get(...a);
const ayah = (n) => one("SELECT * FROM quran WHERE n=?", n);

let passed = 0;
function test(name, fn) { fn(); passed++; console.log("ok -", name); }

test("quran data (6236 ayah, 114 surah)", () => {
  assert.equal(one("SELECT COUNT(*) c FROM quran").c, 6236);
  assert.equal(one("SELECT COUNT(DISTINCT surah) c FROM quran").c, 114);
  assert.equal(one("SELECT COUNT(*) c FROM quran WHERE surah=114").c, 6);
  const a1 = ayah(1);
  assert.equal(a1.surah, 1); assert.equal(a1.ayah, 1);
  assert.ok(a1.text.includes("بِسْمِ"));
  assert.equal(a1.text.startsWith("\ufeff"), false);
  const a6236 = ayah(6236);
  assert.equal(a6236.surah, 114); assert.equal(a6236.ayah, 6);
  const a262 = ayah(262);
  assert.equal(a262.surah, 2); assert.equal(a262.ayah, 255);
  assert.equal(one("SELECT MIN(n) mn FROM quran").mn, 1);
  assert.equal(one("SELECT MAX(n) mx FROM quran").mx, 6236);
  assert.equal(one("SELECT COUNT(*) c FROM quran WHERE surah=1").c, 7);
  assert.equal(one("SELECT COUNT(*) c FROM quran WHERE surah=2").c, 286);
  assert.equal(one("SELECT juz FROM quran WHERE n=6236").juz, 30);
});

test("refs and surahs", () => {
  assert.equal(t.shortSurah(1), "الفاتحة");
  const a1 = ayah(1);
  assert.equal(`${t.shortSurah(a1.surah)} ${a1.ayah}`, "الفاتحة 1");
  const a262 = ayah(262);
  assert.equal(`${t.shortSurah(a262.surah)} ${a262.ayah}`, "البقرة 255");
  assert.equal(t.surahStartByName("الكهف"), 18);
  assert.equal(t.surahStartByName("18"), 18);
  assert.equal(t.surahStartByName("يس"), 36);
  assert.equal(t.surahStartByName("سورة النور"), 24);
  assert.equal(t.surahStartByName("ككك"), null);
  const first18 = one("SELECT MIN(n) mn FROM quran WHERE surah=18").mn;
  assert.equal(t.firstAyahOfSurah(18), first18);
  assert.equal(t.firstAyahOfSurah(1), 1);
  assert.equal(t.firstAyahOfSurah(114), 6231);
});

test("range_of", () => {
  assert.deepEqual(t.rangeOf(1, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(t.rangeOf(6235, 5), [6235, 6236]);
  assert.deepEqual(t.rangeOf(6237, 5), []);
});

test("khatma pages + juz", () => {
  for (const days of [30, 60]) {
    let prevEnd = 0;
    for (let i = 0; i < days; i++) {
      const [a, b] = t.khatmaPages(i, days);
      assert.equal(a, prevEnd + 1);
      assert.ok(b >= a);
      prevEnd = b;
    }
    assert.equal(prevEnd, 604);
    assert.equal(t.khatmaPages(days, days), null);
  }
  assert.deepEqual(t.khatmaPages(0, 30), [1, 20]);
  assert.deepEqual(t.khatmaPages(0, 60), [1, 10]);
  assert.equal(t.juzOfPage(1), one("SELECT juz FROM quran WHERE page=1 LIMIT 1").juz);
  assert.equal(t.juzOfPage(604), one("SELECT juz FROM quran WHERE page=604 LIMIT 1").juz);
  assert.ok(t.juzOfPage(604) >= 30);
});

test("normalize + similarity", () => {
  const a1 = ayah(1).text;
  assert.equal(t.similarity("بسم الله الرحمن الرحيم", a1), 1.0);
  assert.ok(t.similarity("بسم الله الرحمن الرحيم", "الحمد لله رب العالمين") < 0.5);
  const a255 = ayah(255).text;
  assert.ok(t.similarity(a255.slice(0, 30), a255) < 1.0);
  assert.deepEqual(t.words("ٱلْحَمْدُ لِلَّهِ"), ["الحمد", "لله"]);
});

test("weak list", () => {
  const w = t.addWeak([1, 2, 3], 2);
  assert.deepEqual(w, [1, 3, 2]);
  assert.deepEqual(t.dropWeak(w, 3), [1, 2]);
  assert.equal(t.addWeak(Array.from({ length: 40 }, (_, i) => i), 99).length, 30);
});

test("menus build", () => {
  const k = t.mainKb();
  assert.equal(k.inline_keyboard.length, 4);
  assert.ok(t.dayKb([1, 2]).inline_keyboard.length);
  assert.equal(t.dayKb([]).inline_keyboard.length, 1);
  assert.match(t.mainText({ name: "طارق", streak: 3 }), /🔥 سلسلتك: 3 يوم/);
});

test("dates (Aden UTC+3)", () => {
  const n = t.ayahOfDay("2026-12-30");
  assert.ok(n >= 1 && n <= 6236);
  assert.equal(t.weekday("2026-12-30"), 2); // الأربعاء (الإثنين=0)
  assert.equal(t.weekStart("2026-12-30"), "2026-12-28");
  assert.equal(t.today().length, 10);
  assert.match(t.currentHm(), /^\d\d:\d\d$/);
});

console.log(`\nAll ${passed} logic test groups passed.`);
