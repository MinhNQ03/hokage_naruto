"use strict";
// J490 — log trận boss mang ẢNH ĐỘI lúc đánh (`snap`) + sát thương từng ninja (`hd`) ⇒ tái hiện ĐÚNG 100% trận.
// Sinh ra vì 06/12 id38 Boss Guild 851 triệu/trận: log J476 chỉ có seed + id ninja, người chơi đổi bí kíp ngay trước trận
// ⇒ đội trong DB ≠ đội lúc đánh ⇒ không chạy lại được. Test đi qua ĐƯỜNG THẬT (applyFight + worker pool), đội THẬT prod.
//   node work/tools/tests/t490_boss_fight_snap.js
const path = require("path"), fs = require("fs");
const SV = path.join(__dirname, "../../server");
const S = require(SV + "/state"), G = require(SV + "/guild_store"), CHAT = require(SV + "/chat_store"), GB = require(SV + "/guild_boss");
const CSB = require(SV + "/cs_boss"), POOL = require(SV + "/battle/pool"), FS = require(SV + "/boss_fight_snap");
const RP = require(path.join(__dirname, "../sim/boss_replay"));
let fail = 0, pass = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (c) pass++; else fail++; };
const capture = (tag, fn) => { const lines = [], orig = console.log; console.log = (s) => { if (String(s).startsWith("[" + tag + "] {")) lines.push(String(s)); else orig(s); }; try { return { out: fn(), lines }; } finally { console.log = orig; } };

