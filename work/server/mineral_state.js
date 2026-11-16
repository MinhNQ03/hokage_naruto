// Cứ Điểm (mỏ khoáng) — MỘT chỗ giữ luật của chế độ, dùng chung bởi handler (handlers/zz_modes.js),
// bộ đếm ngày (handlers/zz_events.js DailyInfo, handlers/zzz_shop.js DailyGet) và phiên đánh
// (handlers/z_seed_fight.js BeforePlunderTreasure).
//
// Nguồn luật: work/docs/game_spec/kho_bau.md — chế độ này KHÔNG có bảng config, mọi tham số là hằng số
// client + global_var:
//   · khai thác 1 cứ điểm = TREASURE_FULL_HORE giờ = 4 (MineralView.js:44, :478;
//     LANSTR.MineralExplain_2 "Thời gian khai thác là 4 giờ").
//   · số mỏ giữ cùng lúc `2 + floor(vip/6)`, lượt chiếm/ngày `6 + floor(vip/3)`, lượt cướp/ngày
//     `2 + vip` (MineralView.js:41-43).
//   · phí tìm cứ điểm địch 200 vàng (PlunderVo.js:98 `FIND_GOLD`; client chặn khi thiếu —
//     MineralItemRender.js:249-253).
//   · sản lượng theo giờ: Làng `3000 + lv*100` vàng, Cảng `1 + floor(lv/10)` EXP, Rừng
//     `1 + floor(lv/10)` Xương; mọi loại thêm 3 kim cương + 1 Kẹo (PlunderVo.js:103-127,
//     lv chặn trên 40) và 1 Thẻ Càn Quét mỗi 2 Kẹo (`ticketsOf`).
const S = require("./state");
const TUNE = require("./tunables");
let PLUNDER_SEQ = 0;
const NOW = () => Math.floor(Date.now() / 1000);

// T31 #176: 3 hằng số dưới đây là MẶC ĐỊNH của tunable tương ứng; chỗ dùng phải gọi hàm (`digSeconds()`,
// `holdCap()`…) chứ không chụp hằng số lúc nạp module, nếu không đổi ở console sẽ không có tác dụng.
const DIG_SECONDS = (Number(S.GV.TREASURE_FULL_HORE) || 4) * 3600;
const digSeconds = () => TUNE.get("mineral.dig_seconds");
const FIND_GOLD = 200;
const PROTECT_SECONDS = (Number(S.GV.TREASURE_PORTECT_HOUR) || 2) * 3600;

const vip = () => Number(S.attr.vip_lv) || 0;
const holdCap = () => TUNE.get("mineral.hold_cap_base") + Math.floor(vip() / 6);
const digCap = () => TUNE.get("mineral.dig_cap_base") + Math.floor(vip() / 3);
const plunderCap = () => TUNE.get("mineral.plunder_cap_base") + vip();

// Bộ đếm trong NGÀY của nhân vật. Client đọc `DUG_COUNT` / `PLUNDER_COUNT` ở DailyInfo
// (MineralView.js:71-77) — trước T11a mock không có 2 khoá này nên màn luôn hiện "chiếm 0/8" và lượt
// cướp luôn đầy. Reset ở side_effects.resetDayCounters (một chỗ duy nhất reset bộ đếm ngày).
const bag = () => S.miscGet("minerals", () => ({ dug: 0, plunder: 0 }));

// Sản lượng của một cứ điểm đã khai thác `seconds` giây, đúng công thức client hiển thị
// (MineralItemRender.js:427-470, MineralView.js:491-509): đơn vị 3 phút, mỗi kỳ nhân 5.
// J155: hệ số mỗi kỳ của Kẹo là tunable `mine.candy_per_period` (mặc định 5 = đúng code cũ), đọc MỖI
// LẦN gọi để đổi ở console áp ngay. Vàng/kim cương/EXP vẫn là hằng số 5 như cũ.
function yieldOf(types, lv, seconds, half) {
  const L = Math.min(40, Math.max(1, Number(lv) || 1));
  const perHour = Number(types) === 1 ? 3000 + L * 100 : 1 + Math.floor(L / 10);
  const units = Math.floor(Math.max(0, Number(seconds) || 0) / 180) / (half ? 2 : 1);
  return {
    primary: 5 * Math.floor(units * perHour / 20),
    stone: 5 * Math.floor(units * 3 / 20),
    cards: TUNE.get("mine.candy_per_period") * Math.floor(units / 20),
  };
}

