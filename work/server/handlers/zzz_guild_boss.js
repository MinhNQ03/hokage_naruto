// T183a — Boss Guild: 5 lệnh (server/guild_boss.js, luật work/docs/game_spec/boss_guild.md mục 5).
//  · GuildBossInfo   []                    → {tier, name, hero_id, beast_id, hp, hp_max, killer, killer_tier, fights_left,
//                                             join_hero_ids, used_hires, armor, distinct_today, mul, rally_until, can_rally,
//                                             my_damage_day, my_damage_week, week_best_tier, week_damage, guild_level, rules}
//  · GuildBossFight  [heroIds, hireKey?]   → {useZip:0, fightData, damage, raw_damage, mul, hp, hp_max, killed, killer, tier,
//                                             next_tier, reward:{group_point, gold, kill?}}
//  · GuildBossRally  []                    → {rally_until, mul, chat}
//  · GuildBossRank   [scope]               → scope 0: {ranks:[{rank, player_id, player_name, damage_week…}], my_rank};
//                                             scope 1: {ranks:[{rank, group_id, group_name, tier, damage…}], my_rank, my_tier}
//  · GuildBossRewards []                   → {tiers:[…quà từng bậc…], weekly:[…], per_fight, rules}
"use strict";
const GB = require("../guild_boss");

module.exports = {
  GuildBossInfo: () => GB.info(),
  GuildBossRally: () => GB.rally(),
  GuildBossRank: (params = []) => GB.rank(params),
  GuildBossRewards: () => GB.rewardsView(),
  GuildBossFight: (params = []) => {
    const job = GB.startFight(params);
    if (job.fail) return job.fail;
    return { __async: job.sim, done: (res, err) => GB.applyFight(job, res, err) };
  },
};
