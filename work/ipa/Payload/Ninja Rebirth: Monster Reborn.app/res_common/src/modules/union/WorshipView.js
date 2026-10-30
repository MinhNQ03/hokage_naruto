/**
 * Created by Administrator on 2014/9/17.
 *
 * "膜拜大神"界面
 */
var WorshipView = BaseLayer.extend({

    _reward : null,
    _data : null,

    ctor : function(data) {
        this._super();
        this._data = data;

        this.init_bg(data);
    },

    init_bg : function(data){
        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 700, 400, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);
        var di = NumUnit.initScale9Sprite(bg.x, bg.y + bg.height/2 - 50, 600, 44, this, 6);
        var zs_left = NumUnit.initImage(di.x - 160, di.y, UiRes.explain_zs, this);
        var zs_right = NumUnit.initImage(di.x + 160, di.y, UiRes.explain_zs, this);
        zs_right.scaleX = -1;
        var title = NumUnit.initLabel(bg.x, bg.y + bg.height/2 - 50, this, 30, LANSTR.WorshipView_title);

        var intor = NumUnit.initLabel(bg.x - 280, bg.y + 100, this, 24, LANSTR.WorshipView_intro, cc.color.WHITE, null, 560, 0, 0, 1);

        var countString = cc.formatStr(LANSTR.WorshipView_count, data.count2);
        var count = NumUnit.initLabel(intor.x, bg.y - 40, this, 24, countString, cc.color.WHITE, null, 0, 0, 0);
        var rewardTxt = NumUnit.initLabelWithStrParser(intor.x, count.y-60, this,LANSTR.WorshipView_reward,null,null,null,0,0,0);
        var goldImg = NumUnit.initImage(rewardTxt.x + 250, rewardTxt.y, UiRes.icon_gold, this);
        this._reward = NumUnit.initLabel(goldImg.x + 30, rewardTxt.y, this, 24, data.gold, cc.color.WHITE, null, 0,0,0);

        // 领取奖励按钮
        var get_btn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.toGetReward, this);
        get_btn.setPosition(bg.x + 200, rewardTxt.y);
        NumUnit.initLabelWithStrParser(get_btn.width/2, get_btn.height/2, get_btn,LANSTR.WorshipView_get,null,null,null, null, null,null,null,gameColor.btn_yellow,3);
        var menu = cc.Menu.create(get_btn);
        menu.setPosition(0, 0);
        this.addChild(menu);
    },

    toGetReward : function() {
        if(this._data.gold <= 0) {
            return;
        }
        EventDispatcher.shared().addListener(SVRCMD.ReceiveWorship, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ReceiveWorship);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }
            cc.log("领取奖励");
            this._reward.setString("0");
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ReceiveWorship, []);
    }
});