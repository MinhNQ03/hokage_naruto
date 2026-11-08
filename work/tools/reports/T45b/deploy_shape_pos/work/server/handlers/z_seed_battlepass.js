// Battle Pass screen (MainScene.js ~2960-3330). Every reply replaces the screen's _data, so
// Info, Claim and Redeem all return the full state: level, xp, premium, now, season, entitlements,
// tiers[i].{free,premium}.{type,item_id,amount}, claims[{tier,track}], missions[].
//
// Dòng thưởng dùng ĐÚNG số hiệu ActiveItem của client (modules/active/ActiveItem.js:184-196):
// 1 vật phẩm, 2 trang bị, 3 vàng, 4 kim cương, 5 thể lực, 10 exp đội, 12 nhẫn cụ — cùng bảng mà hàm
// trao thưởng chung S.grantActive() dùng, nên PHÁT và VẼ nói cùng một thứ tiếng. Gói tin KHÔNG có
// trường tên/ảnh: màn hình tự tra tên+hình từ ConfigData/LANSTR theo type+item_id
// (Activity.getRewardName/Activity.getItemIcon). Bug #125: trước đây mỗi dòng thưởng là
// {kind,amount,itemId} — một từ vựng riêng mà client không có bảng tra, nên ô thưởng in "undefined"
// và dòng vàng không có hình (Config.item[0] không tồn tại).
const S = require("../state");
const BP = require("../battlepass_state");
const { E } = require("../errors");
const NOW = () => Math.floor(Date.now() / 1000);
const XP_PER_LEVEL = BP.XP_PER_LEVEL;
const MAX_LEVEL = BP.MAX_LEVEL;
const tiers = Array.from({ length: MAX_LEVEL }, (_, i) => ({
  free: i % 2 ? { type: 5, item_id: 0, amount: 50 } : { type: 3, item_id: 0, amount: 10000 * (i + 1) },
  premium: { type: 3, item_id: 0, amount: 50000 * (i + 1) },
}));
const state = () => BP.state();
const level = () => Math.min(MAX_LEVEL, Math.floor(state().xp / XP_PER_LEVEL) + 1);

function view() {
  return {
    level: level(),
    xp: state().xp,
    premium: state().premium,
    now: NOW(),
    season: { xpPerLevel: XP_PER_LEVEL, end: NOW() + 30 * 86400 },
    entitlements: { xp_uses: state().xp_uses, premium_uses: state().premium_uses },
    tiers,
    claims: state().claims,
    missions: [
      { name: "Đăng nhập", description: "Đăng nhập mỗi ngày", completed: true },
      { name: "Chiến đấu", description: "Hoàn thành 3 trận", completed: false },
    ],
  };
}

// Quà battle pass: dòng thưởng ĐÃ ở số hiệu ActiveItem (như client đọc) nên trao thẳng qua hàm chung
// S.grantActive (T3q7) — không có đường trao thưởng thứ hai tự cộng tiền, và không còn bảng đổi
// `kind` -> số hiệu thứ hai (một từ vựng duy nhất).
function grant(reward) {
  if (!reward || !Number(reward.amount)) return;
  S.grantActive([{ type: Number(reward.type), item_id: Number(reward.item_id) || 0, amount: Number(reward.amount) }]);
}

function claimOne(tier, track) {
  if (!(tier >= 1 && tier <= MAX_LEVEL) || (track !== "free" && track !== "premium")) return;
  if (tier > level() || (track === "premium" && !state().premium)) return;
  if (state().claims.some((c) => c.tier === tier && c.track === track)) return;
  state().claims.push({ tier, track });
  grant(tiers[tier - 1][track]);
}

module.exports = {
  BattlePassInfo: () => view(),
  BattlePassClaim: (params) => {
    const [tier, track] = params || [];
    if (track === "all") {
      for (let t = 1; t <= level(); t++) { claimOne(t, "free"); claimOne(t, "premium"); }
    } else {
      claimOne(Number(tier), track);
    }
    return view();
  },
  BattlePassRedeem: (params) => {
    const kind = params && params[0];
    if (kind === "xp" && state().xp_uses > 0) { state().xp_uses--; state().xp = Math.min(state().xp + 500, MAX_LEVEL * XP_PER_LEVEL); }
    else if (kind === "premium" && state().premium_uses > 0 && !state().premium) { state().premium_uses--; state().premium = 1; }
    else return E.noUses(kind === "premium" ? "mở Battle Pass cao cấp" : "nhận EXP Battle Pass", false);
    return view();
  },
};
