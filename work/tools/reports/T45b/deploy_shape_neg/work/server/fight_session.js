// One authoritative fight session. Every Before*Fight issues a sign here and exactly one
// After*Fight consumes it, so a battle can settle once and only once.
// Why it is central: the client can leave a battle scene without sending its After*Fight (quit,
// reload, dropped socket) and it can retry an After*Fight after a timeout. If a stale session
// survived, the next After* would either fail ("Phiên chiến đấu không hợp lệ") or pay out twice —
// both look like the battle "ended but nothing happened".
// Sessions are keyed by the player they belong to (state.currentPlayerId): with several players on
// one mock process, one player opening a fight must never drop or settle another player's session.
const TTL_MS = 30 * 60 * 1000;
const sessions = new Map(); // sign -> { playerId, kind, data, at }
let seq = 0;

// Chapter fights are opened with BeforeFight (normal/elite/hero/nightmare) or with
// BeforeSpecialFight (trial 55001, beast 55051 — difficult 4..16). The client chooses the After*
// command by the view it came from, not by the chapter difficulty, so a chapter session must
// settle through either command, otherwise the result is rejected and the fight pays nothing.
const FAMILY = { chapter: ["chapter", "special"], special: ["chapter", "special"] };

function gc(now) {
  for (const [sign, s] of sessions) if (now - s.at > TTL_MS) sessions.delete(sign);
}

function issue(playerId, kind, data) {
  const now = Date.now();
  gc(now);
  const owner = Number(playerId) || 0;
  // A player has at most ONE pending battle: opening a new fight means they left the previous battle
  // scene (win, loss, stage restart, or they walked out of it), so every old sign of this player can
  // never be settled any more. Dropping only the same kind left stale signs of the other modes behind
  // and the client could still try to settle one (T3q3). Other players' sessions are untouched.
  for (const [sign, s] of sessions) if (s.playerId === owner) sessions.delete(sign);
  const sign = kind + "-" + now + "-" + (++seq);
  sessions.set(sign, { playerId: owner, kind, data: data || {}, at: now });
  return sign;
}

// Consume the session opened for `sign` by `playerId`. Returns null when the sign is unknown,
// expired, was issued for another kind of fight, or belongs to another player.
function take(playerId, sign, kind) {
  gc(Date.now());
  const s = sessions.get(String(sign));
  if (!s || s.playerId !== (Number(playerId) || 0)) return null;
  const accept = FAMILY[kind] || [kind];
  if (accept.indexOf(s.kind) < 0) return null;
  sessions.delete(String(sign));
  return s.data;
}

// A dropped connection means that player's battle scene is gone with the client, so its sessions
// are dead. Without a player id every session is dropped (tests, local single-player shutdown).
function clearFor(playerId) {
  const owner = Number(playerId);
  if (!Number.isFinite(owner)) return clear();
  for (const [sign, s] of sessions) if (s.playerId === owner) sessions.delete(sign);
}

// Drop this player's expired sessions; returns how many went away. live_state.sweep() calls it, so the
// TTL is enforced even for a player who never starts another fight.
function expire(playerId, nowMs) {
  const now = nowMs === undefined ? Date.now() : Number(nowMs);
  const owner = Number(playerId) || 0;
  let n = 0;
  for (const [sign, s] of sessions) {
    if (s.playerId === owner && now - s.at > TTL_MS) { sessions.delete(sign); n += 1; }
  }
  return n;
}

function clear() {
  sessions.clear();
}

function count() {
  gc(Date.now());
  return sessions.size;
}

// Phiên trận đang chờ của một người chơi (không tiêu phiên). After*Fight không gửi kèm ải, nên
// side_effects.js đọc độ khó/ải của phiên TRƯỚC khi handler tiêu nó (index.js chụp lại).
function peek(playerId, kinds) {
  gc(Date.now());
  const owner = Number(playerId) || 0;
  let best = null;
  for (const [, s] of sessions) {
    if (s.playerId !== owner) continue;
    if (kinds && kinds.indexOf(s.kind) < 0) continue;
    if (!best || s.at >= best.at) best = s;
  }
  return best ? { kind: best.kind, data: best.data } : null;
}

module.exports = { TTL_MS, issue, take, peek, clear, clearFor, expire, count };
