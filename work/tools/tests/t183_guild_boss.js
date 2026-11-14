// T183a — BOSS GUILD (server/guild_boss.js + shared_boss.js + gb_rewards.js, handlers/zzz_guild_boss.js).
// Kiểm đúng luật docs/game_spec/boss_guild.md: Info (chưa vào / đủ cấp), máu CHUNG theo tổng sát thương, phá giáp theo số người
// KHÁC NHAU, Hiệu triệu (Chủ/Phó, 1 lần/ngày, tin chat), ninja 1 lần/ngày, hết lượt, lính thuê (trừ vàng + trả chủ),
// kết liễu không tràn + đánh SONG SONG, thư hạ boss (người mới vào < join_hours không có; bảng quà admin đổi ⇒ thư theo
// bảng mới), sang tuần ⇒ lùi 2 bậc + thư tuần theo hạng guild. Đồng hồ ảo: /__tick?now= (MOCK_TEST=1).
// Chạy: PGDATABASE=ninja_test MOCK_PORT=60600 node work/tools/tests/t183_guild_boss.js
"use strict";
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("t183", process.env.T183_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";   // TRƯỚC khi nạp harness/admin (pool đọc env lúc nạp)
const { Harness, sql } = require("../t7b_harness");
const GBR = require("../../server/gb_rewards");

const H = new Harness({
  schema: SCHEMA,
  mockPort: PORTS.mockPort(0, "T183_MOCK_PORT"),
  adminPort: PORTS.adminPort(0, "T183_ADMIN_PORT"),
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
const HPB = 12000000;   // guild_boss.hp_base mặc định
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
  const r = await H.api.post("/api/tunables", { key: "guild_boss." + key, value, reason: "T183 kiểm " + key });
  if (r.status !== 200) throw new Error("đặt " + key + " lỗi " + r.status + ": " + JSON.stringify(r.body));
  await sleep(500);
}
async function setTuneRaw(key, value) {
  const r = await H.api.post("/api/tunables", { key, value, reason: "T183 kiểm " + key });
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
  const p = await H.playAs(1, "g183" + tag + STAMP);
  const have = (await heroIds(p)).length;
  if (have < 7) {
    const cat = (require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json")).hero || []).map((r) => Number(r.id)).filter((id) => id >= 10000 && id < 10500);
    const own = await heroIds(p);
    for (const hid of cat.filter((id) => own.indexOf(id) < 0).slice(0, 7 - have)) {
      await ADJUST.grantBag(actx(1, [p.accountId], { kind: "hero", ref_id: hid, delta: 1, reason: "T183 ninja" }));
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

(async () => {
  await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
  ADMIN_ID = Number((await pg("SELECT id FROM admin_users ORDER BY id LIMIT 1"))[0].id);
  await setTune("open_guild_lv", 1);
  await setTune("join_hours", 0);
  await setTuneRaw("hire.min_power_ratio", 0);

  const A = await newPlayer("a"), B = await newPlayer("b"), C = await newPlayer("c"), Dd = await newPlayer("d");
  check([A, B, C, Dd].every((p) => p.heroes.length >= 6), "4 người chơi, mỗi người ≥ 6 ninja (" + A.heroes.length + ")");

  // ===== 1. Info: chưa vào guild / guild cấp thấp ==================================================
  let r = await rpc(A, "GuildBossInfo");
  check(!!errOf(r) && errText(r).includes("bang"), "Info khi chưa vào guild ⇒ lỗi tiếng Việt (" + errText(r).slice(0, 80) + ")");
  const T_GUILD = Date.now();
  r = await rpc(A, "CreateGroup", ["B" + STAMP, 20806]);
  check(!errOf(r), "A tạo guild " + JSON.stringify(errOf(r)));
  const gid = Number(((D(await rpc(A, "PlayerGroupInfo")).playerGroup) || {}).group_id);
  await rpc(A, "GroupSetting", [20806, 2, 30]);
  await setTune("open_guild_lv", 5);
  r = await rpc(A, "GuildBossInfo");
  check(!!errOf(r) && errText(r).includes("cấp 5"), "guild cấp 1 < open_guild_lv 5 ⇒ bị chặn (" + errText(r).slice(0, 90) + ")");
  await setTune("open_guild_lv", 1);
  const i0 = D(await rpc(A, "GuildBossInfo"));
  check(i0.tier === 1 && i0.name === "Shukaku" && i0.hp === i0.hp_max && i0.hp_max === HPB && i0.fights_left === 3,
    "Info đã vào guild: bậc 1 Shukaku, máu đầy 12e6, 3 lượt");
  check(i0.can_rally === true && i0.rules && i0.rules.armor_cap === 0.3 && i0.rules.daily_fights === 3, "Info: Chủ có can_rally, rules đủ số");
  for (const p of [B, C]) { r = await rpc(p, "ApplyGroup", [gid]); if (errOf(r)) console.log("apply lỗi", JSON.stringify(errOf(r))); }
  { const e1 = errOf(await rpc(B, "GuildBossInfo")), e2 = errOf(await rpc(C, "GuildBossInfo")); check(!e1 && !e2, "B, C vào guild, Info chạy " + JSON.stringify([e1, e2])); }
  const r0 = D(await rpc(B, "GuildBossRewards"));
  check(Array.isArray(r0.tiers) && r0.tiers.length === 9 && r0.tiers[0].name === "Shukaku" && r0.weekly.length > 0 && r0.per_fight.gold === 200000,
    "GuildBossRewards: 9 bậc có tên + bảng tuần + per_fight");

  // T193: đội boss bậc k = ĐÚNG Vĩ thú của tên bậc (không Kaguya 17000/17001); sim chạy được bậc 1..10
  {
    const GB = require("../../server/guild_boss"), SIMP = require("../../server/battle/pool"), SS = require("../../server/state");
    const base = [16101, 16201, 16301, 16401, 16501], nm = ["Shukaku", "Matatabi", "Isobu", "Son Goku", "Kokuo"];
    const atk = require("../../server/hero_snapshot").snapshotTeam([SS.npcHeroQ(10010, 100, 11)], [], null);
    let okT = true, okS = true, why = "";
    for (let t = 1; t <= 10; t++) {
      const team = GB.teamFor(t), id = base[(t - 1) % 5];
      const nmOk = GB.nameOf(t) === nm[(t - 1) % 5] + (t > 5 ? " +" + Math.floor((t - 1) / 5) : "");
      if (!(team.length === 1 && Number(team[0].hero_id || team[0].id) === id && nmOk)) { okT = false; why += " t" + t; }
      try { const rr = await SIMP.simulate({ atk, def: team, seed: 7 }, {}); if (!rr || !rr.fightData) { okS = false; why += " sim" + t; } } catch (e) { okS = false; why += " sim" + t + ":" + e.message; }
    }
    check(okT, "đội boss bậc 1..10 = đúng Vĩ thú theo tên bậc" + why);
    check(okS, "sim chạy không lỗi mỗi bậc 1..10" + why);
  }

  // ===== 2. Máu chung + phá giáp (3 người khác nhau) =================================================
  const fa = D(await rpc(A, "GuildBossFight", [String(A.heroes[0])]));
  check(fa.damage > 0 && typeof fa.fightData === "string" && fa.fightData.length > 0 && fa.useZip === 0, "A đánh: có biên bản + sát thương " + fa.damage);
  check(Math.abs(fa.mul - 1.02) < 1e-9 && fa.damage === Math.floor(fa.raw_damage * 1.02), "A là người thứ 1 trong ngày ⇒ hệ số 1.02, damage = floor(raw × mul)");
  check(fa.hp === HPB - fa.damage, "máu chung giảm đúng damage của A");
  const fb = D(await rpc(B, "GuildBossFight", [String(B.heroes[0])]));
  check(Math.abs(fb.mul - 1.04) < 1e-9 && fb.hp === HPB - fa.damage - fb.damage, "B (người thứ 2): ×1.04, máu = hp − dA − dB");
  const ib = D(await rpc(C, "GuildBossInfo"));
  check(ib.hp === fb.hp && Math.abs(ib.armor - 0.04) < 1e-9 && ib.distinct_today === 2, "C xem Info: cùng máu chung, armor 0.04, 2 người đã đánh");
  check(fa.reward.gold === 200000 && fa.reward.group_point >= 50 && fa.reward.group_point <= 150, "quà mỗi trận: 200.000 vàng + " + fa.reward.group_point + " điểm cống hiến");

  // ===== 3. Hiệu triệu ===========================================================================
  r = await rpc(B, "GuildBossRally");
  check(!!errOf(r) && errText(r).includes("chủ"), "thành viên thường hiệu triệu ⇒ bị chặn (chỉ Chủ/Phó)");
  r = D(await rpc(A, "GuildBossRally"));
  check(r.rally_until > Math.floor(Date.now() / 1000) + 3000 && Math.abs(r.mul - 1.24) < 1e-9, "Chủ hiệu triệu: mở ~60 phút, hệ số 1.04+0.20");
  check(r.chat && /Hiệu triệu đánh Boss/.test(String(r.chat.msg || r.chat.content)), "tin chat guild 'Hiệu triệu đánh Boss!'");
  r = await rpc(A, "GuildBossRally");
  check(!!errOf(r), "hiệu triệu lần 2 cùng ngày ⇒ bị chặn");

  // ===== 4. Ninja 1 lần/ngày, hết lượt ============================================================
  r = await rpc(A, "GuildBossFight", [String(A.heroes[0])]);
  check(!!errOf(r) && errText(r).includes("đã đánh"), "đánh lại cùng ninja trong ngày ⇒ bị chặn (" + errText(r).slice(0, 80) + ")");
  await setTune("daily_fights", 1);
  r = await rpc(A, "GuildBossFight", [String(A.heroes[1])]);
  check(!!errOf(r) && errText(r).includes("hết lượt"), "hết lượt/ngày (daily_fights=1) ⇒ bị chặn");
  await setTune("daily_fights", 3);

  // ===== 5. Lính thuê: trừ vàng người thuê, trả chủ lính; mỗi lính 1 lần/ngày =======================
  r = await rpc(B, "SetHire", [B.heroes[3]]);
  check(!errOf(r), "B phái lính (ninja " + B.heroes[3] + ")");
  const hkey = B.characterId + "_" + B.heroes[3];
  const g0 = await gold(C);
  const fcr = await rpc(C, "GuildBossFight", [String(C.heroes[0]), hkey]);
  if (errOf(fcr)) console.log("hire err", JSON.stringify(errOf(fcr)));
  const fc = D(fcr);
  const g1 = await gold(C);
  check(fc.damage > 0 && Math.abs(fc.mul - 1.26) < 1e-9, "C đánh kèm lính thuê, Hiệu triệu đang mở: ×1.06+0.20 = 1.26 (" + fc.mul + ")");
  const hb = (D(await rpc(B, "GetPlayerHires")).hires || [])[0] || {};
  check(g0 - g1 + fc.reward.gold > 0 && Number(hb.hire_gold) > 0 && Number(hb.hire_gold) === g0 - g1 + fc.reward.gold,
    "vàng thuê trừ của C (" + (g0 - g1 + fc.reward.gold) + ") = tiền công chủ lính B nhận (" + hb.hire_gold + ")");
  r = await rpc(C, "GuildBossFight", [String(C.heroes[1]), hkey]);
  check(!!errOf(r) && errText(r).includes("thuê"), "thuê lại cùng lính trong ngày ⇒ bị chặn");
  r = await rpc(B, "GuildBossFight", [String(B.heroes[1]), hkey]);
  check(!!errOf(r), "tự thuê lính của mình ⇒ bị chặn");
  const rk0 = D(await rpc(A, "GuildBossRank", [0]));
  check(rk0.ranks.length === 3 && rk0.ranks[0].damage_week >= rk0.ranks[1].damage_week && rk0.my_rank > 0, "Rank trong guild: 3 người, giảm dần theo sát thương tuần");
  const rk1 = D(await rpc(A, "GuildBossRank", [1]));
  check(rk1.ranks.length === 1 && rk1.ranks[0].group_id === gid && rk1.my_rank === 1, "Rank guild toàn server: guild của mình hạng 1");
  // ===== 6. Sang tuần mới: bậc về max(1, cũ−2); máu bậc 1 NHỎ HƠN HẲN sát thương 1 trận (không phụ thuộc tải máy) =====
  // Bậc 2 máu = HP1 × hp_mul = 300 > sát thương 1 trận (~50-90; hp_mul tối đa 10) ⇒ 1 trận không hạ được bậc 2 khi chạy song song.
  const HP1 = 30;   // T193: Vĩ thú def cao ⇒ 1 trận của ninja test chỉ ~48-90 sát thương
  await setTune("hp_base", HP1);
  await setTune("hp_mul", 10);
  const t1 = Math.floor(Date.now() / 1000) + 8 * 86400;
  await tick(t1);
  const W1 = GBR.defaults().weekly.find((x) => x.from === 1).items;
  const wkA = await weeks(A.characterId);
  check(wkA.length === 1 && same(sumOf(att(wkA[0])), sumOf(W1)) && (await weeks(Dd.characterId)).length === 0, "sang tuần 1: A (đã đánh tuần trước) nhận thư tuần = quà mốc hạng 1; D chưa đánh ⇒ không có");
  let ix = D(await rpc(A, "GuildBossInfo"));
  check(ix.tier === 1 && ix.hp_max === HP1 && ix.fights_left === 3 && ix.join_hero_ids === "", "sang tuần/ngày mới: bậc 1, máu theo hp_base mới, đủ lượt, ninja đánh lại được");
  // Người mới D vào guild NGAY (giờ thật) ⇒ chưa đủ join_hours.
  const waitJoin = 40000 - (Date.now() - T_GUILD);   // A,B,C phải vào guild > 36 s trước
  if (waitJoin > 0) await sleep(waitJoin);
  await setTune("join_hours", 0.01);   // 36 s: A,B,C vào guild đã lâu hơn, D (vào ngay bây giờ) chưa
  await rpc(Dd, "ApplyGroup", [gid]);
  // Bảng quà admin đổi (bậc 2: vàng 777.777 cho mọi người) ⇒ thư theo bảng mới.
  const tbl = GBR.defaults();
  tbl.tiers[1].member = [{ type: 3, item_id: 0, amount: 777777 }];
  let sv = await H.api.post("/api/guildboss", { tiers: tbl.tiers, weekly: tbl.weekly, reason: "T183 đổi bảng quà bậc 2" });
  check(sv.status === 200, "admin lưu bảng quà Boss Guild (" + sv.status + ")");
  const bad = await H.api.post("/api/guildboss", { tiers: tbl.tiers.slice(1), weekly: tbl.weekly, reason: "T183 sai" });
  check(bad.status === 400, "admin gửi thiếu bậc ⇒ 400");
  await sleep(500);

  // Đánh SONG SONG A và B: tổng damage = đúng máu (không tràn, không trừ đôi), đúng 1 người kết liễu.
  const [pa, pb] = await Promise.all([rpc(A, "GuildBossFight", [String(A.heroes[0])]), rpc(B, "GuildBossFight", [String(B.heroes[0])])]);
  const da = D(pa), db = D(pb);
  check(!errOf(pa) && !errOf(pb) && da.damage > 0 && db.damage > 0, "A, B đánh song song cùng lúc không lỗi");
  // Trận hạ bậc 1 có tier=1 (damage bị cắt đúng máu còn lại); trận kia đánh sang bậc 2 (tier=2, không cắt).
  const killers = [da, db].filter((x) => x.killed);
  const t1dmg = [da, db].filter((x) => x.tier === 1).reduce((s, x) => s + x.damage, 0);
  check(killers.length === 1 && killers[0].tier === 1 && t1dmg === HP1, "song song: đúng 1 người kết liễu, tổng damage bậc 1 = máu bậc (" + t1dmg + " / " + HP1 + ") — không tràn, không trừ đôi");
  const i1r = await rpc(C, "GuildBossInfo");
  if (errOf(i1r)) console.log("i1 err", JSON.stringify(errOf(i1r)));
  const i1 = D(i1r);
  const killerP = da.killed ? A : B;
  const otherP = da.killed ? B : A;
  const otherD = da.killed ? db : da;
  check(i1.tier === 2 && i1.hp === i1.hp_max - otherD.damage && i1.killer_tier === 1 && i1.killer_id === killerP.characterId, "hạ bậc 1 ⇒ bậc 2 đầy NGAY, người kia đánh tiếp vào bậc 2 (máu = đầy − " + otherD.damage + "), Info có đúng người kết liễu (id " + i1.killer_id + ")");
  await sleep(1000);
  const mk = await kills(killerP.characterId), mo = await kills(otherP.characterId);
  const row1 = GBR.defaults().tiers[0];
  const expK = sumOf([].concat(row1.member, row1.top1, row1.killer));   // người kết liễu là top 1 bậc 1 (chỉ người này có sát thương bậc 1)
  check(mk.length === 1 && same(sumOf(att(mk[0])), expK), "thư hạ boss của NGƯỜI KẾT LIỄU = rương + top + phần kết liễu");
  check(mo.length === 0, "người kia chỉ gây sát thương bậc 2 ⇒ KHÔNG có thư bậc 1");
  check((await kills(C.characterId)).length === 0 && (await kills(Dd.characterId)).length === 0, "C, D chưa gây sát thương bậc 1 ⇒ không có thư");

  // Bậc 2: C (cũ) rồi D (mới vào < join_hours). Kết liễu bằng A/B dự phòng nếu chưa hạ.
  await rpc(C, "GuildBossFight", [String(C.heroes[0])]);
  await rpc(Dd, "GuildBossFight", [String(Dd.heroes[0])]);
  for (const [p, k] of [[A, 1], [B, 1], [A, 2], [B, 2]]) {
    if (D(await rpc(C, "GuildBossInfo")).tier >= 3) break;
    await rpc(p, "GuildBossFight", [String(p.heroes[k])]);
  }
  const i2 = D(await rpc(C, "GuildBossInfo"));
  check(i2.tier >= 3, "bậc 2 bị hạ ⇒ lên bậc 3 (" + i2.tier + ")");
  await sleep(1000);
  const mc = await kills(C.characterId), md = await kills(Dd.characterId);
  check(mc.length === 1 && same(sumOf(att(mc[0])), sumOf([{ type: 3, item_id: 0, amount: 777777 }])) || (mc.length === 1 && att(mc[0]).some((c) => c.type === 3 && c.amount >= 777777)),
    "thư bậc 2 của C theo BẢNG MỚI (vàng 777.777)");
  // Người A/B chỉ gây sát thương bậc 2 (không kết liễu) cũng nhận ĐÚNG 1 thư hạ boss bậc 2 (otherP có tier===2 ở trận song song).
  const mo2 = await kills(otherP.characterId);
  check(mo2.length === 1 && att(mo2[0]).some((c) => c.type === 3 && c.amount >= 777777),
    "người góp sát thương bậc 2 (không kết liễu) cũng nhận thư bậc 2");
  check(md.length === 0, "D vào guild < join_hours ⇒ KHÔNG có thư hạ boss (nhưng vẫn đánh được)");
  const gk = await rpc(A, "GetGroupInfo");
  check(!errOf(gk), "Guild +exp/quỹ không làm hỏng GetGroupInfo");

  // ===== 7. Bậc leo cao rồi sang tuần: lùi 2 bậc + thư tuần theo hạng guild =========================
  await setTune("hp_mul", 1);
  await setTune("hp_base", 1);
  const t2 = t1 + 8 * 86400;
  await tick(t2);                      // áp hp_base=1 cho tuần mới (tuần cũ có trận ⇒ thư tuần)
  const iw = D(await rpc(A, "GuildBossInfo"));
  check(iw.hp_max === 1, "hp_base=1 áp ở bậc mới sau sang tuần");
  const wk2 = await weeks(A.characterId);
  check(wk2.length === 2 && same(sumOf(att(wk2[1])), sumOf(W1)), "thư tuần 2 của A: guild hạng 1 toàn server ⇒ đúng quà mốc hạng 1");
  check((await weeks(Dd.characterId)).length === 1, "thành viên có ≥ 1 trận trong tuần (D, chỉ đánh ở tuần 2) nhận thư tuần 2");
  const tierStart = iw.tier;
  for (const [p, k] of [[A, 0], [B, 0], [C, 0], [A, 1], [B, 1]]) {
    const f = D(await rpc(p, "GuildBossFight", [String(p.heroes[k])]));
    if (!f.killed) console.log("  (không kết liễu ở trận này: " + JSON.stringify(f).slice(0, 120) + ")");
  }
  const peak = D(await rpc(A, "GuildBossInfo")).tier;
  check(peak === tierStart + 5, "hp 1 ⇒ mỗi trận hạ 1 bậc, không tràn sang bậc sau: " + tierStart + " → " + peak);
  await tick(t2 + 8 * 86400);
  const ie = D(await rpc(A, "GuildBossInfo"));
  check(ie.tier === Math.max(1, peak - 2), "sang tuần ⇒ lùi 2 bậc: " + peak + " → " + ie.tier);
  check((await weeks(A.characterId)).length === 3, "thư tuần 3 gửi cho A (3 thư tuần tổng)");
  await tick(Math.floor(Date.now() / 1000));   // trả đồng hồ ảo về giờ thật

  if (fails && H.mockSvc) console.log(H.mockSvc.logs.join("").split("\n").filter((l) => /handler error|guild_boss|TypeError|at .*guild_boss/.test(l)).slice(0, 12).join("\n"));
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
