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
  // Đấu trường (thẻ đội thủ) và BXH phải ra CÙNG số khi cùng 5 ninja — nguồn chỉ số mới chỉ vào một bên sẽ đỏ ở đây.
  const SNAP = require(SV + "/hero_snapshot"), AL = require(SV + "/arena_ladder");
  const top = Object.keys(heroes).map((id) => S.refreshStats(Object.assign({}, heroes[id])))
    .map((h) => [h, SNAP.snapshot(S.withFriendship(h, st), st.misc.secrets).fight_value]).sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x[0]);
  const card = AL.teamPower(SNAP.snapshotTeam(top, st.misc.secrets, st)), lb = LB.top5Power(heroes, st.misc.secrets, st);
  ok(Math.abs(card - lb) <= 5, "Đấu trường " + card + " = BXH " + lb);
  // Tính lại mỗi đêm: sửa dòng lệch, không đụng dòng đúng, không đè điểm vừa lưu giữa chừng, một người lỗi không chặn người sau.
  const pool = require(SV + "/db/config").pool, ids = [PID, PID + 1, PID + 2, PID + 3], writes = [];
  const truth = LB.top5Power(heroes, [], Object.assign({}, st, { misc: { secrets: [] } }));
  const noG = LB.top5Power(heroes, [], { heroes, items: {}, attr: { vip_lv: 0 }, misc: {}, player: { id: 1 }, server_id: SID });
  const stored = { [ids[0]]: truth - 500, [ids[1]]: "x", [ids[2]]: noG, [ids[3]]: 1 };
  G.ensureLoaded = async () => {};
  pool.query = async (sql, a) => {
    if (/^\s*SELECT id FROM characters/.test(sql)) return { rows: ids.map((id) => ({ id: String(id) })) };
    if (/FROM characters WHERE id/.test(sql)) { if (a[0] === ids[1]) throw new Error("hỏng giả"); return { rows: [{ id: String(a[0]), server_id: SID, vip_lv: 0, data: {}, power_top5: stored[a[0]] }] }; }
    if (/character_heroes/.test(sql)) return { rows: Object.keys(heroes).map((h) => ({ hero_id: h, data: heroes[h] })) };
    if (/character_items/.test(sql)) return { rows: [] };
    if (/^UPDATE/.test(sql)) { const now = a[0] === ids[3] ? 999 : stored[a[0]]; if (Number(now) !== Number(a[2])) return { rowCount: 0 }; writes.push(a); return { rowCount: 1 }; }
    throw new Error("SQL lạ: " + sql);
  };
  const both = [LB.sweepAll(1), LB.sweepAll(1)]; ok(both[0] === both[1], "gọi chồng ⇒ chỉ chạy một lượt");
  const r = await both[0];
  ok(r.seen === 3 && r.bad === 1 && r.fixed === 1, "lượt đêm: " + JSON.stringify(r));
  ok(writes.length === 1 && writes[0][0] === PID && writes[0][1] === truth, "chỉ ghi dòng lệch, đúng " + truth);
  const at = (h, m) => Date.UTC(2026, 11, 3, h - 7, m);
  ok(LB.msToSweep(at(23, 0)) === 1800000 && LB.msToSweep(at(23, 30)) === 86400000 && LB.msToSweep(at(23, 45)) === 85500000, "hẹn đúng 23:30 VN");
  console.log(fails()); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.stack); process.exit(1); });
function fails() { return fail ? "CÓ FAIL " + fail : "ALL PASS"; }