// Kẹo CƯỚP được của mỏ địch = Kẹo của nửa kỳ khai thác × `mine.candy_plunder_pct` / 100 (mặc định
// 100 % = đúng code cũ). Đọc tunable mỗi lần gọi, không chụp lúc nạp module.
function plunderCandy(types, lv, seconds) {
  const half = Number(yieldOf(types, lv, seconds, true).cards) || 0;
  return Math.floor(half * TUNE.get("mine.candy_plunder_pct") / 100);
}

// Trả tài nguyên CHÍNH của mỏ (cột thứ nhất client hiển thị). Mọi loại đi qua state.giveRewards để có
// push + ledger. Số trong tên ảnh client là `item.icon_id`, KHÔNG phải `item.id` (#163):
//   · Làng = vàng (UiRes.icon_gold).
//   · Cảng = "#item_1002.jpg" (MineralItemRender.js:447) ⇒ icon_id 1002 = item 10020 "Động Lực".
//   · Rừng = "#item_6001.jpg" (MineralItemRender.js:455) ⇒ icon_id 6001 = item 60010 "Xương Thú Nhỏ".
const PRIMARY_ITEM = { 2: 10020, 3: 60010 };
// Cột thứ ba = Kẹo: ảnh "#icon_money2.png" (MineralItemRender.js:468) cùng hình với item_1021, tức
// item 10210 "Kẹo" (chủ game xác nhận bằng ảnh 2026-11-02). Biến client tên `saoDao`/`getSaoDaoQuan`
// gợi "thẻ càn quét" nhưng KHÔNG phải vật phẩm đó (#164).
const CANDY_ITEM = 10210;
// Thẻ Càn Quét trao KÈM Kẹo: 1 thẻ mỗi 2 Kẹo (chủ game xác nhận 2026-11-07, cùng ngày với luật
// "cứ điểm trao Kẹo"). Trên màn cứ điểm KHÔNG có ô riêng cho thẻ — chỉ cần có trong `items` của reply
// (popup nhận thưởng) và về túi. Item 40010 "Thẻ Càn Quét" (ConfigData `item.name`).
const TICKET_ITEM = 40010;
const ticketsOf = (candy) => Math.floor((Number(candy) || 0) / 2);
function payPrimary(types, amount) {
  const n = Number(amount) || 0;
  if (!n) return null;
  const t = Number(types);
  const reward = t === 1 ? { type: 3, item_id: 0, amount: n }
    : PRIMARY_ITEM[t] ? { type: 1, item_id: PRIMARY_ITEM[t], amount: n } : null;
  if (reward) S.grantActive([reward]);
  return reward;
}

// Một lệnh của A làm đổi state của B (mỏ của B bị hạ xuống "đã bị cướp" — status 2): phải ghi qua
// persist.editOther để B được lưu + có dòng ledger (T5b: một chủ ghi state). Hàm ở đây, KHÔNG ở handler,
// vì handler không được tự chạm db/ (check_persist). Trả null khi B offline.
function markPlundered(playerId, treasureId, foe) {
  // T64: MỘT đường — chủ mỏ online thì áp ngay, offline thì xếp hàng áp lúc Login (pending_edits.push).
  // J188: mang theo TÊN/CẤP/ICON của kẻ cướp để chủ mỏ đọc được dòng lịch sử (trước chỉ đổi status nên
  // màn Lịch sử của người bị cướp không có dòng nào).
  const f = foe || {};
  const entry = {
    type: "plunder", treasureId: Number(treasureId), at: NOW(), uid: Date.now() + "-" + (++PLUNDER_SEQ),
    foe_name: String(f.name == null ? "" : f.name), foe_lv: Number(f.lv) || 1, foe_icon: Number(f.icon) || 0,
    types: Number(f.types) || 1,
    // 16/11: đội TẤN CÔNG chụp lúc cướp (ShowPlunderTeam đọc atk_heros — trước trống cả 2 đội).
    atk_heros: typeof f.team === "string" ? f.team : "",
  };
  return require("./pending_edits").push(Number(playerId), entry, "AfterPlunderTreasure");
}

