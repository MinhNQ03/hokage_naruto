// Battle Pass screen (MainScene.js ~2960-3360). Every reply replaces the screen's _data, so Info,
// Claim and Redeem all return the full state: level, xp, premium, now, season{xpPerLevel,end},
// entitlements{...}, tiers[i].{free,premium}.{type,item_id,amount}, claims[{tier,track}],
// missions[{id,name,description,xp,progress,target,completed}].
//
// Dòng thưởng dùng ĐÚNG số hiệu ActiveItem của client (modules/active/ActiveItem.js:184-196):
// 1 vật phẩm, 2 trang bị, 3 vàng, 4 kim cương, 5 thể lực, 10 exp đội, 12 nhẫn cụ — cùng bảng mà hàm
// trao thưởng chung S.grantActive() dùng, nên PHÁT và VẼ nói cùng một thứ tiếng. Gói tin KHÔNG có
// trường tên/ảnh: màn hình tự tra tên+hình từ ConfigData/LANSTR theo type+item_id
// (Activity.getRewardName/Activity.getItemIcon). Bug #125: trước đây mỗi dòng thưởng là
// {kind,amount,itemId} — một từ vựng riêng mà client không có bảng tra, nên ô thưởng in "undefined"
// và dòng vàng không có hình (Config.item[0] không tồn tại).
//
// T150 (người dùng chốt 12/11) — ba lỗi người chơi thấy:
//   (1) màn chỉ có 2 dòng nhiệm vụ TĨNH, không progress/target nên không bao giờ xong được
//       (client/src/MainScene.js:3291-3305 đọc m.name/m.description/m.xp/m.progress/m.target);
//   (2) "Cao cấp" mở được dù KHÔNG có Thẻ tháng vàng;
//   (3) mỗi lượt +500 EXP là MIỄN PHÍ và không giới hạn ngày.
// Nhiệm vụ ngày cộng XP LƯỜI: bộ đếm do side_effects.js giữ (hành động chơi KHÔNG ghi vào
// misc.battlepass), XP chỉ được cộng khi handler này chạy, mỗi nhiệm vụ một lần/ngày
// (`mission_day`+`mission_done`). Bảng nhiệm vụ + mùa 30 ngày: docs/game_spec/battle_pass.md.
const S = require("../state");
const SIDE = require("../side_effects");
const BP = require("../battlepass_state");
const { E } = require("../errors");

const HC = 10050; // Huân Chương (ConfigData item_type 5) — quà chẵn của cả hai nhánh
const MSG_GOLD_CARD = "Cần kích hoạt Thẻ tháng vàng để mở Cao cấp Battle Pass";

// 30 cấp × 2 nhánh. Bảng chốt: free cấp %5 = 500 KC, cấp lẻ = 100.000×cấp vàng, cấp chẵn = 3 HC;
// premium cấp %10 = 2.000 KC, cấp lẻ = 300 KC, cấp chẵn = 10 HC.
const tiers = Array.from({ length: BP.MAX_LEVEL }, (_, i) => {
  const lv = i + 1;
  return {
    free: lv % 5 === 0 ? { type: 4, item_id: 0, amount: 500 }
      : (lv % 2 ? { type: 3, item_id: 0, amount: 100000 * lv } : { type: 1, item_id: HC, amount: 3 }),
    premium: lv % 10 === 0 ? { type: 4, item_id: 0, amount: 2000 }
      : (lv % 2 ? { type: 4, item_id: 0, amount: 300 } : { type: 1, item_id: HC, amount: 10 }),
  };
});

// Nhiệm vụ ngày: 10 dòng, tổng 580 XP. `task` = task_type của bảng daily_task (ConfigData) — trừ dòng
// "school" là bộ đếm riêng của Học viện; dòng 1 (mở Battle Pass hôm nay) không có bộ đếm, luôn 1/1.
const MISSION_DEFS = [
  { id: 1, name: "Dấu chân nhẫn giả", description: "Mở Battle Pass trong hôm nay", xp: 40, task: null, target: 1 },
  { id: 2, name: "Bản lĩnh đấu trường", description: "Khiêu chiến Đấu trường 3 lần", xp: 80, task: 8, target: 3 },
  { id: 3, name: "Chinh phục Tháp vô tận", description: "Khiêu chiến Tháp vô tận 3 lần", xp: 80, task: 20, target: 3 },
  { id: 4, name: "Hành trình nhẫn giả", description: "Hoàn thành ải thường 10 lần", xp: 60, task: 3, target: 10 },
  { id: 5, name: "Thử thách tinh anh", description: "Hoàn thành ải tinh anh 3 lần", xp: 60, task: 4, target: 3 },
  { id: 6, name: "Chiêu mộ đồng đội", description: "Mua 3 bí kíp ở cửa hàng bí kíp", xp: 50, task: 2, target: 3 },
  { id: 7, name: "Rèn luyện nhẫn thuật", description: "Nâng cấp kỹ năng 3 lần", xp: 50, task: 7, target: 3 },
  { id: 8, name: "Thí luyện Học viện", description: "Hoàn thành Thí luyện Học viện 3 lần", xp: 60, task: "school", target: 3 },
  { id: 9, name: "Bước chân Viễn chinh", description: "Tham gia Tranh bá 1 lần", xp: 60, task: 11, target: 1 },
  { id: 10, name: "Đồng hành chiến hữu", description: "Cử ninja tới trại lính đánh thuê 1 lần", xp: 40, task: 15, target: 1 },
];

