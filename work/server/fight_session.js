// One authoritative fight session. Every Before*Fight issues a sign here and exactly one
// After*Fight consumes it, so a battle can settle once and only once.
// Why it is central: the client can leave a battle scene without sending its After*Fight (quit,
// reload, dropped socket) and it can retry an After*Fight after a timeout. If a stale session
// survived, the next After* would either fail ("Phiên chiến đấu không hợp lệ") or pay out twice —
// both look like the battle "ended but nothing happened". The mock is one shared player, so the
// session table is the only place that knows a battle is still open.
const TTL_MS = 30 * 60 * 1000;
const sessions = new Map(); // sign -> { kind, data, at }
let seq = 0;

// Chapter fights are opened with BeforeFight (normal/elite/hero/nightmare) or with
// BeforeSpecialFight (trial 55001, beast 55051 — difficult 4..16). The client chooses the After*
// command by the view it came from, not by the chapter difficulty, so a chapter session must
// settle through either command, otherwise the result is rejected and the fight pays nothing.
const FAMILY = { chapter: ["chapter", "special"], special: ["chapter", "special"] };

function gc(now) {
  for (const [sign, s] of sessions) if (now - s.at > TTL_MS) sessions.delete(sign);
}

function issue(kind, data) {
  const now = Date.now();
  gc(now);
  // A new fight of the same kind replaces the abandoned one: the player restarted the stage or
  // quit the battle scene, so the old sign can never be settled any more.
  for (const [sign, s] of sessions) if (s.kind === kind) sessions.delete(sign);
  const sign = kind + "-" + now + "-" + (++seq);
  sessions.set(sign, { kind, data: data || {}, at: now });
  return sign;
}

// Consume the session opened for `sign`. Returns null when the sign is unknown, expired, or was
// issued for another kind of fight (replaying an old sign, or a command the client never opened).
function take(sign, kind) {
  gc(Date.now());
  const s = sessions.get(String(sign));
  if (!s) return null;
  const accept = FAMILY[kind] || [kind];
  if (accept.indexOf(s.kind) < 0) return null;
  sessions.delete(String(sign));
  return s.data;
}

// A dropped connection means the battle scene is gone with the client, so its session is dead.
function clear() {
  sessions.clear();
}

function count() {
  gc(Date.now());
  return sessions.size;
}

module.exports = { issue, take, clear, count };
