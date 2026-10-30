/**
 * Created by Administrator on 2014/6/10.
 */

/**
 *  item类型
 */
var ITEMTYPE_EXP = 1;         // 加伙伴经验道具
var ITEMTYPE_SOUL = 2;        // 伙伴魂魄
var ITEMTYPE_CHIP = 3;        // 忍术碎片
var ITEMTYPE_MOPUP = 4;       // 扫荡卷
var ITEMTYPE_SELLMONEY = 5;   // 卖钱道具
var ITEMTYPE_ANIMAL = 6;      // 尾兽
var ITEMTYPE_EQUIP = 7;       // 装备
var ITEMTYPE_BOX_ALl = 8;         // 宝箱开出所有
var ITEMTYPE_TREASURE = 9;   // 使用获得物品
var ITEMTYPE_HEADFRAME = 10; // 头像框
var ITEMTYPE_HEROHEAD = 11; // 头像
var ITEMTYPE_BOX_SINGLE = 12;   // 宝箱开出其中一个


var ConfigItem = cc.Class.extend({
    id: 0,  //
    icon_id: "",  // 物品图片id
    name: "",  // 名称
    func: "",  // 功能描述
    intro: "",     // 简介
    intro2: "",
    item_type: 0,  // 1.加伙伴经验道具2.伙伴魂魄3.忍术碎片4.扫荡卷5.卖钱道具6尾兽
    sell_price: 0,  // 出售单价
    merge_id: 0,  // 若为忍术碎片，完整忍术的ID,若是伙伴魂魄，其对应的伙伴的ID
    add_exp: 0,  // 若为增加伙伴经验的道具，其增加的伙伴经验值数目
    item_com_coin: 0,  // 合成价格
    quality: 0,        // 品质
    add_weishou_exp:0, //
    drop_chapters: "", // 掉落关卡

    nullValue:null
});