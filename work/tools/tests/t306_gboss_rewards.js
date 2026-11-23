// J306 — BOSS GUILD quà CÔNG BẰNG (người chơi 18/11: "đánh nhiều dmg 3 lần xong boss chết, boss mới không được đánh, không quà;
// ít dmg đánh 1 phát bú hết quà"). 3 luật: (1) sát thương TRÀN sang bậc mới (tối đa còn ≥1 máu ⇒ 1 trận không hạ 2 bậc);
// (2) quà thành viên theo ĐÓNG GÓP (share = dmg bậc / máu bậc; ≥ full_share đủ, thấp hơn × share/full_share, vàng ≥ min_gold_share);
// (3) quà kết liễu chỉ còn vàng, giá trị chuyển cho top 1-3; killer cần share ≥ full_share. Bảng admin cũ vẫn chạy.
// T302: thêm quà KẾT LIỄU LỚN (killer_bonus) cho người kết liễu có share ≥ killer_bonus_share (10%); top1-3 giữ nguyên;
// bảng admin lưu trước T302 (không có killer_bonus) dùng mặc định từng bậc.
// Chạy: PGDATABASE=ninja_test MOCK_PORT=53806 node work/tools/tests/t306_gboss_rewards.js [--only spill|share|killer|admin|text]
// Kịch bản người chơi: hp_base nhỏ ⇒ A hạ bậc 1 (tràn đổ đầy bậc 2 còn 1 máu, A là top1 bậc 2), B kết liễu bậc 2 bằng 1 sát thương.
"use strict";
const path = require("path");
const fs = require("fs");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("t306", process.env.T306_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const ONLY = (() => { const i = process.argv.indexOf("--only"); return i < 0 ? null : String(process.argv[i + 1] || "").split(","); })();
const on = (g) => !ONLY || ONLY.indexOf(g) >= 0;
const { Harness, sql } = require("../t7b_harness");
const SB = require("../../server/shared_boss");
const GB = require("../../server/guild_boss");
const RV = require("../../server/rule_vars");
const GBR = require("../../server/gb_rewards");

const H = new Harness({
  schema: SCHEMA,
  mockPort: PORTS.mockPort(0, "T306_MOCK_PORT"),
  adminPort: PORTS.adminPort(0, "T306_ADMIN_PORT"),
});
const ADJUST = require(path.join(__dirname, "../../admin/api/adjust"));
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const errText = (r) => JSON.stringify(errOf(r) || "").toLowerCase();
const rpc = (p, name, params) => H.rpc(name, params || [], p.ws);
let ADMIN_ID = 1;
const actx = (id, params, body) => ({ params, body, admin: { id: ADMIN_ID }, ip: "127.0.0.1" });
const STAMP = Date.now().toString(36).slice(-5);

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
const heroIds = async (p) => Object.keys(D(await rpc(p, "GetHeros")).heros || {}).map(Number).sort((a, b) => a - b);
const gold = async (p) => Number((D(await rpc(p, "PlayerInfo")).player_attr || {}).gold) || 0;
async function setTune(key, value) {
  const r = await H.api.post("/api/tunables", { key: "guild_boss." + key, value, reason: "T306 kiểm " + key });
  if (r.status !== 200) throw new Error("đặt " + key + " lỗi " + r.status + ": " + JSON.stringify(r.body));
  await sleep(500);
}
async function setTuneRaw(key, value) {
  const r = await H.api.post("/api/tunables", { key, value, reason: "T306 kiểm " + key });
  if (r.status !== 200) throw new Error("đặt " + key + " lỗi " + r.status);
  await sleep(500);
}
async function tick(epochSec) { await (await fetch(H.mock + "/__tick?now=" + epochSec)).json(); await sleep(700); }
const kills = (pid) => pg("SELECT attachments, params->>'kind' AS kind FROM mail WHERE character_id = $1 AND params->>'kind' LIKE 'gboss_kill_%' ORDER BY id", [pid]);
const weeks = (pid) => pg("SELECT attachments, params->>'kind' AS kind FROM mail WHERE character_id = $1 AND params->>'kind' LIKE 'gboss_week_%' ORDER BY id", [pid]);
const att = (row) => (typeof row.attachments === "string" ? JSON.parse(row.attachments) : row.attachments) || [];
const sumOf = (items) => { const m = {}; for (const c of items) m[c.type + ":" + c.item_id] = (m[c.type + ":" + c.item_id] || 0) + c.amount; return m; };
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

async function newPlayer(tag) {
  const p = await H.playAs(1, "g306" + tag + STAMP);
  const have = (await heroIds(p)).length;
  if (have < 7) {
    const cat = (require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json")).hero || []).map((r) => Number(r.id)).filter((id) => id >= 10000 && id < 10500);
    const own = await heroIds(p);
    for (const hid of cat.filter((id) => own.indexOf(id) < 0).slice(0, 7 - have)) {
      await ADJUST.grantBag(actx(1, [p.accountId], { kind: "hero", ref_id: hid, delta: 1, reason: "T306 ninja" }));
    }
    await waitPending(p.accountId);
  }
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  await sleep(1500);
  await pg("UPDATE characters SET level = 40, stone = 1000000, gold = 1000000000 WHERE id = $1", [p.characterId]);
  await pg("UPDATE character_heroes SET data = data || jsonb_build_object('lv', 270, 'quality', 17) WHERE character_id = $1", [p.characterId]);
  await relogin(p);
  p.heroes = await heroIds(p);
  return p;
}


const ZERO = { base: 1000, mul: 2, mulAfter: 1, capTier: 9 };
const gsum = (items) => (items || []).filter((c) => c.type === 3).reduce((a, c) => a + c.amount, 0);
const OLD_KILLER = (k) => { const l = [{ type: 3, item_id: 0, amount: 5000000 * k }, { type: 4, item_id: 0, amount: 100 + 30 * k }, { type: 1, item_id: 10430, amount: 2 + k }]; if (k >= 5) l.push({ type: 1, item_id: 11030, amount: 1 }); return l; };

(async () => {
  // ===== spill (thuần, không cần mock) ==========================================================
  if (on("spill")) {
    const mk = () => SB.startTier({ kills: 0 }, 1, ZERO);
    let b = mk(), r = SB.hit(b, { pid: 1, name: "A" }, 2500, 1, ZERO);
    check(r.killed && r.dealt === 1000 && r.spill && r.spill.tier === 2 && r.spill.dmg === 1500 && b.tier === 2 && b.hp === 500 && b.tierDmg[1].dmg === 1500,
      "tràn: đòn 2500 hạ bậc 1 (1000) + tràn 1500 vào bậc 2 (máu 2000 còn 500), tierDmg bậc mới của người đó = 1500");
    b = mk(); r = SB.hit(b, { pid: 1, name: "A" }, 1e12, 1, ZERO);
    check(b.tier === 2 && b.hp === 1 && r.spill.dmg === 1999, "tràn: đòn khổng lồ KHÔNG hạ 2 bậc, bậc mới còn đúng 1 máu (tier " + b.tier + ", hp " + b.hp + ")");
    b = mk(); r = SB.hit(b, { pid: 1, name: "A" }, 2500, 1, Object.assign({ spill: false }, ZERO));
    check(r.killed && !r.spill && b.hp === 2000 && Object.keys(b.tierDmg).length === 0, "spill_on=0 ⇒ luật cũ: phần dư bỏ, bậc mới đầy máu");
    b = mk(); r = SB.hit(b, { pid: 1, name: "A" }, 400, 1, ZERO);
    check(!r.killed && !r.spill && b.hp === 600, "đòn không kết liễu không tràn");
    // bản ghi boss CŨ (thiếu killLog/tierSeen…) không lỗi
    const gOld = { boss: { week: "x", tier: 2, hp: 500, hpMax: 1000, tierDmg: {}, dayMembers: {}, members: {}, kills: 0, dealt: 0, pending: [], rally: { day: "", until: 0, by: 0 } } };
    let okOld = true; try { const bb = GB.bossOf(gOld); okOld = bb.hp > 0 && Array.isArray(bb.killLog); } catch (e) { okOld = false; }
    check(okOld, "bản ghi boss cũ (thiếu trường mới) đọc không lỗi");
  }

  // ===== share (thuần: hàm chia quà) =========================================================
  if (on("share")) {
    const row = require("../../server/gb_rewards").defaults().tiers[2].member;   // bậc 3
    const full = 0.01;
    const f = (share) => GB.scaleCells(row, Math.min(1, share / full), 0.1);
    const half = f(0.005), fullr = f(0.01), over = f(0.5), tiny = GB.scaleCells(require("../../server/gb_rewards").defaults().tiers[0].member, 0.0001 / full, 0.1);
    check(half.every((c) => c.amount === Math.floor(row.find((x) => x.type === c.type && x.item_id === c.item_id).amount * 0.5)) && gsum(half) === gsum(row) / 2,
      "share 0,5% (full 1%) ⇒ MỖI ô × 0,5 làm tròn xuống (vàng " + gsum(half) + ")");
    check(JSON.stringify(fullr) === JSON.stringify(row) && JSON.stringify(over) === JSON.stringify(row), "share 1% và 50% ⇒ ĐỦ quà thành viên");
    const row1 = require("../../server/gb_rewards").defaults().tiers[0].member;
    check(tiny.length === 1 && tiny[0].type === 3 && tiny[0].amount === Math.floor(gsum(row1) * 0.1), "share 0,01% ⇒ chỉ còn vàng 10% (" + JSON.stringify(tiny) + ")");
    check(f(0.0034).every((c) => c.amount > 0 && Number.isInteger(c.amount)), "ô làm tròn về 0 bị bỏ, số nguyên");
    // tổng giá trị quà mỗi bậc không đổi (so bảng cũ ghi trong lịch sử git: member+top+killer cộng theo ô)
    const D = require("../../server/gb_rewards").defaults().tiers;
    let okTot = true;
    for (let k = 1; k <= 9; k++) {
      const t = D[k - 1], old = OLD_KILLER(k);
      const tot = {};
      for (const l of ["top1", "top2", "top3", "killer"]) for (const c of t[l]) tot[c.type + ":" + c.item_id] = (tot[c.type + ":" + c.item_id] || 0) + c.amount;
      const t1 = [{ type: 4, item_id: 0, amount: 200 + 50 * k }, { type: 1, item_id: 10430, amount: 3 + k }, { type: 1, item_id: 10040, amount: 10 + 2 * k }];
      const exp = {};
      const add = (c, f2) => { const kk = c.type + ":" + c.item_id; exp[kk] = (exp[kk] || 0) + Math.round(c.amount * f2); };
      t1.forEach((c) => add(c, 1)); t1.forEach((c) => add(c, 0.6)); t1.forEach((c) => add(c, 0.4)); old.forEach((c) => add(c, 1));
      for (const kk of Object.keys(exp)) if (Math.abs((tot[kk] || 0) - exp[kk]) > 2) okTot = false;
      if (Object.keys(tot).length !== Object.keys(exp).length) okTot = false;
    }
    check(okTot, "TỔNG giá trị top1-3 + kết liễu mỗi bậc 1..9 = bảng cũ (không đổi, sai số làm tròn ≤ 2)");
    check(D.every((t, i) => t.killer.length === 1 && t.killer[0].type === 3 && t.killer[0].amount === 1000000 * (i + 1)), "bảng mặc định: quà kết liễu chỉ còn vàng 1.000.000 × bậc");
    check(D[4].top1.some((c) => c.item_id === 11030) && !D[3].top1.some((c) => c.item_id === 11030), "Rương HT chuyển sang top 1 từ bậc 5");
  }

  // ===== text: luật hiển thị =================================================================
  if (on("text") || on("admin")) {
    const D2 = GBR.defaults().tiers;
    check(D2.every((t, i) => { const k = i + 1, g = (l) => l.filter((c) => c.type === 3).reduce((a, c) => a + c.amount, 0);
      return g(t.killer) + g(t.killer_bonus) === 5000000 * k && t.killer_bonus.some((c) => c.type === 4) && t.killer_bonus.some((c) => c.item_id === 10430) &&
        (k >= 5) === t.killer_bonus.some((c) => c.item_id === 11030); }),
      "[T302] mặc định: kết liễu nhỏ + kết liễu lớn = vàng 5.000.000 × bậc (quà gốc) + KC + Chìa vàng, Rương HT từ bậc 5");
    const noBonus = JSON.parse(JSON.stringify(GBR.defaults()));
    noBonus.tiers.forEach((t) => { delete t.killer_bonus; });
    const vb = GBR.validate(noBonus);
    check(vb.tiers.every((t, i) => JSON.stringify(t.killer_bonus) === JSON.stringify(GBR.defaults().tiers[i].killer_bonus)),
      "[T302] bảng admin lưu TRƯỚC T302 (không có killer_bonus) vẫn hợp lệ, killer_bonus lấy mặc định từng bậc");
  }
  if (on("text")) {
    const R = GB.rules();
    check(R.killer_bonus_share === 0.1 && R.killer_bonus_gold === 4000000, "[T302] rules(): killer_bonus_share 0.1, killer_bonus_gold bậc 1 = 4.000.000 (" + R.killer_bonus_share + ", " + R.killer_bonus_gold + ")");
    check(R.spill_on === 1 && R.full_share === 0.01 && R.min_gold_share === 0.1 && R.hp_t1 < R.hp_t5 && R.hp_t5 < R.hp_t10 && R.killer_gold === 1000000,
      "rules(): đủ tham số mới, ví dụ máu bậc 1/5/10 từ công thức thật (" + [R.hp_t1, R.hp_t5, R.hp_t10] + ")");
    const vars = RV.build ? RV.build() : (RV.vars ? RV.vars() : null);
    check(!vars || (vars.gboss_full_share === 1 && vars.gboss_min_gold_share === 10 && vars.gboss_spill_on === 1), "RuleVars: gboss_full_share/min_gold_share/spill_on");
    // chạy lines() của client trong sandbox
    const vm = require("vm");
    const sb = { cc: { color: () => 0, log() {} }, GuildBossPanel: { extend: (o) => o }, console };
    sb.GuildBossUtil = { dot: (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."), pct: (x) => Math.round(x * 100) + "%", wrap: (s) => s };
    vm.createContext(sb);
    const code = fs.readFileSync(path.join(__dirname, "../../client/src/modules/union/GuildBossPanels.js"), "utf8");
    const m = code.match(/var GuildBossRulesView = [\s\S]*?\n\}\);/);
    vm.runInContext("var GuildBossRulesView = " + m[0].replace(/^var GuildBossRulesView = /, "").replace(/\}\);$/, "})") + ";", sb);
    const V = Object.create(sb.GuildBossRulesView); V._info = { rules: R };
    const lines = V.lines();
    const txt = lines.join("\n");
    check(lines.length >= 12 && lines.slice(1).every((l, i) => l.indexOf((i + 1) + ". ") === 0), "chữ luật: " + lines.length + " mục, đánh số 1.." + (lines.length - 1));
    for (const [n, re] of [["tràn", /TRÀN/], ["đủ", /ĐỦ quà thành viên/], ["nửa", /0,5% nhận một nửa/], ["min", /tối thiểu 10%/], ["kl", /nếu đóng góp từ 1%.*từ 10% trở lên thì nhận THÊM quà kết liễu lớn/], ["top", /Top 1, 2, 3|top 1, 2, 3/], ["thư", /thư/]]) if (!re.test(txt)) console.log("thiếu", n);
    check(/TRÀN/.test(txt) && /ĐỦ quà thành viên/.test(txt) && /0,5% nhận một nửa/.test(txt) && /tối thiểu 10%/.test(txt) && /nếu đóng góp từ 1%.*từ 10% trở lên thì nhận THÊM quà kết liễu lớn/.test(txt)
      && txt.indexOf(String(R.hp_t5).replace(/\B(?=(\d{3})+(?!\d))/g, ".")) >= 0 && /top 1, 2, 3|Top 1, 2, 3/.test(txt) && txt.indexOf(R.join_hours + " giờ") >= 0 && /thư/.test(txt),
      "chữ luật có đủ: tràn, quà theo đóng góp (ví dụ 0,5% = một nửa), top 1-3, kết liễu, máu bậc 1/5/10 từ công thức, join_hours, thư");
    check(!/undefined|NaN/.test(txt), "chữ luật không có undefined/NaN");
  }

  if (!(on("killer") || on("admin"))) { console.log("\nTỔNG: " + passes + " PASS / " + fails + " FAIL"); console.log(fails ? "KẾT QUẢ: FAIL" : "KẾT QUẢ: PASS"); process.exit(fails ? 1 : 0); }

  // ===== killer + admin + promised=received: mock thật =======================================
  await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
  ADMIN_ID = Number((await pg("SELECT id FROM admin_users ORDER BY id LIMIT 1"))[0].id);
  await setTune("open_guild_lv", 1);
  await setTune("join_hours", 0);
  await setTune("hp_mul", 1);
  await setTune("hp_base", 1000);           // máu bậc 1 ≈ 1.178 ⇒ một trận thật hạ bậc, phần dư tràn đổ đầy bậc kế (còn 1 máu)
  await setTuneRaw("hire.min_power_ratio", 0);
  const A = await newPlayer("a"), B = await newPlayer("b");
  let r = await rpc(A, "CreateGroup", ["B" + STAMP, 20806]);
  check(!errOf(r), "A tạo guild");
  const gid = Number(((D(await rpc(A, "PlayerGroupInfo")).playerGroup) || {}).group_id);
  await rpc(A, "GroupSetting", [20806, 2, 30]);
  await rpc(B, "ApplyGroup", [gid]);
  const i0 = D(await rpc(B, "GuildBossInfo"));
  check(i0.tier === 1 && i0.hp_max > 0 && i0.hp_max < 5000, "boss bậc 1 máu nhỏ (" + i0.hp_max + ")");
  const kills = (pid) => pg("SELECT id, attachments, params->>'intro' AS intro FROM mail WHERE character_id = $1 AND params->>'kind' LIKE 'gboss_kill_%' ORDER BY id", [pid]);
  const tbl = require("../../server/gb_rewards").defaults().tiers;
  const memberOf = (k) => tbl[k - 1].member;

  // --- A hạ bậc 1 bằng 1 trận: tràn
  const fa = D(await rpc(A, "GuildBossFight", [String(A.heroes[0])]));
  check(fa.killed && fa.tier === 1 && fa.tier_damage === i0.hp_max && fa.spill_tier === 2 && fa.spill_dmg > 0 && fa.damage === fa.tier_damage + fa.spill_dmg,
    "[spill] A hạ bậc 1: sát thương hiện = bậc cũ " + fa.tier_damage + " + tràn " + fa.spill_dmg + " = " + fa.damage);
  const i1 = D(await rpc(B, "GuildBossInfo"));
  check(i1.tier === 2 && i1.hp === 1 && i1.hp_max - 1 === fa.spill_dmg, "[spill] bậc 2 xuất hiện, tràn trừ vào máu (còn " + i1.hp + "/" + i1.hp_max + "), chỉ hạ 1 bậc");
  await sleep(800);
  const ma1 = await kills(A.characterId);
  const exp1 = sumOf([].concat(memberOf(1), tbl[0].top1, tbl[0].killer, tbl[0].killer_bonus));
  check(ma1.length === 1 && same(sumOf(att(ma1[0])), exp1) && /Đóng góp 100% .*nhận đủ quà thành viên/.test(ma1[0].intro) && /kết liễu lớn/.test(ma1[0].intro),
    "[killer] A đóng góp 100% (≥10%) ⇒ quà đủ = member + top1 + kết liễu + KẾT LIỄU LỚN; thư ghi 'Đóng góp 100%… nhận đủ' (" + String(ma1[0] && ma1[0].intro).slice(-110) + ")");

  // --- B kết liễu bậc 2 bằng 1 sát thương (đúng phản hồi người chơi, nhưng đảo vai)
  const fb = D(await rpc(B, "GuildBossFight", [String(B.heroes[0])]));
  check(fb.killed && fb.tier === 2 && fb.tier_damage === 1, "B kết liễu bậc 2 chỉ với 1 sát thương (" + fb.tier_damage + ")");
  await sleep(800);
  const mb = await kills(B.characterId), ma2 = await kills(A.characterId);
  const bi = mb[0] ? att(mb[0]) : [];
  const fac = (1 / i1.hp_max) / 0.01;     // share của B = 1 / máu bậc 2
  const expB = sumOf([].concat(GB.scaleCells(memberOf(2), fac, 0.1), tbl[1].top2));   // B có 1 sát thương < tràn của A ⇒ top 2 bậc 2
  check(mb.length === 1 && same(sumOf(bi), expB) && bi.some((c) => c.type === 3 && c.amount >= Math.floor(gsum(memberOf(2)) * 0.1)) && !/kết liễu/.test(mb[0].intro) && /Đóng góp 0,\d+% .*đủ quà từ 1%/.test(mb[0].intro),
    "[killer] B kết liễu với share <1% ⇒ KHÔNG quà kết liễu; quà thành viên giảm theo share (vàng ≥10%) + phần top 2 (" + JSON.stringify(bi.slice(0, 3)) + ") — thư: " + String(mb[0] && mb[0].intro).slice(-120));
  const a2 = ma2[1] ? att(ma2[1]) : [];
  const exp2 = sumOf([].concat(memberOf(2), tbl[1].top1));
  check(ma2.length === 2 && same(sumOf(a2), exp2), "[killer] A (đóng góp bậc 2 do tràn, top1) nhận member + top1 bậc 2 dù không kết liễu");
  const totA = gsum(att(ma1[0])) + gsum(a2), totB = gsum(bi);
  check(totA > totB * 3, "[killer] kịch bản người chơi: A (đóng góp nhiều) nhận vàng " + totA + " > 3 lần B (kết liễu 1 máu) " + totB);

  // --- promised = received: nhận thư ⇒ vàng túi tăng đúng số trên thư
  const g0 = await gold(B);
  const rm = D(await rpc(B, "ReadMessage", [Number(mb[0].id)]));
  const g1 = await gold(B);
  check(g1 - g0 === bi[0].amount, "[killer] promised = received: B nhận thư ⇒ vàng túi +" + (g1 - g0) + " = thư " + bi[0].amount);
  const gA0 = await gold(A); await rpc(A, "ReadMessage", [Number(ma1[0].id)]); const gA1 = await gold(A);
  check(gA1 - gA0 === gsum(att(ma1[0])), "[killer] promised = received: A nhận thư bậc 1 ⇒ vàng túi +" + (gA1 - gA0) + " = thư " + gsum(att(ma1[0])));

  // ===== admin: bảng admin lưu dạng CŨ (killer nhiều món) vẫn chạy; bản admin member đổi vẫn theo đóng góp ====
  if (on("admin")) {
    const old = JSON.parse(JSON.stringify(require("../../server/gb_rewards").defaults()));
    old.tiers.forEach((t, i) => { t.killer = OLD_KILLER(i + 1); delete t.killer_bonus; });   // T302: bảng lưu trước T302
    old.tiers[2].member = [{ type: 3, item_id: 0, amount: 777777 }];
    const sv = await H.api.post("/api/guildboss", { tiers: old.tiers, weekly: old.weekly, reason: "T306 bảng admin dạng cũ" });
    check(sv.status === 200, "[admin] lưu bảng dạng CŨ (killer nhiều món) được chấp nhận (" + sv.status + ")");
    await sleep(800);
    // A hạ bậc 3 (B đã tràn vào bậc 3 ở trận trước: B là top 1 bậc 3). A kết liễu bậc 3 với 1 sát thương (share thấp ⇒ không quà kết liễu).
    await setTune("hp_base", 1);              // bậc 4 sinh ra với máu 1 ⇒ A kết liễu bằng 1 sát thương = đóng góp 100%
    const fa3 = D(await rpc(A, "GuildBossFight", [String(A.heroes[1])]));
    check(fa3.killed && fa3.tier === 3 && fa3.tier_damage === 1, "[admin] A kết liễu bậc 3 bằng 1 sát thương");
    await sleep(800);
    const ma3 = (await kills(A.characterId))[2], mb3 = (await kills(B.characterId))[1];
    const a3 = ma3 ? att(ma3) : [], b3 = mb3 ? att(mb3) : [];
    check(same(sumOf(a3), sumOf([].concat([{ type: 3, item_id: 0, amount: Math.floor(777777 * 0.1) }], tbl[2].top2))), "[admin] bảng admin member (777.777) áp theo đóng góp: A share nhỏ ⇒ vàng 10% = " + Math.floor(777777 * 0.1) + " + top 2, KHÔNG quà kết liễu dù bảng admin có (" + JSON.stringify(a3.slice(0, 3)) + ")");
    check(same(sumOf(b3), sumOf([].concat([{ type: 3, item_id: 0, amount: 777777 }], tbl[2].top1))), "[admin] B (top1 bậc 3 nhờ tràn, đóng góp ~100%) nhận member bảng admin ĐỦ + top1");
    // A kết liễu bậc 4 với share đủ (tràn bậc 3→4 là của A) ⇒ nhận quà kết liễu NHIỀU MÓN của bảng admin cũ
    const fa4 = D(await rpc(A, "GuildBossFight", [String(A.heroes[2])]));
    check(fa4.killed && fa4.tier === 4 || (console.log("fa4", JSON.stringify(Object.assign({}, fa4, { fightData: 0 }))), false), "[admin] A hạ bậc 4 (tràn từ bậc 3 là của A)");
    await sleep(800);
    const ma4 = (await kills(A.characterId))[3], a4 = ma4 ? att(ma4) : [];
    check(ma4 && same(sumOf(a4), sumOf([].concat(memberOf(4), tbl[3].top1, OLD_KILLER(4), tbl[3].killer_bonus))), "[admin] A đủ share ⇒ nhận quà kết liễu NHIỀU MÓN đúng bảng admin cũ + kết liễu lớn mặc định (" + a4.length + " ô)");
    await H.api.post("/api/guildboss", { tiers: require("../../server/gb_rewards").defaults().tiers, weekly: old.weekly, reason: "T306 trả bảng mặc định" });
    await sleep(800);
    // T302 — mức GIỮA: người kết liễu đóng góp ≥ full_share nhưng < killer_bonus_share (10%) ⇒ chỉ quà kết liễu NHỎ.
    // B hạ bậc 5 (máu 1); bậc 6 sinh với hp_base 1000, tràn của B đổ đầy còn 1 máu; full_share hạ 0,01% để 1 sát thương
    // của A (~0,1%) đủ quà kết liễu nhỏ nhưng dưới ngưỡng 10% của quà kết liễu lớn.
    // J384: sát thương trận phụ thuộc def/atk boss ⇒ máu bậc 6 = 1,6 × sát thương 1 trận của A (fa.damage) để tràn của B chỉ đổ ~60%,
    // C kết liễu phần còn lại (đóng góp lớn nhưng < 99%) — tất định theo chỉ số boss hiện hành.
    await setTune("hp_base", Math.max(1000, Math.floor(fa.damage * 1.6)));
    const fb5 = D(await rpc(B, "GuildBossFight", [String(B.heroes[1])]));
    check(fb5.killed && fb5.tier === 5, "[T302] B hạ bậc 5, tràn sang bậc 6");
    const C = await newPlayer("c");                // A đã hết 3 lượt/ngày ⇒ người thứ ba kết liễu
    await rpc(C, "ApplyGroup", [gid]);
    const i6 = D(await rpc(C, "GuildBossInfo"));
    await setTune("killer_bonus_share", 0.99);     // tràn của B chỉ đổ một phần bậc 6 ⇒ C đóng góp lớn nhưng < 99%
    const fa6 = D(await rpc(C, "GuildBossFight", [String(C.heroes[0])]));
    check(fa6.killed && fa6.tier === 6 && fa6.tier_damage === i6.hp, "[T302] C kết liễu bậc 6 bằng " + fa6.tier_damage + "/" + i6.hp_max + " máu");
    await sleep(800);
    const ma6 = (await kills(C.characterId)).slice(-1)[0], a6 = ma6 ? att(ma6) : [];
    const shareA = fa6.tier_damage / i6.hp_max;
    check(shareA >= 0.01 && shareA < 0.99, "[T302] share C = " + (shareA * 100).toFixed(3) + "% (≥ full_share 1%, < ngưỡng 99%)");
    const expA6 = sumOf([].concat(memberOf(6), shareA > 0.5 ? tbl[5].top1 : tbl[5].top2, tbl[5].killer));
    check(ma6 && same(sumOf(a6), expA6) && /kết liễu\)/.test(ma6.intro) && !/kết liễu lớn/.test(ma6.intro),
      "[T302] đóng góp dưới ngưỡng ⇒ chỉ quà kết liễu NHỎ (member + top + kết liễu), không quà kết liễu lớn — thư: " + String(ma6 && ma6.intro).slice(0, 120));
    await setTune("killer_bonus_share", 0.1);
  }

  if (fails && H.mockSvc) console.log(H.mockSvc.logs.join("").split("\n").filter((l) => /handler error|guild_boss|TypeError/.test(l)).slice(0, 12).join("\n"));
  console.log("\nTỔNG: " + passes + " PASS / " + fails + " FAIL");
  console.log(fails ? "KẾT QUẢ: FAIL" : "KẾT QUẢ: PASS");
  await H.finish().catch(() => {});
  process.exit(fails ? 1 : 0);
})().catch(async (e) => {
  console.log("FAIL  test chạy hết (không throw) — " + e.message);
  console.log(e.stack);
  try { await H.finish(); } catch (x) { /* bỏ */ }
  process.exit(1);
});
