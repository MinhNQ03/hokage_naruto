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
const Module = require("module");
const { execFileSync } = require("child_process");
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
// J130 — commit TRƯỚC khi sửa `work/server/limited_arena.js`, dùng cho ĐỐI CHỨNG ÂM (nạp nguyên văn
// bằng `git show <hash>:...` trong tiến trình test, không ghi ra đĩa), giống t20/t14c.
const REPO = path.join(SERVER, "..", "..");
const BASE_COMMIT = "36d410b570fc1576cc884a5ae6e0c150f2421f9e";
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
  // BUG người dùng (a)(c): bảng cũ chỉ có người thật, ghép vào CUỐI mảng ⇒ người đầu tiên = hạng 1,
  // NPC bịa quanh hạng của mình. Luật mới: NPC giữ mọi hạng trống, người mới bốc hạng ngẫu nhiên.
  const myRank = Number(D(await s.ask("LimitedArenaInfo", [])).rank) || 0;
  check(myRank > 50 && myRank !== 1,
    "Người mới vào KHÔNG nằm hạng 1 (đối chứng âm: bảng cũ ghép vào cuối ⇒ hạng 1)", "rank=" + myRank);
  const rs = ranks.map((r) => Number(r.rank));
  const uniqRanks = new Set(rs).size === rs.length;
  const ascRanks = rs.every((r, i) => i === 0 || r > rs[i - 1]);
  const npcRows = ranks.filter((r) => Number(r.fighter_id) >= 900000).length;
  check(ranks.length >= 10 && ascRanks && uniqRanks && npcRows === 50,
    "BXH ≥10 dòng: hạng TĂNG DẦN, KHÔNG TRÙNG, 50 hạng đầu do NPC giữ khi chưa có người thật",
    "rows=" + ranks.length + " npc=" + npcRows + " asc=" + ascRanks + " uniq=" + uniqRanks);
  check(ranks.some((r) => Number(r.player_id) === s.playerId && Number(r.rank) === myRank),
    "BXH có dòng của CHÍNH mình, đúng hạng LimitedArenaInfo trả", "rank=" + myRank);
  // Luật đổi hạng — hàm THUẦN đúng hàm applyFight dùng (thắng/thua do engine nên không ép được trong WS).
  const lb = { byRank: {}, seq: 0 };
  lb.byRank[2300] = { pid: 7 }; lb.byRank[2100] = { pid: 8 };
  const rose = LA.swapWin(lb, 7, 2300, 2100);
  check(rose === 2100 && LA.rankOf(lb, 7) === 2100 && LA.rankOf(lb, 8) === 2300,
    "Thắng người hạng CAO hơn ⇒ lên đúng hạng đó, người kia xuống hạng cũ",
    "7=" + LA.rankOf(lb, 7) + " 8=" + LA.rankOf(lb, 8));
  check(LA.swapWin(lb, 7, 2100, 3000) === 2100, "Thắng người hạng THẤP hơn ⇒ hạng không đổi");
  const seatNew = LA.emptyRank({ byRank: {} }, () => 0);
  check(seatNew >= 2000 && seatNew <= 4000 && seatNew !== 1,
    "Hạng của người mới nằm trong 2000..4000 (bảng cũ: 1)", "rank=" + seatNew);
  // Tài khoản thứ hai: hạng riêng, không đụng hạng tài khoản thứ nhất (bug (c)).
  const up2 = await signup("j120b_" + STAMP, "Abc123456");
  const sOther = await login({ accountId: Number(up2[0]), key: up2[1] });
  const otherRank = Number(D(await sOther.ask("LimitedArenaInfo", [])).rank) || 0;
  check(otherRank > 50 && otherRank !== myRank,
    "Tài khoản thứ hai có hạng RIÊNG (>50, khác hạng tài khoản 1) — BXH không chỉ có mình tôi",
    "acc1=" + myRank + " acc2=" + otherRank);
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

  // ---- 5b) J129 (A): MUA LƯỢT KHÔNG ĐƯỢC CỘNG 2 LẦN -------------------------------------------
  // Gốc work/server/limited_arena.js:550 (cũ): dailyFights() đã cộng boughtFights mà buyFights() còn
  // trừ b.fights ⇒ mua 5 thành 10 lượt (UI 10/10) VÀ fightCount về 0 ⇒ client ArenaLimitedView.js:1166
  // (info.fightCount > 0 && diff < cooldown) ẩn đồng hồ + nút "Xóa CD" trong khi server vẫn chặn 10 phút.
  const stoneNow2 = async () => Number((await s.ask("PlayerInfo", [])).data.player_attr.stone);
  const preBuy = 1;                                    // số lần mua ở khối này (để khối 7 không lệch trần)
  const stepBuy = Number(PK_ROWS[0].value), priceBuy = Number(PK_ROWS[0].price);
  let ib0 = D(await s.ask("LimitedArenaInfo", []));
  const leftBefore = Number(ib0.dailyFights) - Number(ib0.fightCount);
  const stoneB = await stoneNow2();
  const bought1 = D(await s.ask("LimitedArenaBuyFights", [ib0.day, ib0.revision, ib0.buyCount]));
  check(!bought1.error, "Mua 1 lần lượt đấu sau 5 trận thành công", JSON.stringify(bought1.error || "").slice(0, 100));
  check(leftBefore === 0 && Number(bought1.dailyFights) === 5 + stepBuy && Number(bought1.fightCount) === 5,
    "Mua " + stepBuy + " lượt ⇒ dailyFights=" + (5 + stepBuy) + ", fightCount GIỮ 5 " +
    "(đối chứng âm: code cũ trừ b.fights ⇒ fightCount=0, UI 10/10)",
    "daily=" + bought1.dailyFights + " fightCount=" + bought1.fightCount + " trước còn=" + leftBefore);
  check(await stoneNow2() === stoneB - priceBuy, "Mua lượt trừ đúng " + priceBuy + " kim cương",
    "stone=" + stoneB + "→" + await stoneNow2());
  // Vừa đánh xong ⇒ server vẫn chặn vì cooldown, và info phải cho client thấy đang chờ.
  const cdFight = await s.ask("LimitedArenaFight", [foe.fighter_id, ib0.day, ib0.revision]);
  const afterCd = D(await s.ask("LimitedArenaInfo", []));
  const waited = Math.floor(Date.now() / 1000) - Number(afterCd.lastFightTime);
  check(!!errOf(cdFight) && Number(afterCd.fightCount) > 0 && waited >= 0 && waited < Number(afterCd.cooldown),
    "Vừa đánh xong: Fight bị CHẶN cooldown VÀ info cho client thấy đang chờ (fightCount>0, lastFightTime gần)",
    "err=" + JSON.stringify(errOf(cdFight) || "").slice(0, 80) + " waited=" + waited + "s cd=" + afterCd.cooldown);
  const stoneCd = await stoneNow2();
  const cdDone = D(await s.ask("LimitedArenaClearCD", [ib0.day, ib0.revision, 0]));
  check(!cdDone.error && stoneCd - await stoneNow2() === Number(afterCd.clearCooldownCost),
    "Xóa CD trừ ĐÚNG " + afterCd.clearCooldownCost + " kim cương", "stone=" + stoneCd + "→" + await stoneNow2());
  const flAfter = D(await s.ask("LimitedArenaOpponents", [])).fighters || [];
  const fAfter = await s.ask("LimitedArenaFight", [(flAfter[0] || foe).fighter_id, ib0.day, ib0.revision]);
  check(!errOf(fAfter), "Xóa CD xong đánh được ngay (còn " + stepBuy + " lượt vừa mua)",
    JSON.stringify(errOf(fAfter) || "").slice(0, 100));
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
  while (buyOk + preBuy < rowsFor(vip0)) {
    ib = D(await s.ask("LimitedArenaInfo", []));
    const at = await s.ask("LimitedArenaBuyFights", [ib.day, ib.revision, ib.buyCount]);
    if (errOf(at)) { vipErr = errOf(at); break; }
    buyOk += 1;
    const na = await attrOf(s);
    if (stoneNow - Number(na.stone) !== price0) { vipErr = { bad: "trừ sai giá" }; break; }
    stoneNow = Number(na.stone);
  }
  check(buyOk + preBuy === rowsFor(vip0) && !vipErr && Number((await attrOf(s)).stone) === stone0 - price0 * (rowsFor(vip0) - preBuy),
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
  const rankNow = Number(D(await s.ask("LimitedArenaInfo", [])).rank) || 0;
  const histNow = D(await s.ask("LimitedArenaHistory", [])).history || [];
  const s2 = await login(acc);
  // BUG người dùng (b): "đánh xong không có lịch sử" ⇒ lịch sử phải SỐNG qua lần Đăng nhập mới
  // (state nạp lại, misc đọc từ DB) chứ không chỉ đúng trong phiên vừa đánh.
  const hist2 = D(await s2.ask("LimitedArenaHistory", [])).history || [];
  check(histNow.length >= 5 && hist2.length === histNow.length &&
    hist2[0].id === histNow[0].id && hist2[0].day === histNow[0].day,
    "Lịch sử trận GIỮ NGUYÊN sau khi Đăng nhập lại (misc lưu DB)", "trước=" + histNow.length + " sau=" + hist2.length);
  const rank2 = Number(D(await s2.ask("LimitedArenaInfo", [])).rank) || 0;
  check(rank2 === rankNow && rank2 > 50, "Hạng giữ nguyên sau khi Đăng nhập lại (bảng hạng lưu theo server)",
    "trước=" + rankNow + " sau=" + rank2);
  let bought = buyOk + preBuy;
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

  // ---- 8) J129 (B): Admin đổi danh sách tướng giữa kỳ ⇒ đội đã lưu không còn tướng bị cấm ------
  // Gốc info() cũ: attack/defense trả NGUYÊN b.attack/b.defense đã lưu, kể cả tướng admin vừa bỏ.
  const X = allowed[0];                        // có trong cả đội tấn công (allowed[0..2]) và thủ (allowed[0..3])
  const beforeB = D(await s.ask("LimitedArenaInfo", []));
  const heroesB = [].concat(beforeB.attack || [], beforeB.defense || []).map((h) => Number(h.hero_id));
  check(heroesB.indexOf(X) >= 0, "Trước khi admin đổi: đội đã lưu CÓ tướng X #" + X, JSON.stringify(heroesB));
  await LAADMIN.save(actx(1, {}, { heroes: allowed.filter((id) => id !== X), cycle: "week", reason: "J129: bỏ tướng X giữa kỳ" }));
  await sleep(1200);                           // hết hạn cache cấu hình 1 s
  await s.ask("LimitedArenaInfo", []);         // chính lần gọi này KÍCH HOẠT nạp lại ở nền (còn trả giá trị cũ)
  await sleep(400);
  const afterB = D(await s.ask("LimitedArenaInfo", []));
  const seenB = [].concat(afterB.attack || [], afterB.defense || []).map((h) => Number(h.hero_id));
  check((afterB.heroIds || []).indexOf(X) < 0 && seenB.indexOf(X) < 0,
    "Admin bỏ X khỏi danh sách ⇒ info KHÔNG còn X trong attack/defense (đối chứng âm: trước đó có X)",
    "heroIds=" + JSON.stringify(afterB.heroIds) + " attack=" + JSON.stringify((afterB.attack || []).map((h) => h.hero_id)) +
    " defense=" + JSON.stringify((afterB.defense || []).map((h) => h.hero_id)));

  // Không được có exception nào trong handler (index.js biến nó thành mã -1 chung chung).
  const boom = H.mockSvc.logs.join("").split("\n").filter((l) => l.indexOf("handler error") >= 0);
  check(boom.length === 0, "Mock KHÔNG có lỗi handler nào trong cả bài", boom.slice(0, 2).join(" | "));

  // ---- 10) J130: hạng MÀN HÌNH = hạng dùng ở Opponents/Fight, restart KHÔNG mất hạng ----------------
  // Người dùng: màn hình hiện hạng 175 nhưng "Đổi" ra toàn hạng SỐ LỚN hơn (894); thắng hạng 894 thì
  // hạng mình thành 894 (tụt hạng). Gốc: `ladder()` dựng bảng RỖNG rồi đọc DB ở NỀN (fire-and-forget),
  // nên lệnh ĐẦU TIÊN sau restart/đổi kỳ thấy `rankOf == 0` ⇒ `enter()` cấp hạng NGẪU NHIÊN MỚI
  // (2000..4000) và `saveBoard()` ghi đè hạng thật ⇒ hạng màn hình và hạng dùng để ghép đối thủ là hai
  // số khác nhau. Khối này dựng đúng bảng đó trong DB rồi đi Info → Opponents → Fight qua WS như client
  // (ArenaLimitedView.js:1246 và :632).
  const MY_RANK = 175, DUP_RANK = 894, STRANGER_RANK = 1200, STRANGER_PID = 424242;
  const boardRow = (pid, name) => ({ pid, name, lv: 60, icon: 10010, fv: 1000, wins: 3, def: [] });
  const boardWrite = (data) => sql(
    "INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3, now()) ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()",
    [1, LA.BOARD_NAME, data], SCHEMA);
  const boardRead = async () => (((await sql("SELECT data FROM server_state WHERE server_id = $1 AND name = $2",
    [1, LA.BOARD_NAME], SCHEMA))[0] || {}).data) || null;
  const myRanksIn = (d) => Object.keys((d && d.byRank) || {})
    .filter((k) => Number(d.byRank[k] && d.byRank[k].pid) === s.playerId).map(Number);
  // dedupe — phép thử THUẦN: bảng có 2 dòng cùng một người ⇒ giữ hạng NHỎ NHẤT (đúng hạng rankOf/Info đọc).
  const dupBook = { byRank: { 175: { pid: 9 }, 894: { pid: 9 }, 1200: { pid: 10 } }, seq: 0 };
  // (code CŨ không có `dedupe` ⇒ vẫn chạy tiếp để các phép kiểm qua WS bên dưới phơi bày lỗi thật)
  const droppedDup = typeof LA.dedupe === "function" ? LA.dedupe(dupBook) : -1;
  check(droppedDup === 1 && LA.rankOf(dupBook, 9) === 175 && !dupBook.byRank[894] && !!dupBook.byRank[1200],
    "Bảng có 2 dòng cùng người ⇒ dọn còn 1 dòng, giữ hạng 175 (không phải 894)",
    "dropped=" + droppedDup + " rank=" + LA.rankOf(dupBook, 9) + " keys=" + Object.keys(dupBook.byRank).join(","));
  // Bảng trong DB: mình hạng 175 + MỘT DÒNG CŨ 894 của chính mình + người khác hạng 1200.
  await H.stopMock();
  await boardWrite({ revision: LA.revision(), seq: 7, byRank: {
    [MY_RANK]: boardRow(s.playerId, "Tôi"),
    [DUP_RANK]: boardRow(s.playerId, "Dòng cũ của tôi"),
    [STRANGER_RANK]: boardRow(STRANGER_PID, "Người khác"),
  } });
  await H.startMock();
  // Phiên nằm trong RAM của mock ⇒ sau restart phải Đăng nhập lại (/auth), không tạo tài khoản mới.
  const reAuth = async () => {
    const r = await (await fetch(H.mock + "/auth?api=signin",
      { method: "POST", body: JSON.stringify(["j120_" + STAMP, "Abc123456"]) })).json();
    return login({ accountId: Number(r[0]), key: r[1] });
  };
  const s130 = await reAuth();
  const ib130 = D(await s130.ask("LimitedArenaInfo", []));
  check(Number(ib130.rank) === MY_RANK,
    "Restart mock: Info giữ ĐÚNG hạng đã lưu trong DB (175), không cấp hạng ngẫu nhiên mới 2000..4000",
    "rank=" + ib130.rank);
  await sleep(300);                                   // chờ chuỗi ghi bảng (CHAIN) chốt xuống DB
  const b130 = await boardRead();
  const mine130 = myRanksIn(b130);
  check(mine130.length === 1 && mine130[0] === MY_RANK &&
    Number(((b130 || {}).byRank || {})[STRANGER_RANK] && b130.byRank[STRANGER_RANK].pid) === STRANGER_PID,
    "DB sau lệnh đầu tiên: mình CHỈ 1 dòng và vẫn hạng 175; dòng người khác hạng 1200 còn nguyên",
    "rows=" + JSON.stringify(mine130) + " stranger=" + JSON.stringify(Object.keys(((b130 || {}).byRank || {}))));
  const rk130 = D(await s130.ask("LimitedArenaRank", [])).ranks || [];
  const myRow130 = rk130.filter((r) => Number(r.player_id) === s130.playerId || Number(r.fighter_id) === s130.playerId)[0];
  check(!!myRow130 && Number(myRow130.rank) === Number(ib130.rank),
    "BXH hiện ĐÚNG hạng đang hiện ở Info (không lệch bảng)", "bxh=" + JSON.stringify(myRow130 && myRow130.rank) + " info=" + ib130.rank);
  const foes130 = D(await s130.ask("LimitedArenaOpponents", [])).fighters || [];
  const ranks130 = foes130.map((f) => Number(f.rank) || 0);
  // Luật dải hạng dùng chung với Đấu trường thường (arena_ladder.rankBand): hạng TỐT HƠN mình, top 4 là 1..4.
  const betterRank = (r) => r > 0 && (r < MY_RANK || r <= 4);
  check(foes130.length === 3 && ranks130.every(betterRank),
    "Opponents: MỌI hạng đều TỐT HƠN hạng của mình (175) — không còn hạng số lớn hơn (894)",
    JSON.stringify(ranks130));
  // Fight: đánh đúng fid client nhận được, đọc newRank như client (ArenaLimitedView.js:632).
  const askFight = async (fid) => {
    const ib = D(await s130.ask("LimitedArenaInfo", []));
    return { ib, r: await s130.ask("LimitedArenaFight", [fid, ib.day, ib.revision]) };
  };
  const clearCd130 = async () => {
    const ib = D(await s130.ask("LimitedArenaInfo", []));
    return s130.ask("LimitedArenaClearCD", [ib.day, ib.revision, 0]);
  };
  // Đội hình đã lưu còn tướng X mà admin vừa bỏ (khối 9) ⇒ lưu lại đội HỢP LỆ trước khi đánh, đúng lệnh
  // client dùng (ArenaLimitedView gửi "attack"/"defense" + day + revision).
  const okHeroes = (afterB.heroIds || []).map(Number).filter((id) => owned.indexOf(id) >= 0);
  await s130.ask("LimitedArenaLineup", ["attack", okHeroes.slice(0, 3).join(","), ib130.day, ib130.revision]);
  await s130.ask("LimitedArenaLineup", ["defense", okHeroes.slice(0, 5).join(","), ib130.day, ib130.revision]);
  await clearCd130();                                 // bỏ cooldown 10 phút còn lại từ các khối trước
  const A130 = await askFight(foes130[0].fighter_id);
  const ra = D(A130.r);
  const rankA = Number(ra.newRank) || 0, myA = Number(A130.ib.rank) || 0;
  check(!errOf(A130.r) && (rankA === myA || (Number(ra.isWin) === 1 && rankA === ranks130[0])),
    "Fight dùng ĐÚNG hạng của Info: newRank ∈ {hạng mình, hạng đối thủ} — không hạng lớn hơn/ngẫu nhiên",
    "isWin=" + ra.isWin + " newRank=" + ra.newRank + " my=" + myA + " foe=" + ranks130[0] + " err=" + JSON.stringify(errOf(A130.r) || "").slice(0, 160));
  // Đối thủ hạng SỐ LỚN HƠN hạng mình, ép qua fid của danh sách VỪA trả về: vừa thắng hạng nhỏ nhất của
  // dải nên các fid còn lại đều hạng lớn hơn ⇒ thắng cũng KHÔNG đổi hạng (luật swapWin t >= a).
  if (Number(ra.isWin) === 1) {
    const worse = foes130.filter((f) => Number(f.rank) > rankA);
    await clearCd130();
    const B130 = await askFight((worse[0] || foes130[1]).fighter_id);
    check(!errOf(B130.r) && Number(D(B130.r).newRank) === Number(B130.ib.rank),
      "Đánh đối thủ hạng SỐ LỚN HƠN hạng mình ⇒ hạng GIỮ NGUYÊN (gốc cũ: nhảy về hạng đối thủ)",
      "foe=" + ((worse[0] || foes130[1]) || {}).rank + " my=" + B130.ib.rank + " newRank=" + D(B130.r).newRank);
  } else {
    check(rankA === myA, "Thua đối thủ hạng tốt hơn ⇒ hạng mình KHÔNG đổi", "my=" + myA + " newRank=" + rankA);
  }
  await sleep(300);
  const ibEnd = D(await s130.ask("LimitedArenaInfo", []));
  const mineEnd = myRanksIn(await boardRead());
  check(mineEnd.length === 1 && mineEnd[0] === Number(ibEnd.rank),
    "Sau khi đánh: bảng trong DB chỉ 1 dòng cho mình và ĐÚNG hạng màn hình đang hiện",
    "db=" + JSON.stringify(mineEnd) + " info=" + ibEnd.rank);
  const boom130 = H.mockSvc.logs.join("").split("\n").filter((l) => l.indexOf("handler error") >= 0);
  check(boom130.length === 0, "Mock sau restart KHÔNG có lỗi handler nào", boom130.slice(0, 2).join(" | "));

  // J128 — bảng hạng dạng CŨ {rows} (không có byRank) trong DB ⇒ mock khởi động lại phải dựng lại, không ném lỗi, không hạng 1.
  // Store trong tiến trình test KHÔNG phải store của mock (mock là tiến trình con) ⇒ ghi thẳng dòng server_state.
  await H.stopMock();
  await sql("INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3, now()) ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()",
    [1, LA.BOARD_NAME, { revision: LA.revision(), rows: [{ pid: s.playerId, name: "x", lv: 1, icon: 10010, fv: 1, wins: 0, def: [] }] }], SCHEMA);
  await H.startMock();
  // Phiên (sessions) nằm trong RAM ⇒ sau khi khởi động lại phải Đăng nhập lại qua /auth (không tạo tài khoản mới).
  const re = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify(["j120_" + STAMP, "Abc123456"]) })).json();
  const s3 = await login({ accountId: Number(re[0]), key: re[1] });
  const infoOld = await s3.ask("LimitedArenaInfo", []);
  const rankOld = await s3.ask("LimitedArenaRank", []);
  const ranksOld = D(rankOld).ranks || [];
  const rankOldNo = Number(D(infoOld).rank) || 0;
  check(!errOf(infoOld) && !errOf(rankOld) && rankOldNo !== 1 && ranksOld.some((r) => Number(r.fighter_id) >= 900000),
    "Bảng dạng cũ {rows} ⇒ dựng lại, không lỗi, hạng ≠ 1, BXH có NPC",
    "err=" + JSON.stringify(errOf(infoOld) || errOf(rankOld) || "").slice(0, 100) + " rank=" + rankOldNo + " rows=" + ranksOld.length);

  // ---- 12) J131: BXH Limited hiện ĐÚNG tên/cấp của ĐỘI + chi tiết lấy đội thủ của LIMITED ----------
  // (a) Dòng của mình trong BXH phải dùng team_name/team_lv như Đấu trường thường (zz_arena.js adminRow),
  //     không phải S.player.name/S.player.lv rỗng ⇒ không còn "Đội vô danh" LV1.
  const myName = "J131" + STAMP.slice(-8);
  const roleJ = await s3.ask("CreateRole", [myName]);
  const infoJ = D(await s3.ask("LimitedArenaInfo", []));        // enter() cập nhật cả dòng cũ
  const attrJ = D(await s3.ask("PlayerInfo", [])).player_attr || {};
  const ranksJ = D(await s3.ask("LimitedArenaRank", [])).ranks || [];
  const meJ = ranksJ.find((r) => Number(r.player_id) === Number(s3.playerId));
  check(!errOf(roleJ) && String(attrJ.team_name) === myName,
    "J131: đổi tên đội chạy được (team_name = '" + myName + "')", JSON.stringify(errOf(roleJ) || ""));
  check(!!meJ && String(meJ.player_name) === String(attrJ.team_name) && String(meJ.player_name) === myName,
    "J131: BXH Limited dòng của mình có player_name = team_name (không còn 'Đội vô danh')",
    "row='" + (meJ && meJ.player_name) + "' team_name='" + attrJ.team_name + "'");
  check(!!meJ && Number(meJ.player_lv) === Number(attrJ.team_lv),
    "J131: BXH Limited dòng của mình có player_lv = team_lv",
    "row=" + (meJ && meJ.player_lv) + " team_lv=" + attrJ.team_lv);
  check(!!meJ && String(meJ.info_cmd || "") === "LimitedArenaPlayerInfo" &&
    ranksJ.some((r) => r.npc && String(r.info_cmd || "") === "LimitedArenaPlayerInfo"),
    "J131: dòng thật VÀ dòng NPC của BXH Limited mang info_cmd = LimitedArenaPlayerInfo");

  // (b) LimitedArenaPlayerInfo(mình) trả đội thủ LIMITED, không lẫn đội thủ Đấu trường thường.
  // Khối 9 đã bỏ allowed[0] khỏi danh sách Limited ⇒ dùng tướng CÒN được phép (infoJ.heroIds).
  const limDef = [Number((infoJ.heroIds || [])[0]) || 0];
  const normDef = owned.filter((id) => id !== limDef[0]).slice(0, 5);   // 5 tướng KHÁC hẳn đội Limited
  const setLim = await s3.ask("LimitedArenaLineup", ["defense", limDef.join(","), infoJ.day, infoJ.revision]);
  const setNorm = await s3.ask("SetArenaLineup", [2, normDef.join(",")]);
  check(!errOf(setLim) && !errOf(setNorm) && limDef[0] > 0 && normDef.length === 5,
    "J131: đặt đội thủ Limited 1 tướng + đội thủ Đấu trường thường 5 tướng",
    JSON.stringify({ limited: limDef, normal: normDef, err: [errOf(setLim), errOf(setNorm)] }).slice(0, 200));
  const detR = await s3.ask("LimitedArenaPlayerInfo", [meJ && meJ.fighter_id]);
  const dj = D(detR);
  const defJ = (JSON.parse(dj.def_heros || "[]") || []).map((h) => Number(h.hero_id));
  check(!errOf(detR) && defJ.length === 1 && defJ[0] === limDef[0],
    "J131: LimitedArenaPlayerInfo(mình) trả đội thủ LIMITED (đặt 1 tướng ⇒ 1 tướng)",
    "def=" + JSON.stringify(defJ) + " err=" + JSON.stringify(errOf(detR) || "").slice(0, 100));
  check(defJ.length !== normDef.length && defJ.every((id) => normDef.indexOf(id) < 0),
    "J131: LimitedArenaPlayerInfo(mình) KHÔNG trả đội Đấu trường thường (5 tướng khác)",
    "def=" + JSON.stringify(defJ) + " normal=" + JSON.stringify(normDef));
  check(Number(dj.fight_value) > 0 && Number(dj.win_count) >= 0,
    "J131: chi tiết có fight_value/win_count đúng định dạng PlayerArenaInfo",
    "fv=" + dj.fight_value + " wins=" + dj.win_count);

  // ---- 11) ĐỐI CHỨNG ÂM (J130): nạp NGUYÊN VĂN bản `limited_arena.js` TRƯỚC khi sửa ----------------
  // Chứng minh các phép kiểm ở khối 10 sẽ ĐỎ với code cũ: lệnh đầu tiên đọc bảng RỖNG (không chờ nạp DB)
  // ⇒ `enter()` thấy rankOf == 0 ⇒ `emptyRank()` cấp hạng NGẪU NHIÊN MỚI trong 2000..4000, đè lên hạng
  // 175 mà DB đang giữ (đó chính là "hạng màn hình ≠ hạng dùng để ghép đối thủ" của người dùng).
  let oldSeat = 0, oldRank0 = -1, oldErr = "";
  try {
    const oldSrc = execFileSync("git", ["show", BASE_COMMIT + ":work/server/limited_arena.js"],
      { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 26 });
    const file = path.join(SERVER, "limited_arena_T68_old.js");   // chỉ làm TÊN module, không ghi ra đĩa
    const m = new Module(file, null);
    m.filename = file;
    m.paths = Module._nodeModulePaths(path.dirname(file));
    m._compile(oldSrc, file);
    const oldLa = m.exports;
    oldRank0 = oldLa.rankOf(oldLa.ladder(), s.playerId);          // bảng trong tiến trình test: RỖNG
    oldSeat = oldLa.emptyRank({ byRank: {} });                    // hạng code cũ cấp cho người ĐÃ có hạng 175
  } catch (e) { oldErr = e.message; }
  check(!oldErr && oldRank0 === 0 && oldSeat >= 2000 && oldSeat <= 4000 && oldSeat !== MY_RANK,
    "Đối chứng âm (" + BASE_COMMIT.slice(0, 7) + "): lệnh đầu tiên thấy bảng RỖNG (rankOf=0) ⇒ cấp hạng MỚI " +
    oldSeat + " ∈ 2000..4000 dù DB đang giữ hạng " + MY_RANK + " ⇒ khối 10 ĐỎ với code cũ",
    "oldRank0=" + oldRank0 + " oldSeat=" + oldSeat + " err=" + oldErr);
}

main()
  .catch((e) => { check(false, "Ngoại lệ khi chạy test: " + e.message, e.stack && e.stack.split("\n")[1]); })
  .then(async () => {
    try { await H.finish(); } catch (e) { console.log("finish lỗi: " + e.message); }
    console.log("\nTỔNG: " + H.pass + " PASS / " + H.fail + " FAIL");
    process.exit(H.fail ? 1 : 0);
  });
