/**
 * Created by Administrator on 2014/12/3.
 */

var Activity = cc.Class.extend({

    id:0,
    types:0,
    from_time:0,
    to_time:0,
    kind:0,             // 种类
    sort:0,             // 优先级
    process:0,          // 当前进度
    name:"",            // 标题
    title:"",           // 标题（左）
    intro:"",           // 内容（上）
    intro2:"",          // 内容（下）
    conditions:"",      // 活动条件
    items:null,
    items_need:null,    // 需要物品(类型15)
    items_count:null,   // 需要物品数量(纯计算用，为重复用)
    exchange_times:0,   // 兑换次数(类型15)
    exchange_vip:0,     // 兑换需VIP(类型15)
    award_desc:"",
    is_global:0,        // 是全服的 1


    ctor:function(data) {
        this.id = data.id;
        this.types = data.types;
        this.from_time = data.from_time;
        this.to_time = data.to_time;
        this.sort = data.sort;
        this.kind = data.kind;
        var rawTitle = data.title || "";
        var rawContent = data.content || "";
        if (typeof LANSTR !== "undefined" && LANSTR.language === "vn") {
            rawTitle = Activity.localizeTitle(rawTitle);
            rawContent = Activity.localizeContent(rawContent);
        }

        var index = rawTitle.indexOf(";");
        if(index <= 0)
            index = rawTitle.length;
        this.title = rawTitle.substr(0, index);
        this.name = rawTitle.replace(/;/ig, "\n");
        var intros = rawContent.split("<>");
        this.intro = intros[0].replace(/;/ig, "\n");
        if(intros[1])
            this.intro2 = intros[1].replace(/;/ig, "\n");
        else
            this.intro2 = "";

        this.conditions = data.conditions;
        this.items_need = [];
        this.items_count = [];
        this.is_global = data.is_global;

        // 兑换类型
        if(this.types == ActiveView.TYPE_ITEM_EXCHANGE) {
            var need = data.conditions.split(";");
            this.exchange_times = parseInt(need[0]);
            this.exchange_vip = parseInt(need[1]);
            var item_need = need[2].split("-");

            for(var j in item_need) {
                var n = item_need[j].split(",");
                var nd = {};
                var kd = {};
                nd.type = kd.type = parseInt(n[0]);
                nd.item_id = kd.item_id = parseInt(n[1]);
                nd.amount = kd.amount = parseInt(n[2]);
                this.items_need.push(nd);

                var isSame = false;
                for(var k in this.items_count) {
                    if(this.items_count[k].type == kd.type && this.items_count[k].item_id == kd.item_id) {
                        this.items_count[k].amount += kd.amount;
                        isSame = true;
                        break ;
                    }
                }
                if(!isSame) {
                    this.items_count.push(kd);
                }
            }
        }

        this.process = 0;
        this.award_desc = "";

        if(!data.items || data.items.length <= 0)
            return ;

        this.items = [];
        var item = data.items.split("-");
        for(var i in item) {
            var m = item[i].split(",");
            var md = {};
            md.type = parseInt(m[0]);
            md.item_id = parseInt(m[1]);
            md.amount = parseInt(m[2]);
            this.items.push(md);
        }
    }
});



// 获取进度(兑换类型 15)
Activity.getProcess = function(data) {
    var item = null;
    if(data.type == ActiveItem.TYPE_ITEM)
    {
        item = Config.item[data.item_id];
        if(gamePlayer.findItemNum(item.id) >= data.amount)
            return true ;
    }
    else if(data.type == ActiveItem.TYPE_EQUIP)    // 忍术（装备）
    {
        item = Config.equip[data.item_id];
        if(gamePlayer.findEquipNum(item.id) >= data.amount)
            return true ;
    }
    else if(data.type == ActiveItem.TYPE_GOLD)     // 金币
    {
        if(gamePlayer.gold >= data.amount)
            return true ;
    }
    else if(data.type == ActiveItem.TYPE_STONE)    // 钻石
    {
        if(gamePlayer.stone >= data.amount)
            return true ;
    }
    else if(data.type == ActiveItem.TYPE_SP)        // 体力
    {
        if(gamePlayer.sp >= data.amount)
            return true ;
    }

    return false;
};

// 获取物品名字(兑换类型 15)
Activity.getItemName = function(data) {
    var item = null;
    var str = "";
    if(data.type == ActiveItem.TYPE_ITEM)
    {
        item = Config.item[data.item_id];
        str = item.name + " ×" + data.amount;
    }
    else if(data.type == ActiveItem.TYPE_EQUIP)    // 忍术（装备）
    {
        item = Config.equip[data.item_id];
        str = item.name + " ×" + data.amount;
    }
    else if(data.type == ActiveItem.TYPE_GOLD)     // 金币
    {
        str = LANSTR.gold + " ×" + data.amount;
    }
    else if(data.type == ActiveItem.TYPE_STONE)    // 钻石
    {
        str = LANSTR.stone + " ×" + data.amount;
    }
    else if(data.type == ActiveItem.TYPE_SP)        // 体力
    {
        str = LANSTR.sp + " ×" + data.amount;
    }

    return str;
};