// Nhiệm vụ của hôm nay, kèm tiến độ đọc từ bộ đếm ngày (side_effects).
function missionsOf(st) {
  const prog = SIDE.dailyProgress(st) || {};
  return MISSION_DEFS.map((m) => {
    const progress = m.task === null ? 1 : Number(prog[m.task]) || 0;
    return {
      id: m.id, name: m.name, description: m.description, xp: m.xp,
      progress: Math.min(progress, m.target), target: m.target, completed: progress >= m.target,
    };
  });
}

// Một chỗ duy nhất "mở màn": hết mùa thì reset, sang ngày thì làm mới nhiệm vụ, rồi cộng XP của các
// nhiệm vụ vừa xong (LƯỜI — không hành động chơi nào tự ghi XP).
function sync() {
  const st = S.getState();
  const bp = BP.stateOf(st);
  const now = BP.NOW();
  BP.normalize(bp, now, BP.goldCardEnd(st));
  SIDE.resetIfDue(st, now);
  const day = BP.dayKeyOf(now);
  if (bp.mission_day !== day) { bp.mission_day = day; bp.mission_done = []; }
  const missions = missionsOf(st);
  for (const m of missions) {
    if (!m.completed || bp.mission_done.indexOf(m.id) >= 0) continue;
    bp.mission_done.push(m.id);
    bp.xp = Math.min(BP.XP_MAX, (Number(bp.xp) || 0) + m.xp);
  }
  return { st, bp, now, day, missions };
}

function view(c) {
  const gold = BP.goldCardEnd(c.st);
  return {
    level: BP.levelOf(c.bp),
    xp: Number(c.bp.xp) || 0,
    premium: Number(c.bp.premium) || 0,
    now: c.now * 1000,   // client MainScene tính ngày còn lại theo MILI-GIÂY (T150)
    season: { xpPerLevel: BP.XP_PER_LEVEL, end: (Number(c.bp.season_end) || 0) * 1000 },
    entitlements: {
      xp_uses: BP.xpLeft(c.bp, c.day), xp_daily: BP.XP_DAILY, xp_cost: BP.XP_COST, xp_gain: BP.XP_GAIN,
      premium_uses: gold > c.now ? 1 : 0, gold_card_end: gold,
    },
    tiers,
    claims: c.bp.claims,
    missions: c.missions,
  };
}

function claimOne(bp, tier, track) {
  const t = Number(tier);
  if (!(t >= 1 && t <= BP.MAX_LEVEL)) return false;
  if (track !== "free" && track !== "premium") return false;
  if (t > BP.levelOf(bp)) return false;             // chưa đủ cấp
  if (track === "premium" && !Number(bp.premium)) return false;  // chưa mở Cao cấp
  if (bp.claims.some((x) => Number(x.tier) === t && x.track === track)) return false; // đã nhận
  bp.claims.push({ tier: t, track });
  S.grantActive([tiers[t - 1][track]]);
  return true;
}

module.exports = {
  BattlePassInfo: () => view(sync()),
  BattlePassClaim: (params) => {
    const c = sync();
    const [tier, track] = params || [];
    if (track === "all") {
      const top = BP.levelOf(c.bp);
      for (let t = 1; t <= top; t += 1) { claimOne(c.bp, t, "free"); claimOne(c.bp, t, "premium"); }
    } else {
      claimOne(c.bp, tier, track);
    }
    return view(c);
  },
  BattlePassRedeem: (params) => {
    const c = sync();
    const kind = params && params[0];
    if (kind === "premium") {
      if (Number(c.bp.premium)) return E.noUses("mở Battle Pass cao cấp", false);
      if (!(BP.goldCardEnd(c.st) > c.now)) return E.invalidMsg(MSG_GOLD_CARD);
      c.bp.premium = 1;
      c.bp.season_end = c.now + BP.SEASON_SECONDS;   // mở mùa mới 30 ngày, GIỮ tiến độ
      return view(c);
    }
    if (kind === "xp") {
      const left = BP.xpLeft(c.bp, c.day);
      if (left <= 0) return E.noUses("nhận EXP Battle Pass", false);
      if ((Number(c.bp.xp) || 0) >= BP.XP_MAX) return E.invalidMsg("Battle Pass đã đạt cấp tối đa");
      const err = S.charge(2, BP.XP_COST);           // 2 = kim cương
      if (err) return err;
      c.bp.xp_day = c.day;
      c.bp.xp_uses = left - 1;
      c.bp.xp = Math.min(BP.XP_MAX, (Number(c.bp.xp) || 0) + BP.XP_GAIN);
      return view(c);
    }
    return E.invalidMsg("Loại quà Battle Pass không hợp lệ");
  },
};
