// T68 / J120 — Đấu Trường Giới Hạn (Arena Limited): 8 lệnh `LimitedArena*` của
// `work/client/src/modules/pk/ArenaLimitedView.js` trước đây là stub "unsupported" ở handlers_ext.js.
//
// Kiểm ĐÚNG 5 điều người dùng yêu cầu:
//  1. Info trả danh sách tướng được phép DO ADMIN đặt (server_state 0 / limitedArenaCfg đọc lại ≤1 s);
//  2. Lineup với tướng NGOÀI danh sách bị từ chối (đối chứng âm: tướng CÓ SỞ HỮU nhưng bị cấm);
//  3. Trận thứ 6 trong ngày bị từ chối (5 lượt/ngày);
//  4. Trận thứ 2 trong 10 phút bị từ chối (cooldown);
//  5. Rank + History có dữ liệu sau 1 trận (biên bản trả về là chuỗi cho getVideoBattleRecData).
// Chạy: MOCK_PORT=53720 PGDATABASE=ninja_test node work/tools/tests/t68_limited_arena.js
const path = require("path");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T68_SCHEMA || PORTS.schema("j120");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, SERVER, sql } = require("../t7b_harness");
const WSC = require("../ws_client");
const LAADMIN = require(path.join(SERVER, "../admin/api/limitedarena"));
const ADJUST = require(path.join(SERVER, "../admin/api/adjust"));
const CFG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const CATALOG = (CFG.hero || []).map((r) => Number(r.id)).sort((a, b) => a - b);
const LA = require(path.join(__dirname, "../../server/limited_arena"));
// Kỳ vọng TÍNH TỪ CONFIG của bài (không chép số của server): kim cương hạng r = tổng `box_drop`
// type 5 (kim cương) của `box_id` trong `arena_rank_box`; k = kim_cương(r)/kim_cương(1).
const boxOf = (rank) => (CFG.arena_rank_box.find((b) => rank >= Number(b.rank_start) && rank <= Number(b.rank_end)) || {}).box_id;
const diaOf = (rank) => (CFG.box_drop || []).filter((r) => Number(r.box_id) === Number(boxOf(rank)) && Number(r.type) === 5)
  .reduce((a, r) => a + (Number(r.amount) || 0), 0);
