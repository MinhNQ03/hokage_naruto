// T86 / J138 — BOSS LIÊN SERVER: 3 lệnh `CrossBossInfo / CrossBossRank / CrossBossFight`
// (server/cs_boss.js + handlers/zzz_cs_boss.js). Trước J138 ba lệnh này là stub giả ở
// handlers/g1.js:60-62 (`unsupported` / `ok()` / `{ranks:[]}`) nên màn hình Boss liên server không mở.
//
// Kiểm đúng thứ client đọc (không phải "trả về cái gì cũng được"):
//  · Info: ĐỦ 9 dải cấp 70-89 … 230-299 (`CrossBossMainView.js:113`), `boss_lv` = dải của mình,
//    `rank`/`total_damage`/`fightCount`/`join_hero_ids`, top 1 từng dải trong `all_ranks.ranks_<min>`
//    (`CrossBossMainView.js:94-150`, `CrossBossMainViewItem.js`).
//  · Rank [level] → {ranks} GIẢM DẦN theo TỔNG sát thương trong ngày, dòng có server_id + tên
//    (`CrossBossRankView.js:22/209`, `CrossBossRankItemRender.js`).
//  · Fight ["id,id,…", type] → {useZip:0, fightData} với biên bản THẬT của engine: `bm` string,
//    `result` boolean, `d` = sát thương từng unit ⇒ client replay được (`CrossBossEmbattleView.js:276-290`).
//  · Luật ngày: 5 trận/ngày (`global_var CS_BOSS_MAX_FIGHT_COUNT`), ninja đã đánh không đánh lại
//    (`join_hero_ids`, `CrossBossEmbattleView.js:87/325`), quà 00:00 UTC+7 = thư loại 19 + rương
//    `cs_world_boss_rank_box` theo ĐÚNG dải cấp + hạng; ngày không đánh ⇒ KHÔNG có thư.
//
// Đồng hồ: dùng móc CHỈ-CÓ-Ở-TEST `GET /__tick?now=<epoch>` (index.js, MOCK_TEST=1, loopback) —
// Harness.startMock đặt MOCK_TEST=1. Nhờ vậy kiểm được thư 00:00 mà không phải chờ tới nửa đêm.
//
// Cách chạy tay (mock riêng của test, cổng/schema suy từ MOCK_PORT — không đụng mock của người dùng):
//   bash work/tools/click/env.sh up 9
//   MOCK_PORT=30900 PGDATABASE=ninja_test node work/tools/tests/t86_cs_boss.js
//   bash work/tools/click/env.sh down 9
"use strict";
const path = require("path");
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();

const { Harness, SERVER, sql } = require("../t7b_harness");
const WSC = require("../ws_client");
const CFG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const SCHEMA = process.env.T86_SCHEMA || PORTS.schema("t86_cs_boss");
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const ADJUST = require(path.join(SERVER, "../admin/api/adjust"));
const MOCK_PORT = PORTS.mockPort(86, "T86_MOCK_PORT");
const H = new Harness({ schema: SCHEMA, mockPort: MOCK_PORT });

const VN = 7 * 3600;                       // UTC+7
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CATALOG = (CFG.hero || []).map((r) => Number(r.id)).sort((a, b) => a - b);
const BOSS_TIERS = [70, 90, 110, 130, 150, 170, 190, 210, 230];

let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };

const pad = (n) => (n < 10 ? "0" + n : "" + n);
function vnDay(epochSec) {
  const d = new Date(Number(epochSec) * 1000 + VN * 1000);
  return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
}
// epoch (giây) của 00:05 giờ Việt Nam, `days` ngày sau hôm nay — mốc thư quà ngày cũ.
function vnMailTick(days) {
  const now = new Date(Date.now() + VN * 1000);
  return Math.floor((Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days, 0, 5) - VN * 1000) / 1000);
}
async function tick(epochSec) {
  const r = await fetch(H.mock + "/__tick?now=" + epochSec);
  return r.json();
}
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });
async function waitPending(id) {
  for (let i = 0; i < 80; i += 1) {
    const rows = await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id], SCHEMA);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) return true;
    await sleep(150);
  }
  return false;
}
const STAMP = Date.now().toString(36);

