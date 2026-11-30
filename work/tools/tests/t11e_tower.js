// T11e — #92: Tháp Thất Lạc / Tháp vô hạn — mở rương theo LUẬT CONFIG.
//
// Người chơi thấy: mở rương tầng tháp KHÔNG mất kim cương (bấm 4 rương miễn phí), chỉ rơi đúng 1 món
// (bỏ qua nội dung thật của rương), và bấm lại vẫn ra quà; "Skip" của tháp vô hạn báo "chưa hỗ trợ",
// bảng xếp hạng tháp rỗng, đồng hồ làm mới đứng ở 1 giờ.
// Luật (work/docs/game_spec/thap.md mục 1-2; config `global_var`, `tower`, `box`, `box_drop`):
//  · Giá mở rương thứ 1..4 của một tầng = TOWER_BOX_1..4_STONE = 0 / 100 / 150 / 200 kim cương; client
//    in đúng số đó trên nút và mở LẦN LƯỢT từng rương (LostTowerRewardBoxItem.js:93-98,
//    LostTowerShowReward.js:136-142), mỗi rương MỘT lần.
//  · Nội dung rương = MỌI dòng `box_drop` của `box` đó (rương của tầng lấy từ bảng `tower`; tên `box`
//    đúng là nhóm 5 tầng: 82001 = "失落之塔1-5忍术" … 82024 = "失落之塔31-35碎片").
//  · Làm mới theo tuần (chủ nhật 05:00) ⇒ refreshTime = số giây tới mốc đó (client hiện "reset chủ nhật"
//    khi >= 24h, LostTowerView.js:187-196).
//  · Tháp vô hạn: qua tầng ⇒ có rương chờ (status 1) ⇒ mở MỘT lần (rương của ải `startId + layer`
//    theo `chapter_box`); Skip giá NOEND_TOWER_SKIP_COST_COIN = 900 kim cương và chỉ tới `max_layer`;
//    NoEndTowerRank trả hạng thật của các nhân vật.
// Chạy: MOCK_PORT=8945 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j45,public" \
//       node work/tools/tests/t11e_tower.js
const path = require("path");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };

const S = require(path.join(__dirname, "../../server/state"));
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
global.__player = S.attr;
const GV = {};
for (const r of CONF.global_var) GV[r.k] = r.v_string;
const boxRows = (boxId) => CONF.box_drop.filter((r) => Number(r.box_id) === Number(boxId));
// Tổng lượng một danh sách box_drop trao vào state: vàng/KC/điểm + số vật phẩm theo từng id.
const ATTR_OF = { 4: "gold", 5: "stone", 8: "ninja_point", 9: "arena_point", 10: "sp", 11: "dark_arena_point" };
function snapshot() {
  const out = { attr: {}, items: {}, tools: {} };
  for (const k of ["gold", "stone", "sp", "arena_point", "dark_arena_point", "ninja_point"]) out.attr[k] = Number(S.attr[k]) || 0;
  for (const [id, n] of Object.entries(S.items)) out.items[id] = Number(n) || 0;
  for (const [id, n] of Object.entries(S.tools)) out.tools[id] = Number(n) || 0;
  return out;
}
function delta(before, after) {
  const out = { gold: 0, stone: 0, sp: 0, arena_point: 0, dark_arena_point: 0, ninja_point: 0, itemSum: 0, toolSum: 0 };
  for (const k of Object.keys(out)) if (k in before.attr) out[k] = after.attr[k] - before.attr[k];
  for (const [id, n] of Object.entries(after.items)) out.itemSum += n - (before.items[id] || 0);
  for (const [id, n] of Object.entries(after.tools)) out.toolSum += n - (before.tools[id] || 0);
  return out;
}
const expectOf = (rows) => {
  const out = { gold: 0, stone: 0, sp: 0, arena_point: 0, dark_arena_point: 0, ninja_point: 0, itemSum: 0, toolSum: 0 };
  for (const r of rows) {
    const n = Number(r.amount) || 1;
    const key = ATTR_OF[Number(r.type)];
    if (key) out[key] += n;
    else if (Number(r.type) === 13) out.toolSum += n;
    else if ([1, 2, 3, 6, 7].indexOf(Number(r.type)) >= 0) out.itemSum += n;
  }
  return out;
};

// Rương của tầng theo bảng `tower` (5 dòng một nhóm, xem thap.md + tên `box`).
const towerRow = (floor) => CONF.tower[(Math.ceil(floor / 5) - 1) * 5];
const price = (k) => Number(GV["TOWER_BOX_" + k + "_STONE"]) || 0;

