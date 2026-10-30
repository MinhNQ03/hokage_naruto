/**
 * Created by Administrator on 2014/9/16.
 */
var UnionConst = {

    TAB_NUM : 3,               // 页签总个数

    // 公会页签
    TAB_JOIN : 0,              // 加入公会
    TAB_CREATE : 1,            // 创建公会
    TAB_FIND : 2,              // 查找公会

    // 聊天窗口类型
    TYPE_JOIN : 0,             // 世界聊天
    TYPE_CREATE : -1,          // 公会聊天
    TYPE_FIND : -2,            // 私聊

    // 公会角色
    GROUP_ROLE_BOSS : 1,       // 会长
    GROUP_ROLE_ELDERS : 2,     // 长老
    GROUP_ROLE_DARK : 3,       // 暗部
    GROUP_ROLE_NORMAL : 4,     // 普通会员


    // 公会加入类型
    JOIN_GROUP_NEED_COMFIRM : 1,        // 需要验证
    JOIN_GROUP_FREE : 2,                // 随意加
    JOIN_GROUP_NOT : 3,                 // 不允许加入

    // 成员管理页签
    MANAGE_ONLINETIME : 0,      // 最后上线时间
    MANAGE_LIVELY : 1,          // 七日贡献活跃
    MANAGE_CHALLENGE : 2,       // 团本挑战次数

    // 公会日志类型
    GROUP_MSG_TYPE_JOIN_GROUP : 1,               //xx批准了xx加入公会
    GROUP_MSG_TYPE_APPLY : 2,                    //xx申请加入公会
    GROUP_MSG_TYPE_APPLY_SUCCESS : 3,            //xx加入了公会
    GROUP_MSG_TYPE_ROLE_CHANGE : 4,              //xx xx将xx更改为为xx
    GROUP_MSG_TYPE_EXIT_BY_SELF : 5,             //xx退出了公会
    GROUP_MSG_TYPE_EXIT_BY_OTHER : 6,            //xx将xx踢出公会
    GROUP_MSG_TYPE_CHANGE_NOTICE : 7,            //xx xx 修改了公告
    GROUP_MSG_TYPE_CHANGE_MIN_LV : 8,            //xx 修改了加入公会最小战队等级为 xx
    GROUP_MSG_TYPE_CHANGE_JOIN_TYPE : 9,         //xx 修改了加入公会的类型为xx
    GROUP_MSG_TYPE_TRANSFER : 10,                // xx将会长转让给xx

    // 佣兵页签
    MERCENARY_MY : 0,           // 我的佣兵
    MERCENARY_ALL : 1           // 所有佣兵

};