/**
 * Created by chen36 on 2015/4/2.
 */
var SchoolConst = {

    SCHOOL_TAB_NUM : 3,         // 主界面页签总数

    // 页签
    TAB_TRAIN : 0,              // 忍术训练
    TAB_INLAY : 1,              // 秘籍镶嵌
    TAB_COMPOUND : 2,           // 秘籍合成

    // 秘籍可升级到最大等级
    MAX_LEVEL : 20,

    getTacticMaxLevel: function(quality) {
        return quality === 6 ? 20 : 15;
    },

    // 秘籍是否已装备 0为未装备 1为已装备
    TACTIC_DISCHARGE : 0,
    TACTIC_PUTON : 1
};
