/**
 * Created by chen36 on 2015/3/19.
 */
ccui.Layout.extend = cc.Class.extend;

var ChoosePlayerItemRender = ccui.Layout.extend({

    _data:null,
    _nameTxt:null,
    _levelTxt:null,
    _item_bg:null,

    ctor : function() {
        this._super();
        this.init_bg();
    },

    init_bg : function() {
        this._item_bg = NumUnit.initButtonUI(LandingRes.choose_btn_up, LandingRes.choose_btn_down, this.toChoose, this);
        this._item_bg.anchorX = this._item_bg.anchorY = 0.5;
        this.addChild(this._item_bg);

        this._nameTxt = NumUnit.initLabel(this._item_bg.width/2 + 40, this._item_bg.height/2 + 30, this._item_bg, 22);
        this._levelTxt = NumUnit.initLabel(this._item_bg.width/2 + 5, this._item_bg.height/2 - 15, this._item_bg, 22);
    },

    setData: function (data) {
        this._data = data;
        if(!this._data) return;
        this._levelTxt.string = "Lv." + this._data.team_lv;
        this._nameTxt.string = this._data.team_name ? this._data.team_name:LANSTR.nonameteam;
        var head_img = NumUnit.initImageTwo(this._item_bg.width/2 - 75, this._item_bg.height/2 - 5, gamePlayer.getIcon(this._data.icon), gamePlayer.getFrame(this._data.icon), this._item_bg);
        head_img.setScale(0.675);
    },

    /**
     * 选择角色
     */
    toChoose : function() {
        if(!this._data || !this._data.player_id) return;
        Loading.add();
        EventDispatcher.shared().addListener(SVRCMD.Login,function(cmd,pkg){
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.Login);
            var errorcode = pkgReader.getPkgError(pkg);
            if(errorcode) {
                Loading.remove();
                return;
            }

            Cache.currentPlayerId = this._data.player_id;
            gameGuide.getGuideStep(function(step) {
                GameGuideStep = step;
                if (step == 0) {
                    Loading.remove();
                    Loading.loadRes(res_newChapter, function () {
                        isInGuildMode = true;
                        cc.director.runScene(new NewChapter());
                    }, null, false, 2);
                } else {
                    // go MainScene
                    LoginLogic.initPlayerStart();
                }
            });
        },this);

        Netty.shared().sendPackage(SVRCMD.Login,[Cache.accountInfo.userId,Cache.accountInfo.sessionKey, this._data.player_id]);
    }
});