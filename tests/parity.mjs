// مطابقة التشابه مع difflib.SequenceMatcher.ratio() و ayah_of_day مع date.toordinal() في بايثون
import fs from "node:fs";
import assert from "node:assert/strict";
import worker from "../worker.js";

const t = worker.__test;
const py = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
py.pairs.forEach(([a, b], i) => {
  const got = t.similarity(a, b);
  const exp = py.ratios[i];
  assert.ok(Math.abs(got - exp) < 1e-9, `ratio mismatch ${i} (${a} | ${b}): js=${got} py=${exp}`);
});
for (const [d, exp] of Object.entries(py.ayah_of_day)) {
  assert.equal(t.ayahOfDay(d), exp, `ayah_of_day mismatch for ${d}`);
}
console.log(`parity OK: ${py.ratios.length} ratios, ${Object.keys(py.ayah_of_day).length} dates`);