// Một dòng lịch sử cướp, dùng cho CẢ HAI phía (kẻ cướp + chủ mỏ bị cướp). Client đọc:
//  · MineralNotesVo.ctor — `atk_name/atk_lv/atk_icon` (bên đánh), `types`, `create_time` (time_gap tính
//    lúc đọc) và ĐẢO `is_win`: dòng giữ kết quả của BÊN CƯỚP (1 = cướp được) nên người xem đọc ra 0 =
//    "Bại" — đúng câu người bị cướp thấy ("Bại · tập kích Làng của bạn", MineralNotesItem.js:27-56);
//  · MineralNotesItem.js:30-56 — `foe_name/foe_lv/foe_icon/type/time_gap`.
// Vì vậy dòng ghi CẢ HAI bộ tên trường (dòng cũ chỉ có foe_*): thiếu bộ nào thì màn Lịch sử hiện tên
// và cấp TRỐNG dù dữ liệu có.
function historyRow(o) {
  const r = o || {};
  const types = Number(r.types) || 1;
  const at = Number(r.at) || NOW();
  const name = String(r.name == null ? "" : r.name);
  const lv = Number(r.lv) || 1;
  const icon = Number(r.icon) || 0;
  const def = r.def || {};
  return {
    is_win: r.win ? 1 : 0,
    foe_name: name, foe_lv: lv, foe_icon: icon,
    atk_name: name, atk_lv: lv, atk_icon: icon,
    // 16/11: phía BỊ CƯỚP (chủ mỏ) + đội 2 bên — MineralNotesVo đọc def_name/def_lv/def_icon và
    // atk_heros/def_heros (chuỗi JSON bản ghi ninja, như Đấu trường); thiếu ⇒ ô "Bại LV" trống, không ninja.
    def_name: String(def.name == null ? "" : def.name), def_lv: Number(def.lv) || 1, def_icon: Number(def.icon) || 0,
    atk_heros: typeof r.atkHeros === "string" ? r.atkHeros : "",
    def_heros: typeof r.defHeros === "string" ? r.defHeros : "",
    type: types, types,
    treasure_id: Number(r.treasureId) || 0,
    create_time: at,
    time_gap: 0,
  };
}

// Mua thêm lượt cướp bằng kim cương (goods2 type 12 "Cướp tiếp N lần"): bộ đếm `PLUNDER_COUNT` là số
// lượt ĐÃ DÙNG hôm nay (client: còn lại = 2 + VIP − PLUNDER_COUNT, MineralView.js:71-77), nên mua =
// TRỪ vào bộ đếm, âm được; reset 00:00 hằng ngày vẫn là một chỗ (side_effects.resetDayCounters).
function addPlunderTurns(n) {
  const m = bag();
  m.plunder = (Number(m.plunder) || 0) - (Number(n) || 0);
  return m.plunder;
}

// Lịch sử cướp (client đọc `historys[]` — PlunderHistorys, MineralView.js:587-606).
const history = () => (bag().history = bag().history || []);
// 16/11: màn Lịch sử của game gốc là NHẬT KÝ BỊ TẬP KÍCH (client đảo is_win, câu luôn là "X tập kích Làng
// của bạn"). J188 từng ghi thêm dòng cho NGƯỜI ĐI CƯỚP ⇒ cướp thắng mỏ bóng "Đội vô danh" lại hiện
// "Bại · Đội vô danh tập kích Làng của bạn". Dòng bị tập kích luôn có `uid` (markPlundered); dòng của
// người đi cướp thì không ⇒ khi đọc chỉ trả dòng có uid (dữ liệu cũ sai tự ẩn, không cần migration).
const defenseHistory = () => history().filter((h) => h && h.uid);

// Mỏ đang khai thác của nhân vật đang chơi (state theo nhân vật: S.misc.treasures — sống qua lần đăng
// nhập lại, T14c/#131). Đọc KHÔNG tạo khoá: hàm này được gọi từ lệnh ĐỌC (GetHeros, GetAllHeroStatus).
const myMines = () => (Array.isArray(S.misc && S.misc.treasures) ? S.misc.treasures : []);

// Id các ninja đang TRẤN GIỮ một mỏ của mình. Client coi `idle == Hero.MINING_STATUS` (2) là "Đang bận"
// và không cho chọn (MineralTeamItem.js:80-105, DispatchHiresView.js:109-121); server phải dùng CÙNG
// một tập id này để trả cờ và để từ chối đặt một ninja vào 2 mỏ.
function miningIds() {
  const out = new Set();
  for (const t of myMines()) {
    for (const id of String(t && t.hero_ids || "").split(",").map(Number)) if (id > 0) out.add(id);
  }
  return out;
}

module.exports = { DIG_SECONDS, digSeconds, FIND_GOLD, PROTECT_SECONDS, vip, holdCap, digCap, plunderCap, bag, yieldOf, plunderCandy, payPrimary, CANDY_ITEM, TICKET_ITEM, ticketsOf, history, defenseHistory, historyRow, markPlundered, addPlunderTurns, myMines, miningIds, NOW };
