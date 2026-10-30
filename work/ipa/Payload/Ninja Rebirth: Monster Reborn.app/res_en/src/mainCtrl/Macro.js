/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-14
 * Time: 上午10:55
 */

var UBYTE_MAX = 256;
var USHORT_MAX = UBYTE_MAX * UBYTE_MAX;
var UINT_MAX = USHORT_MAX * USHORT_MAX;
var ULONG_MAX = UINT_MAX * UINT_MAX;

var NETTYCMD = "func_name";
var NETTYDATA = "data";
var NETTYERROR = "error";
var NETTYERRORCODE = "code";
var NETTYERRORMSG = "msg";

var LAST_RECHARGE_TIME = "LAST_RECHARGE_TIME";  // 最后充值时间
var DAILY_RECHARGE = "DAILY_RECHARGE";          // 每日充值

var REC_BATTLE_VIEW = cc.rect(0, 0, 1920, 240); //战斗场景大小
var BATTLE_POSITION = null; //战斗场景位置

var pkgReader = {
    getCmd: function(pkg) {
        return pkg[NETTYCMD];
    },
    getData: function(pkg) {
        return pkg[NETTYDATA];
    },
    getError: function(pkg) {
        return pkg[NETTYERROR];
    },
    getErrorCode: function(pkg) {
        return pkgReader.getError(pkg) ? pkgReader.getError(pkg)[NETTYERRORCODE] : null;
    },
    getErrorMsg: function(pkg) {
        return pkgReader.getError(pkg) ? pkgReader.getError(pkg)[NETTYERRORMSG] : "";
    },

    getPkgError: function(pkg) {
        var code = pkg[NETTYERROR] ? pkg[NETTYERROR][NETTYERRORCODE] : null;
        if (code)
        {
            // Prefer the server reason: legacy codes can describe a different operation.
            var message = pkgReader.getErrorMsg(pkg);
            if (typeof message === "string" && message.replace(/\s/g, "").length > 0) {
                NumUnit.prompts(message);
                return code;
            }
            switch (code)
            {
                case -1:
                    NumUnit.prompts(LANSTR.error_server + pkgReader.getErrorMsg(pkg));
                    break;
                case 11000:
                    NumUnit.prompts(LANSTR.error_11000);
                    break;
                case 11001:
                    NumUnit.prompts(LANSTR.error_11001);
                    break;
                case 11002:
                    NumUnit.prompts(LANSTR.error_11002);
                    break;
                case 11003:
                    NumUnit.prompts(LANSTR.error_11003);
                    break;
                case 11004:
                    NumUnit.prompts(LANSTR.error_11004);
                    break;
                case 12000:
                    NumUnit.prompts(LANSTR.error_12000);
                    break;
                case 12001:
                    NumUnit.prompts(LANSTR.error_12001);
                    break;
                case 12002:
                    NumUnit.prompts(LANSTR.error_12002);
                    break;
                case 12003:
                    NumUnit.prompts(LANSTR.error_12003);
                    break;
                case 12004:
                    NumUnit.prompts(LANSTR.error_12004);
                    break;
                case 12005:
                    NumUnit.prompts(LANSTR.error_12005);
                    break;
                case 12006:
                    NumUnit.prompts(LANSTR.error_12006);
                    break;
                case 12007:
                    NumUnit.prompts(LANSTR.error_12007);
                    break;
                case 12008:
                    NumUnit.prompts(LANSTR.error_12008);
                    break;
                case 12009:
                    NumUnit.prompts(LANSTR.error_12009);
                    break;
                case 12010:
                    NumUnit.prompts(LANSTR.error_12010);
                    break;
                case 12011:
                    NumUnit.prompts(LANSTR.error_12011);
                    break;
                case 12012:
                    NumUnit.prompts(LANSTR.error_12012);
                    break;
                case 13000:
                    cc.log("非法的技能id");
                    NumUnit.prompts(LANSTR.error_13000);
                    break;
                case 13001:
                    cc.log("技能升级信息未找到(可能非法或者已经顶级)");
                    NumUnit.prompts(LANSTR.error_13001);
                    break;
                case 13002:
                    NumUnit.prompts(LANSTR.error_13002);
                    break;
                case 13003:
                    NumUnit.prompts(LANSTR.error_13003);
                    break;
                case 13004:
                    NumUnit.prompts(LANSTR.error_13004);
                    break;
                case 13005:
                    NumUnit.prompts(LANSTR.error_13005);
                    break;
                case 13006:
                    NumUnit.prompts(LANSTR.error_13006);
                    break;
                case 13007:
                    NumUnit.prompts(LANSTR.error_13007);
                    break;
                case 13008:
                    NumUnit.prompts(LANSTR.error_13008);
                    break;
                case 14000:
                    NumUnit.prompts(LANSTR.error_14000);
                    break;
                case 14001:
                    NumUnit.prompts(LANSTR.error_14001);
                    break;
                case 14002:
                    NumUnit.prompts(LANSTR.error_14002);
                    break;
                case 14003:
                    NumUnit.prompts(LANSTR.error_14003);
                    break;
                case 14004:
                    NumUnit.prompts(LANSTR.error_14004);
                    break;
                case 14005:
                    NumUnit.prompts(LANSTR.error_14005);
                    break;
                case 14006:
                    NumUnit.prompts(LANSTR.error_14006);
                    break;
                case 14007:
                    NumUnit.prompts(LANSTR.error_14007);
                    cc.log("激活码渠道错误");
                    break;
                case 15000:
                    NumUnit.prompts(LANSTR.error_15000);
                    break;
                case 15001:
                    NumUnit.prompts(LANSTR.error_15001);
                    break;
                case 16000:
                    NumUnit.prompts(LANSTR.error_16000);
                    break;
                case 16001:
                    NumUnit.prompts(LANSTR.error_16001);
                    break;
                case 16002:
                    NumUnit.prompts(LANSTR.error_16002);
                    break;
                case 16003:
                    NumUnit.prompts(LANSTR.error_16003);
                    break;
                case 16004:
                    NumUnit.prompts(LANSTR.error_16004);
                    break;
                case 16005:
                    NumUnit.prompts(LANSTR.error_16005);
                    break;
                case 16006:
                    NumUnit.prompts(LANSTR.error_16006);
                    break;
                case 16007:
                    NumUnit.prompts(LANSTR.error_16007);
                    break;
                case 16008:
                    NumUnit.prompts(LANSTR.error_16008);
                    break;
                case 16009:
                    NumUnit.prompts(LANSTR.error_16009);
                    break;
                case 16010:
                    NumUnit.prompts(LANSTR.error_16010);
                    break;
                case 16011:
                    NumUnit.prompts(LANSTR.error_16011);
                    break;
                case 17000:
                    NumUnit.prompts(LANSTR.error_17000);
                    break;
                case 17001:
                    NumUnit.prompts(LANSTR.error_17001);
                    break;
                case 17002:
                    NumUnit.prompts(LANSTR.error_17002);
                    break;
                case 17003:
                    NumUnit.prompts(LANSTR.error_17003);
                    break;
                case 18000:
                    NumUnit.prompts(LANSTR.error_18000);
                    break;
                case 18001:
                    NumUnit.prompts(LANSTR.error_18001);
                    break;
                case 18002:
                    NumUnit.prompts(LANSTR.error_18002);
                    break;
                case 18003:
                    NumUnit.prompts(LANSTR.error_18003);
                    break;
                case 18004:
                    NumUnit.prompts(LANSTR.error_18004);
                    break;
                case 18005:
                    NumUnit.prompts(LANSTR.error_18005);
                    break;
                case 18006:
                    NumUnit.prompts(LANSTR.error_18006);
                    break;
                case 18007:
                case 18008:
                    NumUnit.prompts(LANSTR.error_common_fight_skill);
                    break;
                case 18009:
                    NumUnit.prompts(LANSTR.error_18009);
                    break;
                case 19000:
                    NumUnit.prompts(LANSTR.error_19000);
                    break;
                case 19001:
                    NumUnit.prompts(LANSTR.error_19001);
                    break;
                case 19002:
                    NumUnit.prompts(LANSTR.error_19002);
                    break;
                case 20000:
                    NumUnit.prompts(LANSTR.error_20000);
                    break;
                case 20001:
                    NumUnit.prompts(LANSTR.error_20001);
                    break;
                case 20002:
                    NumUnit.prompts(LANSTR.error_20002);
                    break;
                case 20003:
                    NumUnit.prompts(LANSTR.error_20003);
                    break;
                case 20004:
                    NumUnit.prompts(LANSTR.error_20004);
                    break;
                case 20005:
                    NumUnit.prompts(LANSTR.error_20005);
                    break;
                case 20006:
                    NumUnit.prompts(LANSTR.error_20006);
                    break;
                case 20007:
                    NumUnit.prompts(LANSTR.error_20007);
                    break;
                case 20008:
                    NumUnit.prompts(LANSTR.error_20008);
                    break;
                case 20009:
                    NumUnit.prompts(LANSTR.error_65010);
                    break;
                case 20010:
                    NumUnit.prompts(LANSTR.error_20010);
                    break;
                case 20012:
                    NumUnit.prompts(LANSTR.error_20012);
                    break;
                case 21000:
                    NumUnit.prompts(LANSTR.error_21000);
                    break;
                case 21001:
                    NumUnit.prompts(LANSTR.error_21001);
                    break;
                case 21002:
                    NumUnit.prompts(LANSTR.error_21002);
                    break;
                case 21003:
                    NumUnit.prompts(LANSTR.error_21003);
                    break;
                case 21004:
                    NumUnit.prompts(LANSTR.error_21004);
                    break;
                case 21005:
                    cc.log("购买商店物品失败，可能是价格类型错误");
                    NumUnit.prompts(LANSTR.error_21005);
                    break;
                case 21006:
                    NumUnit.prompts(LANSTR.error_21006);
                    break;
                case 22000:
                    NumUnit.prompts(LANSTR.error_22000);
                    break;
                case 22001:
                    NumUnit.prompts(LANSTR.error_22001);
                    break;
                case 22002:
                    NumUnit.prompts(LANSTR.error_22002);
                    break;
                case 22003:
                    NumUnit.prompts(LANSTR.error_22003);
                    break;
                case 22004:
                    NumUnit.prompts(LANSTR.error_22004);
                    break;
                case 22005:
                    NumUnit.prompts(LANSTR.error_22005);
                    break;
                case 22006:
                    NumUnit.prompts(LANSTR.error_22006);
                    break;
                case 22007:
                    NumUnit.prompts(LANSTR.error_22007);
                    break;
                case 22008:
                    NumUnit.prompts(LANSTR.error_22008);
                    break;
                case 22009:
                    NumUnit.prompts(LANSTR.error_common_level_limit);
                    break;
                case 22010:
                    NumUnit.prompts(LANSTR.error_22010);
                    break;
                case 23000:
                    NumUnit.prompts(LANSTR.error_23000);
                    break;
                case 23001:
                    NumUnit.prompts(LANSTR.error_23001);
                    break;
                case 23002:
                    NumUnit.prompts(LANSTR.error_23002);
                    break;
                case 24000:
                    NumUnit.prompts(LANSTR.error_24000);
                    break;
                case 24001:
                    NumUnit.prompts(LANSTR.error_24001);
                    break;
                case 24002:
                    NumUnit.prompts(LANSTR.error_24002);
                    break;
                case 25000:
                    NumUnit.prompts(LANSTR.error_25000);
                    break;
                case 25001:
                    NumUnit.prompts(LANSTR.error_25001);
                    break;
                case 25002:
                    NumUnit.prompts(LANSTR.error_25002);
                    break;
                case 25003:
                    NumUnit.prompts(LANSTR.error_25003);
                    break;
                case 25004:
                    NumUnit.prompts(LANSTR.error_25004);
                    break;
                case 25005:
                    NumUnit.prompts(LANSTR.error_25005);
                    break;
                case 26000:
                    NumUnit.prompts(LANSTR.error_26000);
                    break;
                case 26001:
                    NumUnit.prompts(LANSTR.error_26001);
                    break;
                case 26002:
                    NumUnit.prompts(LANSTR.error_26002);
                    cc.log("消息里面的宝箱没有找到");
                    break;
                case 27000:
                    NumUnit.prompts(LANSTR.error_27000);
                    break;
                case 27001:
                    NumUnit.prompts(LANSTR.error_27001);
                    break;
                case 27002:
                    NumUnit.prompts(LANSTR.error_27002);
                    break;
                case 27003:
                    NumUnit.prompts(LANSTR.error_27003);
                    break;
                case 27004:
                    NumUnit.prompts(LANSTR.error_27004);
                    break;
                case 27005:
                    NumUnit.prompts(LANSTR.error_27005);
                    break;
                case 27006:
                    NumUnit.prompts(LANSTR.error_27006);
                    break;
                case 27007:
                    NumUnit.prompts(LANSTR.error_27007);
                    break;
                case 27008:
                    var limitString = cc.formatStr(LANSTR.ChatPrivateView_leveldao, ConfigGlobalVar.CHAT_OPEN_LV);
                    NumUnit.prompts(limitString);
                    break;
                case 27009:
                    var limitString = cc.formatStr(LANSTR.ChatPrivateView_charge, ConfigGlobalVar.CHAT_OPEN_CHARGE);
                    NumUnit.prompts(limitString);
                    break;
                case 27010:
                    // 禁言
                    var msg = pkgReader.getErrorMsg(pkg)
                    msg = NumUnit.getTimeDesc(parseInt(msg) * 1000)
                    var limitString = cc.formatStr(LANSTR.ChatLimit, msg);
                    NumUnit.prompts(limitString);
                    break;
                case 27011:
                    // 永久禁言
                    NumUnit.prompts(LANSTR.ChatLimitForever);
                    break;
                case 28000:
                    NumUnit.prompts(LANSTR.error_28000);
                    break;
                case 28001:
                    NumUnit.prompts(LANSTR.error_28001);
                    break;
                case 28002:
                    NumUnit.prompts(LANSTR.error_28002);
                    break;
                case 28003:
                    NumUnit.prompts(LANSTR.error_28003);
                    break;
                case 28004:
                    NumUnit.prompts(LANSTR.error_28004);
                    break;
                case 28005:
                    NumUnit.prompts(LANSTR.error_28005);
                    break;
                case 28006:
                    NumUnit.prompts(LANSTR.error_28006);
                    break;
                case 28007:
                    NumUnit.prompts(LANSTR.error_28007);
                    break;
                case 28008:
                    NumUnit.prompts(LANSTR.error_28008);
                    break;
                case 28009:
                    NumUnit.prompts(LANSTR.error_28009);
                    break;
                case 28010:
                    NumUnit.prompts(LANSTR.error_28010);
                    break;
                case 28011:
                    NumUnit.prompts(LANSTR.error_28011);
                    break;
                case 28012:
                    NumUnit.prompts(LANSTR.error_28012);
                    break;
                case 28013:
                    NumUnit.prompts(LANSTR.error_28013);
                    break;
                case 28014:
                    NumUnit.prompts(LANSTR.error_28014);
                    break;
                case 28015:
                    NumUnit.prompts(LANSTR.error_28015);
                    break;
                case 28016:
                    NumUnit.prompts(LANSTR.error_28016);
                    break;
                case 28017:
                    NumUnit.prompts(LANSTR.error_28017);
                    break;
                case 28018:
                    NumUnit.prompts(LANSTR.error_28018);
                    break;
                case 28019:
                    NumUnit.prompts(LANSTR.error_28019);
                    break;
                case 28020:
                    NumUnit.prompts(LANSTR.error_28020);
                    break;
                case 28021:
                    NumUnit.prompts(LANSTR.error_28021);
                    break;
                case 28022:
                    NumUnit.prompts(LANSTR.error_28022);
                    break;
                case 28023:
                    NumUnit.prompts(LANSTR.error_28023);
                    break;
                case 28024:
                    NumUnit.prompts(LANSTR.error_28024);
                    break;
                case 28025:
                    var txt_28025 = cc.formatStr(LANSTR.error_28025, ConfigGlobalVar.GROUP_BOSS_EXTEND_DAY);
                    NumUnit.prompts(txt_28025);
                    break;
                case 28026:
                    NumUnit.prompts(LANSTR.error_28026);
                    break;
                case 28027:
                    NumUnit.prompts(LANSTR.error_28027);
                    break;
                case 29000:
                    NumUnit.prompts(LANSTR.error_29000);
                    break;
                case 29001:
                    NumUnit.prompts(LANSTR.error_29001);
                    break;
                case 29002:
                    NumUnit.prompts(LANSTR.error_29002);
                    cc.log("宝藏未找到");
                    break;
                case 29003:
                    NumUnit.prompts(LANSTR.error_29003);
                    break;
                case 29004:
                    NumUnit.prompts(LANSTR.error_29004);
                    break;
                case 29005:
                    NumUnit.prompts(LANSTR.error_29005);
                    break;
                case 29006:
                    NumUnit.prompts(LANSTR.error_29006);
                    break;
                case 29007:
                    NumUnit.prompts(LANSTR.error_29007);
                    cc.log("宝藏没成熟");
                    break;
                case 29008:
                    NumUnit.prompts(LANSTR.error_29008);
                    break;
                case 30000:
                    NumUnit.prompts(LANSTR.error_30000);
                    break;
                case 30001:
                    NumUnit.prompts(LANSTR.error_30001);
                    break;
                case 30002:
                    NumUnit.prompts(LANSTR.error_30002);
                    break;
                case 30003:
                    NumUnit.prompts(LANSTR.error_30003);
                    break;
                case 30004:
                    NumUnit.prompts(LANSTR.error_30004);
                    break;
                case 30005:
                    NumUnit.prompts(LANSTR.error_30005);
                    break;
                case 30006:
                    NumUnit.prompts(LANSTR.error_30006);
                    break;
                case 30007:
                    NumUnit.prompts(LANSTR.error_30007);
                    break;
                case 30008:
                    NumUnit.prompts(LANSTR.error_30008);
                    break;
                case 30009:
                    NumUnit.prompts(LANSTR.error_30009);
                    break;
                case 30010:
                    NumUnit.prompts(LANSTR.error_30010);
                    break;
                case 30011:
                    NumUnit.prompts(LANSTR.error_30011);
                    break;
                case 40000:
                    NumUnit.prompts(LANSTR.error_40000);
                    break;
                case 40001:
                    NumUnit.prompts(LANSTR.error_40001);
                    break;
                case 40002:
                    NumUnit.prompts(LANSTR.error_40002);
                    break;
                case 40003:
                    NumUnit.prompts(LANSTR.error_40003);
                    break;
                case 40004:
                    NumUnit.prompts(LANSTR.error_40004);
                    break;
                case 40005:
                    NumUnit.prompts(LANSTR.error_40005);
                    break;
                case 40006:
                    NumUnit.prompts(LANSTR.error_40006);
                    break;
                case 40007:
                    NumUnit.prompts(LANSTR.error_40007);
                    break;
                case 40008:
                    NumUnit.prompts(LANSTR.error_40008);
                    break;
                case 40009:
                    NumUnit.prompts(LANSTR.error_40009);
                    break;
                case 40010:
                    NumUnit.prompts(LANSTR.error_40010);
                    break;
                case 41000:
                    NumUnit.prompts(LANSTR.error_41000);
                    break;
                case 41001:
                    NumUnit.prompts(LANSTR.error_41001);
                    break;
                case 41002:
                    NumUnit.prompts(LANSTR.error_41002);
                    break;
                case 41003:
                    NumUnit.prompts(LANSTR.error_41003);
                    break;
                case 41004:
                    NumUnit.prompts(LANSTR.error_41004);
                    break;
                case 41005:
                    NumUnit.prompts(LANSTR.error_41005);
                    break;
                case 42000:
                    NumUnit.prompts(LANSTR.error_42000);
                    break;
                case 42001:
                    NumUnit.prompts(LANSTR.error_42001);
                    break;
                case 42002:
                    NumUnit.prompts(LANSTR.error_42002);
                    break;
                case 42003:
                    NumUnit.prompts(LANSTR.error_42003);
                    break;
                case 43000:
                    NumUnit.prompts(LANSTR.error_43000);
                    break;
                case 43001:
                    NumUnit.prompts(LANSTR.error_43001);
                    break;
                case 43002:
                    NumUnit.prompts(LANSTR.error_43002);
                    break;
                case 43003:
                    NumUnit.prompts(LANSTR.error_43003);
                    break;
                case 43004:
                    NumUnit.prompts(LANSTR.error_43004);
                    break;
                case 43005:
                    NumUnit.prompts(LANSTR.error_43005);
                    break;
                case 44000:
                    NumUnit.prompts(LANSTR.error_44000);
                    break;
                case 44001:
                    NumUnit.prompts(LANSTR.error_44001);
                    break;
                case 44002:
                    NumUnit.prompts(LANSTR.error_44002);
                    break;
                case 44003:
                    NumUnit.prompts(LANSTR.error_44003);
                    break;
                case 44004:
                    NumUnit.prompts(LANSTR.error_44004);
                    break;
                case 44005:
                    NumUnit.prompts(LANSTR.error_44005);
                    break;
                case 44006:
                    NumUnit.prompts(LANSTR.error_common_level_limit);
                    break;
                case 44007:
                    NumUnit.prompts(LANSTR.error_44007);
                    break;
                case 44009:
                    NumUnit.prompts(LANSTR.error_44009);
                    break;
                case 45000:
                    NumUnit.prompts(LANSTR.error_45000);
                    break;
                case 45001:
                    NumUnit.prompts(LANSTR.error_45001);
                    break;
                case 45002:
                    NumUnit.prompts(LANSTR.error_45002);
                    break;
                case 45003:
                    NumUnit.prompts(LANSTR.error_45003);
                    break;
                case 45004:
                    NumUnit.prompts(LANSTR.error_45004);
                    break;
                case 45005:
                    NumUnit.prompts(LANSTR.error_45005);
                    break;
                case 45006:
                    NumUnit.prompts(LANSTR.error_45006);
                    break;
                case 45007:
                    NumUnit.prompts(LANSTR.error_45007);
                    break;
                case 45008:
                    NumUnit.prompts(LANSTR.error_45008);
                    break;
                case 45009:
                    NumUnit.prompts(LANSTR.error_45009);
                    break;
                case 45010:
                    NumUnit.prompts(LANSTR.error_45010);
                    break;
                case 45011:
                    NumUnit.prompts(LANSTR.error_45011);
                    break;
                case 45012:
                    NumUnit.prompts(LANSTR.error_45012);
                    break;
                case 45013:
                    NumUnit.prompts(LANSTR.error_45013);
                    break;
                case 45014:
                    NumUnit.prompts(LANSTR.error_common_level_limit);
                    break;
                case 45015:
                    NumUnit.prompts(LANSTR.error_45015);
                    break;
                case 60000:
                    NumUnit.prompts(LANSTR.error_60000);
                    break;
                case 60001:
                    NumUnit.prompts(LANSTR.error_60001);
                    break;
                case 60002:
                    NumUnit.prompts(LANSTR.error_60002);
                    break;
                case 90000:
                    NumUnit.prompts(LANSTR.error_90000);
                    break;
                case 90001:
                    NumUnit.prompts(LANSTR.error_90001);
                    break;
                case 90002:
                    NumUnit.prompts(LANSTR.error_90002);
                    break;
                case 13009:
                    NumUnit.prompts(LANSTR.error_13009);
                    break;
                case 65000:
                    NumUnit.prompts(LANSTR.error_20000);
                    break;
                case 65001:
                    NumUnit.prompts(LANSTR.error_20001);
                    break;
                case 65002:
                    NumUnit.prompts(LANSTR.error_20002);
                    break;
                case 65003:
                    NumUnit.prompts(LANSTR.error_20003);
                    break;
                case 65004:
                    NumUnit.prompts(LANSTR.error_20004);
                    break;
                case 65005:
                    NumUnit.prompts(LANSTR.error_20005);
                    break;
                case 65006:
                    NumUnit.prompts(LANSTR.error_20006);
                    break;
                case 65007:
                    NumUnit.prompts(LANSTR.error_20007);
                    break;
                case 65008:
                    NumUnit.prompts(LANSTR.error_20008);
                    break;
                case 50000:
                    NumUnit.prompts(LANSTR.error_50000);
                    break;
                case 65011:
                    NumUnit.prompts(LANSTR.error_65011);
                    break;
                case 65009:
                    NumUnit.prompts(LANSTR.error_65009);
                    break;
                case 65010:
                    NumUnit.prompts(LANSTR.error_65010);
                    break;
                case 65014:
                    NumUnit.prompts(LANSTR.error_65014);
                    break;
                case 16012:
                    NumUnit.prompts(LANSTR.error_16012);
                    break;
                case 16013:
                    NumUnit.prompts(LANSTR.error_16013);
                    break;
                case 50000:
                    NumUnit.prompts(LANSTR.error_50000);
                    break;
                case 50001:
                    NumUnit.prompts(LANSTR.error_50001);
                    break;
                case 50002:
                    NumUnit.prompts(LANSTR.error_50002);
                    break;
                case 50003:
                    NumUnit.prompts(LANSTR.error_50003);
                    break;
                case 50004:
                    NumUnit.prompts(LANSTR.error_50004);
                    break;
                case 50005:
                    NumUnit.prompts(LANSTR.error_common_level_limit);
                    break;
                case 52000:
                    NumUnit.prompts(LANSTR.error_52000);
                    break;
                case 44008:
                    NumUnit.prompts(LANSTR.error_44008);
                    break;
                case 30012:
                    NumUnit.prompts(LANSTR.error_30012);
                    break;
                case 68000:
                case 68001:
                case 68002:
                case 68003:
                    NumUnit.prompts(LANSTR.error_68000);
                    break;
                case 68005:
                case 68006:
                    NumUnit.prompts(LANSTR.error_15000);
                    break;
                case 80008:
                    NumUnit.prompts(LANSTR.error_80008);
                    break;
                case 70000:
                    NumUnit.prompts(LANSTR.error_70000);
                    break;
                case 70005:
                    NumUnit.prompts(LANSTR.error_common_level_limit);
                    break;
                case 80000:
                    NumUnit.prompts(LANSTR.error_80000);
                    break;
                case 80001:
                    NumUnit.prompts(LANSTR.error_80001);
                    break;
                case 80005:
                    NumUnit.prompts(LANSTR.error_common_level_limit);
                    break;
                case 13010:
                    NumUnit.prompts(LANSTR.error_13010);
                    break;

                default:
                    if (pkg && pkg.error && pkg.error.msg && pkg.error.msg.length > 0)
                    {
                        NumUnit.prompts(pkg.error.msg)
                    } else
                    {
                        NumUnit.prompts(LANSTR.error_default + code);
                    }
                    break;
            }

            return code;
        }

        return null;
    }
}