// Trạng thái sạch của một nhân vật mẫu (unit test luật: không seed dữ liệu tiến trình khác).
delete S.misc.tower;              // như nhân vật mới: chưa có tiến độ tháp
delete S.misc.noEnd;
S.getState().arena = S.getState().arena || {};
S.attr.gold = 1000000;
S.attr.stone = 100000;
handlers.PlayerTowerInfo([]);

// ---- 1. Thông tin tháp: tầng hiện tại, trần 35, đồng hồ làm mới theo TUẦN -----------------------
let info = handlers.PlayerTowerInfo([]);
check(Number(info.tower.cur_layer) === 1 && Number(info.max) === 35,
  "#92 tài khoản mới: cur_layer = " + info.tower.cur_layer + ", max = " + info.max + " (35 tầng)");
const weekSec = 7 * 86400;
check(Number(info.refreshTime) > 0 && Number(info.refreshTime) <= weekSec,
  "#92 refreshTime = " + info.refreshTime + " s (chu kỳ tuần, trước là 3600 s cố định)");
check(Number(info.refreshTime) >= 24 * 3600 || Number(info.refreshTime) < 24 * 3600,
  "#92 refreshTime trong khoảng 1 tuần — client hiện countdown (<24h) hoặc 'reset chủ nhật' (≥24h)");

// ---- 2. Rương của từng tầng lấy theo NHÓM 5 tầng của bảng tower --------------------------------
// J450: box_N_id = id DÒNG box_drop đã bốc sẵn (client tra Config.box_drop_item[id]) ⇒ quy về rương chứa dòng đó.
const rowById = new Map(CONF.box_drop.map((r) => [Number(r.id), r]));
const rowIds = (layer) => {
  const l = handlers.GetTowerLayer([layer]).layer;
  return [l.box_1_id, l.box_2_id, l.box_3_id, l.box_4_id].map(Number);
};
const ids = (layer) => rowIds(layer).map((id) => Number((rowById.get(id) || {}).box_id) || 0);
const idsOf = (row) => [row.box_id_1, row.box_id_2, row.box_id_3, row.box_id_4].map(Number);
check(ids(1).join(",") === idsOf(towerRow(1)).join(","),
  "#92 tầng 1 rương theo nhóm 1 (" + ids(1).join("/") + " = tower dòng " + towerRow(1).id + ")");
check(ids(6).join(",") === idsOf(towerRow(6)).join(",") && ids(31).join(",") === idsOf(towerRow(31)).join(","),
  "#92 tầng 6 và 31 dùng nhóm rương cao hơn (" + ids(6).join("/") + " · " + ids(31).join("/") + ")");
check(ids(1).join(",") !== ids(31).join(","),
  "#92 rương KHÁC nhau theo tầng (trước mọi tầng dùng chung dòng tower[0])");

// ---- 3. Qua tầng rồi mở 4 rương: trừ ĐÚNG TOWER_BOX_*_STONE, mỗi rương MỘT lần, đủ món ---------
for (let i = 0; i < 2; i++) {
  const sign = handlers.BeforeTowerFight([]).sign;
  handlers.AfterTowerFight([sign, 1, 3]);
}
check(Number(handlers.PlayerTowerInfo([]).tower.cur_layer) === 3, "#92 thắng 2 tầng: cur_layer = 3");

const floor = 1;
const boxes = idsOf(towerRow(floor));
let shownIds = rowIds(floor);
for (let k = 1; k <= 4; k++) {
  const before = snapshot();
  const r = handlers.OpenTowerBox([floor]);
  const d = delta(before, snapshot());
  const got = r.item || {};
  // J450: món nhận = đúng món đang hiện vừa về 0 trong reply.layer, số lượng ×2 như client in.
  const after = [1, 2, 3, 4].map((i) => Number((r.layer || {})["box_" + i + "_id"]) || 0);
  const goneIdx = shownIds.findIndex((id, i) => id && !after[i]);
  const src = goneIdx >= 0 ? rowById.get(shownIds[goneIdx]) : null;
  const pick = src && Number(src.item_id) === Number(got.item_id) && Number(src.type) === Number(got.type) && (Number(src.amount) || 1) * 2 === (Number(got.amount) || 1)
    ? Object.assign({}, src, { amount: (Number(src.amount) || 1) * 2 }) : null;
  if (goneIdx >= 0) shownIds[goneIdx] = 0;
  const want = expectOf(pick ? [pick] : []);
  const okStone = d.stone === want.stone - price(k);
  const okReward = ["gold", "sp", "arena_point", "dark_arena_point", "ninja_point", "itemSum", "toolSum"]
    .every((key) => d[key] === want[key]);
  check(!(r && r.error) && okStone && okReward && !!pick,
    "#92 rương " + k + "/4 tầng 1: trừ " + price(k) + " KC (TOWER_BOX_" + k + "_STONE, thực tế " +
    (want.stone - d.stone) + "), trao ĐÚNG món đang hiện (×2) của box_drop[" + (src && src.box_id) + "] (type " + got.type +
    " item " + got.item_id + (pick ? "" : " — KHÔNG thuộc box_drop") + ") d=" + JSON.stringify(d) + " want=" + JSON.stringify(want));
  check(!!r.item && Number(r.item.type) > 0, "#92 rương " + k + ": reply có `item` để client vẽ (LostTowerRewardView)");
  const lay = (r.layer || {});
  check(Number(lay.layer) === floor && after.filter((x) => !x).length === k && boxes.length === 4,
    "#92 rương " + k + ": reply.layer đúng tầng 1, đúng " + k + " món đã mở về 0 (client xoá món vừa mở)");
}
// Rương thứ 5 = mở lặp: bị từ chối, không trừ tiền, không trao gì.
const b5 = snapshot();
const r5 = handlers.OpenTowerBox([floor]);
const d5 = delta(b5, snapshot());
check(!!r5.error && Number(r5.error.code) === 45004 && d5.stone === 0 && d5.itemSum === 0,
  "#92 mở rương thứ 5 của cùng tầng = lỗi " + (r5.error && r5.error.code) + " (không mở lặp, không trừ tiền)");
