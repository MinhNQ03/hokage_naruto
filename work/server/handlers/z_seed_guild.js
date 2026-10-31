// Guild growth screen (client/src/modules/union/UnionView.js renderGrowth). All three commands reply
// with the full growth state: level, maxLevel, exp, expRequired, fund, contribution, canUpgrade,
// donations.{gold,diamond}.{cost,exp,fund,contribution,left,limit}, skills[].{key,name,level,cap,percent,cost}.
const MAX_LEVEL = 10;
const expRequired = (lv) => (lv >= MAX_LEVEL ? 0 : 1000 * lv);

const DONATIONS = {
  gold: { field: "gold", cost: 100000, exp: 100, fund: 100, contribution: 10, limit: 5 },
  diamond: { field: "stone", cost: 100, exp: 500, fund: 500, contribution: 50, limit: 3 },
};

// Guild (bang hội) level/exp/fund/skills are shared by everyone on the same server (per-server store,
// S1 and S2 never share it); each member's own contribution and donations used are per character.
const S = require("../state");
const { E } = require("../errors");
const forServer = require("../server_store").forServer;
const mine = () => S.miscGet("guild", () => ({ contribution: 0, used: { gold: 0, diamond: 0 } }));
const state = () => {
  const s = forServer(global.__server_id);
  if (!s.guild) s.guild = {
    level: 1,
    exp: 0,
    fund: 5000,
    skills: [
      { key: "hp", name: "Sinh lực", level: 0 },
      { key: "attack", name: "Công", level: 0 },
      { key: "defense", name: "Thủ", level: 0 },
    ],
  };
  return s.guild;
};

const skillCap = () => state().level * 2;
const skillCost = (lv) => 500 * (lv + 1);

function growth(error) {
  // Lỗi nằm trong `data` để màn hình vẫn vẽ được trạng thái hiện tại; câu lỗi là tiếng Việt, nói rõ
  // lý do (T3q5) — trước đây là "unknown donation", "not enough currency", "skill at cap".
  const out = {
    level: state().level,
    maxLevel: MAX_LEVEL,
    exp: state().exp,
    expRequired: expRequired(state().level),
    fund: state().fund,
    contribution: mine().contribution,
    canUpgrade: true,
    donations: {},
    skills: state().skills.map((s) => ({ key: s.key, name: s.name, level: s.level, cap: skillCap(), percent: s.level, cost: skillCost(s.level) })),
  };
  for (const kind of Object.keys(DONATIONS)) {
    const d = DONATIONS[kind];
    out.donations[kind] = { cost: d.cost, exp: d.exp, fund: d.fund, contribution: d.contribution, left: d.limit - mine().used[kind], limit: d.limit };
  }
  // Errors stay inside data so the screen still renders the current state.
  if (error) out.error = error.error;
  return out;
}

function addExp(n) {
  state().exp += n;
  while (expRequired(state().level) && state().exp >= expRequired(state().level)) {
    state().exp -= expRequired(state().level);
    state().level += 1;
  }
}

// Đội hình THỦ bang chiến (bug #87). Client gửi `SetGroupFightLineupEx [heroIdsCSV]` (Army.js:181-185) và
// đọc lại bằng `GetGroupLinuUp` → `lineup.heros` = CHUỖI JSON [{hero_id, lv}] (UnionWarView.js:77-98);
// xem đội thủ của thành viên khác bằng `GetHeroLineup`/`CsGetHeroLineup` → `lineup.def_heros1..5`
// (CrossMyItemRender.js:107-128). Trước đây ba lệnh Set báo "chưa hỗ trợ" (không lưu được) còn ba lệnh
// Get trả đội hình bịa 5 ninja 10010 cấp 100 mà tài khoản không có (dữ liệu mồi, T4c).
// State theo nhân vật (S.misc) như mọi tiến độ khác.
const lineupIds = () => S.miscGet("groupLineup", () => ({ ids: [] })).ids;
function saveLineup(heroIdsCsv) {
  // Tối đa 5 ninja (một đội), giữ đúng thứ tự client gửi; bỏ id không sở hữu (không bịa ninja).
  const ids = String(heroIdsCsv || "").split(",").map(Number).filter((id) => S.heroes[id]).slice(0, 5);
  // GÁN mảng mới thay vì sửa tại chỗ: persist.capture so sánh giá trị đã chụp, sửa in-place có thể
  // không được coi là thay đổi và đội hình không xuống DB (T5b).
  S.miscGet("groupLineup", () => ({ ids: [] })).ids = ids;
  return {};
}
const lineupJson = () => JSON.stringify(lineupIds().map((id) => ({ hero_id: id, lv: Number((S.heroes[id] || {}).lv) || 1 })));

module.exports = {
  GuildGrowthInfo: () => growth(),
  GuildDonate: (params) => {
    const kind = params && params[0];
    const d = DONATIONS[kind];
    if (!d) return growth(E.invalid("kiểu quyên góp phải là vàng hoặc kim cương"));
    if (mine().used[kind] >= d.limit) return growth(E.noUses("quyên góp bang hội"));
    const player = global.__player;
    if (player) {
      if (player[d.field] < d.cost) return growth(d.field === "gold" ? E.gold(d.cost) : d.field === "stone" ? E.stone(d.cost) : E.money(2, d.cost));
      player[d.field] -= d.cost;
    }
    mine().used[kind] += 1;
    state().fund += d.fund;
    mine().contribution += d.contribution;
    addExp(d.exp);
    return growth();
  },
  // Lưu đội hình thủ bang chiến (cả bản thường và bản liên server dùng chung một đội hình local).
  SetGroupFightLineup: (params = []) => saveLineup((params || [])[0]),
  SetGroupFightLineupEx: (params = []) => saveLineup((params || [])[0]),
  CsSetGroupFightLineup: (params = []) => saveLineup((params || [])[0]),
  // Đọc lại: danh sách ninja của mình (UnionWarView) và 5 đội thủ khi xem người khác.
  GetGroupLinuUp: () => ({ lineup: { heros: lineupJson() } }),
  // `def_heros1..5` là dạng client đọc khi xem đội thủ của thành viên khác; `def_heros` giữ cho màn đọc
  // đội của CHÍNH mình (cùng một chuỗi JSON) — hai khoá cùng nội dung, không thêm dữ liệu mới.
  GetHeroLineup: () => ({ lineup: { def_heros: lineupJson(), def_heros1: lineupJson(), def_heros2: "", def_heros3: "", def_heros4: "", def_heros5: "" } }),
  CsGetHeroLineup: () => ({ lineup: { def_heros: lineupJson(), def_heros1: lineupJson(), def_heros2: "", def_heros3: "", def_heros4: "", def_heros5: "" } }),

  GuildSkillUpgrade: (params) => {
    const s = state().skills.find((x) => x.key === (params && params[0]));
    if (!s) return growth(E.skillMissing());
    if (s.level >= skillCap()) return growth(E.skillMax());
    const cost = skillCost(s.level);
    if (state().fund < cost) return growth(E.noItem("quỹ bang", cost));
    state().fund -= cost;
    s.level += 1;
    return growth();
  },
};