(async () => {
  const teams = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/t477_real_teams.json"), "utf8")).teams;
  const pick = ["DG id38", "DG id25 đội 1 (cắt máu nặng)", "DG id21 đội có Mu 10960", "DG id17 + lính Mu 38_10960"].map((t) => teams.find((x) => x.tag === t)).filter(Boolean);
  ok(pick.length === 4, "fixture đội thật prod (id38, id25 cắt máu, Mu 10960, lính Mu)");

  // 1) Boss Guild: applyFight thật ⇒ 1 dòng [gboss] có snap + hd ⇒ chạy lại khớp từng đồng
  const guild = { id: 9, level: 10, members: { 1: { role: G.ROLE.BOSS, joined_at: 0 } } };
  G.myEntry = () => ({ member: guild.members[1], guild }); G.guildById = () => guild; G.save = () => {}; G.addGuildExp = () => {}; CHAT.say = () => ({});
  const st = { heroes: {}, items: {}, attr: { team_name: "T" }, misc: {}, player: { id: 1 }, server_id: 1 };
  S.getState = () => st; S.currentPlayerId = () => 1; S.grantActive = () => {};
  GB.sync(guild); const SB = require(SV + "/shared_boss");
  for (const t of pick) {
    SB.startTier(guild.boss, 12, GB.hpParams());
    st.misc.guildBoss = undefined;
    const atk = JSON.parse(JSON.stringify(t.atk));
    const job = { seed: 4242, tier: 12, ids: atk.map((a) => a.hero_id), hireKey: "", atk, def: GB.teamFor(12, guild.boss.hp), pid: 1, gid: 9, name: "T", sid: 1 };
    const before = JSON.stringify(job.atk);
    const res = await POOL.simulate({ atk: job.atk, def: job.def, seed: job.seed }, {});
    const { out, lines } = capture("gboss", () => GB.applyFight(job, res, null));
    ok(lines.length === 1, t.tag + ": đúng 1 dòng [gboss]");
    const L = JSON.parse(lines[0].slice(8));
    ok(typeof L.snap === "string" && L.snap.length > 100 && L.snap.length < FS.SNAP_MAX, t.tag + ": có snap " + (L.snap || "").length + " ký tự (< " + FS.SNAP_MAX + ")");
    const s = FS.unpack(L.snap);
    ok(JSON.stringify(s.a) === before && s.a.length === job.atk.length && s.d.length === job.def.length, t.tag + ": snap = ĐÚNG bản ghi đội công đưa vào engine (từng trường) + đội boss");
    ok(Array.isArray(L.hd) && L.hd.map((x) => x[0]).join(",") === job.atk.map((a) => a.hero_id).join(","), t.tag + ": hd theo đúng ô ninja");
    ok(L.hd.reduce((a, c) => a + c[1], 0) === L.recD || Math.abs(L.hd.reduce((a, c) => a + c[1], 0) - L.recD) <= L.hd.length, t.tag + ": Σ hd = recD (" + L.recD + ")");
    const r = RP.replay(L);
    ok(r.ok, t.tag + ": CHẠY LẠI từ log khớp 100% — defLost " + r.defLost + "/" + L.defLost + ", recD " + r.recD + "/" + L.recD);
    ok(out.raw_damage === res.defLost, t.tag + ": kết quả trận không đổi (raw = defLost như J475b)");
  }
  // trận lỗi mô phỏng vẫn có snap (để tra đội)
  st.misc.guildBoss = { day: GB.dayKey(), fights: 1, joinHeroIds: [], usedHires: [], gold: 0, point: 0 };
  const jobE = { seed: 7, tier: 12, ids: [1], hireKey: "", atk: pick[0].atk, def: GB.teamFor(12, guild.boss.hp), pid: 1, gid: 9, name: "T", sid: 1 };
  const e = capture("gboss", () => GB.applyFight(jobE, null, new Error("engine tắt")));
  ok(e.lines.length === 1 && /simerr/.test(e.lines[0]) && /"snap":"/.test(e.lines[0]), "lỗi mô phỏng ⇒ dòng [gboss] simerr vẫn có snap");

  // 2) Boss Liên server: applyFight thật ⇒ [csboss] có snap + hd, chạy lại khớp
  const t = pick[1];
  const jobC = { seed: 99, tier: 190, type: 1, ids: t.atk.map((a) => a.hero_id), atk: JSON.parse(JSON.stringify(t.atk)), def: CSB.bossTeam(190, 1, 1), pid: 1, lv: 90, name: "T", icon: 10010 };
  const resC = await POOL.simulate({ atk: jobC.atk, def: jobC.def, seed: jobC.seed }, {});
  let c = { lines: [] };
  try { c = capture("csboss", () => CSB.applyFight(jobC, resC, null)); } catch (err) { ok(false, "cs_boss.applyFight ném: " + err.message); }
  ok(c.lines.length === 1, "[csboss]: đúng 1 dòng");
  if (c.lines.length) {
    const LC = JSON.parse(c.lines[0].slice(9));
    ok(typeof LC.snap === "string" && Array.isArray(LC.hd) && LC.hd.length === jobC.atk.length, "[csboss]: có snap + hd từng ninja");
    const rc = RP.replay(LC);
    ok(LC.recD > 1e5 && LC.defLost > 1e5, "[csboss]: trận có sát thương thật (recD " + LC.recD + ")");
    ok(rc.ok, "[csboss]: chạy lại khớp 100% — defLost " + rc.defLost + "/" + LC.defLost + ", recD " + rc.recD + "/" + LC.recD);
  }

  // 3) Huyết Nguyệt: dòng [coboss-fight] gắn hd + snap (đường finish cần cả phòng — kiểm nguồn + cỡ ảnh 10 ninja)
  const src = fs.readFileSync(SV + "/coboss.js", "utf8");
  ok(/\[coboss-fight\][\s\S]{0,1600}hd: FS\.heroDamage\(job\.fightData, job\.atk\), \.\.\.FS\.pack\(job\.atk, job\.def\)/.test(src), "[coboss-fight]: có hd + snap");
  const ten = pick.flatMap((x) => x.atk).slice(0, 10);
  const p10 = FS.pack(ten, GB.teamFor(12, 3e9));
  ok(p10.snap && p10.snap.length < FS.SNAP_MAX, "ảnh 10 ninja (phòng Huyết Nguyệt đầy) = " + (p10.snap || "").length + " ký tự < trần journald");

  // 4) snap hỏng / quá cỡ không làm hỏng trận
  const big = FS.pack([{ junk: require("crypto").randomBytes(40000).toString("hex") }], []);
  ok(!big.snap && /^big:/.test(big.snapErr), "ảnh quá cỡ ⇒ bỏ snap, ghi snapErr (không cắt dòng log)");
  ok(FS.heroDamage("không phải json", [{ hero_id: 1 }]) === undefined && CSB.damageOf("{bad", 5) === 0, "biên bản hỏng ⇒ hd undefined, damageOf 0 như cũ");

  console.log("TỔNG: " + pass + " PASS / " + fail + " FAIL"); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL ngoại lệ " + e.stack); process.exit(1); });
