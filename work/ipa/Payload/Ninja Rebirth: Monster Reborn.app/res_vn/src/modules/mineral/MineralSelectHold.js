/**
 * Created by Administrator on 2014/10/8.
 */

var MineralSelectHold = BaseLayer.extend({

    _page:null,

    ctor:function(page) {
        this._super();

        this._page = page;

        var bg = NumUnit.initScale9Sprite(WINSIZE.width / 2, WINSIZE.height / 2, 840, 290, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width / 2 - 10, bg.y + bg.height / 2 - 10, this, this.onClose, 2);

        var btn_cun = new cc.MenuItemImage(resPlist.judian_icon_village, resPlist.judian_icon_village, function() {
            this.selectPlace(MineralData.HOLD_CUN);
        }, this);
        btn_cun.setPosition(bg.width/2 - 250, 120);

        var btn_Gang = new cc.MenuItemImage(resPlist.judian_icon_sea, resPlist.judian_icon_sea, function() {
            this.selectPlace(MineralData.HOLD_GANG);
        }, this);
        btn_Gang.setPosition(bg.width/2, 120);

        var btn_Lin = new cc.MenuItemImage(resPlist.judian_icon_forest, resPlist.judian_icon_forest, function() {
            this.selectPlace(MineralData.HOLD_LIN);
        }, this);
        btn_Lin.setPosition(bg.width/2 + 250, 120);

        var menu = cc.Menu.create(btn_cun, btn_Gang, btn_Lin);
        menu.setPosition(0,0);
        bg.addChild(menu);

        var title_floor = NumUnit.initImage(bg.width/2, bg.height - 30, UiRes.text_di_red, bg);
        var zs_left = NumUnit.initImage(title_floor.x - 160, title_floor.y, UiRes.explain_zs, bg, 1);
        var zs_right = NumUnit.initImage(title_floor.x + 160, title_floor.y, UiRes.explain_zs, bg, 1);
        zs_right.scaleX = -1;
        NumUnit.initLabel(title_floor.width/2, title_floor.height/2, title_floor, 30, LANSTR.Mineral_holdhold, cc.color.YELLOW);
    },


    selectPlace:function(hold) {
        // 更新 所有防守英雄
        EventDispatcher.shared().addListener(SVRCMD.PlayerTreasure, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.PlayerTreasure);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            MineralData.heros = [];
            var treasures = data.data["treasures"];
            for(var i in treasures) {
                var vo = new PlunderVo(treasures[i]);
                MineralData.heros = MineralData.heros.concat(vo.hero_ids);
            }

            var teamSet = null;
            if(hold == MineralData.HOLD_CUN) { // 选择村子
                teamSet = new MineralTeamSet(MineralData.TYPE_HOLD, MineralData.HOLD_CUN, this._page, this);
            } else if(hold == MineralData.HOLD_GANG) { // 选择港口
                teamSet = new MineralTeamSet(MineralData.TYPE_HOLD, MineralData.HOLD_GANG, this._page, this);
            } else { // 选择林场
                teamSet = new MineralTeamSet(MineralData.TYPE_HOLD, MineralData.HOLD_LIN, this._page, this);
            }
            cc.director.getRunningScene().addChild(teamSet, 3);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.PlayerTreasure, []);
    }
});