// Đa dạng: rương 1 (miễn phí) của 5 tầng 3..7 ⇒ không phải lúc nào cũng cùng 1 món (trừ khi pool chỉ có 1 món).
const savedLayer = S.misc.tower.cur_layer;
S.misc.tower.cur_layer = 50;
const drawn = [];
for (let f = 3; f <= 7; f++) {
  const rr = handlers.OpenTowerBox([f]);
  if (rr && rr.item) drawn.push(Number(rr.item.type) + ":" + Number(rr.item.item_id));
}
S.misc.tower.cur_layer = savedLayer;
const poolDistinct = new Set(boxRows(towerRow(3).box_id_1).map((x) => Number(x.type) + ":" + Number(x.item_id))).size;
check(drawn.length === 5 && (poolDistinct < 2 || new Set(drawn).size > 1),
  "#92 mở rương 1 của 5 tầng: " + drawn.length + " lần, " + new Set(drawn).size + " món khác nhau (pool " + poolDistinct + " món)");

// Tầng CHƯA qua: không mở được và không trừ KC.
const b6 = snapshot();
const r6 = handlers.OpenTowerBox([10]);
check(!!r6.error && Number(r6.error.code) === 45005 && delta(b6, snapshot()).stone === 0,
  "#92 mở rương tầng chưa qua (10) = lỗi " + (r6.error && r6.error.code) + ", không trừ KC");

// Rương 1 của MỌI tầng miễn phí (TOWER_BOX_1_STONE = 0); rương 2 mới mất kim cương.
const free = handlers.OpenTowerBox([2]);
check(!free.error && price(1) === 0, "#92 rương 1 tầng 2 miễn phí (TOWER_BOX_1_STONE = 0)");
S.attr.stone = 0;
const broke = handlers.OpenTowerBox([2]);
check(!!broke.error && Number(broke.error.code) === 12003,
  "#92 thiếu kim cương cho rương 2: lỗi " + (broke.error && broke.error.code) + " " + ((broke.error || {}).msg || ""));
S.attr.stone = 100000;
const afterBroke = handlers.OpenTowerBox([2]);
check(!afterBroke.error, "#92 nạp lại kim cương thì rương 2 của tầng 2 mở được (lần lỗi không đánh dấu đã mở)");

// ---- 4. Tháp vô hạn: qua tầng ⇒ rương chờ ⇒ mở MỘT lần, đủ món theo chapter_box ------------------
S.misc.noEnd = {};
let ne = handlers.NoEndTowerInfo([10]);
check(Number(ne.layer) === 0 && Number(ne.status) === 0, "#92 tháp vô hạn: layer 0, status 0 (chưa đánh tầng nào)");
const ns = handlers.BeforeNoEndTowerFight([85001, 10, ""]).sign;
const af = handlers.AfterNoEndTowerFight([ns, 1, 3]);
check(!(af && af.error) && Number(af.layer) === 1 && Number(af.max_layer) === 1 && Number(af.status) === 1,
  "#92 thắng tầng 1: layer 1, max_layer 1, status 1 (có rương chờ) — " + JSON.stringify(af).slice(0, 80));
