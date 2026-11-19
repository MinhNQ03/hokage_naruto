/**
 * Created by Administrator on 2014/6/23.
 */

// RMB
var ConfigGoods = cc.Class.extend({
    id:0,
    name:"",
    vip:0,
    category:0,
    price:0,
    price_type:0
});

// 金币、体力
var ConfigGoods2 = cc.Class.extend({
    id:0,
    name:"",
    type:0,
    value:0,
    buy_count:0,
    price:0,
    price_type:0,
    need_vip_lv:0
});

// goods 对应优惠价
var ConfigGoodsDrop = cc.Class.extend({
    id:0,
    amount:0,                   // 实际可获得 ***
    first_buy_extra_stone:0,    // 第一次买多送 ***
    goods_id:0,
    target_id:0,
    type:0
});




// 获取price图片
ConfigGoods2.getTexture = function(type) {
    if(type == ConfigGoods2.PRICE_GOLD)
        return UiRes.icon_gold;
    else if(type == ConfigGoods2.PRICE_STONE)
        return UiRes.icon_money;
    else if(type == ConfigGoods2.PRICE_WAR)
        return UiRes.icon_arena;
    else if(type == ConfigGoods2.PRICE_PK)
        return UiRes.icon_war;
    else if(type == ConfigGoods2.PRICE_UNION)
        return UiRes.icon_union;
    else if(type == ConfigGoods2.PRICE_SP)
        return UiRes.icon_food;
    else if(type == ConfigGoods2.PRICE_SHADOW)
        return UiRes.icon_shadow;
    else if(type == ConfigGoods2.PRICE_CS_SHADOW)
        return UiRes.cs_shadow_coin;
    else
        return UiRes.icon_money;
};

// 获取price名称
ConfigGoods2.getPriceName = function(type) {
    if(type == ConfigGoods2.PRICE_GOLD)
        return LANSTR.gold;
    else if(type == ConfigGoods2.PRICE_STONE)
        return LANSTR.stone;
    else if(type == ConfigGoods2.PRICE_RMB)
        return LANSTR.rmb;
    else if(type == ConfigGoods2.PRICE_WAR)
        return LANSTR.warcoin;
    else if(type == ConfigGoods2.PRICE_PK)
        return LANSTR.ninjacoin;
    else if(type == ConfigGoods2.PRICE_UNION)
        return LANSTR.unioncoin;
    else if(type == ConfigGoods2.PRICE_SHADOW)
        return LANSTR.shadowcoin;
    else if(type == ConfigGoods2.PRICE_CS_UNION)
        return " X"+LANSTR.unioncoin;
    else
        return LANSTR.stone;
};

ConfigGoods2.PRICE_GOLD = 1;    // 金币
ConfigGoods2.PRICE_STONE = 2;   // 钻石
ConfigGoods2.PRICE_RMB = 3;     // 人民币
ConfigGoods2.PRICE_PK = 10;     // 忍者硬币 PK
ConfigGoods2.PRICE_WAR = 11;    // 忍界争霸战点数
ConfigGoods2.PRICE_UNION = 12;  // 忍之卷轴 公会
ConfigGoods2.PRICE_SHADOW = 13; // 影之竞技场点数
ConfigGoods2.PRICE_CS_UNION = 14;  // 跨服刷新商店道具
ConfigGoods2.PRICE_SP = 50;     // 体力
ConfigGoods2.PRICE_VIP_EXP = 1; // vip经验


ConfigGoods2.ID_SP = 1001;              // 体力id
ConfigGoods2.ID_GOLD = 2001;            // 金币id
ConfigGoods2.ID_PK_BUY = 3001;          // 购买竞技场挑战次数
ConfigGoods2.ID_SHOP_NINJA = 4001;      // 购买(刷新)木叶忍术店
ConfigGoods2.ID_SHOP_MYSTERY = 5001;    // 购买(刷新)神秘商店
ConfigGoods2.ID_SHOP_LIUDAO = 6001;     // 购买(刷新)六道商店
ConfigGoods2.ID_SHOP_PK = 7001;         // 购买(刷新)竞技场商店
ConfigGoods2.ID_SHOP_WAR = 8001;        // 购买(刷新)忍界争霸商店
ConfigGoods2.ID_SHOP_UNION = 9001;      // 购买(刷新)工会商店
ConfigGoods2.ID_SHOP_CS_UNION = 9051;      // 购买(刷新)工会商店
ConfigGoods2.ID_SKILL_BUY = 9101;       // 购买英雄技能点
ConfigGoods2.ID_PLUNDER_BUY = 10001;    // 购买掠夺次数
ConfigGoods2.ID_SHOUT_BUY = 11001;      // 购买喊话次数
ConfigGoods2.ID_SHADOW_BUY = 12001;     // 购买影之竞技场挑战次数
ConfigGoods2.ID_CS_SHADOW_BUY = 15001;     // 购买跨服影之竞技场挑战次数
ConfigGoods2.ID_SHOP_SHADOW = 13001;    // 购买(刷新)影之竞技场商店
ConfigGoods2.ID_CS_SHOP_SHADOW = 16001;    // 购买(刷新)跨服影之竞技场商店
ConfigGoods2.ID_TAIL_UPGRADE = 14001;   // 一键升级尾兽次数
ConfigGoods2.ID_NOEND_TOWER = 17001;    // 无尽之塔刷新
ConfigGoods2.ID_CS_Arena_BUY = 18001;    // 跨服竞技场 刷新
ConfigGoods2.ID_World_Boss_BUY = 20001;    // 世界boss 精英怪

