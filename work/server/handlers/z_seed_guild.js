// Guild growth screen (client/src/modules/union/UnionView.js renderGrowth). All three commands reply
// with the full growth state: level, maxLevel, exp, expRequired, fund, contribution, canUpgrade,
// donations.{gold,diamond}.{cost,exp,fund,contribution,left,limit}, skills[].{key,name,level,cap,percent,cost}.
const MAX_LEVEL = 10;
const expRequired = (lv) => (lv >= MAX_LEVEL ? 0 : 1000 * lv);

const DONATIONS = {
  gold: { field: "gold", cost: 100000, exp: 100, fund: 100, contribution: 10, limit: 5 },
  diamond: { field: "stone", cost: 100, exp: 500, fund: 500, contribution: 50, limit: 3 },
};

const state = {
  level: 1,
  exp: 0,
  fund: 5000,
  contribution: 0,
  used: { gold: 0, diamond: 0 },
  skills: [
    { key: "hp", name: "Sinh lực", level: 0 },
    { key: "attack", name: "Công", level: 0 },
    { key: "defense", name: "Thủ", level: 0 },
  ],
};

const skillCap = () => state.level * 2;
const skillCost = (lv) => 500 * (lv + 1);

function growth(error) {
  const out = {
    level: state.level,
    maxLevel: MAX_LEVEL,
    exp: state.exp,
    expRequired: expRequired(state.level),
    fund: state.fund,
    contribution: state.contribution,
    canUpgrade: true,
    donations: {},
    skills: state.skills.map((s) => ({ key: s.key, name: s.name, level: s.level, cap: skillCap(), percent: s.level, cost: skillCost(s.level) })),
  };
  for (const kind of Object.keys(DONATIONS)) {
    const d = DONATIONS[kind];
    out.donations[kind] = { cost: d.cost, exp: d.exp, fund: d.fund, contribution: d.contribution, left: d.limit - state.used[kind], limit: d.limit };
  }
  // Errors stay inside data so the screen still renders the current state.
  if (error) out.error = { code: 1, msg: error };
  return out;
}

function addExp(n) {
  state.exp += n;
  while (expRequired(state.level) && state.exp >= expRequired(state.level)) {
    state.exp -= expRequired(state.level);
    state.level += 1;
  }
}

module.exports = {
  GuildGrowthInfo: () => growth(),
  GuildDonate: (params) => {
    const kind = params && params[0];
    const d = DONATIONS[kind];
    if (!d) return growth("unknown donation");
    if (state.used[kind] >= d.limit) return growth("no donations left today");
    const player = global.__player;
    if (player) {
      if (player[d.field] < d.cost) return growth("not enough currency");
      player[d.field] -= d.cost;
    }
    state.used[kind] += 1;
    state.fund += d.fund;
    state.contribution += d.contribution;
    addExp(d.exp);
    return growth();
  },
  GuildSkillUpgrade: (params) => {
    const s = state.skills.find((x) => x.key === (params && params[0]));
    if (!s) return growth("unknown skill");
    if (s.level >= skillCap()) return growth("skill at cap");
    const cost = skillCost(s.level);
    if (state.fund < cost) return growth("not enough guild fund");
    state.fund -= cost;
    s.level += 1;
    return growth();
  },
};
