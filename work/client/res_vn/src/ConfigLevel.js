/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-22
 * Time: 下午6:01
 */
var ConfigLevel = cc.Class.extend({
    level: 0,  // 等级
    upg_exp: 0,  // 等级所需经验
    init_sp: 0,  // 当前等级最大体力
    nullValue:null
});


// VIP等级
var ConfigVipLevel = cc.Class.extend({
    vip: 0,          // vip等级
    upg_vip_exp: 0,  // vip等级所需经验
    nullValue:null
});


// 等级礼包
var ConfigLvReward = cc.Class.extend({
    id: 0,
    lv: 0,
    sp: 0,
    exp: 0,
    item_id_1: 0,
    item_amount_1: 0,
    item_id_2: 0,
    item_amount_2: 0
});