ConfigGoods2.Month = 3101;              // 月卡
ConfigGoods2.Month_gold = 3103;         // 黄金月卡
ConfigGoods2.Month_platina = 3103;      // 白金月卡
ConfigGoods2.Week_card = 3104;      // 白金周卡
ConfigGoods2.Key_card = 3106;      // J334 Thẻ Tháng Bạch Kim
ConfigGoods2.Week_card_bo = 3105;      // 铂金金周卡
ConfigGoods2.ForeverCard = 3102;      // 终身卡
ConfigGoods2.Daily_money = 3001;        // 6块钱的 180钻
ConfigGoods2.Special_Goods = 3000;      // 特殊商品（记录用）
ConfigGoods2.MyCard_topup = 3006;       // mycard储值



var ShopPriceType = {}
ShopPriceType.PRICE_GOLD = 1;    // 金币
ShopPriceType.PRICE_STONE = 2;   // 钻石
ShopPriceType.PRICE_RMB = 3;     // 人民币
ShopPriceType.PRICE_PK = 10;     // 忍者硬币 PK
ShopPriceType.PRICE_WAR = 11;    // 忍界争霸战点数
ShopPriceType.PRICE_UNION = 12;  // 忍之卷轴 公会
ShopPriceType.PRICE_SHADOW = 13; // 影之竞技场点数
ShopPriceType.PRICE_CS_SHADOW = 14; // 跨服影之竞技场积分
ShopPriceType.PRICE_CS_UNION = 15;  // 跨服工会币
ShopPriceType.PRICE_SP = 50;     // 体力


// 获取price图片
ShopPriceType.getTexture = function(type) {
    if(type == ShopPriceType.PRICE_GOLD)
        return UiRes.icon_gold;
    else if(type == ShopPriceType.PRICE_STONE)
        return UiRes.icon_money;
    else if(type == ShopPriceType.PRICE_WAR)
        return UiRes.icon_arena;
    else if(type == ShopPriceType.PRICE_PK)
        return UiRes.icon_war;
    else if(type == ShopPriceType.PRICE_UNION)
        return UiRes.icon_union;
    else if(type == ShopPriceType.PRICE_SP)
        return UiRes.icon_food;
    else if(type == ShopPriceType.PRICE_SHADOW)
        return UiRes.icon_shadow;
    else if(type == ShopPriceType.PRICE_CS_SHADOW)
        return UiRes.cs_shadow_coin;
    else if(type == ShopPriceType.PRICE_CS_UNION)
        return UiRes.icon_union_cs;
    else
        return UiRes.icon_money;
};

// 获取price名称
ShopPriceType.getPriceName = function(type) {
    if(type == ShopPriceType.PRICE_GOLD)
        return LANSTR.gold;
    else if(type == ShopPriceType.PRICE_STONE)
        return LANSTR.stone;
    else if(type == ShopPriceType.PRICE_RMB)
        return LANSTR.rmb;
    else if(type == ShopPriceType.PRICE_WAR)
        return LANSTR.warcoin;
    else if(type == ShopPriceType.PRICE_PK)
        return LANSTR.ninjacoin;
    else if(type == ShopPriceType.PRICE_UNION)
        return LANSTR.unioncoin;
    else if(type == ShopPriceType.PRICE_SHADOW)
        return LANSTR.shadowcoin;
    else if(type == ShopPriceType.PRICE_CS_SHADOW)
        return LANSTR.csshadowcoin;
    else if(type == ShopPriceType.PRICE_CS_UNION)
        return " X"+LANSTR.unioncoin;
    else
        return LANSTR.stone;
};


