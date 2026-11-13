// TRẠI LÍNH của bang hội (#135) — "Phái Lính" / "Lập tức về đội" + 3 lệnh danh sách mà màn Trại Lính và
// mọi màn chọn đội hình có tab "Lính" gửi lên.
//
// Loại lỗi: "bấm nút mà không có gì xảy ra" — trước job này `SetHire`/`RemoveHire` trả nguyên câu
// "chưa hỗ trợ thuê ninja" (zzz_unmodeled.js) nên KHÔNG đặt được lính cho thuê, `GetGroupHires` luôn
// `[]` nên không ai thấy lính của bang để thuê, và Trại Lính chỉ là màn rỗng.
//
// Nguồn luật + chỗ client đọc: work/docs/game_spec/bang_hoi.md mục 6, work/docs/game_spec/tranh_ba.md
// mục 5. State CHUNG của server nằm ở `guild_store.js` (`g.hires`), cờ BẬN của ninja ở `hero_busy.js`.
const S = require("../state");
const { E } = require("../errors");
const G = require("../guild_store");
const BUSY = require("../hero_busy");
const SNAP = require("../hero_snapshot");

const NOW = () => Math.floor(Date.now() / 1000);
const save = () => G.save();
const heroOf = (id) => S.heroes[Number(id)];

// Chỉ thành viên bang mới có trại lính (UnionView.js:239-264 chỉ vẽ nút "Trại Lính" khi đã có bang).
function needEntry() {
  const entry = G.myEntry();
  if (!entry) return { error: E.guildNotIn() };
  G.refreshMe(entry.guild);
  return { entry };
}

// Bản chụp ninja lúc phái đi: client JSON.parse rồi đưa vào Hero.createMercenaryHero
// (FightEmbattleView.js:262-278), nên phải có đủ chỉ số chiến đấu của `state.refreshStats` + lv/quality.
// `owner` = state (hoặc {heroes, items, attr.vip_lv}) của CHỦ ninja — người PHÁI lính, không phải người
// thuê sau này. Thiếu `owner` ⇒ coi như NPC: KHÔNG cộng duyên.
function heroSnapshot(h, owner) {
  // T182: qua hero_snapshot.snapshot ⇒ có secret_*/gem_1..6_* (ngọc/bí kíp đang khảm của chủ), has_awake và
  // fight_value (lực chiến lúc phái) — cùng đường dựng đội thủ/BXH, không công thức riêng.
  const view = SNAP.snapshot(S.withFriendship(Object.assign({}, S.refreshStats(h)), owner), (owner && owner.misc && owner.misc.secrets) || S.secretsList());
  view.beast = Number(h.beast_star) || Number(view.beast) || 0;
  return JSON.stringify(view);
}

// Dòng cho tab "Lính" của chính mình (MercenaryCampViewItem.js:31-59): hero, camp_gold + hire_gold trên
// trần max_gold, và hire_time (GIÂY — client trừ Cache.getServerTime()/1000).
function myRow(rec) {
  return {
    player_id: Number(rec.player_id), hero_id: Number(rec.hero_id), hero: rec.hero,
    hero_lv: G.hireLevel(rec), camp_gold: Number(rec.camp_gold) || 0, hire_gold: Number(rec.hire_gold) || 0,
    max_gold: G.hireCap(rec), cost_gold: G.hireCost(rec), hire_time: Number(rec.hire_time),
    power: G.hirePower(rec), hire_point: Number(rec.hire_point) || 0, min_power: G.hireMinPower(), min_ratio: G.HIRE.minPowerRatio(),
    player_name: rec.player_name, player_lv: rec.player_lv, player_icon: rec.player_icon,
  };
}

// Dòng cho NGƯỜI KHÁC thuê (FightEmbattleView.js:262-278, WarEmbattleHireItem.js:33-39,
// ExpeditionEmbattleHireItem.js:26-33): player_id, player_name, hero_id, hero (JSON), cost_gold.
function groupRow(rec) {
  return {
    player_id: Number(rec.player_id), player_name: rec.player_name, player_lv: rec.player_lv,
    player_icon: rec.player_icon, hero_id: Number(rec.hero_id), hero: rec.hero, hero_lv: G.hireLevel(rec),
    cost_gold: G.hireCost(rec), max_gold: G.hireCap(rec), hire_time: Number(rec.hire_time), power: G.hirePower(rec),
  };
}

const byPower = (a, b) => (Number(b.power) || 0) - (Number(a.power) || 0);   // T182: lực chiến giảm dần

