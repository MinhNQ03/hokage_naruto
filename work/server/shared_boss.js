// T183a — BOSS CHUNG MÁU THEO NHÓM (phần THUẦN, không biết guild/DB/ConfigData): một nhóm người cùng trừ vào
// MỘT thanh máu, qua nhiều "bậc"; hạ bậc nào thì bậc kế xuất hiện ngay. Dùng lại cho mọi boss nhóm khác
// (bang hội, liên server…) — chỉ cần một object `boss` thuần JSON (lưu cùng nhóm).
//
// Luật (work/docs/game_spec/boss_guild.md mục 1-3):
//  · Máu bậc k: base × mul^(k-1) tới bậc `capTier` (9), từ đó mỗi bậc ×mulAfter (1.5) — không trần bậc.
//  · J306: dư của đòn kết liễu TRÀN sang bậc mới (tối đa còn ≥ 1 máu). Cũ: KẾT LIỄU không tràn: một đòn vượt máu còn lại chỉ tính phần còn lại; bậc kế bắt đầu đầy máu.
//  · Trừ máu TUẦN TỰ: mọi hàm ở đây đồng bộ (JS một luồng) ⇒ hai trận cùng xong một lúc được xử lý lần lượt,
//    đòn sau thấy máu đã bị đòn trước trừ — không mất máu, không trừ đôi.
"use strict";

const finite = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);

// p = { base, mul, mulAfter, capTier, adj? }  — adj (tuỳ chọn): hệ số máu riêng từng bậc [bậc 1..n], bậc > n dùng hệ số cuối
// (J202b). Boss không truyền adj ⇒ công thức cũ, không đổi.
function hpMaxOf(tier, p) {
  const k = Math.max(1, Math.floor(finite(tier, 1)));
  const cap = Math.max(1, Math.floor(finite(p.capTier, 9)));
  const upTo = Math.min(k, cap);
  let hp = finite(p.base, 1) * Math.pow(finite(p.mul, 1), upTo - 1);
  if (k > cap) hp *= Math.pow(finite(p.mulAfter, 1), k - cap);
  if (Array.isArray(p.adj) && p.adj.length) hp *= finite(p.adj[Math.min(k, p.adj.length) - 1], 1);
  return Math.max(1, Math.floor(hp));
}

// Boss mới ở bậc `tier`: máu đầy, bảng sát thương của bậc rỗng.
function startTier(boss, tier, p) {
  boss.tier = Math.max(1, Math.floor(tier));
  boss.hpMax = hpMaxOf(boss.tier, p);
  boss.hp = boss.hpMax;
  boss.tierDmg = {};    // pid → { name, dmg } chỉ cho bậc này (top 3 + người đủ điều kiện nhận quà hạ boss)
  return boss;
}

// Hệ số phá giáp: mỗi người KHÁC NHAU đã đánh trong ngày +step, trần cap.
const armorOf = (distinct, step, cap) => Math.min(finite(cap, 0), Math.max(0, finite(distinct, 0)) * finite(step, 0));

// Trừ một đòn: raw = sát thương thô, mul = hệ số trận. Trả { dealt, killed, tier } (tier = bậc vừa đánh).
// Khi hạ bậc: boss.tier tăng NGAY (máu đầy), `kill` = { tier, killer:{pid,name}, tierDmg } của bậc vừa hạ.
function hit(boss, who, raw, mul, p) {
  const want = Math.max(0, Math.floor(finite(raw, 0) * finite(mul, 1)));
  const tier = boss.tier;
  const dealt = Math.min(want, Math.max(0, Math.floor(finite(boss.hp, 0))));
  const out = { dealt, want, killed: false, tier, kill: null };
  if (!(dealt > 0)) return out;
  boss.hp -= dealt;
  const row = boss.tierDmg[who.pid] || (boss.tierDmg[who.pid] = { name: String(who.name || ""), dmg: 0 });
  row.name = String(who.name || row.name || "");
  row.dmg += dealt;
  if (boss.hp <= 0) {
    boss.hp = 0;
    out.killed = true;
    out.kill = { tier, killer: { pid: who.pid, name: String(who.name || "") }, tierDmg: boss.tierDmg, hpMax: boss.hpMax };
    startTier(boss, tier + 1, p);
    // J306 — SÁT THƯƠNG TRÀN: phần dư của đòn kết liễu trừ tiếp vào bậc mới (ghi tierDmg bậc mới cho người đó),
    // nhưng bậc mới luôn còn ≥ 1 máu ⇒ một trận không hạ 2 bậc. p.spill = false ⇒ tắt (luật cũ: dư bị bỏ).
    const left = want - dealt;
    if (p.spill !== false && left > 0) {
      const sp = Math.min(left, Math.max(0, boss.hpMax - 1));
      if (sp > 0) {
        boss.hp -= sp;
        boss.tierDmg[who.pid] = { name: String(who.name || ""), dmg: sp };
        out.spill = { tier: boss.tier, dmg: sp };
      }
    }
  }
  return out;
}

// Top n người gây sát thương của một bảng tierDmg: [{pid, name, dmg}] giảm dần (hoà ⇒ pid nhỏ trước).
function top(tierDmg, n) {
  return Object.keys(tierDmg || {}).map((k) => ({ pid: Number(k), name: tierDmg[k].name, dmg: tierDmg[k].dmg }))
    .sort((a, b) => b.dmg - a.dmg || a.pid - b.pid).slice(0, n);
}

module.exports = { hpMaxOf, startTier, armorOf, hit, top };
