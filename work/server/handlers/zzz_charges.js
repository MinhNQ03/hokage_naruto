// "Pay to reset / pay to buy" commands that used to answer `{}` and never touch the number they
// charge. Loads last ("zzz_") so it overrides g1/g2/g4.
//   ClearArenaFightCD / ClearDarkArenaFightCD       PkView / ShadowView.onClear (ShadowView.js:374):
//     ARENA_CD_COST_STONE / DARK_ARENA_CD_COST_STONE diamonds to drop the fight cooldown.
//   CrossClearArenaFightCD / CrossClearDarkArenaFightCD: same with CS_*_COST_STONE.
//   BuyWorldChatCount: ChatWorldView.js:196 buys 10 world-chat lines for the goods2 11001 price.
//   RefreshTask [1 vàng | 2 kim cương]: MissionView.js:209/234, TASK_GOLD_REFRESH_COST /
//     TASK_STONE_REFRESH_COST, gold refresh capped by TASK_GOLD_REFRESH_PER_DAY_COUNT.
const S = require("../state");
const giftStore = require("../giftcode_store");

const GV = S.GV;
const err = (msg) => ({ error: { code: 1, msg } });
const goodsRows = {};
for (const r of S.CONFIG.goods2) (goodsRows[r.id] = goodsRows[r.id] || []).push(r);
const SHOUT_BUY = 11001; // ConfigGoods2.ID_SHOUT_BUY
const SHOUT_PER_BUY = 10; // ChatWorldView.js:196 "_freeNum = 10"

// Cooldown of the two arenas, in seconds of wall clock. Nothing in the mock starts one yet, so both
// stay 0 and the "clear cooldown" buttons answer an error instead of taking diamonds for nothing.
const cd = () => S.miscGet("chargesCd", () => ({ arena: 0, dark: 0 }));
const todayCount = () => new Date().toDateString();
const counters = () => S.miscGet("chargesCounters", () => ({ day: todayCount(), taskGold: 0, chat: 0 }));
function bumpDay() {
  if (counters().day !== todayCount()) { counters().day = todayCount(); counters().taskGold = 0; counters().chat = 0; }
}

function clearCd(kind, price) {
  bumpDay();
  if (!cd()[kind]) return err("Chưa có thời gian chờ để xoá");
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
    bumpDay();
    const rows = goodsRows[SHOUT_BUY] || [];
    const row = rows[Math.min(counters().chat, rows.length - 1)];
    if (!row) return err("Bản test chưa có giá lượt loa thế giới");
    const fail = S.charge(row.price_type, row.price);
    if (fail) return fail;
    counters().chat += 1;
    return { count: SHOUT_PER_BUY };
  },

  RefreshTask: (params = []) => {
    bumpDay();
    const kind = Number(params[0]);
    if (kind === 1) {
      if (counters().taskGold >= Number(GV.TASK_GOLD_REFRESH_PER_DAY_COUNT)) return err("Đã hết lượt làm mới bằng vàng hôm nay");
      const fail = S.charge(1, GV.TASK_GOLD_REFRESH_COST);
      if (fail) return fail;
      counters().taskGold += 1;
      return {};
    }
    if (kind === 2) {
      const fail = S.charge(2, GV.TASK_STONE_REFRESH_COST);
      if (fail) return fail;
      return {};
    }
    return err("Kiểu làm mới nhiệm vụ không hợp lệ");
  },

  // Config lv_reward has no rows: answer a clear error instead of a fake reward (TASKS_NEXT:
  // "không giả thưởng").
  GetLvReward: () => err("Chưa có dữ liệu quà cấp trên máy chủ test"),

  // Mã quà tặng (T7b). Client modules/aboard/ExchangeView.js gửi [mã] và đọc data.items (numbering
  // ActiveItem) để vẽ popup quà; lỗi đi qua pkg.error. Mã do web admin tạo trong bảng `gift_codes`,
  // lượt dùng ghi vào `gift_code_uses`; phần thưởng vào state qua S.grantActive nên T5b ghi túi +
  // ledger như mọi lệnh khác (game vẫn là nguồn ghi state của nhân vật).
  UseGiftBagCode: (params = []) => {
    const code = String((params || [])[0] || "").trim();
    const charId = S.currentPlayerId();
    const where = { characterId: charId, serverId: S.server_id };
    const res = giftStore.check(code, where);
    if (!res.ok) return err(res.msg);
    const used = giftStore.consume(code, where);
    if (!used) return err("Không dùng được mã quà tặng này");
    S.grantActive(used.rewards);
    // Quà do GM tạo (bảng `gift_codes`) -> ledger ghi source='admin' + admin_id của người tạo mã.
    if (used.admin_id) S.getState().ledgerOpts = { source: "admin", adminId: used.admin_id };
    giftStore.persistUse(used.code, charId);
    return { items: used.rewards };
  },
};
