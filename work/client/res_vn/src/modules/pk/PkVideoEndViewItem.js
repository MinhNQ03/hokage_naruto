/**
 * Created by Administrator on 2014/7/8.
 */
ccui.Layout.extend = cc.Class.extend;

var PkVideoEndViewItem = ccui.Layout.extend({

    _bm : null,
    _index : null,

    ctor : function (bm, index) {
        this._super();

        this._bm = bm;
        this._index = index;

        this.init_bg();
    },
//
//    setBm:function(bm){
//        this._bm = bm;
//    },
//
//    setIndex : function(index) {
//        this._index = index;
//    },

    init_bg : function () {
        var team_bg = NumUnit.initImage(0, 0, resPlist.pvp_group_bg, this);
        var lvImg = NumUnit.initImage(-40, 40, UiRes.icon_lv, this);

        var arr = [];
        if(this._index == 0)  // 进攻方
        {
            if(this._bm.result)
            {
                NumUnit.initImage(-team_bg.width/2 + 20, team_bg.height/2 - 10, resPlist.pvp_icon_win, this);
            }
            else
            {
                NumUnit.initImage(-team_bg.width/2 + 20, team_bg.height/2 - 10, resPlist.pvp_icon_lose, this);
            }

            NumUnit.initLabel(lvImg.x + 30, lvImg.y, this, 28, this._bm.atk_lv, gameColor.gold, null, 0, 0, 0);
            NumUnit.initLabel(lvImg.x + 70, lvImg.y, this, 24, this._bm.atk_name, cc.color.WHITE, null, 0, 0, 0);

            arr = this._bm.attackGroupBackup;
        }
        else            // 防守方
        {
            if(this._bm.result)
            {
                NumUnit.initImage(-team_bg.width/2 + 20, team_bg.height/2 - 10, resPlist.pvp_icon_lose, this);
            }
            else
            {
                NumUnit.initImage(-team_bg.width/2 + 20, team_bg.height/2 - 10, resPlist.pvp_icon_win, this);
            }

            NumUnit.initLabel(lvImg.x + 30, lvImg.y, this, 28, this._bm.def_lv, gameColor.gold, null, 0, 0, 0);
            NumUnit.initLabel(lvImg.x + 70, lvImg.y, this, 24, this._bm.def_name, cc.color.WHITE, null, 0, 0, 0);

            arr = this._bm.defenceGroupBackup;
        }

        for(var i = 0; i < arr.length; i++)
        {
            var item = new PkVideoEndHeroItem(arr[i]);
            item.x = -team_bg.width/2 + 50 + i*70;
            item.y = -20;
            this.addChild(item);
        }
    }
});