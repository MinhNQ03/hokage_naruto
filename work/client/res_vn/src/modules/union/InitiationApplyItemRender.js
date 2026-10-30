/**
 * Created by Administrator on 2014/9/18.
 */
ccui.Layout.extend = cc.Class.extend;

var InitiationApplyItemRender = ccui.Layout.extend({

    _obj : null,

    ctor : function(obj) {
        this._super();

        this._obj = obj;
        this.init_bg();
    },

    init_bg : function() {
//        var bg = NumUnit.initScale9Sprite(0,0, 600, 75, this);
        var width = 600;

        var headImg = NumUnit.initImageTwo(-width/2 + 50, 0, gamePlayer.getIcon(this._obj.icon), gamePlayer.getFrame(this._obj.icon), this);
        headImg.setScale(0.6);

        var level_floor = NumUnit.initImage(headImg.x + 50, headImg.y, UiRes.team_level, this);
//        level_floor.setScale(0.8);
        var level = NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, this._obj.lv);
        var name = NumUnit.initLabel(level_floor.x + 30, headImg.y, this, 22, this._obj.player_name, gameColor.gold, null, 0, 0, 0);

        var agree_btn = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, this.toAgree, this);
        agree_btn.setPosition(width/2 - 240, 0);
        this.addChild(agree_btn);
        NumUnit.initLabelYellow(width/2 - 240, 0, this, 30, LANSTR.InitiationApplyItemRender_agree);

        var refuse_btn = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, this.toRefuse, this);
        refuse_btn.setPosition(width/2 - 80, 0);
        this.addChild(refuse_btn);
        NumUnit.initLabelYellow(width/2 - 80, 0, this, 30, LANSTR.InitiationApplyItemRender_refuse);
    },

    toAgree : function() {
        cc.log("同意申请");
        // 点击“同意”，则该玩家加入公会，成为普通会员，申请记录删除。如果公会人员已满，则提示“公会人数已达上限”，但是该条申请记录不会消失。
        EventDispatcher.shared().addListener(SVRCMD.AduitGroupApplyLog, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.AduitGroupApplyLog);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }
            EventDispatcher.shared().dispatchEvent(EventConst.updateGroupApplyLog, [this._obj.player_id]);  // 更新申请列表
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.AduitGroupApplyLog, [this._obj.player_id, 1]);

    },

    toRefuse : function() {
        cc.log("拒绝申请");
        // 点击“拒绝”，则拒绝了该玩家的申请，删除该条申请记录。
        EventDispatcher.shared().addListener(SVRCMD.AduitGroupApplyLog, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.AduitGroupApplyLog);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }
            EventDispatcher.shared().dispatchEvent(EventConst.updateGroupApplyLog, [this._obj.player_id]);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.AduitGroupApplyLog, [this._obj.player_id, 0]);
    }
})