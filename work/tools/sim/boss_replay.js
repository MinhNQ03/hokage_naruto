#!/usr/bin/env node
"use strict";
// J490 — CHẠY LẠI ĐÚNG một trận boss từ dòng log [gboss] / [csboss] / [coboss-fight] có `snap` (ảnh đội lúc đánh).
// In: đội (ninja, cấp, máu/công/thủ, lực chiến, bí kíp đang khảm) + sát thương từng ninja + so defLost/recD với log.
//   bash work/tools/dsh/boss_log.sh --pid 38 --raw | node work/tools/sim/boss_replay.js            # mọi dòng
//   node work/tools/sim/boss_replay.js --team-only < dong_log.txt                                    # chỉ in đội, không mô phỏng
// Khớp = defLost VÀ recD của lần chạy lại y hệt log (engine tất định theo seed). Lệch ⇒ engine/cấu hình đã đổi từ lúc đánh.
const path = require("path");
const W = path.resolve(__dirname, "../..");
const FS = require(W + "/server/boss_fight_snap");

const M = (x) => { const n = Number(x) || 0; return n >= 1e9 ? (n / 1e9).toFixed(2) + " tỷ" : n >= 1e6 ? (n / 1e6).toFixed(1) + " tr" : String(Math.round(n)); };

// Một dòng log → { tag, time, j } hoặc null
function parseLine(l) {
  const m = String(l).match(/^(\S*).*?\[(gboss|csboss|coboss-fight)\] (\{.*\})\s*$/);
  if (!m) return null;
  try { return { time: m[1], tag: m[2], j: JSON.parse(m[3]) }; } catch (e) { return null; }
}

function secretsOf(h) {
  const out = [];
  for (let i = 1; i <= 6; i += 1) if (Number(h["secret_" + i + "_id"])) out.push(h["secret_" + i + "_id"] + "@" + (h["secret_" + i + "_lv"] || 0));
  return out;
}

let NAMES = null;   // tên ninja từ Config.hero (cùng bảng server dùng)
function heroName(id) {
  if (!NAMES) { NAMES = {}; try { for (const r of require(W + "/server/state").CONFIG.hero || []) NAMES[Number(r.id)] = r.name; } catch (e) { /* thiếu config ⇒ chỉ id */ } }
  return NAMES[Number(id)] || "";
}
function teamRows(atk) {
  return (atk || []).map((h, i) => ({
    slot: i + 1, hero_id: Number(h.hero_id) || 0, name: heroName(h.hero_id), lv: Number(h.lv) || 0, quality: Number(h.quality) || 0,
    hp: Math.round(Number(h.hp) || 0), atk: Math.round(Number(h.atk) || 0), mp: Math.round(Number(h.mp) || 0),
    def: Math.round(Number(h.def) || 0), mp_def: Math.round(Number(h.mp_def) || 0), fv: Math.round(Number(h.fight_value) || 0), secrets: secretsOf(h),
  }));
}

// Chạy lại: trả { ok, defLost, recD, hd, team } — dùng cho cả CLI lẫn test t490.
function replay(j) {
  if (!j || !j.snap) return { ok: false, why: "dòng log không có snap (trận trước J490)" };
  const s = FS.unpack(j.snap);
  const SIM = require(W + "/server/battle/engine_node");
  const REPLAY = require(W + "/server/arena_replay");
  const CSB = require(W + "/server/cs_boss");
  const r = SIM.simulate({ atk: s.a, def: s.d, seed: j.seed }, {});
  const rec = REPLAY.validRecord(r.fightData, j.seed, r.result) || "";
  const recD = rec ? CSB.damageOf(rec, s.a.length) : FS.heroDamage(r.fightData, s.a).reduce((a, c) => a + c[1], 0);
  const hd = FS.heroDamage(r.fightData, s.a);
  const defLost = Math.floor(Number(r.defLost));
  const logRecD = j.recD, logLost = j.defLost;
  return { ok: defLost === Number(logLost) && recD === Number(logRecD), defLost, recD, hd, cut: Math.floor(Number(r.defCut) || 0), team: teamRows(s.a), logLost, logRecD };
}

function printOne(p, teamOnly) {
  const j = p.j;
  const who = p.tag === "coboss-fight" ? "phòng " + j.room + " đội " + (j.team || []).map((t) => t.pid).join(",") : "pid " + j.pid;
  console.log("\n=== " + p.time + " [" + p.tag + "] " + who + " bậc/độ khó " + (j.tier || j.diff) + " seed " + j.seed + " | log: màn " + M(j.recD) + ", máu mất " + M(j.defLost) + (j.cut ? ", cắt " + M(j.cut) : ""));
  if (!j.snap) { console.log("  (không có snap — trận trước J490; hd: " + JSON.stringify(j.hd || null) + ")"); return; }
  const s = FS.unpack(j.snap);
  const rows = teamRows(s.a);
  let r = null;
  if (!teamOnly) r = replay(j);
  const dmgBy = r ? r.hd : (j.hd || []);
  const total = (dmgBy || []).reduce((a, c) => a + c[1], 0) || 1;
  for (const t of rows) {
    const d = dmgBy && dmgBy[t.slot - 1] ? dmgBy[t.slot - 1][1] : 0;
    console.log("  ô" + t.slot + " " + t.hero_id + " " + t.name + " lv" + t.lv + " q" + t.quality + " | máu " + t.hp + " công " + t.atk + "/" + t.mp + " thủ " + t.def + "/" + t.mp_def + " | LC " + t.fv +
      " | sát thương " + M(d) + " (" + Math.round(d * 100 / total) + "%) | bí kíp " + (t.secrets.join(" ") || "—"));
  }
  if (r) console.log("  CHẠY LẠI: máu mất " + M(r.defLost) + " / màn " + M(r.recD) + " ⇒ " + (r.ok ? "KHỚP 100% với log" : "LỆCH (log " + r.logLost + "/" + r.logRecD + " ≠ " + r.defLost + "/" + r.recD + ")"));
}

if (require.main === module) {
  const teamOnly = process.argv.includes("--team-only");
  const lines = require("fs").readFileSync(0, "utf8").split("\n");
  let n = 0;
  for (const l of lines) { const p = parseLine(l); if (!p) continue; n += 1; try { printOne(p, teamOnly); } catch (e) { console.log("  lỗi: " + e.message); } }
  console.log("\n— " + n + " trận");
  process.exit(0);
}

module.exports = { parseLine, replay, teamRows, heroName };
