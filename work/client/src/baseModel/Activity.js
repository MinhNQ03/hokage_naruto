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
        this.pack_usd = Number(data.pack_usd) || 0; // J396: giá gói mở mốc Single Recharge — ActiveView xếp mốc theo giá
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

// 奖励行的“种类”表：三套编号各一张（MỘT chỗ cho mỗi bảng số hiệu, KHÔNG đoán trong màn hình）。
//   active = ActiveItem.js:184-196 (hoạt động/sự kiện, vòng quay, battle pass, thư, giftcode)
//   task   = honor/RewardPopup.js:44-55 (điểm danh, nhiệm vụ ngày, thành tựu — TaskReward)
//   box    = baseConfig/ConfigBoxDrop.js:6-20 (mọi dòng box_drop, rương sao, rương tháp)
// Gói tin của server CHỈ có {type,item_id,amount} — không có trường tên/ảnh nào; màn nào cần chữ hay
// hình của một dòng thưởng thì gọi hai hàm dưới đây (bug #125: ô thưởng Battle Pass in "undefined" vì
// màn tự đọc `reward.name`, một trường server không hề gửi, rồi tra `Config.item[itemId]` với itemId=0).
var REWARD_KIND = {
    active: {
        1: "item", 2: "equip", 3: "gold", 4: "stone", 5: "sp", 6: "arena",
        7: "shadow", 8: "war", 9: "union", 10: "teamexp", 11: "csshadow", 12: "tool"
    },
    task: {
        1: "item", 2: "equip", 3: "teamexp", 4: "gold", 5: "stone", 6: "item",
        7: "chip", 8: "sp", 9: "union", 10: "vipexp"
    },
    box: {
        1: "item", 2: "equip", 3: "hero", 4: "gold", 5: "stone", 6: "item",
        7: "chip", 8: "war", 9: "arena", 10: "sp", 11: "shadow", 12: "vipexp", 13: "tool"
    }
};

// J288: id ĐỘNG (khung avatar 901..903 / avatar 9001..9004) — KHÔNG có dòng ConfigData.item nhưng LÀ
// quà thật của sự kiện (server lưu thẳng trong `rewards`, nhận thưởng mở quyền vĩnh viễn). Tên + ảnh
// đọc từ BẢNG CHUNG LbReward.CFG (baseModel/Player.js — cùng nguồn với màn Đổi khung/avatar, không chép
// tay). Ảnh là ALIAS "#item_903.png"/"#head_9001.jpg" do LbReward.ensure() tạo từ sheet lb_frames/
// lb_avatars ⇒ ô quà vẽ đúng hình khung động như mọi ô quà khác.
Activity.lbCfgOf = function(id) {
    var n = Number(id);
    if(!n || typeof LbReward === "undefined" || !LbReward._cfgOf)
        return null;
    return LbReward._cfgOf("frame", n) || LbReward._cfgOf("head", n) || null;
};
Activity.lbName = function(cfg) {
    return cfg ? (cfg.kind === "frame" ? "Khung động " : "Avatar động ") + cfg.name : "";
};

// 名字：钱/点/经验用多语言串（LANSTR.*，giống ConfigGoods2.getPriceName），vật phẩm/trang bị/ninja/
// nhẫn cụ lấy `name` trong ConfigData.
Activity.getRewardName = function(data, numbering) {
    var kind = REWARD_KIND[numbering || "active"][Number(data && data.type)];
    var id = data && data.item_id, row = null;
    if(!kind)
        return "";
    if(kind == "item") { row = Config.item[id]; return row ? row.name : Activity.lbName(Activity.lbCfgOf(id)); }
    if(kind == "chip") { row = Config.item[id] || Config.equip[id]; return row ? row.name : ""; }
    if(kind == "equip") { row = Config.equip[id]; return row ? row.name : ""; }
    if(kind == "hero") { row = Config.hero[id]; return row ? row.name : ""; }
    if(kind == "tool") { row = Config.ninja_tool[id]; return row ? row.name : ""; }
    if(kind == "gold") return LANSTR.gold;
    if(kind == "stone") return LANSTR.stone;
    if(kind == "sp") return LANSTR.sp;
    if(kind == "arena") return LANSTR.ninjacoin;
    if(kind == "shadow") return LANSTR.shadowcoin;
    if(kind == "war") return LANSTR.warcoin;
    if(kind == "union") return LANSTR.unioncoin;
    if(kind == "teamexp") return LANSTR.GiftView_teamexp;
    if(kind == "csshadow") return LANSTR.csshadowcoin;
    if(kind == "vipexp") return LANSTR.VipExp;
    return "";
};

