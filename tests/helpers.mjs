// أدوات الاختبار: تحميل قاعدة D1 محلية (node:sqlite) بنفس schema + quran
import fs from "node:fs";
import zlib from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const HERE = path.dirname(fileURLToPath(import.meta.url));

export function loadDb() {
  const schema = fs.readFileSync(path.join(HERE, "..", "schema.sql"), "utf8");
  const quranSql = zlib.gunzipSync(fs.readFileSync(path.join(HERE, "..", "quran.sql.gz"))).toString("utf8");
  const db = new DatabaseSync(":memory:");
  db.exec(schema);
  db.exec(quranSql);
  return db;
}

// طبقة متوافقة مع D1 فوق node:sqlite
// env.DB.prepare(sql).bind(...).first()/all()/run()
export function makeD1(db) {
  const norm = (args) => args.map((v) => (v === undefined ? null : (typeof v === "boolean" ? (v ? 1 : 0) : v)));
  const plain = (row) => (row ? Object.assign({}, row) : row);
  return {
    prepare(sql) {
      const stmt = db.prepare(sql);
      let params = [];
      const api = {
        bind(...args) { params = norm(args); return api; },
        async first() {
          const row = stmt.get(...params);
          return row === undefined ? null : plain(row);
        },
        async all() {
          return { success: true, results: stmt.all(...params).map(plain) };
        },
        async run() {
          const info = stmt.run(...params);
          return { success: true, meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) } };
        },
      };
      return api;
    },
    async exec(sql) { db.exec(sql); return { count: 1 }; },
    async batch() { return []; },
  };
}
