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
        // 16/11: đúng bản Play 1.0.3.75 — tấm nền cs_aboard mới VẼ SẴN 5 ô cuộn giấy (1v1, 3v3, 5v5 coming soon,
        // 7v7, Boss); game chỉ đặt 4 nút "Chuyển đến" dưới các ô mở được, ô 5v5 không có nút.
        // Ảnh tách từ common_res.png bản Play (826×421, cùng cỡ cs_aboard cũ) → res/cross_choose/cs_choose_v2.png.
        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, res.CrossChoose_bg, this);
        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose);
        // [tâm x của ô trên tấm nền, chế độ] — thứ tự _index giữ như cũ: 1 = 1v1, 2 = 3v3, 3 = 7v7, 4 = Boss.
        var tiles = [[100, "1v1"], [255, "3v3"], [564, "7v7"], [719, "boss"]];
        for (var i = 0; i < tiles.length; i++) {
            this.addModeButton(bg, i, tiles[i][0], tiles[i][1]);
        }
    },

    // Nút "Chuyển đến" dưới ô của chế độ. Giữ tên JS `_btn_<chế độ>` để bộ click kiểm bấm đúng ô.
    addModeButton : function (bg, index, x, mode) {
        var btn = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, function() {
            this._index = index + 1;
            this.toChooseResult();
        }, this);
        btn.setPosition(x, 129);
        bg.addChild(btn);
        var label = NumUnit.initLabelWithStrParser(btn.width/2, btn.height/2, btn, LANSTR.AwakenView_qianwang, null, null, null, 0, 0, null, null, gameColor.btn_yellow);
        // "Chuyển đến" dài hơn "Go" của bản gốc ⇒ thu chữ cho vừa trong nút.
        if (label && label.width > btn.width - 18) label.setScale((btn.width - 18) / label.width);
        this["_btn_" + mode] = btn;
    },

    addRes : function() {
        this._super(res_cross_choose);
    },

    // 3v3 — J274: Liên server 3 đội × 5 ninja ĐÃ THỨC TỈNH (CS_3v3Explain_rule điều 3).
    // Bản Play CrossBattleChoose<.choose3v3: kiểm cấp CS_3V3_ARENA_OPEN_LV → kiểm đủ 15 ninja
    // thức tỉnh (LANSTR.CS_3v3Arena_notenoughawaken) → Netty.withCrossAccess("3v3") → Cross3v3MainView.
    choose3v3 : function()
    {
        if (gamePlayer.team_lv < ConfigGlobalVar.CS_3V3_ARENA_OPEN_LV)
        {
            NumUnit.prompts(LANSTR.teamlevelto + ConfigGlobalVar.CS_3V3_ARENA_OPEN_LV + LANSTR.jiopen);
            return;
        }

        var needAwake = 15;   // CROSS.KINDS["3v3"].needAwake = 3 đội × 5 ninja
        var awakenCount = 0;
        var heros = gamePlayer.getHeros || [];
        for (var i = 0; i < heros.length; i++) {
            if (heros[i] && heros[i].has_awake) awakenCount++;
        }
        if (awakenCount < needAwake)
        {
            NumUnit.prompts(LANSTR.CS_3v3Arena_notenoughawaken);
            return;
        }

        Netty.withCrossAccess("3v3", this, function() {
            var layer = new Cross3v3MainView(this._target);
            this._target.addChild(layer, tagMain.NINJA_MAIN_LAYER, this._target.popupTag);
            this.onClose();
        });
    },

    toChooseResult : function () {
        if(this._index == 1) {
            this.choose1v1()
        }
        else if(this._index == 2) {
            this.choose3v3()
        }
        else if(this._index == 3) {
            this.choose7v7()
        }
        else
        {
            this.chooseBoss()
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

    // (J274: đã bỏ khai báo `choose3v3` RỖNG ở đây — nó ghi đè bản thật phía trên vì khai báo sau thắng.)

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