// 图：trả TÊN FILE ảnh (màn tự tạo sprite theo khung của nó); null = id không có trong config ⇒ màn
// phải bỏ ô ảnh, KHÔNG vẽ ô trống. Ảnh tiền/điểm lấy từ ConfigGoods2.getTexture (bảng PRICE_*), đúng
// như ConfigGoods2.getPriceName/getTexture và RewardPopup.getIcon.
Activity.getItemIcon = function(data, numbering) {
    var kind = REWARD_KIND[numbering || "active"][Number(data && data.type)];
    var id = data && data.item_id, row = null;
    if(!kind)
        return null;
    if(kind == "item" || kind == "chip")
    {
        row = Config.item[id] || (kind == "chip" ? Config.equip[id] : null);
        if(!row)
        {
            // J288: quà là khung/avatar ĐỘNG ⇒ ảnh alias của LbReward (ensure nạp alias 1 lần; bảng ảnh
            // chưa có ⇒ null, màn bỏ ô ảnh như luật cũ).
            var lbc = Activity.lbCfgOf(id);
            if(!lbc || !LbReward.ensure(lbc.kind, lbc.id))
                return null;
            return "#" + lbc.alias;
        }
        if(row.icon_id === undefined)                       // Config.equip của "mảnh"
            return "#equip_" + row.img_id + ".jpg";
        if(row.item_type == ITEMTYPE_SOUL)                  // 英雄魂魄
            return "#head_" + row.icon_id + ".jpg";
        if(row.item_type == ITEMTYPE_CHIP)                  // 忍术碎片
            return "#equip_" + row.icon_id + ".jpg";
        if(row.item_type == ITEMTYPE_HEADFRAME)             // 头像框
            return "#item_" + row.icon_id + ".png";
        if(row.item_type == ITEMTYPE_HEROHEAD)              // 头像
            return "#head_" + row.icon_id + ".jpg";
        return "#item_" + row.icon_id + ".jpg";             // 道具
    }
    if(kind == "equip") { row = Config.equip[id]; return row ? "#equip_" + row.img_id + ".jpg" : null; }
    if(kind == "hero") { row = Config.hero[id]; return row ? "#head_" + row.icon + ".jpg" : null; }
    if(kind == "tool") { row = Config.ninja_tool[id]; return row ? "#equip_" + row.img_id + ".jpg" : null; }
    if(kind == "teamexp") return UiRes.icon_exp;
    if(kind == "vipexp") return res.icon_vipexp;
    if(kind == "gold") return ConfigGoods2.getTexture(ConfigGoods2.PRICE_GOLD);
    if(kind == "stone") return ConfigGoods2.getTexture(ConfigGoods2.PRICE_STONE);
    if(kind == "sp") return ConfigGoods2.getTexture(ConfigGoods2.PRICE_SP);
    if(kind == "arena") return ConfigGoods2.getTexture(ConfigGoods2.PRICE_PK);
    if(kind == "shadow") return ConfigGoods2.getTexture(ConfigGoods2.PRICE_SHADOW);
    if(kind == "war") return ConfigGoods2.getTexture(ConfigGoods2.PRICE_WAR);
    if(kind == "union") return ConfigGoods2.getTexture(ConfigGoods2.PRICE_UNION);
    if(kind == "csshadow") return ConfigGoods2.getTexture(ConfigGoods2.PRICE_CS_SHADOW);
    return null;
};

// 获取物品名字(兑换类型 15)
Activity.getItemName = function(data) {
    var name = Activity.getRewardName(data, "active");
    return name ? (name + " ×" + data.amount) : "";
};

// 获取图片
Activity.getImage = function(data, xx, yy, targe) {
    var item = null;
    var img = null;

    if(data.type == ActiveItem.TYPE_ITEM)
    {
        item = Config.item[data.item_id];
        if(!item)
        {
            // J288 — LỖI NGƯỜI DÙNG 17/11: "mốc 800$ nó không add hình cái khung vào mục quà sự kiện".
            // Đây là hàm vẽ DẢI Ô QUÀ trong màn Hoạt động; id ĐỘNG (khung 901..903 / avatar 9001..9004)
            // không có ConfigData.item nên trước đây `return null` ⇒ ô quà biến mất. Nay vẽ ảnh alias của
            // LbReward (#item_903.png — khung động) và thu về cỡ ô như ảnh vật phẩm (scale 0.5).
            var lbFile = Activity.getItemIcon(data, "active");
            if(!lbFile)
                return null ;
            img = NumUnit.initImage(xx, yy, lbFile, targe);
            img.setScale(Math.min(0.5, 60 / Math.max(img.width || 1, img.height || 1)));
        }
        else if(item.item_type == ITEMTYPE_SOUL)         // 英雄魂魄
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
    else    // 金币/钻石/体力/竞技点/影之竞技场/忍界点/公会点/小队经验: ảnh tra ở bảng chung
    {
        var iconFile = Activity.getItemIcon(data, "active");
        if(!iconFile)
            return null ;
        img = NumUnit.initImage(xx, yy, iconFile, targe);
        img.setScale(data.type == ActiveItem.TYPE_GOLD || data.type == ActiveItem.TYPE_STONE ||
                     data.type == ActiveItem.TYPE_SP ? 0.6 : 1);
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