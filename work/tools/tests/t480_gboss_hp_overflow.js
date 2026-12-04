// J480 — Boss Guild bậc ≥12 (máu > 2^31) không hiện trên client: BattleModle.getModleFromString đọc hp/maxhp bằng
// PackageReader.readInt ((n1<<16)+n2 = số âm khi > 2^31) ⇒ boss chết từ đầu, không hình/không số sát thương.
// Trần cũ 2^32 (appendInt) ⇒ khối đuôi 480480 mang phần cao; client cũ bỏ qua dấu lạ.
// T480_OLD=<thư mục vendor bản cũ> ⇒ thêm kiểm client cũ không vỡ.
// Kiểm: dựng trận đội thật bậc 12 máu 2,925 tỷ (prod 04/12) ⇒ đi ĐÚNG đường client (bmString từ biên bản) phải
// ra boss máu = pool và cùng kết quả/defLost với trận server.   node work/tools/tests/t480_gboss_hp_overflow.js
const path = require("path"), fs = require("fs");
const W = path.resolve(__dirname, "../..");
const SIM = require(W + "/server/battle/engine_node");
const GB = require(W + "/server/guild_boss");
const teams = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/t477_real_teams.json"), "utf8")).teams;
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log("PASS  " + m); } else { fail++; console.log("FAIL  " + m + (d ? " — " + d : "")); } };
const ctx = SIM.load();
if (process.argv[2] === "--old-parse") { const inp = fs.readFileSync(0, "utf8"); console.log(ctx.run('(function(s){var bm=BattleModle.getModleFromString(s.split(","));bm.resetForReplay();return JSON.stringify((bm.defenceGroup||[]).map(function(u){return [u.getHp(),u.getMaxHp()]}));})')(inp)); process.exit(0); }
const parse = ctx.run('(function(s){var bm=BattleModle.getModleFromString(s.split(","));bm.resetForReplay();var d=bm.defenceGroup||[],o=[];for(var i=0;i<d.length;i++)if(d[i])o.push([d[i].getHp(),d[i].getMaxHp()]);return JSON.stringify(o);})');
for (const pool of [1.5e9, 2925065750, 4.2e9, 6.0e9, 3.41e10]) for (const t of teams.slice(0, 3)) {
  const key = t.tag + " máu " + (pool / 1e9).toFixed(2) + " tỷ";
  const a = SIM.simulate({ atk: t.atk, def: GB.teamFor(12, pool), seed: 1673262140 }, {});
  const bmS = JSON.parse(a.fightData).bm, boss = JSON.parse(parse(bmS))[0] || [];
  const hasTail = /(^|,)0,7,84,224(,|$)/.test(bmS);   // 480480 = 0x000753E0
  ok(hasTail === (pool >= 4294967296), key + ": khối đuôi 480480 chỉ có khi máu ≥ 2^32 (chuỗi cũ giữ nguyên byte)", hasTail);
  if (process.env.T480_OLD) { const r = require("child_process").spawnSync(process.execPath, [__filename, "--old-parse"], { input: bmS, env: Object.assign({}, process.env, { BATTLE_VENDOR_DIR: process.env.T480_OLD }) });
    ok(r.status === 0 && /^\[\[/.test(String(r.stdout)), key + ": client CŨ đọc chuỗi mới không ném lỗi, vẫn có boss", String(r.stdout || r.stderr).slice(0, 120)); }
  ok(Number(a.defLost) > 0, key + ": server trừ máu boss", a.defLost);
  ok(boss[0] === Math.floor(pool) && boss[1] === Math.floor(pool), key + ": client đọc biên bản ra máu boss = pool", JSON.stringify(boss));
}
console.log(pass + " PASS / " + fail + " FAIL"); process.exit(fail ? 1 : 0);
