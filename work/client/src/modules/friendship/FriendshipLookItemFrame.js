/**
 * Created by Administrator on 2014/7/16.
 */
ccui.Layout.extend = cc.Class.extend;

var FriendshipLookItemFrame = ccui.Layout.extend({

    _obj : null,
    _getHeros_arr : null,
    _targe : null,
    _ishas : null,          // 是否拥有此头像
    _grey : null,
    _index : null,

    ctor : function (obj, getHeros_arr, targe) {
        this._super();

        this.setSize(cc.size(184, 143));

        this._obj = obj;
        this._getHeros_arr = getHeros_arr;
        this._targe = targe;
        this._ishas = false;
        this.init_bg();
    },

    init_bg : function () {

        for(var i = 0; i < this._getHeros_arr.length; i++) {
            if(this._obj == this._getHeros_arr[i])  // 判断是否有 头像框
            {
                this._ishas = true;
                break;
            }
        }

        var icon = this._obj;
        try { if(typeof LbReward !== "undefined") LbReward.ensure("frame", Number(icon)); } catch(e) {} // J366: alias #item_90x cho khung động
        var texture = "#item_" + icon + ".png";
        var npc_btn = NumUnit.initImage(0, 0, texture, this);
        npc_btn.setScale(0.85)


        // 遮罩
        this._grey = cc.Sprite.create();
        this._grey.setTextureRect(cc.rect(0, 0, 184, 143));
        this._grey.setColor(cc.color(0, 0, 0, 0));
        this._grey.setAnchorPoint(cc.p(0.5, 0.5));
        this.addNode(this._grey);
        this._grey.setVisible(false);
        this._grey.setOpacity(100);

        // // 魂魄数量显示
        // var soul = NumUnit.initLabel(0, -70, this, 20, LANSTR.FriendshipLookItem_soul + gamePlayer.findSoulNum(this._obj.config.id) + "/" + this._obj.config.sum_soul);
        // soul.setVisible(false);

        if(!this._ishas)
        {
            this._grey.setVisible(true);
            //oul.setVisible(true);
        }

        // J385: ghi CÁCH LẤY dưới mỗi khung + bấm ô ⇒ thông báo đầy đủ (người chơi trước đây không biết tìm khung ở đâu).
        var src = FriendshipLookItemFrame.sourceOf(this._obj);
        var hint = this._ishas ? "Đã có" : (src ? src.short : "");
        if (hint) {
            var lb = NumUnit.initLabel(0, -92, this, 15, hint, this._ishas ? cc.color(120, 230, 90) : gameColor.gold, null, 150, 0, 0.5, 0.5);   // J385b: 2 dòng, rộng 150 < khoảng cách ô (Waydroid: 1 dòng 180 đè ô bên)
            if (lb && lb.setHorizontalAlignment) lb.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        }
        if (src) {
            var self = this;
            this.setTouchEnabled(true);
            if (this.setSwallowTouches) this.setSwallowTouches(false);   // vẫn kéo cuộn danh sách được
            this.addTouchEventListener(function (sender, type) {   // ScrollView tự huỷ TOUCH_ENDED khi kéo ⇒ chỉ bấm thật mới hiện
                if (type !== ccui.Widget.TOUCH_ENDED) return;
                NumUnit.prompts((self._ishas ? "Đã có. " : "") + "Cách lấy: " + src.full);
            }, this);
        }
    }
});

// J385: nguồn các khung trong Bộ sưu tập (Config.friendship type 2). Số liệu theo work/server/data/xmas_2026.json
// (calendar ngày 14, shop id 1, race.frame_ranks) và xmas_race.js — đổi dữ liệu sự kiện thì sửa cả đây.
FriendshipLookItemFrame.SOURCES = {
    100: { short: "Lịch Tuyết\nô 14", full: "Lễ Hội Tuyết Trắng > LỊCH TUYẾT: đăng nhập đủ 14 ngày trong mùa, mở ô 14." },
    760: { short: "Tiệm Tất\n1.200 Tất", full: "Lễ Hội Tuyết Trắng > TIỆM TẤT: đổi 1.200 Tất (mỗi mùa 1 lần)." },
    904: { short: "Top 1-3\nĐua Tuyết/tuần", full: "Lễ Hội Tuyết Trắng > ĐUA TUYẾT: đạt hạng 1-3 tuần (quay vòng Giáng Sinh, tối thiểu 30 lượt/tuần). Khung gửi qua thư, dùng vĩnh viễn." }
};
FriendshipLookItemFrame.sourceOf = function (id) {
    var s = FriendshipLookItemFrame.SOURCES[Number(id)];
    if (s) return s;
    try {   // khung VIP (quality 1): VIP đủ cấp sell_price là có
        var it = Config.item[id];
        if (it && it.quality == 1 && it.sell_price > 0) return { short: "VIP " + it.sell_price, full: "Đạt VIP " + it.sell_price + "." };
    } catch (e) {}
    return null;
};