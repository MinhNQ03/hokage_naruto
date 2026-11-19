/**
 * Created by Administrator on 2014/6/13.
 */

var Mission = cc.Class.extend({

    id:0,
    config:null,        // 任务配置信息
    reach:0,            // 任务达成 1 || 任务不显示 -1 || 任务未达成 0
    amount:0,           // 当前达成目标数量
    rewards:[],         // 奖励

    ctor:function(config){
        this.config = config;
        this.id = config.task_type;

        this.rewards = [];
        if(config.award_type_1 > 0) {
            var reward = new MissionReward();
            reward.item_id = config.award_id_1;
            reward.amount = config.award_amount_1;
            reward.item_type = config.award_type_1;
            this.rewards.push(reward);
        }
        if(config.award_type_2 > 0) {
            var reward = new MissionReward();
            reward.item_id = config.award_id_2;
            reward.amount = config.award_amount_2;
            reward.item_type = config.award_type_2;
            this.rewards.push(reward);
        }
        if(config.award_type_3 > 0) {
            var reward = new MissionReward();
            reward.item_id = config.award_id_3;
            reward.amount = config.award_amount_3;
            reward.item_type = config.award_type_3;
            this.rewards.push(reward);
        }
        if(config.award_type_4 > 0) { // J334: thẻ Chìa có 4 dòng quà ngày
            var reward = new MissionReward();
            reward.item_id = config.award_id_4;
            reward.amount = config.award_amount_4;
            reward.item_type = config.award_type_4;
            this.rewards.push(reward);
        }
    }
});

Mission.getReach = function(type) {
    var reach = 0;
    switch (type)
    {
        case 4:     // 精英副本
            if(gamePlayer.team_lv < ConfigGlobalVar.DIFF_2_OPEN_LV) {
                reach = -1; // Honor.NOT_SEEN
            }
            break ;
        case 5:     // 英雄副本
            if(gamePlayer.team_lv < ConfigGlobalVar.DIFF_3_OPEN_LV) {
                reach = -1;
            }
            break ;
        case 6:     // 忍者试炼
            if(gamePlayer.team_lv < ConfigGlobalVar.RENZHE_SHILIAN_OPEN_LV) {
                reach = -1;
            }
            break ;
        case 8:     // 竞技场
            if(gamePlayer.team_lv < ConfigGlobalVar.ARENA_OPEN_LV) {
                reach = -1;
            }
            break ;
        case 9:     // 狩猎森林
            if(gamePlayer.team_lv < ConfigGlobalVar.SHOULIE_OPEN_LV) {
                reach = -1;
            }
            break ;
        case 10:    // 尾兽
            if(gamePlayer.team_lv < ConfigGlobalVar.BEAST_OPEN_LV) {
                reach = -1;
            }
            break ;
        case 11:     // 忍界争霸
            if(gamePlayer.team_lv < ConfigGlobalVar.NINJA_FIGHT_OPEN_LV) {
                reach = -1;
            }
            break ;
        case 13:     // 扫荡券领取
            if(gamePlayer.vip_lv < 1) {
                reach = -1;
            }
            break ;
        case 15:     // 派遣佣兵
            if(gamePlayer.team_lv < ConfigGlobalVar.GROUP_OPEN_LV) {
                reach = -1;
            }
            break ;
        case 16:     // 占领据点
            if(gamePlayer.team_lv < ConfigGlobalVar.TREASURE_OPEN_LV) {
                reach = -1;
            }
            break ;
    }

    return reach;
};

var MissionReward = cc.Class.extend({

    item_id:0,
    amount:0,
    item_type:0,

    ctor:function() {

    }
});

// 任务类型 Config.daily_task
// 0:月卡 1:黄金月卡 2:宝箱 3:普通副本 4:精英副本 5:英雄副本 6:忍者试炼 7:技能升级 8:竞技场 9:狩猎森林 10:尾兽 11:忍界争霸 12:领体力 13:扫荡卷领取 14:买金币 15:派遣佣兵 16:占领据点 17:白金月卡
Mission.TYPE_CARD = 0;      // 月卡
Mission.TYPE_GOLD = 1;      // 黄金月卡
Mission.TYPE_PLATINA = 17;  // 白金月卡
Mission.TYPE_SP = 12;       // 领体力的type
Mission.TYPE_VIP = 13;      // VIP领扫荡卷
Mission.TYPE_CARD_FOREVER = 19; // 永久月卡
Mission.TYPE_WEEK_CARD = 21; // 白金周卡
Mission.TYPE_KEY_CARD = 24; // J334 Thẻ Tháng Bạch Kim
Mission.TYPE_WEEK_CARD_BO = 23; // 铂金周卡
