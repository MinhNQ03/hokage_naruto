// J371e — LEO THANG THẬT qua server, 5 người chơi, độ khó 1 → 6 (mỗi mức 1 trận thật: engine + chốt + thư):
//   · phòng đúng đội boss (boss_units: 1–4 = boss tuần + Kaguya; 5 = Kokuo + Kaguya; 6 = Saiken + Kokuo + Kaguya; J408)
//   · trận chạy, CẢ 5 nhận CoBossBattle; fightData có đúng các đơn vị boss (mức 6 = 3 đơn vị)
//   · THẮNG ⇒ 5 người nhận quà Y HỆT nhau; Chìa vàng 0/0/2/3/4/5; thư quà ghi cho cả 5
//   · thắng mức d ⇒ mở mức d+1 cho cả 5; mức 6 cần đủ 5 người (4 người bị chặn)
// Công boss hạ trong BÀI TEST (diff_atk_* = 0.2) để kiểm ĐƯỜNG CHẠY, không kiểm cân bằng (cân bằng: tools/sim coboss_calib).
//   cd work/.. && T371E_MOCK_PORT=53971 node work/tools/tests/t371e_coboss_ladder.js
"use strict";
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("j371e", process.env.T371E_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(371, "T371E_MOCK_PORT"),   /* 23/11: cổng riêng — trước dùng MOCK_PORT chung, tắt luôn mock của regress */ adminPort: PORTS.adminPort(0, "T371E_ADMIN_PORT") });
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passes = 0, fails = 0;
const check = (ok, msg, detail) => {
  console.log((ok ? "PASS  " : "FAIL  ") + msg + (detail === undefined ? "" : " — " + detail));
  if (ok) passes += 1; else fails += 1;
};
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && (r.error || (r.data && r.data.error))) || null;
const errText = (r) => JSON.stringify(errOf(r) || "").toLowerCase();
const rpc = (p, name, params) => H.rpc(name, params || [], p.ws);
const STAMP = Date.now().toString(36).slice(-5);
const NOW = () => Math.floor(Date.now() / 1000);
let ADMIN_ID = 1;
const actx = (params, body) => ({ params, body, admin: { id: ADMIN_ID }, ip: "127.0.0.1" });
const ADJUST = require(path.join(__dirname, "../../admin/api/adjust"));
const STRONG = [10760, 11010, 10920, 11020, 10800];
const GOLD_KEY = [0, 0, 2, 3, 4, 5];
const KEY_ITEM = 10430;

async function waitPending(id) {
  for (let i = 0; i < 80; i += 1) {
    const rows = await pg("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id]);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) return true;
    await sleep(150);
  }
  return false;
}
async function setTune(key, value) {
  const r = await H.api.post("/api/tunables", { key: "coboss." + key, value, reason: "T371e " + key });
  if (r.status !== 200) throw new Error("đặt " + key + " lỗi " + r.status + ": " + JSON.stringify(r.body));
  await sleep(300);
}
async function relogin(p) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  await H.waitFor((x) => x.func_name === "Login", "Login lại", 8000, ws);
  p.ws = ws; H.ws = ws;
  await H.rpc("PlayerInfo", [], ws);
}
const heroIds = async (p) => Object.keys(D(await rpc(p, "GetHeros")).heros || {}).map(Number);
async function player(tag, hero) {
  const p = await H.playAs(1, "g371" + tag + STAMP);
  if ((await heroIds(p)).indexOf(hero) < 0) {
    await ADJUST.grantBag(actx([p.accountId], { kind: "hero", ref_id: hero, delta: 1, reason: "T371e ninja" }));
  }
  // 8 Chìa sắt trong túi: 6 trận thưởng > 3 chìa miễn phí/ngày.
  await ADJUST.grantBag(actx([p.accountId], { kind: "item", ref_id: 10410, delta: 8, reason: "T371e chìa sắt" }));
  await waitPending(p.accountId);
  try { p.ws.close(); } catch (e) { /* đóng */ }
  await sleep(1200);
  await pg("UPDATE characters SET level = 60 WHERE id = $1", [p.characterId]);
  await pg("UPDATE character_heroes SET data = data || jsonb_build_object('lv', 270, 'quality', 17) WHERE character_id = $1", [p.characterId]);
  await relogin(p);
  p.hero = hero;
  return p;
}
const pushes = (p, name) => (p.ws.messages || []).filter((m) => m.func_name === name);
async function waitPush(p, name, ms, from) {
  const end = Date.now() + (ms || 60000);
  for (;;) {
    const a = pushes(p, name);
    if (a.length > from) return a[a.length - 1].data;
    if (Date.now() > end) return null;
    await sleep(80);
  }
}
const info = async (p) => D(await rpc(p, "CoBossInfo"));
const ver = async (p) => ((await info(p)).room || {}).version;
async function waitNextReady(p, maxSec) {
  const t0 = Date.now();
  for (;;) {
    const at = Number((((await info(p)).room) || {}).nextReadyAt) || 0;
    if (!at || at <= NOW()) return true;
    if (Date.now() - t0 > (maxSec || 90) * 1000) return false;
    await sleep(300);
  }
}
const canon = (cells) => JSON.stringify((cells || []).map((c) => [c.type, c.item_id, c.amount]).sort());
const keyOf = (cells) => ((cells || []).find((c) => c.item_id === KEY_ITEM) || {}).amount || 0;