module.exports = {
  // Tab "Tất cả" / tab "Lính" của mọi màn đội hình: mọi lính ĐANG PHÁI của bang, trừ của chính mình
  // (client đẩy `GetPlayerHireEx` vào cùng mảng — MercenaryCampView.js:36-38 — nên hai danh sách phải
  // rời nhau, không thì một lính hiện hai lần).
  GetGroupHires: () => {
    const id = S.currentPlayerId();
    return { hires: G.hireRowsExcept(id).map(groupRow).sort(byPower) };
  },
  // Danh sách "bổ sung" của tab "Tất cả" (所有佣兵): `GetGroupHires` đã TRỪ lính của chính mình ra
  // (không thì một lính hiện hai lần và tự thuê được — E.hireOwn), nên lính CỦA MÌNH đi qua lệnh này
  // (client nối hai mảng — MercenaryCampView.js:34-38). #180: trước đây trả rỗng nên người chơi mở
  // Trại Lính KHÔNG thấy ninja của mình đang cho thuê ở tab "Tất cả"; dòng trả về phải đúng dạng
  // `UnionAllHiresItem.js:16-40` đọc (hero JSON + player_name + hero_lv) và dạng sắp xếp
  // `MercenaryCampView.js:41-60` (hero.quality, hero_lv, hero_id).
  GetPlayerHireEx: () => {
    const now = NOW();
    return { hires: G.myHires().map((rec) => groupRow(G.accrueHire(rec, now))).sort(byPower) };
  },
  // Tab "Lính" của chính mình: lính đã phái + tiền công đang tích (camp_gold) + tiền người khác thuê
  // (hire_gold) trên trần max_gold.
  GetPlayerHires: () => {
    const now = NOW();
    return { hires: G.myHires().map((rec) => G.accrueHire(rec, now)).map(myRow), min_power: G.hireMinPower(), min_ratio: G.HIRE.minPowerRatio() };
  },
  // "Đã được thuê" trong một lượt bang chiến (IntegralRuleView_07: 1 lính chỉ 1 người thuê). Trận bang
  // chiến cần replay thật nên bản test không chạy được lượt đó (AfterGroupFight → ERROR_REPLAYDATA):
  // KHÔNG bịa danh sách đã-thuê, trả object rỗng đúng dạng `{key: name}` client duyệt `for..in`.
  HireStatus: () => ({ hireStatus: {} }),
  HireStatusInfo: () => ({ hireStatus: {} }),

  // "Phái Lính" từ màn chọn ninja (DispatchHiresView.js:128-146 gửi [hero_id]).
  SetHire: (params = []) => {
    const need = needEntry();
    if (need.error) return need.error;
    const g = need.entry.guild;
    const heroId = Number(params[0]);
    const h = heroOf(heroId);
    if (!h) return E.heroMissing();
    G.refreshMe(g);
    if (G.findHire(S.currentPlayerId(), heroId)) return E.hireDispatched();
    // Ninja đang trấn giữ cứ điểm là BẬN (#136): client đã vẽ xám "Đang bận" (DispatchHiresView.js:109-121)
    // và server phải từ chối cùng luật, không thì ninja vừa thủ mỏ vừa nằm trong trại lính.
    const sets = BUSY.busySets();
    if (sets.mining.has(heroId)) return E.heroBusy("Ninja " + BUSY.label(heroId, sets));
    const mine = G.myHires();
    if (mine.length >= G.HIRE.perPlayer()) return E.hireLimit(G.HIRE.perPlayer());
    // #143: KHÔNG giãn cách giữa hai lần phái nữa — người chơi phái được ĐỦ số slot ngay một lúc
    // (trước đây `hire_at` + GROUP_HIRE_CD_MINUTE = 30 phút chặn lần phái thứ 2, nên chỉ 1 lính dù
    // trần slot là 2 + VIP/5). Trần slot perPlayer ở trên VẪN giữ; luật "chỉ được gọi về sau 30 phút"
    // (minCampSec, RemoveHire) cũng giữ nguyên.
    const lv = Number(h.lv) || 1;
    // T182: chặn lính rác — lực chiến phải >= ratio × TB 5 ninja mạnh nhất của chủ.
    const power = G.livePower(h);
    const need0 = G.hireMinPower();
    if (power < need0) return E.hireWeak(need0);
    const snap = G.snapshot(S.currentPlayerId()) || { name: "", level: 1, icon: 0 };
    g.hires[G.hireKey(S.currentPlayerId(), heroId)] = {
      player_id: S.currentPlayerId(), hero_id: heroId, hero: heroSnapshot(h, S.getState()), hero_lv: lv, power,
      player_name: snap.name, player_lv: snap.level, player_icon: snap.icon,
      hire_time: NOW(), last_accrue: NOW(), camp_gold: 0, hire_gold: 0,
      max_gold: G.HIRE.maxGold(power), cost_gold: G.HIRE.costGold(power), hired_by: {}, hire_point: 0,
    };
    need.entry.member.hire_at = NOW();   // mốc phái gần nhất (chỉ để đối chiếu/lịch sử, KHÔNG chặn lần sau)
    save();
    return { hire: myRow(g.hires[G.hireKey(S.currentPlayerId(), heroId)]) };
  },

  // "Lập tức về đội" (MercenaryCampViewItem.js:80-104 gửi [hero_id]) — trả tiền công đã tích để client
  // hiện bảng "Nhận thù lao" (CommissionRewardView.js:33-43 đọc hire_gold + camp_gold).
  RemoveHire: (params = []) => {
    const need = needEntry();
    if (need.error) return need.error;
    const g = need.entry.guild;
    const heroId = Number(params[0]);
    const key = G.hireKey(S.currentPlayerId(), heroId);
    const rec = g.hires[key];
    if (!rec) return E.hireMissing();
    if (NOW() - Number(rec.hire_time) < G.HIRE.minCampSec) return E.hireMinCamp(G.HIRE.minCampSec - (NOW() - Number(rec.hire_time)));
    G.accrueHire(rec, NOW());
    const camp = Math.max(0, Number(rec.camp_gold) || 0);
    const hired = Math.max(0, Number(rec.hire_gold) || 0);
    delete g.hires[key];
    save();
    const total = camp + hired;
    if (total) S.grantActive([{ type: 3, item_id: 0, amount: total }]);
    return { hire_gold: hired, camp_gold: camp, gold: total, hire_point: Number(rec.hire_point) || 0 };
  },
};
