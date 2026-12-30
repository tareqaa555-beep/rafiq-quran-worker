import difflib
import datetime
import json

# كلمات عربية مُطبَّعة مسبقاً (كما ينتجها normalize) لمقارنة difflib مع نسخة JS
pairs = [
    ("بسم الله الرحمن الرحيم".split(), "بسم الله الرحمن الرحيم".split()),
    ("بسم الله الرحمن الرحيم".split(), "الحمد لله رب العالمين".split()),
    ("الحمد لله رب العالمين".split(), "الحمد لله رب العالمين الرحمن الرحيم".split()),
    ("قل هو الله احد".split(), "قل هو الله احد الله الصمد".split()),
    ("انا لله وانا اليه راجعون".split(), "انا لله وانا اليه راجعون".split()),
    ([], "الحمد".split()),
    ("x y z".split(), "z y x".split()),
    ("اهدنا الصراط المستقيم".split(), "اهدنا الصراط المستقيم صراط الذين".split()),
    ("الله لا اله الا هو الحي القيوم".split(), "الله لا اله الا هو الحي القيوم لا تاخذه سنة".split()),
]

out = {
    "pairs": [[" ".join(a), " ".join(b)] for a, b in pairs],
    "ratios": [difflib.SequenceMatcher(None, a, b).ratio() for a, b in pairs],
    "ayah_of_day": {},
}
for d in ["2026-12-30", "2025-01-01", "2024-03-11", "2000-02-29", "1970-01-01"]:
    dt = datetime.date.fromisoformat(d)
    out["ayah_of_day"][d] = (dt.toordinal() * 37) % 6236 + 1

print(json.dumps(out, ensure_ascii=False))
