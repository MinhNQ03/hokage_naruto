/**
 * Created by Administrator on 2014/9/18.
 *
 * "公会设置"界面
 */
var SetUnionView = BaseLayer.extend({

    _icon_id : null,
    _iconImg : null,
    _type_txt : null,
    _limit_txt : null,
    _type_num : 0,
    _limit_num : 30,

//    typeName : ["需要验证才可加入", "所有人都可以加入", "不能加入"],
    typeName : [],

    ctor : function(group) {
        this._super();

        this.typeName.push(LANSTR.SetUnionView_typeName01);
        this.typeName.push(LANSTR.SetUnionView_typeName02);
        this.typeName.push(LANSTR.SetUnionView_typeName03);

        this._type_num = group.join_type - 1;
        this._limit_num = group.min_lv;
        this._icon_id = group.icon;
        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, UiRes.guild_panel_middle, this);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);
        var di = NumUnit.initScale9Sprite(bg.x, bg.y + bg.height/2 - 40, 600, 44, this, 6);
        var zs_left = NumUnit.initImage(di.x - 160, di.y, UiRes.explain_zs, this);
        var zs_right = NumUnit.initImage(di.x + 160, di.y, UiRes.explain_zs, this);
        zs_right.scaleX = -1;
        var title = NumUnit.initLabel(bg.x, bg.y + bg.height/2 - 40, this, 30, LANSTR.SetUnionView_title);

        // 公会图标
        var icon_txt = NumUnit.initLabelWithStrParser(bg.x - 200, bg.y + 120, this,LANSTR.SetUnionView_icon);
        this._iconImg = NumUnit.initImageTwo(icon_txt.x + 150, icon_txt.y, "#equip_" + this._icon_id + ".jpg", "#item_frame_3.png", this);
        var change_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.toChangeIcon, this);
        change_btn.setPosition(bg.x + 200, icon_txt.y);
        NumUnit.initLabelWithStrParser(change_btn.width/2, change_btn.height/2, change_btn,LANSTR.SetUnionView_change,null, null, null, null, null, null, null, gameColor.btn_yellow,3);
        var menu_change = cc.Menu.create(change_btn);
        menu_change.setPosition(0, 0);
        this.addChild(menu_change);

        // 公会类型
        var type_title = NumUnit.initLabelWithStrParser(icon_txt.x, icon_txt.y - 100, this,LANSTR.SetUnionView_type);
        this._type_txt = NumUnit.initLabel(bg.x + 80, type_title.y, this, Cache.languageConfig.SetUnionView_typeSize, this.typeName[this._type_num]);
        var type_left_btn = new cc.MenuItemImage(UnionRes.button_left_up, UnionRes.button_left_down, this.toTypeLeft, this);
        type_left_btn.setPosition(bg.x - 60, type_title.y);
        var type_right_btn = new cc.MenuItemImage(UnionRes.button_right_up, UnionRes.button_right_down, this.toTypeRight, this);
        type_right_btn.setPosition(bg.x + 220, type_left_btn.y);
        var menu_type = cc.Menu.create(type_left_btn, type_right_btn);
        menu_type.setPosition(0, 0);
        this.addChild(menu_type);

        // 公会等级限制
        var limit_title = NumUnit.initLabelWithStrParser(icon_txt.x, type_title.y - 80, this,LANSTR.SetUnionView_minlv);
        this._limit_txt = NumUnit.initLabel(this._type_txt.x, limit_title.y, this, 24, this._limit_num.toString());
        var limit_left_btn = new cc.MenuItemImage(UnionRes.button_left_up, UnionRes.button_left_down, this.toLimitLeft, this);
        limit_left_btn.setPosition(type_left_btn.x, limit_title.y);
        var limit_right_btn = new cc.MenuItemImage(UnionRes.button_right_up, UnionRes.button_right_down, this.toLimitRight, this);
        limit_right_btn.setPosition(type_right_btn.x, limit_title.y);
        var menu_type = cc.Menu.create(limit_left_btn, limit_right_btn);
        menu_type.setPosition(0, 0);
        this.addChild(menu_type);

        var sure_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toSure, this);
        sure_btn.setPosition(bg.x, bg.y - bg.height/2 + 50);
        NumUnit.initLabelWithStrParser(sure_btn.width/2, sure_btn.height/2, sure_btn,LANSTR.SetUnionView_sure,null, null, null, null, null, null, null,gameColor.btn_yellow,3);
        var menu_sure = cc.Menu.create(sure_btn);
        menu_sure.setPosition(0, 0);
        this.addChild(menu_sure);

        // 更新公会图标
        var _this = this;
        EventDispatcher.shared().addListener(EventConst.updateUnionIcon, function(cmd, data) {
            if(_this._iconImg) {
                _this._iconImg.removeFromParent();
                _this._iconImg = null;
            }
            _this._icon_id = data[0];
            _this._iconImg = NumUnit.initImageTwo(icon_txt.x + 150, icon_txt.y, "#equip_" + _this._icon_id + ".jpg", "#item_frame_3.png", _this);
        }, Delgate.delgate_CreateUnionView);
    },

    toChangeIcon : function() {
        cc.log("更改图标");
        var coin = new ChangeCoinView();
        this.addChild(coin);
    },

    toTypeLeft : function() {
        this._type_num--;
        if(this._type_num < 0) {
            this._type_num = 2;
        }
        this._type_txt.setString(this.typeName[this._type_num]);
    },

    toTypeRight : function () {
        this._type_num++;
        if(this._type_num > 2) {
            this._type_num = 0;
        }
        this._type_txt.setString(this.typeName[this._type_num]);
    },

    toLimitLeft : function() {
        this._limit_num--;
        if(this._limit_num < 30){
            this._limit_num = 99;
        }
        this._limit_txt.setString(this._limit_num.toString());
    },

    toLimitRight : function() {
        this._limit_num++;
        if(this._limit_num > 99){
            this._limit_num = 30;
        }
        this._limit_txt.setString(this._limit_num.toString());
    },

    toSure : function() {
        cc.log("确认修改");
        EventDispatcher.shared().addListener(SVRCMD.GroupSetting, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GroupSetting);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }
            this.onClose();
            NumUnit.prompts(LANSTR.SetUnionView_succeed);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GroupSetting, [parseInt(this._icon_id), (this._type_num+1), this._limit_num]);
    },

    onExit : function() {
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_CreateUnionView);
        this._super();
    }
});