const PK_ROWS = (CFG.goods2 || []).filter((r) => Number(r.id) === 3001).sort((a, b) => Number(a.buy_count) - Number(b.buy_count));

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(68, "T68_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const check = (ok, msg, detail) => H.check(msg, !!ok, detail);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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

async function signup(user, pass) {
  const r = await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) });
  return r.json();
}
async function login(acc) {
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 15000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 1]);
  s.playerId = Number(D(r).player_id) || 0;
  if (!s.playerId) throw new Error("Login lỗi: " + JSON.stringify(errOf(r) || r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  return s;
}

async function main() {
  await H.prepare();
  await H.startMock();
  const up = await signup("j120_" + STAMP, "Abc123456");
  const acc = { accountId: Number(up[0]), key: up[1] };
  const s = await login(acc);

  // Tướng CÓ SỞ HỮU của nhân vật thật (GetHeros) — dùng để chọn danh sách được phép.
  let owned = Object.keys(D(await s.ask("GetHeros", [])).heros || {}).map(Number).sort((a, b) => a - b);
  // Cần ≥6 tướng SỞ HỮU để có tướng thật sự "bị cấm vì ngoài danh sách" (không phải vì chưa có).
  if (owned.length < 7) {
    const want = CATALOG.filter((id) => owned.indexOf(id) < 0).slice(0, 7 - owned.length);
    for (const hid of want) {
      await ADJUST.grantBag(actx(1, [s.playerId], { kind: "hero", ref_id: hid, delta: 1, reason: "T68: tướng để test danh sách" }));
    }
    await waitPending(s.playerId);
    await sleep(500);
    owned = Object.keys(D(await s.ask("GetHeros", [])).heros || {}).map(Number).sort((a, b) => a - b);
  }
  check(owned.length >= 7, "Nhân vật test sở hữu ≥7 tướng (5 dùng được + 1 tướng thứ 6 + 1 tướng bị cấm)",
    owned.slice(0, 8).join(","));
  const allowed = owned.slice(0, 6);       // 6 tướng được phép ⇒ đội 6 tướng là quá trần
  const banned = owned[6] || 0;            // sở hữu nhưng NGOÀI danh sách ⇒ phải bị cấm

  // ---- 1) ADMIN đặt danh sách tướng được phép ------------------------------------------------
  let rejected = false;
  try { await LAADMIN.save(actx(1, {}, { heroes: allowed, cycle: "week" })); } catch (e) { rejected = !!e && e.status === 400; }
  check(rejected, "Lưu cấu hình THIẾU lý do bị từ chối 400 (bắt buộc audit)");
  const saved = await LAADMIN.save(actx(1, {}, { heroes: allowed, cycle: "week", reason: "T68: kỳ test chỉ 5 tướng" }));
  check(saved && saved.ok === 1 && saved.allowed_count === allowed.length,
    "Admin lưu được danh sách tướng được phép", allowed.join(","));

  await s.ask("LimitedArenaInfo", []);          // lần đầu: server nạp cấu hình ở nền (cache 1 s)
  await sleep(1500);
  let info = D(await s.ask("LimitedArenaInfo", []));
  check(Array.isArray(info.heroIds) && info.heroIds.length === allowed.length &&
    allowed.every((id) => info.heroIds.indexOf(id) >= 0),
    "LimitedArenaInfo trả ĐÚNG danh sách tướng admin đặt (heroIds)", JSON.stringify(info.heroIds));
  check(Array.isArray(info.heroes) && info.heroes.length === allowed.length && info.heroes.every((h) => h.owned === 1),
    "Popup danh sách tướng: đúng số lượng, tất cả đã sở hữu");
  check(Number(info.dailyFights) === 5 && Number(info.fightCount) === 0 && Number(info.cooldown) === 600,
    "Info: 5 lượt/ngày, 0 trận đã đấu, cooldown 600 s", "daily=" + info.dailyFights + " cd=" + info.cooldown);
  check(typeof info.day === "string" && typeof info.revision === "string" && info.revision.length > 0,
    "Info có day + revision (client gửi kèm mọi lệnh)", info.day + " / " + info.revision);

  // ---- 2) Đối chứng âm: tướng sở hữu nhưng NGOÀI danh sách bị cấm -----------------------------
  const bad = await s.ask("LimitedArenaLineup", ["attack", [allowed[0], banned].join(","), info.day, info.revision]);
  check(!!errOf(bad), "Lineup TẤN CÔNG với tướng ngoài danh sách bị TỪ CHỐI (đối chứng âm)", "hero #" + banned);
  const badDef = await s.ask("LimitedArenaLineup", ["defense", [banned].join(","), info.day, info.revision]);
  check(!!errOf(badDef), "Lineup PHÒNG THỦ với tướng ngoài danh sách cũng bị TỪ CHỐI", "hero #" + banned);
  const over = await s.ask("LimitedArenaLineup", ["attack", allowed.join(","), info.day, info.revision]);
  check(!!errOf(over), "Lineup quá 5 tướng bị TỪ CHỐI");

  check(Array.isArray(info.heroIds) && info.heroIds.length === 6, "Danh sách được phép có 6 tướng (đủ để thử đội 6)", String(info.heroIds.length));
  const atk = D(await s.ask("LimitedArenaLineup", ["attack", allowed.slice(0, 3).join(","), info.day, info.revision]));
  check(Array.isArray(atk.attack) && atk.attack.length === 3, "Lưu đội hình tấn công 3 tướng trong danh sách", JSON.stringify((atk.attack || []).map((h) => h.hero_id)));
  const def = D(await s.ask("LimitedArenaLineup", ["defense", allowed.slice(0, 4).join(","), info.day, info.revision]));
  check(Array.isArray(def.defense) && def.defense.length === 4 && Number(def.defensePower) > 0,
    "Lưu đội hình phòng thủ 4 tướng + có chiến lực phòng thủ", String(def.defensePower));

  // ---- 3) Đánh trận đầu ⇒ Rank + History có dữ liệu ------------------------------------------
  const foes = D(await s.ask("LimitedArenaOpponents", [])).fighters || [];
  check(foes.length === 3 && foes.every((f) => f.fighter_id && f.player_name),
    "LimitedArenaOpponents trả đúng 3 đối thủ", foes.map((f) => f.player_name).join(" | "));
  const foe = foes[0] || {};
  const f1 = await s.ask("LimitedArenaFight", [foe.fighter_id, info.day, info.revision]);
  const r1 = D(f1);
  check(!errOf(f1), "Trận 1 đánh được (không lỗi)", JSON.stringify(errOf(f1) || ""));
  check(typeof r1.fight_data === "string" && (r1.isWin === 0 || r1.isWin === 1) && Number(r1.newRank) >= 1,
    "Trận 1 trả {isWin, newRank, fight_data} đúng kiểu client đọc",
    "isWin=" + r1.isWin + " newRank=" + r1.newRank + " rec=" + String(r1.fight_data || "").length + "B");

  const ranks = D(await s.ask("LimitedArenaRank", [])).ranks || [];
  check(ranks.length >= 1 && ranks.some((r) => Number(r.rank) >= 1 && r.fighter_id && r.player_name !== undefined),
    "LimitedArenaRank có dòng BXH sau 1 trận", "rows=" + ranks.length);
  const hist = D(await s.ask("LimitedArenaHistory", [])).history || [];
  check(hist.length === 1 && hist[0].result && typeof hist[0].result.fight_data === "string" &&
    typeof hist[0].day === "string",
    "LimitedArenaHistory có 1 dòng kèm biên bản (chuỗi) sau 1 trận",
    "rec=" + String((hist[0] || {}).result && hist[0].result.fight_data || "").length + "B");

  // ---- 4) Trận thứ 2 ngay sau đó (chưa xoá CD) bị từ chối -------------------------------------
  const f2 = await s.ask("LimitedArenaFight", [foe.fighter_id, info.day, info.revision]);
  check(!!errOf(f2), "Trận thứ 2 trong 10 phút bị TỪ CHỐI", JSON.stringify(errOf(f2) || "").slice(0, 120));
  const after2 = D(await s.ask("LimitedArenaInfo", []));
  check(Number(after2.fightCount) === 1, "Trận bị từ chối KHÔNG trừ lượt", "fightCount=" + after2.fightCount);

  // ---- 5) Xoá CD rồi đánh tiếp tới hết 5 lượt; trận thứ 6 bị từ chối --------------------------
  let fought = 1, fail = 0;
  for (let i = 0; i < 4; i += 1) {
    const cd = D(await s.ask("LimitedArenaClearCD", [info.day, info.revision, 0]));
    if (cd.error) { fail += 1; break; }
    const fl = D(await s.ask("LimitedArenaOpponents", [])).fighters || [];
    const r = await s.ask("LimitedArenaFight", [(fl[0] || foe).fighter_id, info.day, info.revision]);
    if (errOf(r)) { fail += 1; break; }
    fought += 1;
  }
  check(fail === 0 && fought === 5, "Đánh đủ 5 lượt (mỗi trận xoá CD bằng KC)", "fought=" + fought + " fail=" + fail);
  const f6 = await s.ask("LimitedArenaFight", [foe.fighter_id, info.day, info.revision]);
  check(!!errOf(f6), "Trận thứ 6 trong ngày bị TỪ CHỐI", JSON.stringify(errOf(f6) || "").slice(0, 120));
  const info6 = D(await s.ask("LimitedArenaInfo", []));
  check(Number(info6.fightCount) === 5 && Number(info6.dailyFights) === 5,
    "Sau 5 trận: fightCount=5/5", info6.fightCount + "/" + info6.dailyFights);
  const hist6 = D(await s.ask("LimitedArenaHistory", [])).history || [];
  check(hist6.length === 5, "Lịch sử có 5 dòng sau 5 trận", "rows=" + hist6.length);
  // ---- 6) Quà hạng (J125): hạng 2 = round(1000·k) Táo / round(10·k) Rương; Khung CHỈ hạng 1 ------
  const k2 = diaOf(2) / diaOf(1);
  const rew1 = LA.rankReward(1) || [];
  const rew2 = LA.rankReward(2) || [];
  const amt = (list, id) => Number(((list.find((x) => Number(x.item_id) === id)) || {}).amount) || 0;
  check(amt(rew2, 10150) === Math.round(1000 * k2) && amt(rew2, 11020) === Math.max(0, Math.round(10 * k2)),
    "Hạng 2: Táo/Rương = round(1000k)/round(10k) theo kim cương Đấu trường thường (k=" + k2 + ")",
    "apples=" + amt(rew2, 10150) + " chests=" + amt(rew2, 11020));
  check(amt(rew1, 10150) === 1000 && amt(rew1, 11020) === 10 && amt(rew1, 808) === 1,
    "Hạng 1: 1000 Táo + 10 Rương + Khung Discord 8", JSON.stringify(rew1));
  check(amt(rew1, 808) === 1 && amt(rew2, 808) === 0, "Khung Discord CHỈ có ở hạng 1, hạng 2 KHÔNG có");
  check(LA.rankReward(0) === null, "Hạng ngoài bảng arena_rank_box ⇒ không quà (đối chứng âm)");

  // ---- 7) Mua lượt (J125): cùng nguồn goods2 3001 với Đấu trường thường -------------------------
  const price0 = Number(PK_ROWS[0].price), step0 = Number(PK_ROWS[0].value);
  const VIPMAX = Math.max.apply(null, (CFG.vip_level || []).map((r) => Number(r.vip) || 0));
  // Trần thật = số dòng goods2 3001 mà VIP hiện tại đủ `need_vip_lv` (đúng luật BuyGoods2/zzz_shop).
  const rowsFor = (vip) => PK_ROWS.filter((r) => Number(r.need_vip_lv) <= Number(vip)).length;
  const attrOf = async (sock) => (await sock.ask("PlayerInfo", [])).data.player_attr;
  let ib = D(await s.ask("LimitedArenaInfo", []));
  check(Number(ib.buyPrice) === price0 && Number(ib.buyFights) === step0,
    "Info: giá + số lượt mỗi lần mua = goods2 3001 (Đấu trường thường)",
    "price=" + ib.buyPrice + " fights=" + ib.buyFights + " / cfg " + price0 + "/" + step0);
  const vip0 = Number((await attrOf(s)).vip_lv);
  await ADJUST.adjust(actx(1, [s.playerId], { stone: price0 * (PK_ROWS.length + 2), reason: "T68: kim cương để thử mua lượt" }));
  await waitPending(s.playerId); await sleep(400);
  const stone0 = Number((await attrOf(s)).stone);
  // Mua tới hết số dòng VIP hiện tại cho phép, trừ dần đúng giá mỗi lần.
  let buyOk = 0, vipErr = null, stoneNow = stone0;
  while (buyOk < rowsFor(vip0)) {
    ib = D(await s.ask("LimitedArenaInfo", []));
    const at = await s.ask("LimitedArenaBuyFights", [ib.day, ib.revision, ib.buyCount]);
    if (errOf(at)) { vipErr = errOf(at); break; }
    buyOk += 1;
    const na = await attrOf(s);
    if (stoneNow - Number(na.stone) !== price0) { vipErr = { bad: "trừ sai giá" }; break; }
    stoneNow = Number(na.stone);
  }
  check(buyOk === rowsFor(vip0) && !vipErr && Number((await attrOf(s)).stone) === stone0 - price0 * rowsFor(vip0),
    "Mua đúng " + rowsFor(vip0) + " lượt (trần VIP " + vip0 + "): mỗi lần −" + price0 + " KC, +" + step0 + " lượt",
    "ok=" + buyOk + " vipErr=" + JSON.stringify(vipErr));
  // Đối chứng âm 1: dòng kế cần VIP cao hơn ⇒ TỪ CHỐI, không trừ kim cương.
  ib = D(await s.ask("LimitedArenaInfo", []));
  const stoneVip = Number((await attrOf(s)).stone);
  const noVip = await s.ask("LimitedArenaBuyFights", [ib.day, ib.revision, ib.buyCount]);
  check(!!errOf(noVip) && Number((await attrOf(s)).stone) === stoneVip,
    "Dòng kế cần need_vip_lv cao hơn VIP hiện tại ⇒ TỪ CHỐI, không trừ KC",
    JSON.stringify(errOf(noVip) || "").slice(0, 100));
  // Nâng VIP lên trần game (đường admin, có audit) rồi mua hết số dòng còn lại.
  await ADJUST.adjust(actx(1, [s.playerId], { vip: VIPMAX - Number((await attrOf(s)).vip_lv), reason: "T68: nâng VIP thử trần mua" }));
  await waitPending(s.playerId); await sleep(400);
  const vipMaxNow = Number((await attrOf(s)).vip_lv);
  const s2 = await login(acc);
  let bought = buyOk;
  while (bought < rowsFor(vipMaxNow)) {
    ib = D(await s2.ask("LimitedArenaInfo", []));
    const at = await s2.ask("LimitedArenaBuyFights", [ib.day, ib.revision, ib.buyCount]);
    if (errOf(at)) break;
    bought += 1;
  }
  const ibFull = D(await s2.ask("LimitedArenaInfo", []));
  // Trần ngày = SỐ DÒNG goods2 3001 (21). Dòng cuối cần VIP 20 trong khi trần VIP game là 19 nên thực
  // tế chặn ở dòng thứ 20 — đúng y Đấu trường thường (cùng bảng, cùng cổng VIP).
  check(LA.pkRows().length === PK_ROWS.length && bought === rowsFor(vipMaxNow) &&
    Number(ibFull.buyCount) === rowsFor(vipMaxNow) && ibFull.buyAvailable === false,
    "Mua đủ trần: trần ngày = " + PK_ROWS.length + " dòng goods2 3001, chặn ở dòng VIP cho phép (" + rowsFor(vipMaxNow) + ")",
    "bought=" + bought + " buyCount=" + ibFull.buyCount + " cfgRows=" + LA.pkRows().length);
  // Đối chứng âm 2: vượt trần ngày ⇒ TỪ CHỐI, không trừ kim cương.
  const stoneFull = Number((await attrOf(s2)).stone);
  const overBuy = await s2.ask("LimitedArenaBuyFights", [ibFull.day, ibFull.revision, ibFull.buyCount]);
  check(!!errOf(overBuy), "Mua LẦN NỮA (vượt trần) ⇒ TỪ CHỐI (đối chứng âm)", JSON.stringify(errOf(overBuy) || "").slice(0, 100));
  check(Number((await attrOf(s2)).stone) === stoneFull, "Lần mua bị từ chối KHÔNG trừ kim cương", "stone=" + stoneFull);

  // Không được có exception nào trong handler (index.js biến nó thành mã -1 chung chung).
  const boom = H.mockSvc.logs.join("").split("\n").filter((l) => l.indexOf("handler error") >= 0);
  check(boom.length === 0, "Mock KHÔNG có lỗi handler nào trong cả bài", boom.slice(0, 2).join(" | "));
}

main()
  .catch((e) => { check(false, "Ngoại lệ khi chạy test: " + e.message, e.stack && e.stack.split("\n")[1]); })
  .then(async () => {
    try { await H.finish(); } catch (e) { console.log("finish lỗi: " + e.message); }
    console.log("\nTỔNG: " + H.pass + " PASS / " + H.fail + " FAIL");
    process.exit(H.fail ? 1 : 0);
  });
