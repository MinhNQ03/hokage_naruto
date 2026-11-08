/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-23
 * Time: 下午1:32
 */

var ConfigEquip = cc.Class.extend({
    id: 0,  // 忍术等级
    name: "",  // 忍术名称
    img_id: "",  // 图表id
    intro: "",   // 介绍
    intro2: "",
    type: 0,  // 1忍术2秘籍
    level: 0,  // 需求的伙伴等级
    quality: 0,  // 需求的伙伴品质
    sell_price: 0,  // 卖出的价格
    hp: 0,  //
    atk: 0,  //
    def: 0,  //
    mp: 0,  //
    mp_def: 0,  //
    forge_id: 0,        // 合成所需碎片id
    forge_amount: 0,    // 合成所需碎片数量
    forge_coin: 0,      // 喂给尾兽吃后，尾兽获得的经验值
    cri: 0,             // 暴击
    mp_cri: 0,          // 法术暴击
    drop_chapters:"",   // 掉落关卡
    skill : 0,
    skill_pos : "",

    nullValue:null
});

/**
 * 装备类型
 * @type {number}
 */
ConfigEquip.TYPE_NINJUTSU = 1; //忍术类型
ConfigEquip.TYPE_TACTIC = 2; //秘籍类型