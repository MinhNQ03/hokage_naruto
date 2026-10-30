/**
 * Created by Administrator on 2014/9/16.
 *
 * "查找公会"界面
 */
var FindUnionView = cc.Layer.extend({

    _sprite : null,
    _obj : null,
    _join_btn : null,
    _cancel_btn : null,
    _join_txt : null,
    _cancel_txt : null,

    ctor : function() {
        this._super();

        this.init_bg();
    },

    init_bg : function() {
        var txt = NumUnit.initLabel(WINSIZE.width/2 - 200, WINSIZE.height/2 + 50, this, 26, LANSTR.FindUnionView_id);

        // 输入框
//        var input_bg = NumUnit.initImage(WINSIZE.width/2, txt.y, UnionRes.union_kuang, this);
        this._inputTxt = cc.EditBox.create(cc.size(250, 50), cc.Scale9Sprite.createWithSpriteFrameName("chat_text_frame.png", cc.rect(15, 15, 10, 10)));
        this._inputTxt.x = WINSIZE.width/2;
        this._inputTxt.y = txt.y;
        this._inputTxt.setDelegate(this);
        this._inputTxt.setMaxLength(10);
        this.addChild(this._inputTxt);
        this._inputTxt.setFont(font.font_name, 30);
        this._inputTxt.setFontColor(cc.color.BLACK);

        // 查找按钮
        var find_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.toFind, this);
        find_btn.setPosition(WINSIZE.width/2 + 200, txt.y);
        NumUnit.initLabelYellow(find_btn.width/2, find_btn.height/2, find_btn, 24, LANSTR.FindUnionView_find);
        var menu_amend = cc.Menu.create(find_btn);
        menu_amend.setPosition(0, 0);
        this.addChild(menu_amend);
    },

    toFind : function() {
        if(cc.sys.isNative) {
            if (this._inputTxt.getString() == null) {
                NumUnit.prompts(LANSTR.FindUnionView_idnull);
                return;
            }
        } else {
            if(this._inputTxt.getString().length == 0) {
                NumUnit.prompts(LANSTR.FindUnionView_idnull);
                return;
            }
        }

        EventDispatcher.shared().addListener(SVRCMD.SearchGroup,function(cmd, data){
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SearchGroup);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }
            cc.log("查找公会");
            if(data.data.groups.length <= 0) {
                NumUnit.prompts(LANSTR.FindUnionView_bucunzai);
                return;
            }
            this.onShowUnion(data.data.groups[0], data.data.logs);
        }, this);

        var id = parseInt(this._inputTxt.getString());
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.SearchGroup, [id]);
    },

    onShowUnion : function(obj, logs) {
        if(this._sprite){
            this._sprite.removeFromParent();
            this._sprite = null;
        }

        this._sprite = cc.Sprite.create();
        this.addChild(this._sprite);
        this._sprite.setPosition(0, 0);

        this._obj = obj;

        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2 - 50, 780, 90, this._sprite, 5);
        var icon = NumUnit.initImageTwo(bg.x - bg.width/2 + 50, bg.y, "#equip_" + this._obj.icon + ".jpg", "#item_frame_3.png", this._sprite);
        icon.setScale(0.7);
        NumUnit.initImage(icon.x + 50, icon.y + 20, UnionRes.guild_text_di, this, 0, 0);
        var name = NumUnit.initLabel(icon.x + 50, icon.y + 20, this._sprite, 25, obj.name, cc.color.WHITE, null, 0,0,0);
        var numString = cc.formatStr(LANSTR.FindUnionView_ren, obj.size);
        var num = NumUnit.initLabel(name.x + name.width + 10, name.y, this._sprite, 25, numString, cc.color.YELLOW, null, 0,0,0);
        var limitString = cc.formatStr(LANSTR.FindUnionView_lv, obj.min_lv);
        var limit = NumUnit.initLabel(bg.x + bg.width/2 - 170, name.y, this._sprite, Cache.languageConfig.UnionView_join_lv, limitString, cc.color.BLACK, null, 0,0,1);
        var notice = obj.notice;
        if(notice.length > 20)
            notice = notice.substring(0, 20);   // 取字符串第0-20
        var intro = NumUnit.initLabel(name.x, name.y - 40, this._sprite, 25, notice, cc.color.BLACK, null, 0, 0, 0);

        // 加入按钮
        this._join_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.toJoin, this);
        this._join_btn.setPosition(bg.x + bg.width/2 - this._join_btn.width/2 - 20, icon.y);
        this._join_btn.setVisible(false);

        // 取消按钮
        this._cancel_btn = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.toCancel, this);
        this._cancel_btn.setPosition(bg.x + bg.width/2 - this._cancel_btn.width/2 - 20, icon.y);
        this._cancel_btn.setVisible(false);

        var menu = cc.Menu.create(this._join_btn, this._cancel_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);

        this._join_txt = NumUnit.initLabelYellow(this._join_btn.width/2, this._join_btn.height/2, this._join_btn, 24, LANSTR.FindUnionView_join);
        this._cancel_txt = NumUnit.initLabelYellow(this._cancel_btn.width/2, this._cancel_btn.height/2, this._cancel_btn, 24, LANSTR.FindUnionView_cancel);
        this._join_txt.setVisible(false);
        this._cancel_txt.setVisible(false);

        if(logs.length == 0){
            this._join_btn.setVisible(true);
            this._join_txt.setVisible(true);
        }
        else {
            if(logs[0].group_id == obj.id) {
                this._cancel_btn.setVisible(true);
                this._cancel_txt.setVisible(true);
            } else {
                this._join_btn.setVisible(true);
                this._join_txt.setVisible(true);
            }
        }
    },

    toJoin : function() {
        if(this._obj.size >= this._obj.capacity){
            NumUnit.prompts(LANSTR.FindUnionView_full);
            return;
        }
        if(this._obj.join_type == UnionConst.JOIN_GROUP_NOT) {
            NumUnit.prompts(LANSTR.FindUnionView_buxujiaru);
            return;
        }
        if(gamePlayer.team_lv < this._obj.min_lv) {
            NumUnit.prompts(LANSTR.FindUnionView_lvbuzu);
            return;
        }

        EventDispatcher.shared().addListener(SVRCMD.ApplyGroup, function(cmd, data){
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ApplyGroup);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }
            cc.log("申请加入公会");
            if(this._obj.join_type == UnionConst.JOIN_GROUP_NEED_COMFIRM) { // 需要验证
                this._join_btn.setVisible(false);
                this._join_txt.setVisible(false);
                this._cancel_btn.setVisible(true);
                this._cancel_txt.setVisible(true);
            } else if(this._obj.join_type == UnionConst.JOIN_GROUP_FREE) {  // 不需要验证
                EventDispatcher.shared().dispatchEvent(EventConst.createUnion, []);
            }
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ApplyGroup, [this._obj.id]);
    },

    toCancel : function() {
        EventDispatcher.shared().addListener(SVRCMD.CancelApplyGroup, function(cmd, data){
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.CancelApplyGroup);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }
            cc.log("取消申请");
            this._join_btn.setVisible(true);
            this._join_txt.setVisible(true);
            this._cancel_btn.setVisible(false);
            this._cancel_txt.setVisible(false);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CancelApplyGroup, [this._obj.id]);
    }
})
