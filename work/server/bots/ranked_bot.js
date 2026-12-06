// J484 — bot S3 đánh Đấu Hạng (người dùng 06/12: "5 bot tham gia đấu rank nhiệt nhất, chiến thật nhất, phân tích chuẩn
// nhất, xếp đội công/thủ tính toán nhất để cố top 1–6").
//
// MỖI TRẬN (chỉ dùng thông tin người chơi thật cũng thấy — KHÔNG đọc lá Bí Thuật thủ đang ẩn):
//  1. Kho 7 của đối thủ: người thật = thẻ bảng (ranked_entries.def, như RankedPeek/Cấm–Chọn hiện); Ảnh Phân Thân = spec
//     trong túi bot (đội mẫu Đấu trường co giãn + lấp NPC, y hệt ranked.foePool).
//  2. LỌC số học: mọi cách cấm (2 trong 6 con mạnh nhất kho) × chọn 5 trong 8 con mạnh nhất còn được ra × 3 lá công;
//     điểm = log(lực công / lực thủ) SAU chiến thuật đúng như server (ranked.simPrep: Tâm Điểm, Ngũ Hành, cộng hưởng,
//     duyên, kình địch, Ngựa Ô, Bí Thuật), trung bình 3 lá thủ có thể (lá thủ ẩn).
//  3. MÔ PHỎNG engine top K ứng viên × 3 ván (lá thủ 1/2/3) — lực theo chỉ số không đoán được kết quả (J474: trội 1.65×
//     vẫn thua) ⇒ p thắng = (thắng + 0.5)/(ván + 1).
//  4. Chọn đối thủ/phục thù có kỳ vọng RP cao nhất: EV = p·RP thắng − (1−p)·RP thua. EV âm ⇒ đổi đối thủ (lượt miễn phí,
//     rồi KC) hoặc GIỮ lượt (kho tối đa 10, phiên sau ghép người khác). Hết lượt mà EV dương ⇒ mua lượt.
// ĐỘI THỦ: kho 7 tối đa hoá đội 5 YẾU NHẤT còn lại sau MỌI cách cấm 2 (bên công cấm gì cũng còn đội mạnh); Ấn Phong Thủ =
// nhân vật nguy hiểm nhất của đối thủ quanh RP mình mà họ VẪN ra trận được (con thứ 3+, vì 2 con mạnh nhất bị cấm tự động);
// lá thủ đổi theo ngày, nghiêng về lá hợp đội (không để bắt bài).
"use strict";
const R = require("../ranked");
const SNAP = require("../hero_snapshot");

const TEAM = 5;
const num = (v) => Number(v) || 0;
const pw = (recs) => (recs || []).reduce((s, h) => s + (SNAP.heroPower(h) || 0), 0);
function combos(arr, k) {
  const out = [], cur = [];
  (function rec(i) {
    if (cur.length === k) { out.push(cur.slice()); return; }
    for (let j = i; j <= arr.length - (k - cur.length); j++) { cur.push(arr[j]); rec(j + 1); cur.pop(); }
  })(0);
  return out;
}
const hash = (n) => { let x = (Number(n) * 2654435761) >>> 0; x ^= x >>> 13; x = Math.imul(x, 1274126177) >>> 0; x ^= x >>> 16; return x >>> 0; };

// ---------------------------------------------------------------- 2. lọc số học
// o = { mine: {id → rec}, avail: [id] (đã bỏ bị cấm/nghỉ), pool: [rec] kho đối thủ (thứ tự kho), nBan, lockFoe: [id],
//       ctx: {focus, dh}, dcs: [lá thủ có thể], maxPick, maxBan }
// ⇒ [{bans, picks, ac, h}] giảm dần theo h (mỗi cặp bans+picks giữ lá công tốt nhất).
function planFight(o) {
  const dcs = o.dcs && o.dcs.length ? o.dcs : [1, 2, 3];
  const avail = (o.avail || []).filter((id) => o.mine[id]).sort((a, b) => SNAP.heroPower(o.mine[b]) - SNAP.heroPower(o.mine[a]));
  const top = avail.slice(0, Math.max(TEAM, o.maxPick || 8));
  const pickSets = top.length <= TEAM ? [top] : combos(top, TEAM);
  const nBan = Math.max(0, Math.min(num(o.nBan), (o.pool || []).length - TEAM));
  const banPool = (o.pool || []).map((h) => num(h.hero_id)).filter(Boolean)
    .sort((a, b) => SNAP.heroPower(o.pool.find((h) => num(h.hero_id) === b)) - SNAP.heroPower(o.pool.find((h) => num(h.hero_id) === a)))
    .slice(0, Math.max(nBan, o.maxBan || 6));
  const banSets = nBan ? combos(banPool, nBan) : [[]];
  const out = [];
  for (const bans of banSets) {
    const def = R.foeTeam(o.pool, bans, o.lockFoe || []);
    if (!def.length) continue;
    for (const picks of pickSets) {
      const atk = picks.map((id) => o.mine[id]);
      let best = null;
      for (const ac of [1, 2, 3]) {
        let h = 0;
        for (const dc of dcs) { const t = R.simPrep(atk, def, ac, dc, o.ctx); h += Math.log(Math.max(1, pw(t.atk)) / Math.max(1, pw(t.def))); }
        h /= dcs.length;
        if (!best || h > best.h) best = { bans, picks, ac, h };
      }
      out.push(best);
    }
  }
  out.sort((a, b) => b.h - a.h);
  return out;
}

