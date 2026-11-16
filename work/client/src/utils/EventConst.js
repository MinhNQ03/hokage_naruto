/**
 * Created by Administrator on 2014/5/27.
 */

var EventConst = {
    COMPLETE:"complete",                //完成
    REMOVE_FROM_JUGGLER: "remove_from_juggler", //从juggler内删除

    updateEquip : "updateEquip",        // 更新装备
    updateSkill : "updateSkill",        // 更新技能
    updateHero : "updateHero",          // 更新忍者
    callSoul : "callSoul",              // 召唤魂魄、hero
    updateHeroView : "updateHeroView",  // 切换忍者界面
    updateNinjaView : "updateNinjaView",// 更新伙伴界面的英雄
    updateAwakenView : "updateAwakenView",  // 更新觉醒主界面
    updateAwakenSkill : "updateAwakenSkill",    // 更新觉醒后的技能
    updateNinjaMainView : "updateNinjaMainView",    // 更新英雄主界面

    getHonorReward : "getHonorReward",                  // 获得成就奖励
    getMissionReward : "getMissionReward",              // 获得任务奖励
    bagOnTouch: "bagOnTouch",                           // 点击背包物品
    updateBagEquipAmount : "updateBagEquipAmount",      // 更新背包单个忍术数量
    updateBagItemAmount : "updateBagItemAmount",        // 更新背包单个道具数量
    chooseHero : "chooseHero",                          // 布阵界面选择忍者
    expeditionChooseHero : "expeditionChooseHero",      // 争霸布阵界面选择忍者
    warChooseHero : "warChooseHero",                    // 公会战布阵界面选择忍者
    lostTowerChooseHero : "lostTowerChooseHero",        // 失落之塔布阵界面选择忍者
    updateFightGoViewInfro : "updateFightGoViewInfro",  // 更新闯关界面信息（如：挑战剩余次数、扫荡劵数量等）
    updateResetCount : "updateResetCount",              // 更新重置次数
    moneyDroped: "moneyDroped",                         // 掉钱了
    itemDroped: "itemDroped",                           // 掉物品了
    itemBoxAddOne:"itemBoxAddOne",                      // 增加一个箱子
    updateCommonArmy : "updateCommonArmy",              // 更新常规队伍
    updateWaterfallArmy : "updateWaterfallArmy",        // 更新真实瀑布队伍
    updatePalaceArmy : "updatePalaceArmy",              // 更新蛤蟆神殿
    updateWomanArmy : "updateWomanArmy",                // 更新女忍者之道队伍
    updateMineralArmy : "updateMineralArmy",            // 更新忍者据点队伍
    updateCrossWarArmy : "updateCrossWarArmy",            // 跨服工会队伍
    updateHeroChoosedStatus : "updateHeroChoosedStatus",// 更新英雄被选中的状态
    updateChapterInfor : "updateChapterInfor",          // 更新关卡信息
    chooseTrainChapterId : "chooseTrainChapterId",      // 选择活动关卡Id
    GotReachargeGift : "GotReachargeGift",              // 已领取过首充礼包
    changeServer : "changeServer",                      // 换区

    updateDefTeam: "updateDefTeam",                     // 更新PK 防守阵容
    updateShadowDefOne : "updateShadowDefOne",          // 更新影之竞技场防守一队阵容
    updateShadowDefTwo : "updateShadowDefTwo",          // 更新影之竞技场防守二队阵容
    updateShadowDefThree : "updateShadowDefThree",      // 更新影之竞技场防守三队阵容
    updateHegemonyArmy : "updateHegemonyArmy",          // 更新忍界争霸队伍
    updateUnionWarArmy : "updateUnionWarArmy",          // 更新公会战防守队伍
    updateWarAttackArmy : "updateWarAttackArmy",        // 更新公会战攻击队伍
    updateLostTowerArmy : "updateLostTowerArmy",        // 更新失落之塔队伍
    updateSignIn: "updateSignIn",                       // 更新签到
    updateTreasure: "updateTreasure",                   // 更新抽宝箱
    updateTailsEquip: "updateTailsEquip",               // 使用装备喂养尾兽
    updateTailsHero: "updateTailsHero",                 // 更新尾兽英雄
    clearTailsEquip: "clearTailsEquip",                 // 清空准备喂养的装备
    updateMail: "updateMail",                           // 更新邮箱
    updateBag: "updateBag",                             // 更新背包
    delBagPopup: "delBagPopup",                         // 删除背包左侧界面

    changePrivateChat : "changePrivateChat",            // 切换到私聊窗口
    uptatePrivateName : "uptatePrivateName",            // 更新私聊对象名字
    updatePrivateMark : "updatePrivateMark",            // 更新私聊红点标记
    privateCreateTiem : "privateCreateTiem",            // 记录最后接受私聊时间

    updatePlayTeamName : "updatePlayTeamName",          // 更新队伍名字
    updateBlacklist : "updateBlacklist",                // 更新黑名单列表

    gameGuideStepComplete : "gameGuideStepComplete",    // 新手引导步骤完成
    battleGuideGesture : "battleGuideGesture",          // 战斗点击场景
    guide : "guide",                                    // 新手引导
    deleteMaskLayer : "deleteMaskLayer",                // 删除引导层
    skipGuide : "skipGuide",                            // 跳过引导
    biantaiGuide : "biantaiGuide",                      // 变态版本新手奖励领取完监听

    LostItemStart : "LostMoveStart",                    // 失落之塔宝箱上物品开始移动
    LostItemEnd : "LostMoveEnd",                        // 失落之塔宝箱上物品结束移动
    LostOpenBox : "LostOpenBox",                        // 失落之塔打开宝箱

    updateTeamLevel : "updateTeamLevel",                // 队伍升级更新
    delFriendView : "delFriendView",                    // 删除友情界面 忍队打开友情用
    delFriendView2 : "delFriendView2",                  // 删除友情界面2 忍队打开友情用 （两界面侦听不同步）

    updateUnionIcon : "updateUnionIcon",                // 更新公会图标
    createUnion : "createUnion",                        // 创建公会后跳转到公会界面
    updateUnionMembers : "updateUnionMembers",          // 更新公会成员列表
    updateGroupApplyLog : "updateGroupApplyLog",        // 更新公会申请名单列表
    updateUnionMain : "updateUnionMain",                // 更新公会主界面信息
    chooseWorshipMode : "chooseWorshipMode",            // 选择膜拜方式
    updateUnionNotice : "updateUnionNotice",            // 更新公会公告
    dissolveUnion : "dissolveUnion",                    // 解散公会

    updateExpeditionDifficult : "updateExpeditionDifficult",    // 更新忍界争霸难度
    againExpedition : "againExpedition",                        // 重新开始忍界争霸

    clickDispatchHires : "clickDispatchHires",          // 点击派出佣兵界面
    dispathcHire : "dispathcHire",                      // 派出佣兵

    GroupResorece : "GroupResorece",                    // 更新公会物资

    updateMineral : "updateMineral",                    // 更新忍者据点
    findNewMineral : "findNewMineral",                  // 查找新的据点
    updatePlunderTimes : "updatePlunderTimes",          // 更新掠夺次数

    updateShadowDef : "updateShadowDef",                // 更新影之竞技场防守阵容
    updateCrossShadowDef : "updateCrossShadowDef",      // 更新跨服争霸赛防守阵容
    updateCross3v3Def : "updateCross3v3Def",            // J274: cập nhật đội hình phòng thủ 3v3 liên server

    updateSchoolLesson : "updateSchoolLesson",          // 更新忍者学院课程列表
    chooseTactic : "chooseTactic",                      // 选择要升级秘籍
    updateCompoundTactic : "updateCompoundTactic",      // 更新秘籍升级所需材料
    updateTactics : "updateTactics",                    // 更新秘籍（获得新秘籍后更新合成模块秘籍）
    TacticEquip : "tactic_equip",                       // 秘籍装备事件
    TacticEquipSelect: "tactic_equip_select",           // 选中需要装备的秘籍
    TacticSelect : "tactic_select",                     // 秘籍选中
    TacticUpgrade : "tactic_upgrade",                   // 秘籍升级事件
    TacticRefresh : "tactic_refresh",                   // 秘籍刷新
    TacticDischarge : "tactic_discharged",              // 卸下秘籍事件
    SelectItemRender : "select_itemRender",             // 选中选项卡

    updateMapStarBox : "updateMapStarBox",              // 更新主线地图星级奖励宝箱

    ActiveViewColse : "ActiveViewColse",                // 关闭活动界面
    getActiveReward : "getActiveReward",                // 领取活动奖励
    TeamLvUp : "TeamLvUp",                              // 小队升级了

    redMarkNinja: "redMarkNinja",                       // 红点标记 伙伴
    redMarkHonor: "redMarkHonor",                       // 红点标记 成就
    redMarkMission: "redMarkMission",                   // 红点标记 任务
    redMarkBox: "redMarkBox",                           // 红点标记 宝箱
    redMarkActivity: "redMarkActivity",                 // 红点标记 活动
    ufo_rechargeSucc: "ufo_rechargeSucc",               //ufo充值成功
    rechargeSuccessUpdate:"recharge_success_update",    //充值成功后更新vip等信息


    skipReplyClose: "skip_reply_close",                 // 跳过战斗播放
    updateGem: "updateGem",                             // 更新宝石
    updateNinjaTool: "updateNinjaTool",                 // 忍者道具
    updateCrossWarDef : "updateCrossWarDef",           // 更新跨服工会战防守阵容
    updateTfSkillSelection : "updateTfSkillSelection"   // 天赋技能切换
};

