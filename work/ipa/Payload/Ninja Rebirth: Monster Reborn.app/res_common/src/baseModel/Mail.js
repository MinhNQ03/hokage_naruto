/**
 * Created by Administrator on 2014/7/28.
 */

var Mail = cc.Class.extend({
    id:0,
    box_id:0,
    has_read:0,         // 是否已读
    message_type:0,     // 类型 (见下)
    params:"",          // 详细
    send_name:"",       // 发件人 -1 为系统
    create_time:0,

    ctor:function(data) {
        this.id = data.id;
        this.box_id = data.box_id;
        this.has_read = data.has_read;
        this.message_type = data.message_type;
        if(data.params.length > 0)
            this.params = JSON.parse(data.params);
        this.send_name = data.send_name;
        this.create_time = data.create_time;
    }
});

// 邮件类型
Mail.TYPE_SP = 1;           // 好友送体力
Mail.TYPE_PK = 2;           // 竞技场发放奖励
Mail.TYPE_SYS = 3;          // 系统发放
Mail.TYPE_EXIT_GROUP = 4;                   // 会长解散工会
Mail.TYPE_EXIT_GROUP_BY = 5;                // 被踢出工会
Mail.TYPE_ARENA_FIRST_IN_2K = 6;            // 竞技场第一次进入两千名
Mail.TYPE_ARENA_BEST_RANK_CHANGE = 7;       // 竞技场最高排名发生变化
Mail.TYPE_GROUP_LEAVE_GOODS = 8;            // 公会遗留物资
Mail.TYPE_GROUP_FIGHT = 9;                  // 公会战奖励邮件
Mail.TYPE_ACTIVITY = 10;                    // 活动邮件
Mail.TYPE_GOODS_3001 = 11;                  // 3001物品
Mail.TYPE_GROUP_MATCH = 12;                 // 公会战没匹配到对手
Mail.TYPE_CS_SHADOW_BATTLE = 14;            // 跨服决斗场 第一名奖励
Mail.TYPE_SHADOW = 15;                      // 影子竞技场奖励
Mail.TYPE_CS_SHADOW = 16;                   // 跨服决斗场 结算奖励
Mail.TYPE_NOEND_TOWER = 17;                 // 无尽塔奖励
Mail.TYPE_CS_ARENA = 18;                    // 跨服1v1竞技场
Mail.TYPE_CS_BOSS = 19;                     // 跨服boss竞技场
Mail.TYPE_CS_GROUP_FIGHT = 20               //跨服工会战发放奖励
Mail.TYPE_CS_GROUP_NOT_MATCH = 21           //公会战没有匹配到对手
Mail.TYPE_CS_GROUP_FIGHT_Season = 22        //跨服工会赛季发放奖励

Mail.READ_NONE = 0;     // 未读
Mail.READ_HAS = 1;      // 已读
