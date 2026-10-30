/**
 * Created by Administrator on 2014/10/17.
 */

var ShowPlunderTeam = BaseLayer.extend({

    _bg:null,
    _data: null,

    ctor: function (data) {
        this._super();

        this._data = data;
        this.init_bg();
    },

    init_bg: function () {
        var bg = this._bg = NumUnit.initScale9Sprite(WINSIZE.width / 2, WINSIZE.height / 2, 900, 230, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width / 2 - 10, bg.y + bg.height / 2 - 10, this, this.onClose, 2);

        NumUnit.initImage(bg.x, bg.y, ChatRes.chat_pvp_vs, this);

        this.addTeam(true);
        this.addTeam(false);
    },

    // 队伍
    addTeam:function(isMy) {
        var bg = null;
        var lvImg = null;
        var heros = [];

        // 我方队伍
        if(isMy) {
            bg = NumUnit.initScale9Sprite(this._bg.width/2 - 230, this._bg.height/2, 380, 130, this._bg, 1);

            lvImg = NumUnit.initImage(bg.width/2-40, bg.height/2+40, UiRes.icon_lv, bg);
            NumUnit.initLabel(lvImg.x + 30, lvImg.y, bg, 28, this._data.my_lv, gameColor.gold, null, 0, 0, 0);
            NumUnit.initLabel(lvImg.x + 70, lvImg.y, bg, 24, this._data.my_name, cc.color.WHITE, null, 0, 0, 0);

            if(this._data.is_win == 0)  // 我方输
                NumUnit.initImage(20, bg.height - 10, ChatRes.chat_pvp_icon_lose, bg);
            else
                NumUnit.initImage(20, bg.height - 10, ChatRes.chat_pvp_icon_win, bg);

            heros = this._data.def_heros;
        } else {
            bg = NumUnit.initScale9Sprite(this._bg.width/2 + 230, this._bg.height/2, 380, 130, this._bg, 1);

            lvImg = NumUnit.initImage(bg.width/2-40, bg.height/2+40, UiRes.icon_lv, bg);
            NumUnit.initLabel(lvImg.x + 30, lvImg.y, bg, 28, this._data.foe_lv, gameColor.gold, null, 0, 0, 0);
            NumUnit.initLabel(lvImg.x + 70, lvImg.y, bg, 24, this._data.foe_name, cc.color.WHITE, null, 0, 0, 0);

            if(this._data.is_win == 0)  // 敌方胜
                NumUnit.initImage(20, bg.height - 10, ChatRes.chat_pvp_icon_win, bg);
            else
                NumUnit.initImage(20, bg.height - 10, ChatRes.chat_pvp_icon_lose, bg);

            heros = this._data.atk_heros;
        }

        for(var i = 0; i < heros.length; i++) {
            var item = this.addHead(heros[i]);
            item.x = 50 + 70 * i;
            item.y = 40;
            bg.addChild(item);
        }
    },

    // 英雄头像
    addHead:function(data) {
        var icon_id = Hero.getHeroAwakenIconId(data);

        var headImg = NumUnit.initImageTwo(0, 0, "#head_" + icon_id + ".jpg", "#head_quality_" + data.quality.quality + ".png");
        headImg.setScale(0.6);

        var icon_lv = NumUnit.initImage(10, 10, UiRes.team_level, headImg, 1);
        var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, data.level);
        icon_lv.scale = 0.8;

        return headImg;
    }

});