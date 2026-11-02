// Giới hạn cấp của KỸ NĂNG THƯỜNG (SkillItem / lệnh UpgradeSkill) — MỘT chỗ cho mọi đường nâng cấp.
//
// Nguồn luật (không tự chế): cột `max_level` của bảng `skill` trong ConfigData — chính là cột client
// đọc ở SkillItem.js (`self._skill.config.max_level`). Đa số ninja: 80/80/60/40/40 (slot 1..5), có
// ngoại lệ THẬT trong config, ví dụ Sage Jiraiya 10740 = 80/80/60/60/40. Trước đây server chỉ chặn
// theo cấp ninja (h.lv - 20/40 theo quality) nên ninja cấp cao vẫn nâng kỹ năng vượt 80 (bug #148).
//
// Quy ước: max_level = 0 hoặc thiếu ⇒ giữ nguyên trần cũ (theo cấp ninja). Kỹ năng của tài khoản cũ
// đã vượt trần thì GIỮ NGUYÊN (không hạ cấp), chỉ không nâng thêm được nữa.
//
// KHÔNG áp cho kỹ năng thức tỉnh TF (UpgradeTfSkill có luật riêng: TF_GOLD/TF_NEED).
const cfgMax = (sk) => {
  const m = sk ? Number(sk.max_level) || 0 : 0;
  return m > 0 ? m : 0;
};

// Trần cấp hiện tại của một ô kỹ năng: min(trần theo cấp ninja, max_level của config).
function cap(h, sk) {
  const byLevel = h.lv - (sk && sk.quality === 3 ? 20 : sk && sk.quality === 4 ? 40 : 0);
  const byCfg = cfgMax(sk);
  return byCfg > 0 ? Math.min(byLevel, byCfg) : byLevel;
}

// Đã đạt trần chưa (lv là cấp hiện tại của ô kỹ năng).
function atMax(h, sk, lv) {
  return Number(lv) >= cap(h, sk);
}

module.exports = { cfgMax, cap, atMax };
