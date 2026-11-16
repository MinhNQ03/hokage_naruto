/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-14
 * Time: 下午5:35
 */

var SVRCMD = {
    Connected:"Connected",
    Disconnected:"Disconnected",
    ConnectError:"ConectError",
    ServerDown:"ServerDown",
    Login : "Login",                        // 登录,userId 和 sessionKey 通过http 认证服务获取
    CreateRole:"CreateRole",
    Time:"Time",                            // 获取服务器时间
    PlayerInfo:"PlayerInfo",                // 获取玩家信息
    GetHeros:"GetHeros",                    // 获取玩家拥有英雄
    SkillUpgradeInfo:"SkillUpgradeInfo",    // 获取当前技能点信息
    UpgradeSkill:"UpgradeSkill",            // 技能升级
    UpgradeTfSkill:"UpgradeTfSkill",        // 天赋技能升级
    SelectTfSkill:"SelectTfSkill",          // 选择天赋技能
    BagInfo:"BagInfo",                      // 背包信息
    UseItem:"UseItem",                      // 使用物品
    SellEquip:"SellEquip",                  // 出售忍术
    SellItem:"SellItem",                    // 出售道具
    SellManyItems:"SellManyItems",          // 批量出售道具
    GetItems:"GetItems",                    // 获取物品数据
    LearnEquip:"LearnEquip",                // 学习忍术
    HeroEquip:"HeroEquip",                  // 英雄装备更新
    Sweep:"Sweep",                          // 扫荡
    UpgradeQuality:"UpgradeQuality",        // 进阶
    BuyGoods2:"BuyGoods2",                  // 购买物品2，不用进入商店购买的，如金币，体力
    SpInfo:"SpInfo",                        // 获取体力信息——时间
    ChangeIcon:"ChangeIcon",                // 修改头像
    ChangeFrame:"ChangeFrame",              // 修改头像框
    ChapterInfo:"ChapterInfo",              // 获取关卡信息
    ChapterCountInfo : "ChapterCountInfo",  // 获取关卡次数信息
    GetSecrets:"GetSecrets",                // 获取秘籍信息


    BuyBox:"BuyBox",                        // 购买宝箱
    Hero2Soul:"Hero2Soul",                  // 购买宝箱获得已得英雄转为魂魄，英雄ID

    Hero:"Hero",                            // 更新英雄
    Item:"Item",                            // 更新物品
    Equip:"Equip",                          // 更新装备
    Beast:"Beast",                          // 更新尾兽
    PlayerAttr:"PlayerAttr",                // 玩家属性更新

    BeastInfo:"BeastInfo",                  // 获取尾兽相关信息
    UnlockBreast:"UnlockBreast",            // 解锁尾兽
    UpgradeBeastByEquip:"UpgradeBeastByEquip", // 获取尾兽相关信息
    UpgradeBeastByStone:"UpgradeBeastByStone", // 获取尾兽相关信息

    DailyTaskAward:"DailyTaskAward",        // 领取每日任务
    ReceiveAchievement:"ReceiveAchievement",// 领取成就奖励

    ShopInfo:"ShopInfo",                    // 商店信息
    BuyShopGoods:"BuyShopGoods",            // 购买商店物品
    Goods2Crit:"Goods2Crit",                // 买金币暴击
    GetSoulShopInfo:"GetSoulShopInfo",     // 获取魂魄商店信息
    BuySoulShopItem:"BuySoulShopItem",     // 兑换魂魄商店物品

    DailyInfo:"DailyInfo",                  // 获取每日购买次数等信息(每日重置)
    ServerInfo:"ServerInfo",                // 获取服务器和个人的配置信息(非每日重置)
    GoodsInfo :"GoodsInfo",                 // 直购礼包数据

    SignIn:"SignIn",                        // 签到
    SignInInfo:"SignInInfo",                // 获取签到信息

    ArenaFight:"ArenaFight",                // 挑战竞技场对手
    ArenaFightReport:"ArenaFightReport",    // 竞技场战斗结算上报
    ArenaFightHistory:"ArenaFightHistory",  // 获取竞技场挑战记录
    ArenaInfo:"ArenaInfo",                  // 获取竞技场个人信息
    ArenaRank:"ArenaRank",                  // 获取竞技场排名
    PlayerArenaInfo:"PlayerArenaInfo",      // 获取竞技场某人信息
    LimitedArenaPlayerInfo:"LimitedArenaPlayerInfo", // 获取界之竞技场某人信息 (J131)
    SetArenaLineup:"SetArenaLineup",        // 设置竞技场阵容, @lineupType 阵容的类型 1 攻击 2防守 @heros 上阵的英雄id，用，分隔
    MatchFighters:"MatchFighters",          // 获取对手
    ClearArenaFightCD:"ClearArenaFightCD",  // 清除竞技场战斗cd

    CrossArenaFight:"CrossArenaFight",                // 挑战竞技场对手
    CrossArenaFightHistory:"CrossArenaFightHistory",  // 获取竞技场挑战记录
    CrossArenaFightHistoryInfo:"CrossArenaFightHistoryInfo", //历史详细数据
    CrossArenaInfo:"CrossArenaInfo",                  // 获取竞技场个人信息
    CrossArenaRank:"CrossArenaRank",                  // 获取竞技场排名
    CrossPlayerArenaInfo:"CrossPlayerArenaInfo",      // 获取竞技场某人信息
    CrossSetArenaLineup:"CrossSetArenaLineup",        // 设置竞技场阵容, @lineupType 阵容的类型 1 攻击 2防守 @heros 上阵的英雄id，用，分隔
    CrossMatchArenaFighters:"CrossMatchArenaFighters",          // 获取对手
    CrossClearArenaFightCD:"CrossClearArenaFightCD",  // 清除竞技场战斗cd
    CrossArenaAllRankInfo:"CrossArenaAllRankInfo",    // 获取跨服信息

    CrossBossInfo:"CrossBossInfo",    // 跨服boss基础信息
    CrossBossRank:"CrossBossRank",    // 跨服boss排行
    CrossBossFight:"CrossBossFight",    // 跨服boss战斗


    DarkArenaInfo : "DarkArenaInfo",        // 获取影之竞技场个人信息
    DarkArenaRank : "DarkArenaRank",        // 获取影之竞技场排行榜
    PlayerDarkArenaInfo : "PlayerDarkArenaInfo",    // 获取影之竞技场排行榜每个玩家信息
    MatcDarkhFighters : "MatcDarkhFighters",    // 选择影之竞技场对手
    SetDarkArenaLineup : "SetDarkArenaLineup",  // 设置影之竞技场阵容（1 攻击 2防守）
    DarkArenaFight : "DarkArenaFight",      // 影之竞技场战斗
    ClearDarkArenaFightCD : "ClearDarkArenaFightCD",    // 清除影竞技场战斗cd
    DarkArenaFightHistory : "DarkArenaFightHistory",    // 获取影竞技场挑战记录
    DarkArenaFightHistoryInfo : "DarkArenaFightHistoryInfo",        // 获取影竞技场录像
    ReceiceDarkArenaRecordPoint : "ReceiceDarkArenaRecordPoint",    // 领取影之竞技场点数奖励


    CrossDarkArenaInfo : "CrossDarkArenaInfo",        // 获取影之竞技场个人信息
    CrossDarkArenaRank : "CrossDarkArenaRank",        // 获取影之竞技场排行榜
    CrossPlayerDarkArenaInfo : "CrossPlayerDarkArenaInfo",    // 获取影之竞技场排行榜每个玩家信息
    CrossMatcDarkhFighters : "CrossMatcDarkhFighters",    // 选择影之竞技场对手
    CrossSetDarkArenaLineup : "CrossSetDarkArenaLineup",  // 设置影之竞技场阵容（1 攻击 2防守）
    CrossDarkArenaFight : "CrossDarkArenaFight",      // 影之竞技场战斗
    CrossClearDarkArenaFightCD : "CrossClearDarkArenaFightCD",    // 清除影竞技场战斗cd
    CrossDarkArenaFightHistory : "CrossDarkArenaFightHistory",    // 获取影竞技场挑战记录
    CrossDarkArenaFightHistoryInfo : "CrossDarkArenaFightHistoryInfo",        // 获取影竞技场录像
    CrossReceiceDarkArenaRecordPoint : "CrossReceiceDarkArenaRecordPoint",    // 领取影之竞技场点数奖励
    CrossDarkArenaAllRankInfo : "CrossDarkArenaAllRankInfo",    // 领取影之竞技场点数奖励

    Cross3v3ArenaInfo : "Cross3v3ArenaInfo",    // 3v3 liên server: thông tin cá nhân
    Cross3v3ArenaRank : "Cross3v3ArenaRank",    // 3v3 liên server: bảng xếp hạng
    Cross3v3ArenaAllRankInfo : "Cross3v3ArenaAllRankInfo",    // 3v3 liên server: toàn bộ hạng
    CrossMatch3v3ArenaFighters : "CrossMatch3v3ArenaFighters",    // 3v3 liên server: chọn đối thủ
    CrossPlayer3v3ArenaInfo : "CrossPlayer3v3ArenaInfo",    // 3v3 liên server: thông tin đối thủ
    CrossSet3v3ArenaLineup : "CrossSet3v3ArenaLineup",    // 3v3 liên server: đặt đội hình (1 tấn công, 2 phòng thủ)
    Cross3v3ArenaFight : "Cross3v3ArenaFight",    // 3v3 liên server: vào trận
    CrossClear3v3ArenaFightCD : "CrossClear3v3ArenaFightCD",    // 3v3 liên server: xoá hồi chiêu
    Cross3v3ArenaFightHistory : "Cross3v3ArenaFightHistory",    // 3v3 liên server: lịch sử đấu
    Cross3v3ArenaFightHistoryInfo : "Cross3v3ArenaFightHistoryInfo",    // 3v3 liên server: xem lại trận


    BeforeFight:"BeforeFight",              // 申请战斗
    BeforeSpecialFight:"BeforeSpecialFight",// 申请战斗(活动)
    AfterFight:"AfterFight",                // 申请战斗结果

    NinjaFightInfo : "NinjaFightInfo",      // 获取忍界争霸战信息
    OpenNinjaFightBox : "OpenNinjaFightBox",// 打开忍界争霸战宝箱
    ResetNinjaFight : "ResetNinjaFight",    // 重置忍界争霸战
    BeforeNinjaFight : "BeforeNinjaFight",  // 请求忍界争霸战战斗
    AfterNinjaFight : "AfterNinjaFight",    // 提交忍界争霸战数据
    SetNinjaFightDifficult : "SetNinjaFightDifficult",  // 设置忍者争霸战难度  传难度1-3
    GetNinjaPassData : "GetNinjaPassData",  // 获取忍界争霸难度关卡通关数据

    MessageInfo : "MessageInfo",            // 邮箱信息
    ReadMessage : "ReadMessage",            // 领取邮件

    LanternInfo : "LanternInfo",            // 走马灯信息 初始
    Lantern : "Lantern",                    // 走马灯 新增

    GetAllEvents : "GetAllEvents",              // 获取所有的事件 (活动)
    GetAllEventsProcess:"GetAllEventsProcess",  // 获取所有事件进度 (活动)
    GetEventProcess : "GetEventProcess",        // 获取单个事件进度 (活动)
    ReceivedEventAward:"ReceivedEventAward",    // 领取事件奖励 (活动)

    GetLastDialog:"GetLastDialog",          // 获取最后一次关卡对话 id
    SetLastDialog:"SetLastDialog",          // 设置最后一次关卡对话 id

    BuyWorldChatCount : "BuyWorldChatCount",// 购买世界聊天次数,100钻石购买10次
    Chat : "Chat",                          // 发送聊天信息
    ChatMessage : "ChatMessage",            // 获取聊天信息
    GetChatFightData : "GetChatFightData",  // 获取聊天战斗数据
    AddBlack : "AddBlack",                  // 拉黑
    BlackList : "BlackList",                // 获取黑名单列表
    RemoveFromBlack : "RemoveFromBlack",    // 从黑名单拉回去
    GetPlayerId : "GetPlayerId",            // 获取玩家id
    GetPlayerInfo : "GetPlayerInfo",        // 获取玩家信息
    SendLatern : "SendLatern",              // 喊话广播

    UseGiftBagCode : "UseGiftBagCode",      // 兑换礼包
    ReceiveFirstRecharge : "ReceiveFirstRecharge",  // 获取首充礼包
    ReceiveVipGiftBag : "ReceiveVipGiftBag",        // 获取VIP礼包(参数传0则为变态版本奖励)
    VipGiftInfo : "VipGiftInfo",                    // 读取当前应显示的VIP礼包档位与状态 (J123)

    ResetChapter : "ResetChapter",          // 重置关卡挑战次数

    GMBuyRMBGoods: "GMBuyRMBGoods",         // 用RMB买
    CreateOrder: "CreateOrder",             // 用RMB买 平台
    WalletInfo: "WalletInfo",               // J136: số dư ví $ + cú pháp chuyển khoản

    GetLastGuide : "GetLastGuide",          // 获取最后一次引导
    SetLastGuide : "SetLastGuide",          // 设置最后一次引导
    Get : "Get",                            // 获取变量
    Set : "Set",                            // 设置变量

    DailyGet : "DailyGet",                  // 获取每天变量 (5点刷新)
    MidnightGet : "MidnightGet",            // 获取0点刷新变量

    GetChapterPerDayCountMulti : "GetChapterPerDayCountMulti",      // 关卡每日挑战次数倍数（参数关卡难度）
    HasSepcialChapterOpenInEvent : "HasSepcialChapterOpenInEvent",  // 获取特殊关卡是否在活动期间开放(参数关卡难度 返回true就不用判断周几开放，直接进去)

    CreateGroup : "CreateGroup",            // 创建公会
    SearchGroup : "SearchGroup",            // 搜索公会
    ApplyGroup : "ApplyGroup",              // 申请加入公会
    CancelApplyGroup : "CancelApplyGroup",  // 取消申请加入公会
    GroupMembers : "GroupMembers",          // 获取公会成员
    PlayerGroupInfo : "PlayerGroupInfo",    // 获取个人公会信息
    GroupApplyLogList : "GroupApplyLogList",// 公会申请列表（会长或长老看到的申请列表）
    SetGroupRole : "SetGroupRole",          // 设置成员角色,设置长老 会员等
    ExitGroup : "ExitGroup",                // 退出工会 （踢出工会发会员id，自己退出工会发自己id）
    GroupSetting : "GroupSetting",          // 设置公会属性
    AduitGroupApplyLog : "AduitGroupApplyLog",  // 审核申请
    GroupEventLogs : "GroupEventLogs",      // 公会事件日志
    Worship : "Worship",                    // 膜拜
    ReceiveWorship : "ReceiveWorship",      // 领取被膜拜奖励
    GetWorShipGold : "GetWorShipGold",      // 获取被膜拜奖励
    SetGroupNotice : "SetGroupNotice",      // 设置公会公告
    TransferBoss : "TransferBoss",          // 转让会长 只能转给长老
    SetGroupFightLineup : "SetGroupFightLineup",        // 设置公会战防守阵容
    SetGroupFightLineupEx : "SetGroupFightLineupEx",    // 设置公会战防守阵容 非公会战期间
    ExtendGroupBoss : "ExtendGroupBoss",    // 继承公会

    GetGroupHires : "GetGroupHires",        // 获取本公会所有佣兵列表
    GuildBossInfo : "GuildBossInfo",        // T183b Boss Guild
    GuildBossFight : "GuildBossFight",
    GuildBossRally : "GuildBossRally",
    GuildBossRank : "GuildBossRank",
    GuildBossRewards : "GuildBossRewards",
    GetPlayerHires : "GetPlayerHires",      // 获取玩家自己的佣兵列表
    GetPlayerHireEx : "GetPlayerHireEx",    // 获取玩家自己佣兵信息列表
    SetHire : "SetHire",                    // 设置佣兵
    RemoveHire : "RemoveHire",              // 立即归队

    PlayerTreasure : "PlayerTreasure",      // 据点初始信息
    GetAllHeroStatus : "GetAllHeroStatus",  // 获取所有英雄状态
    DugTreasure : "DugTreasure",            // 占领
    TreasureInfo : "TreasureInfo",          // 获取占领情况 阵容
    SearchTreasure : "SearchTreasure",      // 查找占领敌人
    ReviceTreasure : "ReviceTreasure",      // 获取宝藏收益
    HeroRecall : "HeroRecall",              // 将英雄从挖矿中召回
    BeforePlunderTreasure: "BeforePlunderTreasure", // 掠夺宝藏之前
    AfterPlunderTreasure : "AfterPlunderTreasure",  // 掠夺宝藏之后
    ResetTreasureLinneup : "ResetTreasureLinneup",  // 重新设置守阵容
    PlunderHistoryInfo : "PlunderHistoryInfo",      // 掠夺历史单个信息
    PlunderHistorys : "PlunderHistorys",            // 掠夺历史
    GetTreasureDropMulti : "GetTreasureDropMulti",  // 矿洞收益 倍数

    Registration : "Registration",          // 报名公会战（即宣战）
    GroupFightStatus : "GroupFightStatus",  // 获取当前公会战的状态
    OpponentInfo : "OpponentInfo",          // 获取对方公会信息
    GroupFightInfo : "GroupFightInfo",      // 获取自己公会信息
    GetHeroLineup : "GetHeroLineup",        // 获取玩家防守队伍
    BattleInfo : "BattleInfo",              // 获取双方战况信息
    GetGroupFighter : "GetGroupFighter",    // 获取个人战斗数据
    BeforeGroupFight : "BeforeGroupFight",  // 公会战战斗请求
    AfterGroupFight : "AfterGroupFight",    // 公会战结束战斗
    GroupRank : "GroupRank",                // 获取公会战排行榜
    GroupFightHistorys : "GroupFightHistorys",  // 公会战战况列表
    GroupFightHistoryInfo : "GroupFightHistoryInfo",    // 公会战斗录像查看
    GroupStatus : "GroupStatus",            // 获取公会状态
    DynamicBattleInfo : "DynamicBattleInfo",    // 更新公会战玩家状态
    HireStatusInfo : "HireStatusInfo",      // 初始化公会佣兵被雇佣列表
    HireStatus : "HireStatus",              // 及时更新公会佣兵是否被雇佣
    GetGroupResource : "GetGroupResource",  // 获取公会物资
    GetGroupInfo : "GetGroupInfo",          // 获取公会信息（主要用于上一场公会战信息）
    GetGroupLinuUp : "GetGroupLinuUp",      // 获取公会战防守阵容
    BestMatchGroups : "BestMatchGroups",    // 获取满足条件20个公会列表

    //---------- 跨服工会战
    CsGroupFightStatus : "CsGroupFightStatus", // 获取当前公会战的状态
    CsRegistration : "CsRegistration",        // 报名公会战（即宣战）
    CsOpponentInfo : "CsOpponentInfo",      // 获取对方公会信息
    CsGroupFightInfo : "CsGroupFightInfo",  // 获取自己公会信息
    CsGetHeroLineup : "CsGetHeroLineup",    // 获取玩家防守队伍
    CsBattleInfo : "CsBattleInfo",          // 获取双方战况信息
    CsGetGroupFighter : "CsGetGroupFighter",//获取个人战斗数据
    CsAfterGroupFight : "CsAfterGroupFight",//公会战结束战斗
    CsGroupRank : "CsGroupRank",            // 获取公会战排行榜
    CsGroupFightHistorys : "CsGroupFightHistorys", // 公会战战况列表
    CsGroupFightHistoryInfo : "CsGroupFightHistoryInfo",// 公会战斗录像查看
    CsGetGroupLinuUp : "CsGetGroupLinuUp",  // 获取公会战防守阵容
    CsSetGroupFightLineup : "CsSetGroupFightLineup", // 设置公会战防守阵容
    CsGetGroupInfo : "CsGetGroupInfo",      // 获取公会信息（主要用于上一场公会战信息）
    CsDynamicBattleInfo : "CsDynamicBattleInfo", //更新公会战玩家状态
    CsGroupSeasonRank : "CsGroupSeasonRank",    // 获取跨服赛季排行榜


    TaskInfo : "TaskInfo",                  // 忍者任务信息
    RefreshTask : "RefreshTask",            // 刷新忍者任务（1金币刷新 2钻石刷新）
    BeforeTaskFight : "BeforeTaskFight",    // 忍者任务开始战斗
    AfterTaskFight : "AfterTaskFight",      // 忍者任务结束战斗
    TaskSweep : "TaskSweep",                // 忍者任务一键完成

    PlayerSchoolInfo : "PlayerSchoolInfo",                      // 获取玩家忍者学院信息
    BeforeSchoolFight : "BeforeSchoolFight",                    // 忍者学院请求忍术训练战斗
    AfterSchoolFight : "AfterSchoolFight",                      // 忍者学院结束忍术训练战斗
    CompleteSchoolWithoutFight : "CompleteSchoolWithoutFight",  // 忍者学院不需要战斗的直接完成训练
    SchoolSweep : "SchoolSweep",                                // 忍者学院忍术训练 使用钻石一键完成
    Secret : "Secret",                          // 更新秘籍
    DeleteSecret : "DeleteSecret",              // 删除秘籍
    UpgradeSecret : "UpgradeSecret",            // 升级秘籍，使用的秘籍用逗号分开
    WearSecret : "WearSecret",                  // 装备秘籍 pos 1到6
    SwapSecrets : "SwapSecrets",                // T51 chuyển bí kíp giữa 2 ninja
    UnWearSecret : "UnWearSecret",              // 卸下秘籍

    PlayerTowerInfo : "PlayerTowerInfo",        // 失落之塔信息
    BeforeTowerFight : "BeforeTowerFight",      // 失落之塔开始战斗
    AfterTowerFight : "AfterTowerFight",        // 失落之塔结束战斗
    GetTowerLayer : "GetTowerLayer",            // 失落之塔获取指定层的信息
    OpenTowerBox : "OpenTowerBox",              // 失落之塔打开宝箱
    CheckTowerTime : "CheckTowerTime",          // 检查失落之塔是否在挑战时间内
    NoEndTowerInfo : "NoEndTowerInfo",          // 无尽之塔获取当前信息
    NoEndTowerRank : "NoEndTowerRank",          // 无尽之塔排行信息
    BeforeNoEndTowerFight : "BeforeNoEndTowerFight", //无尽之塔开始战斗
    AfterNoEndTowerFight : "AfterNoEndTowerFight", //无尽之塔结束战斗
    OpenNoEndTowerBox : "OpenNoEndTowerBox",    // 领取奖励
    NoEndSkipLayer : "NoEndSkipLayer",          // 跳过战斗

    Lucky:"Lucky", //开始抽奖
    LuckyInfo:"LuckyInfo", //获取抽奖信息
    LuckyLogs:"LuckyLogs", //获取获奖记录
    PlayerLuckyInfo:"PlayerLuckyInfo", //获取相应转盘消耗信息

    GetLvRewardInfo:"GetLvRewardInfo", //获取等级礼包领取情况
    GetLvReward:"GetLvReward", //获取等级礼包领取情况

    GetHeroAwakeTasks : "GetHeroAwakeTasks",    // 获取英雄觉醒任务状态
    GenerateAwakeTask : "GenerateAwakeTask",    // 刷新觉醒任务

    GMAddItem:"GMAddItem",                  // GM接口，直接获得物品
    GMAddEquip : "GMAddEquip",
    GMAddHero:"GMAddHero",                  // GM接口,直接获得伙伴
    GMAddStone:"GMAddStone",                // GM接口,直接修改钻石
    GMAddTeamExp : "GMAddTeamExp",          // GM接口,增加小队经验
    GMAddHeroExp : "GMAddHeroExp",          // GM接口,增加伙伴经验
    ReloadBaseData : "ReloadBaseData",      // GM接口，刷新基础数据
    GMAddSp:"GMAddSp",                      // GM接口,直接修改体力
    GMOnDay : "GMOnDay",                    // GM接口,直接让服务器过一天
    GMRecharge : "GMRecharge",              // GM接口，直接充值
    GMAddGold : "GMAddGold",                // GM接口，直接获得金币
    GMSetSkillCount : "GMSetSkillCount",    // GM接口，设置技能点数
    GMResetTask : "GMResetTask",            // GM接口，忍者任务刷新次数和完成次数清零
    SetGroupFightStatus : "SetGroupFightStatus",    // GM接口,改变公会战状态
    GMAddGroupResource : "GMAddGroupResource",      // GM接口，更改公会物资
    GMCompleteAllChapter : "GMCompleteAllChapter",  // GM接口，开通所有关卡
    GMResetSpecialChapter : "GMResetSpecialChapter",// GM接口，任务关卡重置（参数关卡id）
    GMSetMyGroupStatus : "GMSetMyGroupStatus",      // GM接口，设置玩家自己公会战状态（即宣战）
    GMCalDarkArenaPoint : "GMCalDarkArenaPoint",    // GM接口，获取影之竞技场点数 增加影竞技场点数(服务器一个小时增加量)
    GMSendArenaReward : "GMSendArenaReward",        // 九点发送竞技场奖励   取2个竞技场最好排名发送
    GMAddDarkArenaPoint : "GMAddDarkArenaPoint",    // GAM增加影竞技场点数的
    GMClearSecret : "GMClearSecret",                // 清除全部秘籍
    GMSetGroupStatus : "GMSetGroupStatus",          // 公会战全开
    ResetTower : "ResetTower",                      // 重置掉全部的失落之塔,每日的刷新
    ResetTowerEx : "ResetTowerEx",                  // 重置掉全部的失落之塔,每周日的刷新
    GMSendFiveStar : "GMSendFiveStar",              // GM接口，五星奖励
    GetFaceBookUrl : "GetFaceBookUrl",              // 获取Facebook 相关配置


    Check_user:"check_user",                 //SDK登录检测
    Check_anysdk_user: "check_any_sdk_user", //anysdk检测
    Check_vietnam_user: "check_vietnam_user",//越南登录检测
    RechargeSuccess:"RechargeSuccess",       //充值成功返回
    FiveStar : "FiveStar",                    // 五星奖励

    SweepSpecial: "SweepSpecial",           // 特殊副本扫荡功能
    SweepNinja: "SweepNinja",                // 忍界扫荡
    UpgradeGem:"UpgradeGem",                 // 宝石合成
    UpgradeBaMen:"UpgradeBaMen",           // 八门升级
    WearNinjaTool:"WearNinjaTool",          // 装上忍者道具
    UnWearNinjaTool:"UnWearNinjaTool",       // 卸下忍者道具
    UpgradeNinjaTool:"UpgradeNinjaTool",    // 合成忍者道具
    NinjaTool : "NinjaTool"                 // 忍者道具更新

};


