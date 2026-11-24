/**
 * Created by Administrator on 2014/7/16.
 *
 * "友情界面-查看"弹窗
 */
var FriendshipLookPopup = BaseLayer.extend({

    _obj : null,
    _level : null,
    _str : null,
    _hero_arr : null,
    _getHeros_arr : null,
    _targe : null,

    _bg : null,
    scrollView : null,
    _scroll_W : 0,          // 滚动条宽
    _scroll_H : 0,          // 滚动条高
    _itemH : 230,           // 单个item的高度
    _gap : 20,              // 滚动条间个item间距

    ctor : function (obj, level, str, hero_arr, getHeros_arr, targe) {
        this._super();

        this._obj = obj;
        this._level = level;
        this._str = str;
        this._hero_arr = hero_arr;
        this._getHeros_arr = getHeros_arr;
        this._targe = targe;
        this._type = this._obj.type;

        this.init_bg();
        this.init_data();
    },

    init_bg : function () {
        this._bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 635, 475, this, 2);
        NumUnit.initBtnClose(this._bg.x + this._bg.width/2 - 10, this._bg.y + this._bg.height/2 - 10, this, this.onClose, 1);

        this._scroll_W = this._bg.width - 60;
        this._scroll_H = this._bg.height - 60;

        // 忍队打开友情用
        EventDispatcher.shared().addListener(EventConst.delFriendView2, function() {
            this.onClose();
        }, this);
    },

    init_data : function () {

        var len = this._hero_arr.length;
        var all_item_height = (this._itemH + this._gap) * (Math.ceil(len / 4));

        // 创建滚动条
        this.scrollView = ccui.ScrollView.create();
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this.scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this.scrollView.setInnerContainerSize(cc.size(this._scroll_W, all_item_height));
        this.scrollView.setPosition(cc.p(this._bg.x - this._bg.width/2 + 30, this._bg.y - this._bg.height/2 - 20));
        this.addChild(this.scrollView);

        // 显示滚动条上物品
        for(var i = 0; i < len; i++)
        {
            var item = this._type == 1 ? new FriendshipLookItem(this._hero_arr[i], this._getHeros_arr, this._targe) : new FriendshipLookItemFrame(this._hero_arr[i], this._getHeros_arr, this._targe) ;
            item.x = this._scroll_W / 8 * ((i % 4) * 2 + 1);
            item.y = all_item_height - this._itemH/2 - (this._itemH + this._gap) * parseInt(i / 4) + this._scroll_H/2;
            this.scrollView.addChild(item);
        }

        var Name = NumUnit.initLabel(this._bg.x - this._bg.width/2 + 50, this._bg.y + this._bg.height/2 - 60, this, 26, this._obj.name, cc.color.WHITE, null, 0, 0, 0);
        var level = NumUnit.initLabel(Name.x, Name.y - all_item_height + 30, this, 24, "LV" + this._level, cc.color.WHITE, null, 0, 0, 0);
        var add = NumUnit.initLabel(Name.x, level.y - 30, this, 24, this._str, cc.color.WHITE, null, 0, 0, 0);
        // J261: duyên có hiệu ứng RA TRẬN ⇒ dòng "Sưu tập: …" + dòng XANH LÁ "Ra trận: …" (sinh từ dữ liệu battle_bonds); các dòng sau lùi xuống
        var battleStr = "";
        try {
            // J401: cấp ra trận = phẩm THẤP NHẤT trong nhóm (giống engine DuyenBattle.begin) ⇒ nâng đều cả nhóm mới tăng
            var qmin = 0, qn = (this._getHeros_arr || []).length;
            for (var qi = 0; qi < qn; qi++) { var qq = Number(this._getHeros_arr[qi].quality.quality) || 0; qmin = qi == 0 ? qq : Math.min(qmin, qq); }
            battleStr = (this._type == 1 && typeof DuyenBattle !== "undefined") ? DuyenBattle.text(this._obj.id, qn == len ? qmin : 0) : "";
            if (battleStr && qn == len) battleStr += " (Mạnh theo ninja phẩm thấp nhất nhóm)";
        } catch (e) { battleStr = ""; }
        var txtY = add.y - 15;
        if (battleStr) {
            if (this._level > 0) add.setString("Sưu tập: " + this._str);
            var green = NumUnit.initLabel(Name.x, add.y - 15, this, 22, battleStr, cc.color(120, 230, 90), null, 540, 0, 0, 1);
            txtY = add.y - 15 - green.getContentSize().height - 10;
        }
        var txt = NumUnit.initLabel(Name.x, txtY, this, 24, "", cc.color.WHITE, null, 540, 0, 0, 1);

        if(this._level == 0) {
            level.setVisible(false);
        }

        if(this._type == 1 )
        {
            switch(this._level)
            {
                case 1 :
                    txt.setString(LANSTR.FriendshipLookPopup_01);
                    break ;
                case 2 :
                    txt.setString(LANSTR.FriendshipLookPopup_02);
                    break ;
                case 3 :
                    txt.setString(LANSTR.FriendshipLookPopup_03);
                    break ;
                case 4 :
                    txt.setString(LANSTR.FriendshipLookPopup_04);
                    break ;
                case 5 :
                    txt.setString(LANSTR.FriendshipLookPopup_05);
                    break ;
                case 6 :
                    txt.setString(LANSTR.FriendshipLookPopup_06);
                    break ;
                case 7 :
                    txt.setString(LANSTR.FriendshipLookPopup_07);
                    break ;
                case 8 :
                    txt.setString(LANSTR.FriendshipLookPopup_08);
                    break ;
                case 9 :
                    txt.setString(LANSTR.FriendshipLookPopup_09);
                    break ;
                case 10 :
                    txt.setString(LANSTR.FriendshipLookPopup_10);
                    break ;
                case 11 :
                    txt.setString(LANSTR.FriendshipLookPopup_11);
                    break ;
                default :
                    txt.setString(LANSTR.FriendshipLookPopup_12);
                    break ;
            }
        }
        else{
            switch(this._level)
            {
                case 1 :
                    txt.setString(LANSTR.FriendshipLookPopup_11);
                    break ;
                default :
                    txt.setString(LANSTR.FriendshipLookPopup_101);
                    break ;
            }
        }
        // J385: bộ KHUNG ⇒ nhắc người chơi bấm từng khung để xem cách lấy (FriendshipLookItemFrame.sourceOf).
        if (this._type != 1) txt.setString((txt.getString() ? txt.getString() + "\n" : "") + "Bấm vào từng khung để xem cách lấy.");

        
    },

    onExit:function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});