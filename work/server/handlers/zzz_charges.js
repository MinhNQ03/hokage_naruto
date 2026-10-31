// "Pay to reset / pay to buy" commands that used to answer `{}` and never touch the number they
// charge. Loads last ("zzz_") so it overrides g1/g2/g4.
//   ClearArenaFightCD / ClearDarkArenaFightCD       PkView / ShadowView.onClear (ShadowView.js:374):
//     ARENA_CD_COST_STONE / DARK_ARENA_CD_COST_STONE diamonds to drop the fight cooldown.
//   CrossClearArenaFightCD / CrossClearDarkArenaFightCD: same with CS_*_COST_STONE.
//   BuyWorldChatCount: ChatWorldView.js:196 buys 10 world-chat lines for the goods2 11001 price.
//   RefreshTask [1 vàng | 2 kim cương] đã chuyển sang handlers/zzz_tasks.js (bug #75): lệnh này phải ĐỔI
//     nhiệm vụ đang làm nên cần state nhiệm vụ, không chỉ trừ tiền.
const S = require("../state");
const { E } = require("../errors");
const giftStore = require("../giftcode_store");
const LIVE = require("../live_state");

const GV = S.GV;

const goodsRows = {};
for (const r of S.CONFIG.goods2) (goodsRows[r.id] = goodsRows[r.id] || []).push(r);
const SHOUT_BUY = 11001; // ConfigGoods2.ID_SHOUT_BUY
const SHOUT_PER_BUY = 10; // ChatWorldView.js:196 "_freeNum = 10"

// Thời gian chờ giữa hai trận của hai đấu trường. `chargesCd` giữ mốc BẮT ĐẦU (giây) và luật "còn chờ
// bao lâu" nằm MỘT chỗ ở live_state.cdLeft (PkView.TIME_COLD = 600 s) — zz_arena.js đặt mốc này khi vào
// trận (#46), nên nút xoá CD chỉ trừ kim cương khi thật sự đang chờ.
const cd = () => S.miscGet("chargesCd", () => ({ arena: 0, dark: 0 }));
// Bộ đếm ngày dùng chung (day_counters.js): reset 05:00 ở side_effects.resetDayCounters, không tự đoán ngày.
const counters = () => require("../day_counters").counters();

function clearCd(kind, price) {
  // "Đang chờ" = mốc bắt đầu + 600 s còn ở tương lai (live_state.cdLeft); mốc đã quá hạn thì coi như 0.
  if (LIVE.cdLeft(S.getState(), kind) <= 0) { cd()[kind] = 0; return E.invalid("bạn không có thời gian chờ nào để xoá"); }
  const fail = S.charge(2, Number(price) || 0);
  if (fail) return fail;
  cd()[kind] = 0;
  return {};
}

module.exports = {
  ClearArenaFightCD: () => clearCd("arena", GV.ARENA_CD_COST_STONE),
  ClearDarkArenaFightCD: () => clearCd("dark", GV.DARK_ARENA_CD_COST_STONE),
  CrossClearArenaFightCD: () => clearCd("arena", GV.ARENA_CD_COST_STONE),
  CrossClearDarkArenaFightCD: () => clearCd("dark", GV.CS_DARK_ARENA_CD_COST_STONE),

  BuyWorldChatCount: () => {
    const rows = goodsRows[SHOUT_BUY] || [];
    const row = rows[Math.min(counters().chat, rows.length - 1)];
    if (!row) return E.unsupported("mua lượt loa thế giới (bảng giá trống)");
    const fail = S.charge(row.price_type, row.price);
    if (fail) return fail;
    counters().chat += 1;
    return { count: SHOUT_PER_BUY };
  },

  // Config lv_reward has no rows: answer a clear error instead of a fake reward (TASKS_NEXT:
  // "không giả thưởng").
  GetLvReward: () => E.unsupported("nhận quà cấp (bảng lv_reward trống)"),

  // Mã quà tặng (T7b). Client modules/aboard/ExchangeView.js gửi [mã] và đọc data.items (numbering
  // ActiveItem) để vẽ popup quà; lỗi đi qua pkg.error. Mã do web admin tạo trong bảng `gift_codes`,
  // lượt dùng ghi vào `gift_code_uses`; phần thưởng vào state qua S.grantActive nên T5b ghi túi +
  // ledger như mọi lệnh khác (game vẫn là nguồn ghi state của nhân vật).
  UseGiftBagCode: (params = []) => {
    const code = String((params || [])[0] || "").trim();
    const charId = S.currentPlayerId();
    const where = { characterId: charId, serverId: S.server_id };
    const res = giftStore.check(code, where);
    if (!res.ok) return E.invalidMsg(res.msg);
    const used = giftStore.consume(code, where);
    if (!used) return E.invalidMsg("Mã quà tặng này vừa được dùng hoặc đã hết lượt");
    S.grantActive(used.rewards);
    // Quà do GM tạo (bảng `gift_codes`) -> ledger ghi source='admin' + admin_id của người tạo mã.
    if (used.admin_id) S.getState().ledgerOpts = { source: "admin", adminId: used.admin_id };
    giftStore.persistUse(used.code, charId);
    return { items: used.rewards };
  },
};
