/**
 * Created by Administrator on 2014/8/1.
 */
ccui.Layout.extend = cc.Class.extend;

var ShowBothArrayItem = ccui.Layout.extend({

    _data : null,
    _index : null,

    ctor : function (data, index, datasource) {
        this._super();
        this.setSize(cc.size(430, 180));

        this._data = data;
        this._index = index;
        this.init_bg(datasource);
    },

    init_bg : function(datasource) {
//        var bg = NumUnit.initScale9Sprite(0, 0, 430, 180, this, 1);
        var bg = NumUnit.initImage(0, 0, ChatRes.chat_pvp_group_bg, this);
        var lvImg = NumUnit.initImage(-40, 40, UiRes.icon_lv, this);

        var atkList = [];
        var defList = [];

        if (datasource && datasource.bm) {
            var bm = BattleModle.getModleFromString(datasource.bm.split(","));
            if (bm) {
                atkList = bm.attackGroup || [];
                defList = bm.defenceGroup || [];
            }
        }

        // Parse fallback from _data.atk_heros & _data.def_heros if datasource empty
        if (atkList.length == 0 && this._data) {
            var rawAtk = this._data.atk_heros;
            if (typeof rawAtk === "string" && rawAtk.length > 0) {
                try { rawAtk = JSON.parse(rawAtk); } catch(e) { rawAtk = []; }
            }
            if (rawAtk && rawAtk.length > 0) {
                for (var a = 0; a < rawAtk.length; a++) {
                    var h = rawAtk[a];
                    atkList.push(h.hero ? h : { hero: h });
                }
            }
        }

        if (defList.length == 0 && this._data) {
            var rawDef = this._data.def_heros;
            if (typeof rawDef === "string" && rawDef.length > 0) {
                try { rawDef = JSON.parse(rawDef); } catch(e) { rawDef = []; }
            }
            if (rawDef && rawDef.length > 0) {
                for (var b = 0; b < rawDef.length; b++) {
                    var h = rawDef[b];
                    defList.push(h.hero ? h : { hero: h });
                }
            }
        }

        // 进攻方
        if(this._index == 0)
        {
            if(this._data.is_atk_win == 0)  // 进攻方输
                NumUnit.initImage(bg.x - bg.width/2 + 20, bg.height/2 - 10, ChatRes.chat_pvp_icon_lose, this);
            else
                NumUnit.initImage(bg.x - bg.width/2 + 20, bg.height/2 - 10, ChatRes.chat_pvp_icon_win, this);

            NumUnit.initLabel(lvImg.x + 30, lvImg.y, this, 28, this._data.atk_lv, gameColor.gold, null, 0, 0, 0);
            var atk_name = this._data.atk_name;
            if(!atk_name || atk_name == "")
                atk_name = LANSTR.nonameteam;
            NumUnit.initLabel(lvImg.x + 70, lvImg.y, this, 24, atk_name, cc.color.WHITE, null, 0, 0, 0);

            for(var i = 0; i < atkList.length; i++) {
                var item = new ShowArrayHeroItem(atkList[i]);
                item.x = bg.x - bg.width / 2 + 50 + 70 * i;
                item.y = bg.y - 20;
                this.addChild(item);
            }
        }
        // 防守方
        else if(this._index == 1)
        {
            if(this._data.is_atk_win == 0)  // 防守方赢
                NumUnit.initImage(bg.x - bg.width/2 + 20, bg.height/2 - 10, ChatRes.chat_pvp_icon_win, this);
            else
                NumUnit.initImage(bg.x - bg.width/2 + 20, bg.height/2 - 10, ChatRes.chat_pvp_icon_lose, this);

            NumUnit.initLabel(lvImg.x + 30, lvImg.y, this, 28, this._data.def_lv, gameColor.gold, null, 0, 0, 0);
            var def_name = this._data.def_name;
            if(!def_name || def_name == "")
                def_name = LANSTR.nonameteam;
            NumUnit.initLabel(lvImg.x + 70, lvImg.y, this, 24, def_name, cc.color.WHITE, null, 0, 0, 0);

            for(var i = 0; i < defList.length; i++) {
                var item = new ShowArrayHeroItem(defList[i]);
                item.x = bg.x - bg.width / 2 + 50 + 70 * i;
                item.y = bg.y - 20;
                this.addChild(item);
            }
        }
    }
});