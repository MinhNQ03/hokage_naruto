/**
 * Created by Administrator on 2014/12/9.
 */
ccui.Layout.extend = cc.Class.extend;

var CrossBossMainViewItem = ccui.Layout.extend({

    _data : null,

    ctor : function (data, mainSec, lastHeros, cost) {
        this._super();

        this._data = data;
        this._mainSec = mainSec
        this._lastHeros = lastHeros
        this._cost = cost;
        // bg.anchorX = bg.anchorY = 0;

        // bg.scaleX = 0.8
        // bg.setPosition(0,0);
        // this.addChild(bg);
        var height = 400
        var width = 200
        this.setSize(cc.size(width, height));

        NumUnit.initLabel(width / 2, height - 30, this, 28, "Lv:" + data.min_lv + "~" + data.max_lv, null, null, 0,0,0.5, 1);
        //NumUnit.initLabel(width / 2, height - 60, this, 28, "%" + data.bonus_rate + "Point", null, null, 0,0,0.5, 1);

        var _this = this;
        var info = data
        var icon_id = Math.round(info.icon  % 100000)

        var headInfo = Config.player_head[icon_id];
        if(headInfo) var scale = headInfo.scale || 1



        cc.loader.load(["res/character/skeleton_" + icon_id + ".json", "res/character/texture_" + icon_id + ".json", "res/character/texture_" + icon_id + ".png"], function(){

            var armatureHero = DragonBonesNode.create("skeleton_" + icon_id, "texture_" + icon_id, "character_" + icon_id);
            if(!armatureHero)
                return ;

            armatureHero.setPosition(width/ 2, height - 250);
            _this.addChild(armatureHero);
            armatureHero.gotoAndPlay("wait");
            juggler.add(armatureHero);
            _this.armatureHero = armatureHero
            armatureHero.scale = scale
        });

        if(info.server_id != 0)
        {
            NumUnit.initLabel(width / 2, 135, this, 28, "S" + info.server_id, null, null, 0,0,0.5, 1);
        }


        var playerName = info.player_name
        if(playerName == null || playerName == "") {
            playerName = LANSTR.AboardView_txt_name
        }


        NumUnit.initLabel(width / 2, 95, this, 28, playerName, null, null, 0,0,0.5, 1);
    
        var join_btn = NumUnit.initButtonUI(resPlist.activity_join, resPlist.activity_join, this.toJoin, this);
        join_btn.setPosition(width/2, 35);
        this.addChild(join_btn)

        if(data.isCanJoin) 
            join_btn.setColor(cc.color(255, 255, 255))
        else
            join_btn.setColor(cc.color(80, 80, 80))
    },

    setType : function(type){
        this._type = type
    },

toJoin : function () {
        if(!this._data.isCanJoin) return

        if(this._data.isCountFull) {
            NumUnit.prompts(LANSTR.TrainChooseView_countyiyongwan);
            return;
        }

        if(this._type == MAPCONST.TAB_ELITE && gamePlayer.stone < this._cost)
        {
            NumUnit.prompts(LANSTR.PkView_zuanshibuzu);     
            return;
        }

        var layer = new CrossBossEmbattleView(this._data, this._type || 0, this._lastHeros || "");
        if(this._mainSec) this._mainSec.addChild(layer, tagMain.NINJA_MAIN_LAYER, this.popupTag);
    },

    onExit:function() {
        if(this.armatureHero)
            juggler.remove(this.armatureHero);
        this._super();
    }

});