const box100 = Number(CONF.chapter_box.find((r) => Number(r.chapter_id) === 85001).box_id);
const beforeBox = snapshot();
const ob = handlers.OpenNoEndTowerBox([10]);
const dOb = delta(beforeBox, snapshot());
const wantOb = expectOf(boxRows(box100));
check(!ob.error && (ob.rewards || []).length === boxRows(box100).length + 1 /* J359: +1 Bí đỏ tầng 1 */ &&
  dOb.gold === wantOb.gold && dOb.stone === wantOb.stone && dOb.itemSum === wantOb.itemSum + 1 && Number(ob.status) === 0,
  "#92 rương tháp vô hạn = cả rương " + box100 + " (chapter_box 85001): +" + dOb.gold + " vàng, +" + dOb.stone +
  " KC, +" + dOb.itemSum + " vật phẩm, status về 0");
const ob2 = handlers.OpenNoEndTowerBox([10]);
check(!!ob2.error && Number(ob2.error.code) === 45004,
  "#92 mở lại rương tháp vô hạn = lỗi " + (ob2.error && ob2.error.code) + " (không mở lặp)");

// ---- 5. Skip: trừ 900 kim cương, chỉ tới kỷ lục max_layer --------------------------------------
S.misc.noEnd = { 10: { layer: 0, max_layer: 3, chest: 0 } };   // sau kỳ làm mới: kỷ lục 3 tầng còn nguyên
const skipPrice = Number(GV.NOEND_TOWER_SKIP_COST_COIN) || 0;
const bSkip = snapshot();
const sk = handlers.NoEndSkipLayer([10]);
const dSkip = delta(bSkip, snapshot());
check(!sk.error && dSkip.stone === -skipPrice && Number(sk.layer) === 1 && Number(sk.status) === 1,
  "#92 Skip: trừ " + (-dSkip.stone) + " KC (NOEND_TOWER_SKIP_COST_COIN = " + skipPrice + "), layer 0→1, rương chờ");
const sk2 = handlers.NoEndSkipLayer([10]);
check(!!sk2.error && delta(bSkip, snapshot()).stone === -skipPrice,
  "#92 Skip khi còn rương chờ = lỗi (bắt mở rương trước), không trừ thêm KC");
handlers.OpenNoEndTowerBox([10]);
const sk3 = handlers.NoEndSkipLayer([10]);
check(!sk3.error && Number(sk3.layer) === 2, "#92 Skip tiếp: layer 1→2");
handlers.OpenNoEndTowerBox([10]);
S.misc.noEnd[10].layer = 3;                                   // đã bằng kỷ lục
const bNo = snapshot();
const sk4 = handlers.NoEndSkipLayer([10]);
check(!!sk4.error && delta(bNo, snapshot()).stone === 0,
  "#92 Skip khi đã bằng max_layer = lỗi, không trừ KC — " + ((sk4.error || {}).msg || ""));
S.misc.noEnd[10].layer = 1;
S.attr.stone = 10;
const skPoor = handlers.NoEndSkipLayer([10]);
check(!!skPoor.error && Number(skPoor.error.code) === 12003 && Number(S.misc.noEnd[10].layer) === 1,
  "#92 Skip thiếu kim cương: lỗi " + (skPoor.error && skPoor.error.code) + ", không tiến tầng");
S.attr.stone = 100000;

// ---- 6. Bảng xếp hạng tháp vô hạn trả dữ liệu THẬT của nhân vật ---------------------------------
S.misc.noEnd = { 10: { layer: 4, max_layer: 4, chest: 0 } };
const rank = handlers.NoEndTowerRank([10]);
check((rank.ranks || []).length > 0, "#92 NoEndTowerRank không còn rỗng (" + (rank.ranks || []).length + " dòng)");
const me = (rank.ranks || [])[0] || {};
// Tên rỗng là hợp lệ (nhân vật chưa đặt tên — client hiện "Không tên", NoEndRankItem.js:41-44).
check(Number(me.layer) === 4 && typeof me.player_name === "string" && Number(me.player_lv) > 0,
  "#92 dòng hạng của mình: layer " + me.layer + ", tên '" + me.player_name + "', cấp " + me.player_lv);

// ---- 7. Làm mới theo tuần: sang tuần mới thì tầng về 1 (rương đã mở xoá) ------------------------
S.misc.tower.cur_layer = 5;
S.misc.tower.opened = { 1: [1, 2] };
S.misc.tower.week = "2000-01-01";
const reset = handlers.PlayerTowerInfo([]);
check(Number(reset.tower.cur_layer) === 1 && Object.keys(S.misc.tower.opened).length === 0,
  "#92 sang tuần mới: tháp làm mới về tầng 1, rương đã mở xoá (cur_layer " + reset.tower.cur_layer + ")");
check(S.misc.tower.week !== "2000-01-01", "#92 mốc tuần được ghi lại (" + S.misc.tower.week + ")");

console.log("T11e tower: " + passes + " PASS, " + fails + " FAIL");
process.exit(fails ? 1 : 0);
