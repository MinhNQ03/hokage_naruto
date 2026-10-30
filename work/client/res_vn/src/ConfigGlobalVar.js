/**
 * Created by Administrator on 2014/6/23.
 */

var ConfigGlobalVar = cc.Class.extend({
    name:"",    // 名称
    amounts:"", // 数值
    remark:""   // 介绍
});

ConfigGlobalVar.INTERVAL_SP = "";           // 体力回复时间（秒）
ConfigGlobalVar.PER_SP_ADD = "";            // 每次回复的体力
ConfigGlobalVar.HERO2SOUL = "";             // 获得同名伙伴转换成的魂魄数
ConfigGlobalVar.HERO_UPGRADE_LIMIT = "";    // 伙伴等级低于小队等级仍可获得经验
ConfigGlobalVar.INIT_EQUIPS = "";           // 创建角色给的忍术
ConfigGlobalVar.INIT_ITEMS = "";            // 创建角色给的道具
ConfigGlobalVar.INIT_HEROS = "";            // 初始人物
ConfigGlobalVar.ARENA_CD_COST_STONE = "";   // 竞技场消除cd花费的钻石
ConfigGlobalVar.NORMAL_BRONZE_ID = "";      // 普通青铜宝箱id
ConfigGlobalVar.NORMAL_GOLD_ID = "";        // 普通黄金宝箱id
ConfigGlobalVar.ADNV_BRONZE_ID = "";        // 高级青铜宝箱id
ConfigGlobalVar.ADNV_GOLD_ID = "";          // 高级黄金宝箱id
ConfigGlobalVar.BRONE_FREE_TIME = "";       // 青铜宝箱免费抽取间隔时间(秒)
ConfigGlobalVar.GOLD_FREE_TIME = "";        // 黄金宝箱免费抽取间隔时间(秒)
ConfigGlobalVar.WHITE_GOLD_CAED_GOLD_BOX_FREE_CD = "";  // 白金月卡用户免费黄金宝箱cd（秒）
ConfigGlobalVar.BRONZE_TEN_DISCOUNT = "";   // 青铜宝箱10连抽折扣
ConfigGlobalVar.GOLD_TEN_DISCOUNT = "";     // 黄金宝箱10连抽折扣
ConfigGlobalVar.BRONZE_FREE_COUNT = "";     // 青铜宝箱每日免费次数
ConfigGlobalVar.GOLD_CARD_USER_BRONZE_FREE_COUNT = "";  // 黄金月卡每日免费青铜宝箱次数
ConfigGlobalVar.FIRST_BRONZE_BOX_ID = "";   // 第一次打开的青铜宝箱id
ConfigGlobalVar.FIRST_GOLD_BOX_ID = "";     // 第一次打开的黄金宝箱id
ConfigGlobalVar.MYSTER_DAY_ID = "";         // 每日刷新神秘宝箱id
ConfigGlobalVar.MYSTER_WEEK_ID = "";        // 每周刷新神秘宝箱id
ConfigGlobalVar.TREASURE_FULL_HORE = "";    // 宝藏开启完成的小时数
ConfigGlobalVar.TREASURE_PORTECT_HOUR = ""; // 宝藏的保护时间(小时)
ConfigGlobalVar.MYSTER_BOX_IDS = "";        // 神秘宝箱每日宝箱（从星期天开始）抽一次
ConfigGlobalVar.SWEEP_VIP_MULTI = "";       // 扫荡卷倍数

ConfigGlobalVar.FIRST_RECHARGE_ID = "";     // 首充宝箱id
ConfigGlobalVar.VIP_5_BOX = "";             // VIP5礼包
ConfigGlobalVar.VIP_9_BOX = "";             // VIP9礼包
ConfigGlobalVar.VIP_11_BOX = "";            // VIP11礼包
ConfigGlobalVar.VIP_13_BOX = "";            // VIP13礼包
ConfigGlobalVar.MONEY_2_GOLD = "";          // 货币与钻石转化率
ConfigGlobalVar.GOODS_3001_DAILT_BUY_COUNT = "";    // 3001物品可购买次数

ConfigGlobalVar.BEAST_EQUIP_PER_GOLD = "";  // 用装备喂养尾兽每点经验花费的金币
ConfigGlobalVar.BEAST_PER_STONE = "";       // 钻石喂养每次喂养尾兽消耗的钻石
ConfigGlobalVar.BEAST_PER_STONE_EXP = "";   // 钻石喂养尾兽每次加的经验
ConfigGlobalVar.BEAST_UNLOCK_NEED_SOUL = "";// 尾兽解锁需要的魂魄数

ConfigGlobalVar.ARENA_OPEN_LV = "";// 竞技场开放等级
ConfigGlobalVar.BEAST_OPEN_LV = "";// 尾兽系统开放等级
ConfigGlobalVar.DIFF_2_OPEN_LV = "";// 精英难度开放等级
ConfigGlobalVar.DIFF_3_OPEN_LV = "";// 英雄难度开放等级
ConfigGlobalVar.FRIEND_OPEN_LV = "";// 友情系统开放等级
ConfigGlobalVar.NINJA_FIGHT_OPEN_LV = "";// 忍界争霸战开放等级
ConfigGlobalVar.RENZHE_SHILIAN_OPEN_LV = "";// 忍者试炼开放等级
ConfigGlobalVar.SHOULIE_OPEN_LV = "";// 狩猎森林开放等级
ConfigGlobalVar.LIUDAO_SHOP_OPEN_LV = "";// 六道商人系统开放等级
ConfigGlobalVar.MYSTERY_SHOP_OPEN_LV = "";// 神秘商店开发等级
ConfigGlobalVar.CHAT_OPEN_LV = "";// 发布聊天等级
ConfigGlobalVar.GROUP_OPEN_LV = "";// 工会开放等级
ConfigGlobalVar.TREASURE_OPEN_LV = "";// 忍者据点开放等级
ConfigGlobalVar.CS_DARK_ARENA_OPEN_LV = "";// 跨服忍者争霸

ConfigGlobalVar.TOWER_BOX_1_STONE = "";   // 失落之塔开宝箱价格第一次
ConfigGlobalVar.TOWER_BOX_2_STONE = "";   // 失落之塔开宝箱价格第二次
ConfigGlobalVar.TOWER_BOX_3_STONE = "";   // 失落之塔开宝箱价格第三次
ConfigGlobalVar.TOWER_BOX_4_STONE = "";   // 失落之塔开宝箱价格第四次