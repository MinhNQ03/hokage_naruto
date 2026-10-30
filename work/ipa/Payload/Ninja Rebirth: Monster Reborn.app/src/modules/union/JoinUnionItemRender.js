/**
 * Created by Administrator on 2014/9/16.
 */
ccui.Layout.extend = cc.Class.extend;

var JoinUnionItemRender = ccui.Layout.extend({

    _obj : null,
    _logs : null,
    _join_btn : null,
    _cancel_btn : null,
    _join_txt : null,
    _cancel_txt : null,

    ctor : function(obj, logs) {
        this._super();

        this._obj = obj;
        this._logs = logs;
        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initScale9Sprite(0,0, 780, 90, this, 5);

        var icon = NumUnit.initImageTwo(bg.x - bg.width/2 + 50, bg.y, "#equip_" + this._obj.icon + ".jpg", "#item_frame_3.png", this);
        icon.setScale(0.7);
        NumUnit.initImage(icon.x + 50, icon.y + 20, UnionRes.guild_text_di, this, 0, 0);
        var name = NumUnit.initLabel(icon.x + 50, icon.y + 20, this, 25, this._obj.name, cc.color.WHITE, null, 0,0,0);
        var numString = cc.formatStr(LANSTR.JoinUnionItemRender_ren, this._obj.size);
        var num = NumUnit.initLabel(name.x + name.width + 10, name.y, this, 25, numString, cc.color.YELLOW, null, 0,0,0);
        var limitString = cc.formatStr(LANSTR.JoinUnionItemRender_lv, this._obj.min_lv);
        var limit = NumUnit.initLabel(bg.x + bg.width/2 - 170, name.y, this, Cache.languageConfig.UnionView_join_lv, limitString, cc.color.BLACK, null, 0,0,1);
        var notice = this._obj.notice;
        if(notice.length > 20)
            notice = notice.substring(0, 20);   // 取字符串第0-20
        var intro = NumUnit.initLabel(name.x, name.y - 40, this, 25, notice, cc.color.BLACK, null, 0, 0, 0);

        this._join_btn = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, this.applyForJoin, this);
        this._join_btn.setPosition(bg.width/2 - 80, bg.y);
        this.addChild(this._join_btn);
        this._join_btn.setVisible(false);
        this._join_btn.setTouchEnabled(false);

        this._cancel_btn = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, this.onCancel, this);
        this._cancel_btn.setPosition(bg.width/2 - 80, bg.y);
        this.addChild(this._cancel_btn);
        this._cancel_btn.setVisible(false);
        this._cancel_btn.setTouchEnabled(false);

        this._join_txt = NumUnit.initLabelYellow(bg.width/2 - 80, bg.y, this, 26, LANSTR.JoinUnionItemRender_jion);
        this._cancel_txt = NumUnit.initLabelYellow(bg.width/2 - 80, bg.y, this, 26, LANSTR.JoinUnionItemRender_cancel);
        this._join_txt.setVisible(false);
        this._cancel_txt.setVisible(false);

        if(this._logs.length == 0) {
            this._join_btn.setVisible(true);
            this._join_txt.setVisible(true);
            this._join_btn.setTouchEnabled(true);
        } else {
            for(var i = 0; i < this._logs.length; i++)
            {
                if(this._obj.id == this._logs[i].group_id) {
                    this._cancel_btn.setVisible(true);
                    this._cancel_txt.setVisible(true);
                    this._cancel_btn.setTouchEnabled(true);
                } else {
                    this._join_btn.setVisible(true);
                    this._join_txt.setVisible(true);
                    this._join_btn.setTouchEnabled(true);
                }
            }
        }
    },

    applyForJoin : function(){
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
                this._join_btn.setTouchEnabled(false);
                this._cancel_btn.setTouchEnabled(true);
            } else if(this._obj.join_type == UnionConst.JOIN_GROUP_FREE) {  // 不需要验证
                EventDispatcher.shared().dispatchEvent(EventConst.createUnion, []);
            }
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ApplyGroup, [this._obj.id]);
    },

    onCancel : function() {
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
            this._join_btn.setTouchEnabled(true);
            this._cancel_btn.setTouchEnabled(false);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.CancelApplyGroup, [this._obj.id]);
    },

    onExit : function() {
        this._logs = null;
        this._super();
    }
})