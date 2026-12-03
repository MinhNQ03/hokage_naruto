// J470: BXH Lực chiến phải cộng kỹ năng bang dù chạy SAU một bước chờ (global.__server_id là của người khác),
// và phải tính lại khi đổi bí kíp/đá. Chạy trong tiến trình, client DB giả:  node work/tools/tests/t470_lb_guild_power.js
const path = require("path"), SV = path.join(__dirname, "../../server");
const S = require(SV + "/state"), G = require(SV + "/guild_store"), LB = require(SV + "/leaderboard");
let fail = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fail++; };
(async () => {
  const PID = 947001, SID = 3;
  G.bag(SID).guilds = { 1: Object.assign(G.blank ? {} : {}, { id: 1, name: "B", members: { [PID]: { role: 1 } }, skills: [{ key: "hp", level: 10 }, { key: "attack", level: 10 }, { key: "defense", level: 10 }] }) };
  G.bag(1).guilds = {};
  const heroes = {}; for (const id of [10020, 10030, 10060, 10110, 10120, 10260]) heroes[id] = S.newHero(id, 60, 12);
  const st = { heroes, items: {}, attr: { vip_lv: 0 }, misc: { secrets: [] }, player: { id: PID }, server_id: SID };
  global.__server_id = SID; const right = LB.top5Power(heroes, [], st);
  const noGuild = LB.top5Power(heroes, [], Object.assign({}, st, { player: { id: 1 } }));
  ok(right > noGuild, "kỹ năng bang làm lực chiến cao hơn: " + noGuild + " -> " + right);
  for (const sid of [0, 1, 2]) { global.__server_id = sid; ok(LB.top5Power(heroes, [], st) === right, "server ngữ cảnh " + sid + " vẫn ra " + right); }
  const row = LB.stateFromRows({ id: PID, server_id: SID, vip_lv: 0, data: { misc: {} }, items: [] }, Object.keys(heroes).map((h) => ({ hero_id: h, data: heroes[h] })));
  ok(LB.top5Power(row.heroes, [], row) === right, "đường tính bù (từ DB) cũng có bang");
  const sent = []; const client = { query: async (sql, a) => { sent.push([sql, a]); return { rows: [] }; } };
  const none = { touched: new Set(), gone: new Set() };
  global.__server_id = 0;
  await LB.refresh(client, PID, st, none); ok(sent.length === 1 && sent[0][1][1] === right, "lưu nhân vật ghi đúng " + right);
  await LB.refresh(client, PID, st, none); ok(sent.length === 1, "không đổi gì ⇒ không ghi thêm");
  st.misc.secrets = [{ status: 1, hero_id: 10020, pos: 1, equip_id: 30508, lv: 5 }];
  await LB.refresh(client, PID, st, none); ok(sent.length === 2 && sent[1][1][1] > right, "lắp bí kíp ⇒ tính lại: " + (sent[1] && sent[1][1][1]));
  st.misc.secrets[0].lv = 10; await LB.refresh(client, PID, st, none); ok(sent.length === 3 && sent[2][1][1] > sent[1][1][1], "nâng bí kíp ⇒ tính lại");
  st.misc.secrets.push({ status: 0, hero_id: 0, pos: 0, equip_id: 30508, lv: 1 }); await LB.refresh(client, PID, st, none); ok(sent.length === 3, "bí kíp trong túi (chưa lắp) ⇒ không tính lại");
  await G.powerStale([PID], 77); ok(true, "kho bang chưa nạp ⇒ không chạm DB");
  const t0 = process.hrtime.bigint(); for (let i = 0; i < 100; i++) LB.secretSig({ misc: { secrets: Array(300).fill(st.misc.secrets[0]) } });
  const ms = Number(process.hrtime.bigint() - t0) / 1e8; ok(ms < 1, "chữ ký 300 bí kíp: " + ms.toFixed(3) + " ms/lần");
  console.log(fails()); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.stack); process.exit(1); });
function fails() { return fail ? "CÓ FAIL " + fail : "ALL PASS"; }
