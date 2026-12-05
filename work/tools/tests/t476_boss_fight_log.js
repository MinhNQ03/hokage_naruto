// J476: mỗi trận Boss Guild ghi 1 dòng `[gboss] {json}` (seed, ids, máu lúc vào, recD/defLost/cut/raw/dealt, cờ) và
// Huyết Nguyệt ghi `[coboss-fight]`. CHỈ GHI: kết quả trận phải y hệt khi không có log.   node work/tools/tests/t476_boss_fight_log.js
const path = require("path"), SV = path.join(__dirname, "../../server");
const S = require(SV + "/state"), G = require(SV + "/guild_store"), CHAT = require(SV + "/chat_store"), GB = require(SV + "/guild_boss");
const EN = require(SV + "/battle/engine_node"), SIM = require(SV + "/battle/pool");
let fail = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fail++; };
(async () => {
  // 1) engine: defCut
  const mu = require(path.join(__dirname, "fixtures/t475b_mu_team.json"));
  const rMu = EN.simulate({ atk: mu, def: GB.teamFor(12, 3.03e9), seed: 11 });
  ok(rMu.defCut > 1e8 && rMu.defLost < 5e7, "đội có Mu: defCut " + rMu.defCut + " (máu bị cắt), defLost " + rMu.defLost + " (không đếm phần cắt)");
  const plain = mu.filter((a) => Number(a.hero_id) !== 10600 && Number(a.hero_id) !== 10430 && Number(a.hero_id) !== 10710);
  const rP = EN.simulate({ atk: plain, def: GB.teamFor(12, 3.03e9), seed: 11 });
  ok(rP.defCut === 0, "đội không có hiệu ứng cắt máu: defCut = 0");
  const rPool = await SIM.simulate({ atk: mu, def: GB.teamFor(12, 3.03e9), seed: 11 }, {});
  ok(rPool.defCut === rMu.defCut && rPool.defLost === rMu.defLost, "defCut/defLost đi qua worker/pool nguyên vẹn");

  // 2) applyFight: ghi log, không đổi kết quả
  const guild = { id: 9, level: 10, members: { 1: { role: G.ROLE.BOSS, joined_at: 0 } } };
  G.myEntry = () => ({ member: guild.members[1], guild }); G.guildById = () => guild; G.save = () => {}; G.addGuildExp = () => {}; CHAT.say = () => ({});
  const st = { heroes: {}, items: {}, attr: { team_name: "T" }, misc: {}, player: { id: 1 }, server_id: 1 };
  S.getState = () => st; S.currentPlayerId = () => 1; S.grantActive = () => {};
  GB.sync(guild); const SB = require(SV + "/shared_boss"); SB.startTier(guild.boss, 12, GB.hpParams());
  const hp0 = guild.boss.hp;
  const job = { seed: 11, tier: 12, ids: [10710, 10030, 10430, 10860, 10600], hireKey: "", atk: mu, def: GB.teamFor(12, hp0), pid: 1, gid: 9, name: "T", sid: 1 };
  const lines = [], orig = console.log; console.log = (s) => { if (String(s).startsWith("[gboss]")) lines.push(String(s)); else orig(s); };
  const out = GB.applyFight(job, rPool, null);
  console.log = orig;
  ok(lines.length === 1, "1 trận ⇒ đúng 1 dòng [gboss]");
  const L = JSON.parse(lines[0].slice(8));
  ok(L.seed === 11 && L.ids.join(",") === job.ids.join(",") && L.hp0 === hp0 && L.tier === 12 && L.pid === 1, "log có seed/ids/máu lúc vào/bậc/pid để tái hiện");
  ok(L.defLost === rPool.defLost && L.cut === rPool.defCut && L.raw === out.raw_damage && L.dealt === out.damage && L.hp1 === out.hp, "log khớp số trận: defLost/cut/raw/dealt/hp sau");
  ok(/cut/.test(L.flag || "") && !/ratio|big/.test(L.flag || ""), "cờ: cut (không ratio/big vì đã trừ phần cắt): " + L.flag);
  ok(out.raw_damage === rPool.defLost && out.hp === hp0 - out.damage, "kết quả trận y như luật J475b (raw = defLost, máu boss trừ đúng dealt)");
  // lỗi mô phỏng ⇒ vẫn ghi log simerr
  lines.length = 0; console.log = (s) => { if (String(s).startsWith("[gboss]")) lines.push(String(s)); else orig(s); };
  st.misc.guildBoss = { day: GB.dayKey(), fights: 1, joinHeroIds: job.ids.slice(), usedHires: [], gold: 0, point: 0 };
  GB.applyFight(job, null, new Error("engine đã tắt"));
  console.log = orig;
  ok(lines.length === 1 && /simerr/.test(lines[0]), "lỗi mô phỏng ⇒ dòng [gboss] cờ simerr");
  // 3) coboss có dòng log
  const src = require("fs").readFileSync(SV + "/coboss.js", "utf8");
  ok(/\[coboss-fight\] " \+ JSON\.stringify\(\{ id: job\.id, sid, room/.test(src) && /seed: job\.seed/.test(src), "coboss.finish ghi [coboss-fight] có seed + đội");
  console.log(fail ? "FAIL " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL ngoại lệ " + e.stack); process.exit(1); });
