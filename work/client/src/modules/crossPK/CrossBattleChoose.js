/**
 *
 * 跨服战斗选择界面
 */
var CrossBattleChoose = BaseLayer.extend({

    ctor : function (target) {
        this._target = target
        this._super();
    },

    initLayer : function () {
        this._super();
        this.init_bg();
    },

    init_bg : function () {
        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, "#cs_aboard.png", this);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);


        var bg1v1 = NumUnit.initImage(bg.width/4-40, bg.height/2+40, "#choose_1v1.png", bg);
        var bg7v7 = NumUnit.initImage(bg.width/2, bg.height/2+40, "#choose_7v7.png", bg);
        var bgboss = NumUnit.initImage(bg.width *3/4+40, bg.height/2+40, "#choose_boss.png", bg);

        var btn_1v1 = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, function() {
            this._index = 1;
            this.toChooseResult();
        }, this);
        btn_1v1.setPosition(bg1v1.width/2, -50);
        bg1v1.addChild(btn_1v1);
        NumUnit.initLabelWithStrParser(btn_1v1.width/2, btn_1v1.height/2, btn_1v1, LANSTR.AwakenView_qianwang, null, null, null, 0, 0, null, null, gameColor.btn_yellow);


        var btn_7v7 = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, function() {
            this._index = 2;
            this.toChooseResult();
        }, this);
        btn_7v7.setPosition(bg7v7.width/2, -50);
        bg7v7.addChild(btn_7v7);
        NumUnit.initLabelWithStrParser(btn_7v7.width/2, btn_7v7.height/2, btn_7v7, LANSTR.AwakenView_qianwang, null, null, null, 0, 0, null, null, gameColor.btn_yellow);

        var btn_boss = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, function() {
            this.chooseBoss();
        }, this);
        btn_boss.setPosition(bgboss.width/2, -50);
        bgboss.addChild(btn_boss);
        NumUnit.initLabelWithStrParser(btn_boss.width/2, btn_boss.height/2, btn_boss, LANSTR.AwakenView_qianwang, null, null, null, 0, 0, null, null, gameColor.btn_yellow);

    },

    addRes : function() {
        this._super(res_cross_choose);
    },

    toChooseResult : function () {
        if(this._index == 2) {
            this.choose7v7()
        } 
        else
        {
            this.choose1v1()
        }

    },

    // 1v1
    choose1v1 : function()
    {
        //NumUnit.prompts(LANSTR.BeastItemRender_weikaifang)

        if (gamePlayer.team_lv < ConfigGlobalVar.CS_ARENA_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.CS_ARENA_OPEN_LV + LANSTR.jiopen);
            return;
        }

        Netty.withCrossAccess("arena", this, function() {
            var layer = new CrossPKMainView(this._target);
            this._target.addChild(layer, tagMain.NINJA_MAIN_LAYER, this._target.popupTag);
            this.onClose();
        });
    },

    // 3v3
    choose3v3 : function()
    {

    },

    // 7v7
    choose7v7 : function()
    {
        if (gamePlayer.team_lv < ConfigGlobalVar.CS_DARK_ARENA_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.CS_DARK_ARENA_OPEN_LV + LANSTR.jiopen);
            return;
        }

        if (gamePlayer.getHeros.length < 15)
        {
            NumUnit.prompts(LANSTR.MainScene_ownbuzu15ming);
            return;
        }

        Netty.withCrossAccess("dark_arena", this, function() {
            var layer = new CrossShadowMainView(this._target);
            this._target.addChild(layer, tagMain.NINJA_MAIN_LAYER, this._target.popupTag);
            this.onClose();
        });
    },

    // boss
    chooseBoss: function(){
        if (gamePlayer.team_lv < ConfigGlobalVar.CS_ARENA_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.CS_ARENA_OPEN_LV + LANSTR.jiopen);
            return;
        }

        Netty.withCrossAccess("boss", this, function() {
            var layer = new CrossBossMainView(this._target);
            this._target.addChild(layer, tagMain.NINJA_MAIN_LAYER, this._target.popupTag);
            this.onClose();
        });    
    }
});
