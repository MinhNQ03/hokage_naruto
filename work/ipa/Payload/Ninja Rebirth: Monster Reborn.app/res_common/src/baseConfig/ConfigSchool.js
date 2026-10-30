/**
 * Created by chen36 on 2015/4/7.
 */
var ConfigSchool = cc.Class.extend({
    id : 0,     // 课程编号
    name : "",      // 课程名
    icon : 0,       // 头像编号
    training_cost : 0,      // 训练费用
    cost_type : 0,      // 费用类型 1=金币 2=钻石
    chapter_id : 0,     // 对应关卡
    quick_complete_stone : 0,       // 快速完成消耗钻石
    adv_id : "",        // 进阶课程
    adv_weight : "",        // 进阶课程几率
    need_fight : 0,     // 是否需要战斗 0不需要 1需要
    disappear_time : 0      // 任务消失时间单位秒 0表示不消失
});