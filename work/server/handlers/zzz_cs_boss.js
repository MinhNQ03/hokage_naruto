// J138 — Boss Liên server: 3 lệnh của `modules/crossBoss/*`. Nằm trong `zzz_*` để nạp SAU
// `handlers/g1.js` và ghi đè 3 stub giả ở đó (`CrossBossFight: unsupported`, `CrossBossInfo: ok()`,
// `CrossBossRank: {ranks:[]}`). Hình dạng phản hồi lấy từ đúng chỗ client đọc:
//  · Info  → { all_ranks (top 1 từng dải cấp), rank, total_damage, fightCount, boss_lv, join_hero_ids }
//            (`CrossBossMainView.js:94-150`, `CrossBossMainViewItem.js`);
//  · Rank  → { ranks: [{player_name, server_id, icon, player_lv, total_damage}] } đã giảm dần theo
//            tổng sát thương trong ngày (`CrossBossRankView.js:22/209`, `CrossBossRankItemRender.js`);
//  · Fight → { useZip, fightData } — biên bản engine thật để client replay (`CrossBossEmbattleView.js:270-300`).
"use strict";
const BOSS = require("../cs_boss");

module.exports = {
  CrossBossInfo: () => BOSS.info(),

  // [ level ] — client gửi dải cấp đang chọn (mặc định = boss_lv của mình).
  CrossBossRank: (params = []) => BOSS.rank((params || [])[0]),

  // [ "id,id,…", type ] — phần đồng bộ (kiểm/trừ lượt, ghi ninja đã dùng) đã ghi trước khi chờ engine;
  // sát thương + hạng chốt trong `done`.
  CrossBossFight: (params = []) => {
    const job = BOSS.startFight(params);
    if (job.fail) return job.fail;
    return { __async: job.sim, done: (res, err) => BOSS.applyFight(job, res, err) };
  },
};