(async () => {
  await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
  ADMIN_ID = Number((await pg("SELECT id FROM admin_users ORDER BY id LIMIT 1"))[0].id);
  const P = [];
  for (let i = 0; i < 5; i += 1) P.push(await player("p" + i, STRONG[i]));
  const [A] = P;
  await setTune("boss_hp_base", 20000);                                    // đủ trâu để CẢ 5 kịp gây sát thương (0 sát thương = trợ giúp, đúng luật)
  for (let d = 1; d <= 6; d += 1) { await setTune("diff_atk_" + d, 0.2); await setTune("diff_hp_" + d, 4); await setTune("diff_def_" + d, 1); }   // máu mọi mức = 80k, thủ ×1: đội test thắng chắc, ai cũng kịp đánh

  const i0 = await info(A);
  const wk = (i0.week || {}).boss || {};
  check((i0.diffs || []).length === 9, "Hub: 9 độ khó (J408)", (i0.diffs || []).length);
  const units = (i0.diffs || []).map((x) => (x.boss || []).map((u) => u.id).join("+"));
  check(units[4] === "16501+17001" && units[5] === "16601+16501+17001" && units[0] === wk.id + "+17001",
    "Hub: đội boss theo mức (1–4 boss tuần + Kaguya, 5 Kokuo + Kaguya, 6 Saiken + Kokuo + Kaguya, J408)", JSON.stringify(units));
  check(i0.diffs[2].reward.key === 2 && i0.diffs[5].reward.key === 5 && i0.diffs[0].reward.key === 0, "Hub: thẻ hiện Chìa vàng 0/…/2/…/5",
    i0.diffs.map((x) => x.reward.key).join("/"));

  let code = "";
  for (let d = 1; d <= 6; d += 1) {
    console.log("---- mức " + d);
    if (d === 1) {
      const c = await rpc(A, "CoBossCreate", [1, 1]);
      check(!errOf(c), "tạo phòng mức 1", errText(c).slice(0, 100));
      code = String(((await info(A)).room || {}).code);
      for (const p of P.slice(1)) { const j = await rpc(p, "CoBossJoin", [code]); if (errOf(j)) check(false, "vào phòng", errText(j)); }
    } else {
      check(await waitNextReady(A, 240), "mức " + d + ": hết khoá chờ trận mới");
      const sd = await rpc(A, "CoBossSetDiff", [d]);
      check(!errOf(sd), "đổi sang mức " + d, errText(sd).slice(0, 120));
    }
    const room = (await info(A)).room || {};
    const want = d <= 4 ? wk.id + "+17001" : (d === 5 ? "16501+17001" : "16601+16501+17001");
    check(room.diff === d && (room.boss_units || []).map((u) => u.id).join("+") === want,
      "mức " + d + ": phòng đúng đội boss", JSON.stringify({ diff: room.diff, units: (room.boss_units || []).map((u) => u.name).join(" + ") }));
    if (d === 6) {
      // mức 6 cần 5 người: thử 4 người trước (người thứ 5 rời phòng) ⇒ bị chặn
      const last = P[4];
      await rpc(last, "CoBossLeave", []);
      for (const p of P.slice(0, 4)) { await rpc(p, "CoBossSelect", [p.hero]); await rpc(p, "CoBossReady", [1, await ver(p)]); }
      const s4 = await rpc(A, "CoBossStart", ["m6x4" + STAMP]);
      check(!!errOf(s4), "mức 6: 4 người BỊ CHẶN (cần 5)", errText(s4).slice(0, 120));
      const j5 = await rpc(last, "CoBossJoin", [code]);
      check(!errOf(j5), "mức 6: người thứ 5 vào lại", errText(j5).slice(0, 100));
    }
    for (const p of P) { await rpc(p, "CoBossSelect", [p.hero]); await rpc(p, "CoBossReady", [1, await ver(p)]); }
    const from = P.map((p) => pushes(p, "CoBossBattle").length);
    const s = await rpc(A, "CoBossStart", ["m" + d + STAMP]);
    const bid = Number((D(s).battle || {}).battleId) || 0;
    check(!errOf(s) && bid > 0, "mức " + d + ": bắt đầu trận", errText(s).slice(0, 140));
    if (!bid) continue;
    const got = [];
    for (let i = 0; i < P.length; i += 1) got.push(await waitPush(P[i], "CoBossBattle", 150000, from[i]));
    check(got.every(Boolean), "mức " + d + ": cả 5 nhận CoBossBattle", got.map((g) => (g ? 1 : 0)).join(""));
    const pb = Number((got[0] || {}).battleId) || 0;
    check(pb === bid, "mức " + d + ": battleId của Start = của gói CoBossBattle", bid + " vs " + pb);
    const fd = String((got[0] || {}).fightData || "");
    const ids = want.split("+");
    check(fd.length > 100 && ids.every((id) => fd.indexOf(id) >= 0), "mức " + d + ": replay có đủ " + ids.length + " đơn vị boss", ids.join(","));
    const res = [];
    // Chốt trận server cũng ĐẨY gói tên CoBossResult (không có self) ⇒ bỏ gói đẩy cũ trước khi gọi để rpc khớp đúng phản hồi.
    for (const p of P) { p.ws.messages = (p.ws.messages || []).filter((m) => m.func_name !== "CoBossResult"); const r = D(await rpc(p, "CoBossResult", [pb || bid])); res.push(r.battle || r); }
    const rowsTxt = JSON.stringify(((res[0] || {}).rows || []).map((r) => [r.pid, r.dmg, r.mode, r.reason || "", (((res[0] || {}).rewards || {})[r.pid] || []).length]));
    const r0 = res[0] || {};
    check(r0.win === true, "mức " + d + ": THẮNG", JSON.stringify({ win: r0.win, hp: r0.bossHpPct, boss: r0.bossName }));
    check(new RegExp(d === 6 ? "Saiken \\+ Kokuo \\+ Kaguya" : d === 5 ? "^Kokuo \\+ Kaguya" : "Kaguya").test(String(r0.bossName || "")),
      "mức " + d + ": tên boss trận = đội boss", r0.bossName);
    const mine = P.map((p) => canon(((res[0] || {}).rewards || {})[p.characterId]));
    check(mine.every((x) => x === mine[0]) && mine[0] !== "[]", "mức " + d + ": 5 người nhận quà Y HỆT nhau", mine[0].slice(0, 120) + " rows=" + rowsTxt + " keys=" + Object.keys(res[0] || {}).join(",") + " self=" + JSON.stringify((res[0] || {}).self || null).slice(0, 160));
    const k = P.map((p) => keyOf(((res[0] || {}).rewards || {})[p.characterId]));
    check(k.every((x) => x === GOLD_KEY[d - 1]), "mức " + d + ": Chìa vàng mỗi người = " + GOLD_KEY[d - 1], k.join("/"));
    await sleep(800);
    const mails = await pg("SELECT character_id FROM mail WHERE params->>'kind' LIKE $1", ["coboss_" + (pb || bid) + "_%"]);
    check(mails.length === 5, "mức " + d + ": thư quà ghi cho cả 5", mails.length);
    await sleep(1500);
    const dbw = [];
    for (const p of P) { const q = await pg("SELECT data->'misc'->'coboss'->'win' AS w FROM characters WHERE id = $1", [p.characterId]); dbw.push(JSON.stringify((q[0] || {}).w || null)); }
    const rw = [];
    for (const p of P) rw.push(JSON.stringify((((await info(p)).diffs) || []).map((x) => (x.unlocked ? 1 : 0)).join("")));
    console.log("    [tiến độ] DB win: " + dbw.join(" ") + " | info mở: " + rw.join(" ") + " | rows: " + JSON.stringify(((res[0] || {}).rows || []).map((r) => [r.pid, r.mode, r.reason || "", r.unlock ? 1 : 0, r.first_win ? 1 : 0])));
    if (d < 6) {
      const un = [];
      for (const p of P) un.push(!!(((await info(p)).diffs || [])[d] || {}).unlocked);
      check(un.every(Boolean), "mức " + d + ": thắng ⇒ mở mức " + (d + 1) + " cho cả 5", un.map((x) => (x ? 1 : 0)).join(""));
    }
  }
  console.log("\nTỔNG: " + passes + " PASS / " + fails + " FAIL");
  try { await H.stopMock(); await H.stopAdmin(); } catch (e) { /* */ }
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.log("FAIL  exception: " + (e && e.stack || e)); try { await H.stopMock(); await H.stopAdmin(); } catch (x) { /* */ } process.exit(1); });