var ERRORCODE = {
    SEVER_ERROR:-1,             // 服务器错误
    AUTH_FAILD:11000,           // 认证失败
    BAD_USER_STATUS:11001,      // 用户状态异常
    CREATE_ROLE:11002,          // 无角色
    SKILL_NOT_FOUND:13000,      // 非法的技能id
    SKILL_UPGRADE_FAIL:13001,   // 技能升级信息未找到(可能非法或者已经顶级)
    TEAM_NAME_VAILD:12000,      // 小组名字包含非法字符
    TEAM_NAME_EXISTS:12001,     // 小组名字重复
    GOLD_NOT_ENOUGH:12002       // 金币不足
};

// 扫荡劵
//  Netty.shared().sendPackage(SVRCMD.GMAddItem, [40010, 10000]);

// 经验书
//  Netty.shared().sendPackage(SVRCMD.GMAddItem, [10030, 10000]);

// 体力
//  Netty.shared().sendPackage(SVRCMD.GMAddGold, [-10000]);

// 增加小队经验
//    Netty.shared().sendPackage(SVRCMD.GMAddTeamExp, [1000]);

// 增加所有英雄经验
//    Netty.shared().sendPackage("GMAddHeroExp", [数量]);


//    Netty.shared().sendPackage(SVRCMD.GMSetSkillCount, [1000]);
//    Netty.shared().sendPackage(SVRCMD.GMOnDay, []);

// 改变公会战状态
//    Netty.shared().sendPackage(SVRCMD.SetGroupFightStatus, [2]);

//    Netty.shared().sendPackage(SVRCMD.GMSetMyGroupStatus, []);

//    Netty.shared().sendPackage(SVRCMD.GMAddGroupResource, [2000]);

// 开通所有关卡
//  Netty.shared().sendPackage(SVRCMD.GMCompleteAllChapter, []);


//  Netty.shared().sendPackage(SVRCMD.ReloadBaseData, []);

//  Netty.shared().sendPackage(SVRCMD.GMCalDarkArenaPoint, []);
