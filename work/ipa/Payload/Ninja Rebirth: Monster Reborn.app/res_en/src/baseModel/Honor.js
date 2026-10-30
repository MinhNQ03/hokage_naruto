/**
 * Created by Administrator on 2014/6/12.
 */

var Honor = cc.Class.extend({

    id:0,
    config:null,        // 成就配置信息
    reach:0,            // 成就达成 1
    amount:0,           // 当前达成目标数量
    type:0,             // 类型
    rewards:[],         // 奖励

    ctor:function(config){
        this.config = config;
        this.id = config.id;
        this.type = this.getType();

        this.rewards = [];
        if(config.item1_type > 0) {
            var reward = new HonorReward();
            reward.item_id = config.item1_id;
            reward.amount = config.item1_count;
            reward.item_type = config.item1_type;
            this.rewards.push(reward);
        }
        if(config.item2_type > 0) {
            var reward = new HonorReward();
            reward.item_id = config.item2_id;
            reward.amount = config.item2_count;
            reward.item_type = config.item2_type;
            this.rewards.push(reward);
        }
        if(config.item3_type > 0) {
            var reward = new HonorReward();
            reward.item_id = config.item3_id;
            reward.amount = config.item_3_count;
            reward.item_type = config.item3_type;
            this.rewards.push(reward);
        }
    },

    getType:function() {
        var target_type = this.config.target_type;
        if(target_type == Honor.FIGHT_FIRST || target_type == Honor.FIGHT_SECOND)
            return Honor.TYPE_RISK;
        else if(target_type == Honor.GET_HERO_NUM || target_type == Honor.Get_HERO || target_type == Honor.UPGRADE_HERO)
            return Honor.TYPE_FRIEND;
        else if(target_type == Honor.TEAM_LEVEL || target_type == Honor.PK_RANK)
            return Honor.TYPE_TEAM;
    }
});

var HonorReward = cc.Class.extend({

    item_id:0,
    amount:0,
    item_type:0,

    ctor:function() {

    }
});

Honor.TYPE_ALL = 0;     // 所有分类
Honor.TYPE_RISK = 1;    // 冒险
Honor.TYPE_FRIEND = 2;  // 伙伴
Honor.TYPE_TEAM = 3;    // 小队

Honor.FIGHT_FIRST = 1;  // 成就类型
Honor.FIGHT_SECOND = 2;
Honor.TEAM_LEVEL = 3;
Honor.GET_HERO_NUM = 4;
Honor.Get_HERO = 5;
Honor.UPGRADE_HERO = 6;
Honor.PK_RANK = 7;

Honor.NOT_SEEN = -1;    // 任务不显示
Honor.REACH_NONE = 0;   // 成就未达成
Honor.REACH = 1;        // 成就达成（未领奖励）
Honor.COMPLETE = 2;     // 成就完成（已领奖励）