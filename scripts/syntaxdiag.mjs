import * as acorn from 'acorn';
import fs from 'node:fs';
const src = fs.readFileSync('worker.js', 'utf8');
const tokens = [];
try {
  for (const t of acorn.tokenizer(src, { ecmaVersion: 2022, sourceType: 'module', locations: true })) {
    tokens.push(t);
    if (tokens.length > 200000) break;
  }
  console.log('tokenize ok, tokens:', tokens.length);
} catch (e) {
  console.log('tokenize error:', e.message, e.loc);
  for (const t of tokens.slice(-20)) {
    console.log('  ', t.type.label, '@' + t.start.loc.start.line + ':' + t.start.loc.start.column, JSON.stringify(src.slice(t.start.pos, t.end.pos)).slice(0, 80));
  }
}
try {
  acorn.parse(src, { ecmaVersion: 2022, sourceType: 'module', locations: true });
  console.log('parse ok');
} catch (e) {
  console.log('parse error:', e.message, JSON.stringify(e.loc), 'raisedAt', e.raisedAt);
  const p = e.pos || e.raisedAt || 0;
  console.log('context:', JSON.stringify(src.slice(Math.max(0, p - 150), p + 150)));
}