// ---------------------------------------------------------------- 3. mô phỏng engine
// sim(atkRecs, defRecs) → Promise<bool thắng>. team(ids) → rec đội công đúng như server snapTeam(ids).
// Lấy K ứng viên ĐA DẠNG (khác đội chọn) ⇒ mỗi ứng viên n ván, lá thủ xoay 1/2/3. Ứng viên thắng trọn ⇒ dừng sớm.
async function simVerify(cands, o, team, sim, K = 4, n = 3, deadline = Infinity) {
  const seen = new Set(), pickd = [];
  for (const c of cands) { const k = c.picks.slice().sort().join(","); if (seen.has(k)) continue; seen.add(k); pickd.push(c); if (pickd.length >= K) break; }
  // Lực theo chỉ số nghiêng máu/thủ ⇒ lọc số học gần như luôn chọn Thiết Bích: đội số 1 thử ĐỦ 3 lá công bằng engine.
  if (pickd.length) for (const ac of [1, 2, 3]) if (ac !== pickd[0].ac) pickd.splice(1, 0, Object.assign({}, pickd[0], { ac }));
  const res = [];
  for (const c of pickd) {
    if (Date.now() > deadline) break;
    const atk0 = team(c.picks), def0 = R.foeTeam(o.pool, c.bans, o.lockFoe || []);
    let win = 0, ran = 0;
    for (let i = 0; i < n; i++) {
      const dc = (o.dcs && o.dcs.length === 1) ? o.dcs[0] : [1, 2, 3][i % 3];
      const t = R.simPrep(atk0, def0, c.ac, dc, o.ctx);
      try { if (await sim(t.atk, t.def)) win++; ran++; } catch (_) { /* ván lỗi không tính */ }
    }
    if (!ran) continue;
    res.push(Object.assign({}, c, { win, ran, p: (win + 0.5) / (ran + 1) }));
    if (win === ran && ran >= n) break;
  }
  res.sort((a, b) => b.p - a.p || b.h - a.h);
  return res;
}
// Không mô phỏng được (lỗi/hết giờ) ⇒ p từ điểm số học (logistic thô, chỉ để quyết có đánh không).
const pFromH = (h) => 1 / (1 + Math.exp(-6 * h));

// ---------------------------------------------------------------- ĐỘI THỦ
// recs: {id → rec} toàn bộ ninja của bot. Kho 7 = tập tối đa hoá min(lực sau chiến thuật của 5 con còn lại) qua MỌI cách cấm 2.
function planDef(mine, ctx, poolN = 7, banN = 2, topN = 11) {
  const ids = Object.keys(mine).map(Number).sort((a, b) => SNAP.heroPower(mine[b]) - SNAP.heroPower(mine[a])).slice(0, topN);
  if (ids.length <= TEAM) return ids;
  const n = Math.min(poolN, ids.length), keep = n - Math.min(banN, Math.max(0, n - TEAM));
  const sc = new Map();
  const score5 = (s) => {
    const k = s.join(",");
    if (!sc.has(k)) { const t = R.simPrep(s.map((id) => mine[id]), [], 0, 0, ctx); sc.set(k, pw(t.atk)); }
    return sc.get(k);
  };
  let best = null;
  for (const set of combos(ids, n)) {
    let worst = Infinity;
    for (const sub of combos(set, keep)) { const v = score5(sub.slice(0, TEAM)); if (v < worst) worst = v; }
    if (!best || worst > best.v) best = { set, v: worst };
  }
  return best.set.sort((a, b) => SNAP.heroPower(mine[b]) - SNAP.heroPower(mine[a]));
}
// Ấn Phong Thủ: rivals = [{def:[rec]}] đối thủ quanh RP mình. J482: server cấm tự động 2 TRONG 4 con mạnh nhất (bốc theo
// trận) ⇒ mỗi con top 4 chỉ còn ½ khả năng chưa bị cấm sẵn (×0.5), con thứ 5+ không bao giờ bị cấm sẵn (×1)
// cộng trọng số lực/đội ⇒ nhân vật gốc nặng nhất (id < 15000 — server chỉ nhận ninja chơi được).
function pickSeal(rivals) {
  const w = {};
  for (const r of rivals || []) {
    const d = (r.def || []).filter((h) => num(h.hero_id)).slice().sort((a, b) => SNAP.heroPower(b) - SNAP.heroPower(a));
    const tot = pw(d) || 1;
    d.slice(0, 7).forEach((h, i) => { const b = Math.floor(num(h.hero_id) / 10) * 10; if (b && b < 15000) w[b] = (w[b] || 0) + (i < 4 ? 0.5 : 1) * SNAP.heroPower(h) / tot; });
  }
  let best = 0, bw = 0;
  for (const k of Object.keys(w)) if (w[k] > bw) { bw = w[k]; best = Number(k); }
  return best;
}
// Lá thủ: mỗi lá cộng bao nhiêu lực cho đội 5 mạnh nhất kho; ngày (hash bot+ngày) bốc theo trọng số ⇒ nghiêng lá hợp đội
// nhưng không cố định (người công không bắt bài được).
function pickDefCard(mine, def7, ctx, seed) {
  const team = def7.slice(0, TEAM).map((id) => mine[id]).filter(Boolean);
  if (!team.length) return 1;
  const base = pw(R.simPrep([], team, 0, 0, ctx).def) || 1;
  const g = [1, 2, 3].map((c) => Math.max(0.001, pw(R.simPrep([], team, 0, c, ctx).def) / base - 1));
  const tot = g.reduce((s, x) => s + x, 0), r = (hash(seed) % 10000) / 10000 * tot;
  let acc = 0;
  for (let i = 0; i < 3; i++) { acc += g[i]; if (r <= acc) return i + 1; }
  return 1;
}

module.exports = { planFight, simVerify, pFromH, planDef, pickSeal, pickDefCard, combos, pw, TEAM };
