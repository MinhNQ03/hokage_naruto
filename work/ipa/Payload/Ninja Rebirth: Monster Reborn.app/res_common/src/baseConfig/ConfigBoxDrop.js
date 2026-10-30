/**
 * Created by Administrator on 2014/6/9.
 */
/**
 * 掉落类型
  */
var BOXDROPTYPE_ITEM = 1;         // 道具
var BOXDROPTYPE_EQUIP = 2;        // 忍术（装备）
var BOXDROPTYPE_HERO = 3;         // 英雄
var BOXDROPTYPE_GOLD = 4;         // 金币
var BOXDROPTYPE_COIN = 5;         // 钻石
var BOXDROPTYPE_SOUL = 6;         // 英雄魂魄
var BOXDROPTYPE_CHIP = 7;         // 忍术碎片
var BOXDROPTYPE_CONUT = 8;        // 忍界争霸战点数
var BOXDROPTYPE_PK = 9;           // 竞技场点数
var BOXDROPTYPE_SP = 10;          // 体力
var BOXDROPTYPE_SHADOW = 11;	// 影子币
var BOXDROPTYPE_Vip = 12; 		//vip 经验
var BOXDROPTYPE_NINJA_TOOL = 13;	//忍具道具


var ConfigBoxDrop = cc.Class.extend({
    id: 0,  //
    box_id: 0,  // 宝箱id
    type: 0,  // 掉落类型，1=道具，2=忍术（装备），3=英雄，4=金币，5=钻石，6=英雄魂魄，7=忍术碎片，8=忍界争霸战点数
    item_id: 0,  // 道具、忍术、英雄、魂魄、忍术碎片的id
    amount: 0,  // 数量
    weight: 0,  // 权重

    nullValue:null
});
