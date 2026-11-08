// Battle pass state of one character, in one place: the screen handler (handlers/z_seed_battlepass.js)
// and the admin bridge (admin_notify.js) must agree on the shape, otherwise a GM grant writes a
// different object than BattlePassInfo reads.
const S = require("./state");

const XP_PER_LEVEL = 290;
const MAX_LEVEL = 30;

function defaults() {
  return { xp: 0, premium: 0, claims: [], xp_uses: 5, premium_uses: 1 };
}

// State of an explicit character state bundle (admin bridge: the OTHER character's state).
function stateOf(st) {
  if (!st) return defaults();
  if (!st.misc.battlepass) st.misc.battlepass = defaults();
  return st.misc.battlepass;
}

// State of the character whose command is running.
function state() { return stateOf(S.getState()); }

function levelOf(bp) { return Math.min(MAX_LEVEL, Math.floor((bp.xp || 0) / XP_PER_LEVEL) + 1); }

module.exports = { XP_PER_LEVEL, MAX_LEVEL, defaults, state, stateOf, levelOf };
