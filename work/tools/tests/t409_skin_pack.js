// J409: mọi dòng hero_skins.json enabled ⇒ đủ skeleton/texture/card/preview; JSON parse; animation đủ bộ của ninja gốc;
// Hero.SKIN_MODELS có đủ mô hình (cả bản thức tỉnh +1); ngân sách % theo độ hiếm; rarity>=2 không mở bằng đá.
const fs = require("fs"), path = require("path"), assert = require("assert");
const W = path.join(__dirname, "../.."), rows = require(path.join(W, "server/data/hero_skins.json"));
const hero = fs.readFileSync(path.join(W, "client/src/baseModel/Hero.js"), "utf8");
const budget = { 1: [8, 9], 2: [11, 12], 3: [14, 15], 4: [15, 16] };
const anims = (f) => { const s = new Set(); for (const a of JSON.parse(fs.readFileSync(f, "utf8")).armature) for (const x of a.animation || []) s.add(x.name); return s; };
let n = 0, fail = 0;
const ck = (c, m) => { n++; if (!c) { fail++; console.log("FAIL " + m); } };
for (const r of rows.filter((r) => r.enabled)) {
  const tag = r.hero_id + "s" + r.skin_id;
  for (const f of [r.card, r.preview]) ck(f && fs.existsSync(path.join(W, "client", f)), tag + " thiếu ảnh " + f);
  const t = Object.values(r.bonus).reduce((a, b) => a + b, 0), [lo, hi] = budget[r.rarity];
  ck(t >= lo && t <= hi, tag + " tổng " + t + " ngoài ngân sách");
  for (const id of [r.hero_id, r.hero_id + 1]) {
    const m = id + "s" + r.skin_id, d = (p) => path.join(W, "client/res/character", p);
    if (id !== r.hero_id && !fs.existsSync(d("skeleton_" + id + ".json"))) continue;
    for (const p of ["skeleton_" + m + ".json", "texture_" + m + ".json", "texture_" + m + ".png"]) ck(fs.existsSync(d(p)), m + " thiếu " + p);
    if (!fs.existsSync(d("skeleton_" + m + ".json"))) continue;
    const sk = JSON.parse(fs.readFileSync(d("skeleton_" + m + ".json"), "utf8")), tx = JSON.parse(fs.readFileSync(d("texture_" + m + ".json"), "utf8"));
    ck(sk.name === "character_" + m && tx.name === "character_" + m && tx.imagePath === "texture_" + m + ".png", m + " tên trong json sai");
    const need = anims(d("skeleton_" + id + ".json")), have = anims(d("skeleton_" + m + ".json"));
    ck([...need].every((x) => have.has(x)), m + " thiếu animation " + [...need].filter((x) => !have.has(x)));
    ck(new RegExp('"' + m + '": 1').test(hero), m + " chưa có trong Hero.SKIN_MODELS");
  }
  if (r.rarity >= 2) ck(!/đá/i.test(r.source_text), tag + " nguồn không được là đá");
}
console.log((fail ? "FAIL " : "PASS ") + "t409 " + (n - fail) + "/" + n); process.exit(fail ? 1 : 0);