// 获取图片
Activity.getImage = function(data, xx, yy, targe) {
    var item = null;
    var img = null;

    if(data.type == ActiveItem.TYPE_ITEM)
    {
        item = Config.item[data.item_id];
        if(!item)
            return null ;
        if(item.item_type == ITEMTYPE_SOUL)         // 英雄魂魄
        {
            img = NumUnit.initClippingImage(xx, yy, "#head_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, targe);
            NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_hun, img);
        }
        else if(item.item_type == ITEMTYPE_CHIP)    // 忍术碎片
        {
            img = NumUnit.initClippingImage(xx, yy, "#equip_" + item.icon_id + ".jpg", "#bag_hun_iconlevel_" + item.quality + ".png", UiRes.hun_mask, targe);
            NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_piece, img);
        }
        else    // 道具
        {
            img = NumUnit.initImageTwo(xx, yy, "#item_" + item.icon_id + ".jpg", "#item_frame_" + item.quality + ".png", targe);
        }
        img.setScale(0.5);
    }
    else if(data.type == ActiveItem.TYPE_EQUIP)    // 忍术（装备）
    {
        item = Config.equip[data.item_id];
        if(!item)
            return null ;
        img = NumUnit.initImageTwo(xx, yy, "#equip_" + item.img_id + ".jpg", "#item_frame_" + item.quality + ".png", targe);
        img.setScale(0.5);
    }
    else if(data.type == ActiveItem.TYPE_GOLD)     // 金币
    {
        img = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_GOLD), targe);
        img.setScale(0.6);
    }
    else if(data.type == ActiveItem.TYPE_STONE)    // 钻石
    {
        img = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_STONE), targe);
        img.setScale(0.6);
    }
    else if(data.type == ActiveItem.TYPE_SP)        // 体力
    {
        img = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SP), targe);
        img.setScale(0.6);
    }
    else if(data.type == ActiveItem.TYPE_UNION)     //公会点
    {
        img = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_UNION), targe);
        img.setScale(1);
    }
    else if(data.type == ActiveItem.TYPE_PK)        //竞技场点数
    {
        img = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_PK), targe);
        img.setScale(1);
    }
    else if(data.type == ActiveItem.TYPE_PK2)       //影之竞技场
    {
        img = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_SHADOW), targe);
        img.setScale(1);
    }
    else if(data.type == ActiveItem.TYPE_WORLD)     //忍界点
    {
        img = NumUnit.initImage(xx, yy, ConfigGoods2.getTexture(ConfigGoods2.PRICE_WAR), targe);
        img.setScale(1);
    }
    if(img)
        NumUnit.initLabel(img.x + 30, img.y, targe, 24, "×" + data.amount, null, null, 0,0,0,0.5);

    return img;
};


// 转换 由服务器下发的名字
Activity.getItemName2 = function(intro) {
    var txt = "";
    if (intro.indexOf("{3}") >= 0)
        txt = intro.replace(/\{3\} /ig, LANSTR.gold);
    else if (intro.indexOf("{4}") >= 0)
        txt = intro.replace(/\{4\} /ig, LANSTR.stone);
    else if (intro.indexOf("{5}") >= 0)
        txt = intro.replace(/\{5\} /ig, LANSTR.sp);
    else if (intro.indexOf("{6}") >= 0)
        txt = intro.replace(/\{6\} /ig, LANSTR.ninjacoin);
    else if (intro.indexOf("{7}") >= 0)
        txt = intro.replace(/\{7\} /ig, LANSTR.shadowcoin);
    else if (intro.indexOf("{8}") >= 0)
        txt = intro.replace(/\{8\} /ig, LANSTR.warcoin);
    else if (intro.indexOf("{9}") >= 0)
        txt = intro.replace(/\{9\} /ig, LANSTR.unioncoin);
    else if (intro.indexOf("{10}") >= 0)
        txt = intro.replace(/\{10\} /ig, LANSTR.GiftView_teamexp);
    else
        txt = LANSTR.item + " " + intro;

    txt = txt.replace(/\*/ig, "×");

    return txt;
};

Activity.localizeTitle = function(str) {
    if (!str) return "";
    var map = {
        "First Top-Up": "Nạp Lần Đầu",
        "First Recharge": "Nạp Lần Đầu",
        "Daily Recharge": "Nạp Mỗi Ngày",
        "Cumulative Recharge": "Nạp Tích Lũy",
        "Recharge Rebate": "Hoàn Trả Nạp",
        "Level Up": "Đua Cấp",
        "Combat Power": "Đua Lực Chiến",
        "Arena Ranking": "Đấu Trường",
        "Daily Sign-In": "Điểm Danh",
        "Accumulated Sign-In": "Điểm Danh Tháng",
        "Stamina Feast": "Tiệc Thể Lực",
        "Lucky Wheel": "Vòng Quay",
        "Item Exchange": "Đổi Thưởng",
        "Mystery Shop": "Tiệm Thần Bí",
        "Guild War": "Chiến Bang",
        "Word Collection": "Thu Thập Chữ",
        "Drop Double": "Nhân Đôi Rơi",
        "Diamond Consumption": "Tiêu Kim Cương",
        "Gold Consumption": "Tiêu Vàng",
        "Ninja Recruit": "Chiêu Mộ",
        "Tailed Beast Taming": "Thu Phục Vĩ Thú",
        "Tower Challenge": "Leo Tháp",
        "World Boss": "Boss Thế Giới"
    };
    for (var k in map) {
        if (str.indexOf(k) !== -1) {
            str = str.split(k).join(map[k]);
        }
    }
    return str;
};

Activity.localizeContent = function(str) {
    if (!str) return "";
    var map = {
        "Recharge any amount": "Nạp mệnh giá bất kỳ",
        "Recharge accumulated": "Nạp tích lũy",
        "Reach Level": "Đạt cấp độ",
        "Reach VIP": "Đạt cấp VIP",
        "Log in daily": "Đăng nhập mỗi ngày",
        "Single Recharge": "Nạp Đơn",
        "Spend Diamonds": "Tiêu Kim Cương",
        "Spend Gold": "Tiêu Vàng"
    };
    for (var k in map) {
        if (str.indexOf(k) !== -1) {
            str = str.split(k).join(map[k]);
        }
    }
    return str;
};