var Delgate = {
    delgate_MainScene : "delgate_MainScene",
    delgate_SkillView : "delgate_SkillView",
    delgate_SkillItem : "delgate_SkillItem",
    delgate_AttributeView : "delgate_AttributeView",
    delgate_UpgradeView : "delgate_UpgradeView",
    delgate_BagView : "delgate_BagView",
    delgate_BagItem : "delgate_BagItem",
    delgate_PartnerMain : "delgate_PartnerMain",
    delgate_PkView : "delgate_PkView",
    delgate_AboardView : "delgate_AboardView",
    delgate_WorldChat : "delgate_WorldChat",
    delgate_SocietyChat : "delgate_SocietyChat",
    delgate_PrivateChat : "delgate_PrivateChat",
    delgate_GameGuideStep : "delgate_GameGuideStep",
    delgate_FightGoView : "delgate_FightGoView",
    delgate_BlackListView : "delgate_BlackListView",
    delgate_BattleView : "delgate_BattleView",
    delgate_CreateUnion : "delgate_CreateUnion",
    delgate_CreateUnionView : "delgate_CreateUnionView",
    delgate_UnionManageView : "delgate_UnionManageView",
    delgate_UnionApplyLog : "delgate_UnionApplyLog",
    delgate_TailsEquip : "delgate_TailsEquip",
    delgate_MercenaryCampView : "delgate_MercenaryCampView",
    delgate_TrainChooseView : "delgate_TrainChooseView"
};
