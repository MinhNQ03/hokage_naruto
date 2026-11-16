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


        // J274: 4 ô theo bố cục bản Play 1.0.3.74 (CrossBattleChoose.init_bg/scrollInfo: 1v1 → 3v3 → 7v7 → Boss;
        // `#choose_3v3.png` nằm sẵn trong common_res.plist). Bản Play để 4 ô trong khung cuộn ngang; ở đây
        // thu mỗi ô còn 0.88 để cả 4 nằm gọn trong tấm nền 826 px, không phải kéo mới thấy ô 3v3.
        var tiles = [["#choose_1v1.png", "1v1"], ["#choose_3v3.png", "3v3"], ["#choose_7v7.png", "7v7"], ["#choose_boss.png", "boss"]];
        var step = bg.width / tiles.length;
        for (var i = 0; i < tiles.length; i++) {
            this.addModeTile(bg, i, step, tiles[i][0], tiles[i][1]);
        }
    },

    // Một ô chế độ: ảnh + nút "Chuyển đến". Nút giữ tên JS `_btn_<chế độ>` để bộ click kiểm bấm đúng ô.
    addModeTile : function (bg, index, step, imgRes, mode) {
        var img = NumUnit.initImage(step * (index + 0.5), bg.height/2+40, imgRes, bg);
        // Ô phải nằm gọn trong 1/4 tấm nền, không chồng lên ô bên cạnh (chồng ⇒ bấm vào ô này lại trúng ô kia).
        img.setScale(Math.min(0.88, (step - 10) / img.width));

        var btn = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, function() {
            this._index = index + 1;
            this.toChooseResult();
        }, this);
        // Nút nằm GIỮA, ngay dưới đáy ảnh của chính ô đó (ảnh neo 0.5 nên phải trừ nửa chiều cao).
        btn.setPosition(0, -img.height * img.getScaleY() / 2 - 26);
        img.addChild(btn);
        NumUnit.initLabelWithStrParser(btn.width/2, btn.height/2, btn, LANSTR.AwakenView_qianwang, null, null, null, 0, 0, null, null, gameColor.btn_yellow);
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
