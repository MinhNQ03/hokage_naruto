/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-23
 * Time: 下午1:26
 */

var ConfigChapter = cc.Class.extend({
    id: 0,  //
    name: "",  // 关卡名称
    intro: "",  // 关卡描述
    difficult: 0,  // 难度(B,A,S)
    cost_sp: 0,  // 消耗体力
    team_exp: 0,  // 小队经验
    hero_exp: 0,  // 伙伴经验
    coin: 0,  // 掉落金钱
    per_day_count: 0,  // 每日完成次数
    lv_limit: 0,  // 开启等级限制
    scene_id: "",  // 场景编号
    icon_id: 0,  // 图标编号
    min_box_drop: 0,  // 最少宝箱掉落数量
    max_box_drop: 0,  // 最大宝箱掉落数量
    cd_time: 0,  //
    open_weekday: "",  //

    nullValue:null
});
