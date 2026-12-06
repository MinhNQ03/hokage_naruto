"use strict";
// J490 — ẢNH ĐỘI LÚC ĐÁNH cho log trận boss ([gboss] / [csboss] / [coboss-fight]).
// Vì sao: 06/12 id38 Boss Guild 1 trận 851 triệu; log J476 chỉ có seed + id ninja, mà người chơi đổi bí kíp (SwapSecrets)
// ngay trước trận ⇒ đội trong DB lúc tra ≠ đội lúc đánh ⇒ không tái hiện được, phải dò hàng trăm cách xếp mà vẫn hụt 30%.
// Nay mỗi dòng log mang:
//   snap = base64(deflateRaw(JSON {v, a: bản ghi đội công ĐÚNG như đưa vào engine, d: đội thủ/boss})) ~1–2 KB
//          ⇒ `node work/tools/sim/boss_replay.js` chạy lại ĐÚNG trận (cùng seed) và so defLost từng đồng.
//   hd   = [[hero_id, sát thương trên màn], …] theo ô đội công (rec.d) — xem ngay ai gánh, không cần giải nén.
// CHỈ GHI LOG: không đổi đội, không đổi engine, không đổi cách tính sát thương. Lỗi ở đây không được làm hỏng trận.
const zlib = require("zlib");

const SNAP_VER = 1;
const SNAP_MAX = 30000;   // journald LineMax mặc định 48K: ảnh quá cỡ thì bỏ (ghi snapErr) chứ không cắt dòng log

function pack(atk, def) {
  try {
    const s = zlib.deflateRawSync(Buffer.from(JSON.stringify({ v: SNAP_VER, a: atk || [], d: def || [] })), { level: 9 }).toString("base64");
    return s.length <= SNAP_MAX ? { snap: s } : { snapErr: "big:" + s.length };
  } catch (e) { return { snapErr: String((e && e.message) || e).slice(0, 80) }; }
}

function unpack(s) {
  return JSON.parse(zlib.inflateRawSync(Buffer.from(String(s), "base64")).toString("utf8"));
}

// rec.d của biên bản: { "1": dmg ô 1, …, "n": dmg ô n (đội công), "n+1"…: đội thủ }. fightData cỡ MB ⇒ nhớ lần parse cuối
// (cùng chuỗi được damageOf và log dùng liền nhau) để không parse 2 lần trên luồng chính.
let lastFd = null, lastD = null;
function dOf(fightData) {
  if (typeof fightData !== "string" || !fightData) return null;
  if (fightData === lastFd) return lastD;
  let d = null;
  try { const rec = JSON.parse(fightData); d = rec && rec.d && typeof rec.d === "object" ? rec.d : null; } catch (e) { d = null; }
  lastFd = fightData; lastD = d;
  return d;
}

function heroDamage(fightData, atk) {
  const d = dOf(fightData);
  if (!d || !Array.isArray(atk)) return undefined;
  return atk.map((a, i) => [Number(a && (a.hero_id || a.id)) || 0, Math.floor(Number(d[String(i + 1)]) || 0)]);
}

module.exports = { pack, unpack, dOf, heroDamage, SNAP_VER, SNAP_MAX };
