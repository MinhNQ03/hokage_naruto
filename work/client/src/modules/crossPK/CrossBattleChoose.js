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

    // 16/11 (người dùng): bố cục "Chương" — asset riêng lẻ của người dùng gộp thành atlas cross_choose
    // (work/tools/gen_cross_choose_atlas.py). Toạ độ đo từ ảnh bố cục 1024×576 (gốc trên-trái), dựng trên một
    // node 1024×576 rồi thu theo màn. Thẻ 5v5 "Coming soon" KHÔNG có nút.
    BOARD_W: 1024,
    BOARD_H: 576,
    CARDS: [[167, "06_the_1v1", "1v1"], [340, "07_the_3v3", "3v3"], [511, "08_the_5v5", null],
            [683, "09_the_7v7", "7v7"], [856, "10_the_boss", "boss"]],

    init_bg : function () {
        cc.spriteFrameCache.addSpriteFrames(res.CrossChoose_plist, res.CrossChoose_png);
        var board = this._board = new cc.Node();
        board.setContentSize(this.BOARD_W, this.BOARD_H);
        board.setAnchorPoint(0.5, 0.5);
        board.setPosition(WINSIZE.width / 2, WINSIZE.height / 2);
        board.setScale(Math.min(WINSIZE.width / this.BOARD_W, WINSIZE.height / this.BOARD_H) * 0.98);
        this.addChild(board);

        // Khung bảng: 9 lát (giữ trụ/mây ở góc, giãn cạnh + lòng giấy).
        var panel = cc.Scale9Sprite.createWithSpriteFrameName("cc_01_khung_bang_thong_bao.png", cc.rect(70, 46, 178, 60));
        panel.setPreferredSize(cc.size(900, 468));
        panel.setPosition(532, this.BOARD_H - 318);
        board.addChild(panel, 0);

        this.deco("cc_11_phu_kien_doc_ben_phai.png", 984, 278, 1, 1);   // trụ treo phải: đỉnh nằm dưới nút X như bố cục
        // Viền sóng dưới thu đúng bề ngang khung (900) ⇒ con sóng cuối không thò ra ngoài khung.
        this.deco("cc_18_vien_trang_tri_day.png", 532, 528, 1, 3).setScaleX(900 / 974);
        this.deco("cc_04e_cum_may_trang_tri.png", 58, 432, 1, 4);
        this.deco("cc_04e_cum_may_trang_tri.png", 968, 440, -1, 4);
        this.deco("cc_04e_cum_may_trang_tri.png", 958, 512, -1, 4);   // che mép thẳng của con sóng cuối viền dưới
        this.deco("cc_04b_may_co_nhanh_la.png", 738, 82, 1, 4);
        this.deco("cc_04c_canh_hoa_bay_1.png", 196, 44, 1, 4);
        this.deco("cc_04d_canh_hoa_bay_2.png", 846, 70, 1, 4);
        this.deco("cc_04c_canh_hoa_bay_1.png", 402, 524, 1, 4);
        this.deco("cc_02_logo_tieu_de_chuong.png", 512, 72, 1, 6);
        this.deco("cc_04a_hoa_canh_trang_tri.png", 386, 32, 1, 7);

        for (var i = 0; i < this.CARDS.length; i++) {
            var c = this.CARDS[i];
            // Ảnh thẻ thu vừa LÒNG khung (khung 05 phóng 160×266) ⇒ 5 thẻ đều nhau như ảnh bố cục.
            var card = this.deco("cc_" + c[1] + ".png", c[0], 268, 1, 2);
            card.setScale(Math.min(146 / card.width, 250 / card.height));
            var frame = this.deco("cc_05_khung_the_trong.png", c[0], 268, 1, 3);
            frame.setScaleX(160 / frame.width);
            frame.setScaleY(266 / frame.height);
            if (c[1] === "10_the_boss") this.deco("cc_17_logo_boss.png", c[0], 350, 1, 4);   // ảnh thẻ Boss không có sẵn chữ
            if (c[2]) this.addModeButton(i, c[0], c[2]);
        }
        var close = NumUnit.initButtonUI("#cc_03_nut_dong.png", "#cc_03_nut_dong.png", this.onClose, this);
        close.setPosition(952, this.BOARD_H - 86);
        close.setScale(0.86);
        board.addChild(close, 8);
        this._btn_close = close;
    },

    // Ảnh trang trí tại (x, top) theo toạ độ bố cục; flip = -1 lật ngang.
    deco : function (frame, x, top, flip, z) {
        var sp = cc.Sprite.create("#" + frame);
        sp.setPosition(x, this.BOARD_H - top);
        if (flip < 0) sp.setScaleX(-1);
        this._board.addChild(sp, z || 1);
        return sp;
    },

    // Nút "Chuyển đến" (ảnh nút đã có chữ) dưới thẻ. Giữ tên `_btn_<chế độ>` cho bộ click kiểm.
    // _index giữ như cũ: 1 = 1v1, 2 = 3v3, 3 = 7v7, 4 = Boss.
    addModeButton : function (cardIndex, x, mode) {
        var index = { "1v1": 1, "3v3": 2, "7v7": 3, "boss": 4 }[mode];
        var btn = NumUnit.initButtonUI("#cc_12_nut_chuyen_den.png", "#cc_12_nut_chuyen_den.png", function() {
            this._index = index;
            this.toChooseResult();
        }, this);
        btn.setPosition(x, this.BOARD_H - 448);
        btn.setScale(1.08);
        if (btn.setPressedActionEnabled) btn.setPressedActionEnabled(true);   // nhún khi bấm (ảnh bấm = ảnh thường)
        this._board.addChild(btn, 5);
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