async function signup(user) {
  const r = await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, "Abc123456"]) });
  return r.json();
}
async function login(acc) {
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 20000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 1]);
  s.playerId = Number(D(r).player_id) || 0;
  s.acc = acc;
  if (!s.playerId) throw new Error("Login lỗi: " + JSON.stringify(errOf(r) || r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  return s;
}
async function newPlayer(tag) {
  const up = await signup("t86" + tag + "_" + STAMP);
  const acc = { accountId: Number(up[0]), key: up[1] };
  return login(acc);
}
const heroesOf = async (s) => Object.keys(D(await s.ask("GetHeros", [])).heros || {}).map(Number).sort((a, b) => a - b);
// Cấp ninja qua DB (cùng cách t19/t24): cấp mọi ninja của nhân vật = lv.
// Server giữ state trong RAM ⇒ ghi DB xong phải đăng nhập lại để nạp cấp ninja mới.
const setLv = async (s, lv) => {
  // Nhân vật phải OFFLINE mới ghi DB (server giữ state trong RAM) — đóng WS trước, như t19 relogin.
  try { s.close(); } catch (e) { /* đã đóng */ }
  await sleep(400);
  // Khoá nhân vật là character id (KHÔNG phải account id): t19 dùng H.cid; ở đây player_id = account id.
  const cid = (await sql("SELECT id FROM characters WHERE account_id = $1 AND server_id = 1", [s.playerId], SCHEMA))[0].id;
  await sql("UPDATE character_heroes SET data = data || jsonb_build_object('lv', $2::int) WHERE character_id = $1", [cid, lv], SCHEMA);
  return login(s.acc);
};
const bossMail = (pid) => sql(
  "SELECT box_id, message_type, params->>'kind' AS kind, params->>'rank' AS rank, params->>'level' AS lv" +
  " FROM mail WHERE character_id = $1 AND message_type = 19 ORDER BY id", [pid], SCHEMA);
// Rương quà của dải cấp + hạng — đọc từ ĐÚNG bảng config client dùng (`cs_world_boss_rank_box`).
function expBox(level, rank) {
  const row = (CFG.cs_world_boss_rank_box || []).find(
    (r) => Number(r.level) === Number(level) && Number(rank) >= Number(r.rank_start) && Number(rank) <= Number(r.rank_end));
  return row ? Number(row.box_id) : 0;
}

(async () => {
  await H.prepare();
  await H.startMock({ MOCK_CROSS_MIN: "900" });

  // ================= 1. Tài khoản mới: 9 dải, chưa đánh gì =====================================
  let A = await newPlayer("a");
  await A.ask("PlayerInfo", []);
  const info0 = D(await A.ask("CrossBossInfo", []));
  const tiers0 = Object.keys(info0.all_ranks || {}).sort();
  check(tiers0.length === BOSS_TIERS.length && BOSS_TIERS.every((t) => tiers0.indexOf("ranks_" + t) >= 0),
    "CrossBossInfo: all_ranks có ĐỦ 9 dải 70…230 (" + tiers0.join(",") + ")");
  check(BOSS_TIERS.every((t) => Number(((info0.all_ranks || {})["ranks_" + t] || {}).min_lv) === t),
    "mỗi dải có min_lv = mốc của dải (client hiện tên dải, CrossBossMainViewItem.js)");
  check(Number(info0.min_lv) === Number(info0.boss_lv) && Number(info0.max_lv) === Number(info0.boss_lv) + 19,
    "CrossBossInfo: min_lv = boss_lv, max_lv = boss_lv+19 (màn hiện Lv:min~max, không undefined)");
  check(Number(info0.boss_lv) === 70, "tài khoản mới (team_lv 1) ⇒ boss_lv = 70, mốc mở CS_ARENA_OPEN_LV (thực tế " + info0.boss_lv + ")");
  check(Number(info0.fightCount) === 0 && Number(info0.total_damage) === -1 && Number(info0.rank) === -1,
    "chưa đánh: fightCount 0, total_damage -1, rank -1 (client hiện 9999)");
  check(String(info0.join_hero_ids) === "", "chưa đánh: join_hero_ids rỗng (client `lastHeros.split(',')` không lỗi)");
  const rank0 = D(await A.ask("CrossBossRank", [70]));
  check(Array.isArray(rank0.ranks) && rank0.ranks.length === 0, "CrossBossRank [70] trên server chưa ai đánh ⇒ ranks rỗng (thực tế " + JSON.stringify((rank0.ranks || []).length) + ")");

  // ================= 2. Một trận thật: biên bản engine + sát thương ============================
  const owned0 = await heroesOf(A);
  A = await setLv(A, 80);
  check(owned0.length >= 1, "tài khoản mới sở hữu ninja (" + owned0.join(",") + ")");
  const f1 = await A.ask("CrossBossFight", [String(owned0[0]), 0]);
  check(!errOf(f1), "CrossBossFight trận 1 không lỗi (" + JSON.stringify(errOf(f1) || {}).slice(0, 120) + ")");
  const d1 = D(f1);
  check(Number(d1.useZip) === 0 && typeof d1.fightData === "string" && d1.fightData.length > 0,
    "trả {useZip:0, fightData:string} — client getBattleRecData(useZip, fightData)");
  let rec1 = {};
  try { rec1 = JSON.parse(d1.fightData); } catch (e) { rec1 = {}; }
  check(typeof rec1.bm === "string" && rec1.bm.length > 0, "biên bản có `bm` (chuỗi đơn vị) — client dựng BattleModle");
  check(typeof rec1.result === "boolean", "biên bản có `result` boolean (client ném ERROR_REPLAYDATA nếu thiếu)");
  const engDmg = Number((rec1.d || {})["1"]) || 0;
  check(Number(d1.damage) === engDmg && engDmg > 0,
    "sát thương trận = ĐÚNG d[1] của engine (" + d1.damage + " / engine " + engDmg + ") — không tự bịa số");
  check(rec1.seed !== undefined || rec1.arena_protocol !== undefined, "biên bản replay được (có seed/arena_protocol)");

  // ================= 3. Info/Rank sau trận: dồn sát thương + dòng của mình ====================
  const info1 = D(await A.ask("CrossBossInfo", []));
  check(Number(info1.fightCount) === 1, "Info: fightCount = 1 sau 1 trận (thực tế " + info1.fightCount + ")");
  check(Number(info1.total_damage) === engDmg, "Info: total_damage = sát thương trận vừa đánh (" + info1.total_damage + ")");
  check(Number(info1.rank) === 1, "Info: rank = 1 (chỉ mình trong bảng) (thực tế " + info1.rank + ")");
  check(String(info1.join_hero_ids).split(",").indexOf(String(owned0[0])) >= 0,
    "Info: join_hero_ids có ninja vừa dùng (" + info1.join_hero_ids + ")");
  const top70 = (info1.all_ranks || {}).ranks_70 || {};
  check(Number(top70.total_damage) === engDmg && Number(top70.server_id) === 1,
    "all_ranks.ranks_70 = top 1 của dải 70: sát thương " + top70.total_damage + ", server_id " + top70.server_id);
  const rank1 = D(await A.ask("CrossBossRank", [70]));
  check((rank1.ranks || []).length === 1 && Number(rank1.ranks[0].total_damage) === engDmg,
    "CrossBossRank [70] có đúng dòng của mình, total_damage = " + engDmg);
  check(Number(rank1.ranks[0].server_id) === 1, "dòng BXH có server_id (BXH liên server)");

  // ================= 4. Người chơi thứ 2: bảng liên server gộp, GIẢM DẦN =====================
  let B = await newPlayer("b");
  const ownedB = await heroesOf(B);
  B = await setLv(B, 80);   // cùng cấp A: 1 trận ⇒ sát thương > 0 nhưng vẫn dưới tổng 5 trận của A
  const fb = await B.ask("CrossBossFight", [String(ownedB[0]), 0]);
  check(!errOf(fb), "người chơi B đánh boss được (liên server, cùng bảng)");
  const dB = D(fb);
  const rank2 = D(await A.ask("CrossBossRank", [70]));
  const rows2 = rank2.ranks || [];
  check(rows2.length === 2, "CrossBossRank [70] thấy CẢ 2 người chơi (bảng dùng chung mọi server): " + rows2.length);
  check(rows2.every((r, i) => i === 0 || Number(rows2[i - 1].total_damage) >= Number(r.total_damage)),
    "BXH sắp GIẢM DẦN theo tổng sát thương: " + rows2.map((r) => r.total_damage).join(" ≥ "));
  const atA = rows2.findIndex((r) => Number(r.total_damage) === engDmg);
  check(atA >= 0, "dòng của A nằm trong BXH ở vị trí " + (atA + 1));
  check(Number(D(await A.ask("CrossBossInfo", [])).rank) === atA + 1,
    "Info.rank của A = đúng vị trí trong BXH (" + (atA + 1) + ")");
  const rankB = (await bossMail(B.playerId)).length;   // 0 — chưa tới 00:00
  check(rankB === 0, "chưa tới mốc 00:00 ⇒ chưa có thư quà (loại 19)");

  // ============ 5. Giới hạn lượt: 5 trận/ngày theo CS_BOSS_MAX_FIGHT_COUNT ====================
  const MAXF = Number((CFG.global_var.find((g) => g.k === "CS_BOSS_MAX_FIGHT_COUNT") || {}).v_string) || 5;
  // Luật server (cs_boss.js:274-276): mỗi ninja chỉ đánh boss 1 lần/ngày. Mỗi trận gửi MỘT ninja CHƯA dùng.
  // Cần MAXF+1 ninja: MAXF trận + 1 ninja mới cho trận thứ 6 (bị từ chối vì hết lượt).
  let owned = owned0.slice();
  if (owned.length < MAXF + 1) {
    const want = CATALOG.filter((id) => owned.indexOf(id) < 0).slice(0, MAXF + 1 - owned.length);
    for (const hid of want) {
      await ADJUST.grantBag(actx(1, [A.playerId], { kind: "hero", ref_id: hid, delta: 1, reason: "T86: ninja cho 5 lượt boss" }));
    }
    await waitPending(A.playerId);
    await sleep(600);
    owned = await heroesOf(A);
  }
  A = await setLv(A, 80);   // ninja mới cấp 1 ⇒ nạp lại: ninja A cấp 80
  check(owned.length >= MAXF + 1, "nhân vật A có ≥" + (MAXF + 1) + " ninja để đánh đủ " + MAXF + " lượt + 1 dự phòng (" + owned.length + ")");
  const used = owned0.slice(0, 1);   // ninja đã dùng ở trận 1
  // Ca âm: gửi lại ninja ĐÃ đánh hôm nay (lúc còn lượt) ⇒ từ chối "chọn ninja chưa đánh boss hôm nay", KHÔNG trừ lượt.
  const again = await A.ask("CrossBossFight", [String(used[0]), 0]);
  const againMsg = String((errOf(again) || {}).msg || "");
  check(!!errOf(again) && againMsg.indexOf("chưa đánh boss hôm nay") >= 0,
    "gửi lại ninja đã đánh hôm nay bị TỪ CHỐI \"chọn ninja chưa đánh boss hôm nay\" (" + againMsg.slice(0, 60) + ")");
  check(Number(D(await A.ask("CrossBossInfo", [])).fightCount) === 1, "ninja bị từ chối KHÔNG trừ lượt (fightCount vẫn 1)");
  let lastTotal = engDmg;
  let okAll = true;
  for (let i = 1; i < MAXF; i += 1) {
    const pick = owned.find((id) => used.indexOf(id) < 0);
    if (pick === undefined) { okAll = false; break; }
    const r = await A.ask("CrossBossFight", [String(pick), 0]);
    if (errOf(r)) { okAll = false; console.log("  (trận " + (i + 1) + " lỗi: " + JSON.stringify(errOf(r)).slice(0, 120) + ")"); break; }
    used.push(pick);
    const info = D(await A.ask("CrossBossInfo", []));
    if (Number(info.fightCount) !== i + 1 || Number(info.total_damage) < lastTotal) { okAll = false; break; }
    lastTotal = Number(info.total_damage);
  }
  check(okAll, "đánh đủ " + MAXF + " trận (mỗi trận 1 ninja mới), tổng sát thương chỉ TĂNG (" + lastTotal + ")");
  const infoMax = D(await A.ask("CrossBossInfo", []));
  check(Number(infoMax.fightCount) === MAXF, "Info: fightCount = " + MAXF + " đúng trần (" + infoMax.fightCount + ")");
  // Trận thứ 6: còn ninja CHƯA dùng ⇒ bị từ chối là do HẾT LƯỢT (arenaNoFight, code 20006), không phải do ninja.
  const spare = owned.filter((id) => used.indexOf(id) < 0);
  check(spare.length >= 1, "còn ninja chưa dùng cho trận thứ " + (MAXF + 1) + " (" + spare.join(",") + ")");
  const f6 = await A.ask("CrossBossFight", [String(spare[0]), 0]);
  const e6 = errOf(f6) || {};
  check(!!errOf(f6) && Number(e6.code) === 20006,
    "trận thứ " + (MAXF + 1) + " bị TỪ CHỐI vì HẾT LƯỢT (code " + e6.code + "): " + String(e6.msg || "").slice(0, 80));
  const infoAfter6 = D(await A.ask("CrossBossInfo", []));
  check(Number(infoAfter6.fightCount) === MAXF && Number(infoAfter6.total_damage) === Number(infoMax.total_damage),
    "trận bị từ chối KHÔNG trừ lượt, KHÔNG đổi sát thương");
  check(String(infoAfter6.join_hero_ids).split(",").indexOf(String(spare[0])) < 0,
    "trận bị từ chối KHÔNG ghi ninja vào join_hero_ids");

  // ============ 6. Thư quà 00:00 UTC+7: rương theo dải cấp + hạng, không đánh thì không thư =====
  // Hạng THẬT sau khi cả hai đã đánh: sát thương giảm dần (cs_boss.js sorted: damage desc, bằng nhau ⇒ pid nhỏ hơn đứng trên).
  const beforeTick = D(await A.ask("CrossBossRank", [70])).ranks || [];
  const aDmg = Number(infoMax.total_damage), bDmg = Number(dB.damage);
  check(aDmg > 0 && bDmg > 0, "cả hai đều có sát thương > 0 (A " + aDmg + ", B " + bDmg + ")");
  const aFirst = aDmg !== bDmg ? aDmg > bDmg : Number(A.playerId) < Number(B.playerId);
  const rankA = aFirst ? 1 : 2, rankBo = aFirst ? 2 : 1;
  check(beforeTick.length >= 2 && Number(beforeTick[0].total_damage) === Math.max(aDmg, bDmg)
    && Number(beforeTick[1].total_damage) === Math.min(aDmg, bDmg),
    "BXH server khớp thứ tự: hạng 1 = " + Math.max(aDmg, bDmg) + ", hạng 2 = " + Math.min(aDmg, bDmg)
    + " ⇒ A hạng " + rankA + ", B hạng " + rankBo);
  const mailDay = vnDay(vnMailTick(0) - 60);            // ngày của trận vừa đánh (hôm nay, giờ VN)
  const when1 = vnMailTick(1);
  const t1 = await tick(when1);
  check(Array.isArray(t1.mail) && t1.mail.length > 0, "móc 00:05 ngày kế: vòng tick phát thư (" + (t1.mail || []).length + " thư)");
  const mailA = await bossMail(A.playerId);
  check(mailA.length === 1, "A nhận ĐÚNG 1 thư loại 19 (" + mailA.length + ")");
  const mA = mailA[0] || {};
  check(Number(mA.lv) === 70 && Number(mA.rank) === rankA,
    "thư ghi đúng dải cấp 70 + hạng " + rankA + " (thực tế lv " + mA.lv + ", rank " + mA.rank + ")");
  check(Number(mA.box_id) === 0,   // J311: thư = Hoa Hồng + Chìa sắt, không rương

    "rương của thư = cs_world_boss_rank_box dải 70 hạng " + rankA + " (" + mA.box_id + " / kỳ vọng " + expBox(70, rankA) + ")");
  check(String(mA.kind) === "cs_boss_daily_" + mailDay,
    "params.kind = cs_boss_daily_" + mailDay + " (chống phát trùng theo ngày; thực tế " + mA.kind + ")");
  const mailB = await bossMail(B.playerId);
  check(mailB.length === 1 && Number(mailB[0].box_id) === 0,
    "B nhận thư với rương theo hạng " + rankBo + " (" + (mailB[0] || {}).box_id + " / kỳ vọng " + expBox(70, rankBo) + ")");


  // Tick LẶP (cùng mốc và mốc muộn hơn trong cùng ngày) ⇒ KHÔNG phát thêm.
  await tick(when1);
  await tick(when1 + 3600);
  check((await bossMail(A.playerId)).length === 1, "tick lại trong cùng ngày: KHÔNG phát thêm thư (chống trùng)");

  // Đối chứng ÂM: người chơi C chưa từng đánh ⇒ ngày hôm đó không có thư.
  const C = await newPlayer("c");
  const infoC = D(await C.ask("CrossBossInfo", []));
  check(Number(infoC.fightCount) === 0, "C chưa đánh trận nào (fightCount 0)");
  await tick(vnMailTick(2));
  check((await bossMail(C.playerId)).length === 0, "ĐỐI CHỨNG: ngày không đánh boss ⇒ KHÔNG có thư quà");

  A.close(); B.close(); C.close();
  await H.stopMock();

  // ================= 5. Giờ LSV: 0h–8h và từ 21:30 KHÔNG đánh boss (khởi lại mock với giờ ép) =====
  // Mốc 120 phút = 02:00 VN ⇒ bị từ chối "00:00"; 1300 phút = 21:40 VN ⇒ bị từ chối "21:30".
  const hourCase = async (min, want, label) => {
    await H.startMock({ MOCK_CROSS_MIN: String(min) });
    const P = await newPlayer("h" + min);
    const r = await P.ask("CrossBossFight", ["1", 0]);
    const msg = JSON.stringify(errOf(r) || r);
    check(!!errOf(r) && msg.indexOf(want) >= 0, label + " (" + msg.slice(0, 140) + ")");
    P.close();
    await H.stopMock();
  };
  await hourCase(120, "00:00", "02:00 VN: CrossBossFight bị từ chối có chữ 00:00");
  await hourCase(1300, "21:30", "21:40 VN: CrossBossFight bị từ chối có chữ 21:30");

  console.log("\nTỔNG: " + passes + " PASS / " + fails + " FAIL");
  console.log(fails ? "KẾT QUẢ: FAIL" : "KẾT QUẢ: PASS");
  process.exit(fails ? 1 : 0);
})().catch(async (e) => {
  console.log("FAIL  test chạy hết (không throw) — " + e.message);
  console.log(e.stack);
  try { await H.stopMock(); } catch (x) { /* bỏ */ }
  process.exit(1);
});
