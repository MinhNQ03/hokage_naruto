// Battle Pass screen (MainScene.js ~2960-3330). Every reply replaces the screen's _data, so
// Info, Claim and Redeem all return the full state: level, xp, premium, now, season, entitlements,
// tiers[i].{free,premium}.{kind,amount,itemId}, claims[{tier,track}], missions[].
const S = require("../state");
const BP = require("../battlepass_state");
const { E } = require("../errors");
const NOW = () => Math.floor(Date.now() / 1000);
const XP_PER_LEVEL = BP.XP_PER_LEVEL;
const MAX_LEVEL = BP.MAX_LEVEL;
const tiers = Array.from({ length: MAX_LEVEL }, (_, i) => ({
  free: { kind: i % 2 ? "sp" : "gold", amount: i % 2 ? 50 : 10000 * (i + 1), itemId: 0 },
  premium: { kind: "gold", amount: 50000 * (i + 1), itemId: 0 },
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

// Quà battle pass: kind nội bộ -> ActiveItem numbering của client, trao qua hàm chung S.grantActive
// (T3q7) để không có đường trao thưởng thứ hai tự cộng tiền.
const REWARD_KIND = { gold: 3, stone: 4, sp: 5, team_exp: 10 };
function grant(reward) {
  if (!reward || !REWARD_KIND[reward.kind]) return;
  S.grantActive([{ type: REWARD_KIND[reward.kind], item_id: reward.itemId || 0, amount: reward.amount }]);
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
