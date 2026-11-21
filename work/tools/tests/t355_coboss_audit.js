// J355 — TÁI HIỆN khiếu nại Huyết Nguyệt (Hợp Kích) phòng 1/3/4 người, đội mạnh/yếu, 2 độ khó.
// Đo cho MỌI client trong phòng: có nhận push CoBossBattle + CoBossResult không, playAt, dài fightData,
// dmg từng người (rows), bossHpPct (⇒ suy bossHp), thời lượng trận ms, thời gian mô phỏng.
//   PGDATABASE=ninja_test MOCK_PORT=53955 node work/tools/tests/t355_coboss_audit.js
"use strict";
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("j355", process.env.T355_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
process.env.MOCK_RESET = "";
const { Harness, sql } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT) || 53955, adminPort: PORTS.adminPort(0, "T355_ADMIN_PORT") });
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const rpc = (p, name, params) => H.rpc(name, params || [], p.ws);
const STAMP = Date.now().toString(36).slice(-5);
const ADJUST = require(path.join(__dirname, "../../admin/api/adjust"));
let ADMIN_ID = 1;
const actx = (params, body) => ({ params, body, admin: { id: ADMIN_ID }, ip: "127.0.0.1" });
const heroIds = async (p) => Object.keys(D(await rpc(p, "GetHeros")).heros || {}).map(Number).sort((a, b) => a - b);
async function waitPending(id) {
  for (let i = 0; i < 80; i += 1) {
    const rows = await pg("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id]);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) return true;
    await sleep(150);
  }
  return false;
}
async function relogin(p) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  await H.waitFor((x) => x.func_name === "Login", "Login lại", 8000, ws);
  p.ws = ws; H.ws = ws;
  await H.rpc("PlayerInfo", [], ws);
}
const WINALL = JSON.stringify({ win: { 1: true, 2: true, 3: true }, best: {}, last: null, played: 0 });
async function player(tag, heroList, maxed) {
  const p = await H.playAs(1, "g355" + tag + STAMP);
  try { p.ws.close(); } catch (e) { /* đóng */ }
  await sleep(1100);
  await pg("UPDATE characters SET level = 60, gold = 1000000000, stone = 1000000 WHERE id = $1", [p.characterId]);
  // mở sẵn độ khó 1..3 để đo được độ khó cao (data->misc->coboss.win — coboss.js:242-250)
  await pg("UPDATE characters SET data = jsonb_set(coalesce(data, '{}'::jsonb), '{misc,coboss}', $2::jsonb, true) WHERE id = $1", [p.characterId, WINALL]);
  if (heroList) {
    for (const hid of heroList) {
      const own = (await pg("SELECT hero_id FROM character_heroes WHERE character_id = $1", [p.characterId])).map((x) => Number(x.hero_id));
      if (own.indexOf(hid) < 0) await ADJUST.grantBag(actx([p.accountId], { kind: "hero", ref_id: hid, delta: 1, reason: "T355 do sat thuong" }));
    }
    await waitPending(p.accountId);
  }
  if (maxed) {
    // đội MẠNH = ninja cấp 270 phẩm 17 (mức người chơi thật cuối game, như t279_coboss.js:95)
    await pg("UPDATE character_heroes SET data = data || jsonb_build_object('lv', 270, 'quality', 17) WHERE character_id = $1", [p.characterId]);
  }
  await relogin(p);
  p.heroes = heroList ? heroList.slice() : await heroIds(p);
  return p;
}
const msgs = (ws, fn) => ((ws && ws.messages) || []).filter((m) => m.func_name === fn);
function line(tag, who, b, res) {
  const nowSec = Date.now() / 1000;
  const pa = b ? Number(b.playAt) || 0 : 0;
  return tag + " " + who + ": CoBossBattle=" + (b ? 1 : 0) + " CoBossResultPush=" + (res ? 1 : 0) +
    " playAt=" + pa + " (nowSec=" + Math.round(nowSec) + ", lệch=" + Math.round(pa - nowSec) + "s)" +
    " fdLen=" + (b && b.fightData ? String(b.fightData).length : 0) +
    " win=" + (b ? (b.win ? 1 : 0) : "?") + " bossHpPctPush=" + (b ? b.bossHpPct : "?");
}
async function runScenario(name, diff, players) {
  const host = players[0];
  console.log("\n===== " + name + " (diff=" + diff + ", " + players.length + " người) =====");
  const cr = await rpc(host, "CoBossCreate", [diff, 1]);
  const room = D(cr).room;
  if (!room) { console.log("FAIL tạo phòng: " + JSON.stringify(errOf(cr))); return; }
  for (let i = 1; i < players.length; i += 1) {
    const r = await rpc(players[i], "CoBossJoin", [room.code]);
    if (errOf(r)) console.log("FAIL join " + i + ": " + JSON.stringify(errOf(r)));
  }
  let info = D(await rpc(host, "CoBossInfo")).room;
  const slots = (info && info.slots) || [];
  for (let i = 0; i < players.length; i += 1) {
    const p = players[i], q = Number(slots[i]) || 1;
    const pick = (p.heroes || []).slice(0, q);
    const r = await rpc(p, "CoBossSelect", pick);
    if (errOf(r)) console.log("FAIL select P" + (i + 1) + ": " + JSON.stringify(errOf(r)));
  }
  for (const p of players) {
    const v = D(await rpc(p, "CoBossInfo")).room.version;
    const r = await rpc(p, "CoBossReady", [1, v]);
    if (errOf(r)) console.log("FAIL ready: " + JSON.stringify(errOf(r)));
  }
  for (const p of players) p.ws.messages = [];
  const t0 = Date.now();
  const s = await rpc(host, "CoBossStart", ["t355" + STAMP + name]);
  const rtt = Date.now() - t0;
  const sb = D(s).battle;
  if (!sb) { console.log("FAIL start: " + JSON.stringify(errOf(s)) + " — KHÔNG ai nhận trận"); return; }
  await sleep(2500);
  const rr = D(await rpc(host, "CoBossResult", [sb.battleId]));
  const resPkt = (rr && rr.battle && Array.isArray(rr.battle.rows)) ? rr.battle : rr;
  const p1fn = (host.ws.messages || []).map((m) => m.func_name).slice(-8).join(",");
  console.log("P1 packet: " + p1fn + " · tổng " + (host.ws.messages || []).length);
  players.forEach((p, i) => {
    const bd = msgs(p.ws, "CoBossBattle");
    const rq = msgs(p.ws, "CoBossResult");
    console.log(line("P" + (i + 1) + (i === 0 ? "(chủ)" : ""), "nhận", (bd[0] || {}).data, (rq[0] || {}).data));
  });
  try {
    const rec = JSON.parse(String(sb.fightData || ""));
    const dd = (rec && rec.d) || {};
    const ks = Object.keys(dd);
    const vals = ks.map((k) => Number(dd[k]) || 0);
    console.log("FIGHTDATA.d: " + ks.length + " unit, khoá=" + ks.slice(0, 12).join(",") + " · tổng=" + vals.reduce((a, c) => a + c, 0) + " · giá trị=" + vals.slice(0, 12).join(","));
    const n = ks.filter((k) => Number(k) <= 5).length;
    const bossDealt = vals.slice(5).reduce((a, c) => a + c, 0);
    console.log("FIGHTDATA: phía người chơi gây " + vals.slice(0, 5).reduce((a, c) => a + c, 0) + " · phía BOSS gây " + bossDealt + " · unit=" + n);
  } catch (e) { console.log("FIGHTDATA không parse được: " + e.message); }
  console.log("RESULT keys: " + Object.keys(resPkt).join(",") + " · rows=" + ((resPkt.rows || []).length));
  const rows = resPkt.rows || [];
  const totalDmg = rows.reduce((a, r) => a + (Number(r.dmg) || 0), 0);
  const pct = Number(resPkt.bossHpPct) || 0;
  console.log("SERVER: ms=" + resPkt.ms + " simRTT=" + rtt + "ms win=" + (resPkt.win ? 1 : 0) +
    " bossHpPct=" + pct + " tổngDmg=" + totalDmg +
    " ⇒ bossHp≈" + (pct > 0 ? Math.round(totalDmg * 100 / pct) : "(win 100%)") +
    " fightDataLen=" + (sb.fightData ? String(sb.fightData).length : 0));
  console.log("DMG: " + rows.map((r, i) => "P" + (i + 1) + "=" + r.dmg + "(" + r.pct + "%, " + r.mode + ")").join(" | "));
  console.log("CLIENT TRONG PHÒNG: " + players.length + " — nhận CoBossBattle: " +
    players.filter((p) => msgs(p.ws, "CoBossBattle").length).length + "/" + players.length +
    " · nhận CoBossResult push: " + players.filter((p) => msgs(p.ws, "CoBossResult").length).length + "/" + players.length);
}
(async () => {
  await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
  ADMIN_ID = Number((await pg("SELECT id FROM admin_users ORDER BY id LIMIT 1"))[0].id);
  const tr = await H.api.post("/api/tunables", { key: "coboss.enabled", value: 1, reason: "T355 tái hiện" });
  if (tr.status !== 200) throw new Error("bật coboss lỗi " + tr.status + " " + JSON.stringify(tr.body));
  await sleep(500);
  const one = await player("s1", null);
  const strong = await player("s3a", [10010, 10020], true);
  console.log("ninja: yếu P1=" + JSON.stringify(one.heroes) + " · mạnh=" + JSON.stringify(strong.heroes));
  // J356b 21/11: độ khó 1 cần ≥2 người như Raid gốc ⇒ ca "1 người" đổi thành 2 người yếu
  await runScenario("S1-hai-nguoi-yeu", 1, [one, await player("s1b", [10020])]);
  // S2: 3 người, độ khó 1, đội mạnh
  const p3 = [strong, await player("s2b", [10030, 10040], true), await player("s2c", [10050, 10060], true)];
  await runScenario("S2-ba-nguoi-manh-diff1", 1, p3);
  // S3: 4 người, độ khó 4, đội mạnh
  const p4 = [await player("s4a", [10010, 10020], true), await player("s4b", [10030, 10040], true), await player("s4c", [10050, 10060], true), await player("s4d", [10080, 10090], true)];
  await runScenario("S3-bon-nguoi-manh-diff4", 4, p4);
  // S4: 3 người, độ khó 4, đội yếu
  const w3 = [await player("s5a", [10010], false), await player("s5b", [10030], false), await player("s5c", [10050], false)];
  await runScenario("S4-ba-nguoi-yeu-diff4", 4, w3);
  await H.finish();
  process.exit(0);
})().catch(async (e) => { console.log("LỖI TEST: " + e.stack); try { await H.finish(); } catch (x) { /* bỏ */ } process.exit(1); });
