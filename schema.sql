-- رفيق القرآن — مخطط قاعدة البيانات D1 (SQLite)
-- نفّذ مرة واحدة: wrangler d1 execute rafiq-db --remote --file=schema.sql

CREATE TABLE IF NOT EXISTS users(
  tg_id INTEGER PRIMARY KEY,
  name TEXT,
  joined TEXT DEFAULT (datetime('now')),
  per_day INTEGER DEFAULT 5,
  next_verse INTEGER DEFAULT 1,
  hifz_rem TEXT,
  hifz_last TEXT,
  khatma_start TEXT,
  khatma_days INTEGER,
  khatma_rem TEXT,
  khatma_last TEXT,
  points INTEGER DEFAULT 0,
  streak INTEGER DEFAULT 0,
  best INTEGER DEFAULT 0,
  last_done TEXT,
  weak TEXT DEFAULT '[]',
  state TEXT,
  sdata TEXT DEFAULT '{}',
  halaqa INTEGER
);
CREATE TABLE IF NOT EXISTS events(
  tg_id INTEGER, day TEXT, points INTEGER DEFAULT 0, verses INTEGER DEFAULT 0, khatma INTEGER DEFAULT 0,
  PRIMARY KEY(tg_id, day)
);
CREATE TABLE IF NOT EXISTS halaqas(
  id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE, name TEXT, owner INTEGER, created TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS halaqa_members(
  halaqa INTEGER, tg_id INTEGER, joined TEXT DEFAULT (datetime('now')), PRIMARY KEY(halaqa, tg_id)
);
CREATE TABLE IF NOT EXISTS tafsir(
  n INTEGER PRIMARY KEY, text TEXT, fetched TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS meta(
  k TEXT PRIMARY KEY, v TEXT
);
CREATE TABLE IF NOT EXISTS quran(
  n INTEGER PRIMARY KEY, surah INTEGER, ayah INTEGER, text TEXT, page INTEGER, juz INTEGER
);
CREATE INDEX IF NOT EXISTS idx_quran_page ON quran(page);
CREATE INDEX IF NOT EXISTS idx_quran_surah ON quran(surah);
CREATE INDEX IF NOT EXISTS idx_events_day ON events(day);
