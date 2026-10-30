/**
 * Created by Administrator on 2014/12/8.
 */
ccui.Layout.extend = cc.Class.extend;

var ShadowDefendItemRender = ccui.Layout.extend({

    _index : null,
    _def_id_arr : null,
    _def_arr : null,

    ctor : function(index, def_id_arr) {
        this._super();
        this._index = index;
        this._def_id_arr = def_id_arr;
        this._def_arr = [];

        for(var i in this._def_id_arr) {
            for(var u in gamePlayer.getHeros) {
                if(this._def_id_arr[i] == gamePlayer.getHeros[u].config.id)
                    this._def_arr.push(gamePlayer.getHeros[u]);
            }
        }

        // 排序
        this._def_arr.sort(function(a, b){
            if(Config.skill[a.config.id].getValByKey("target_point") > Config.skill[b.config.id].getValByKey("target_point")){
                return -1;
            }else if(Config.skill[a.config.id].getValByKey("target_point") < Config.skill[b.config.id].getValByKey("target_point")){
                return 1;
            }else{
                return b.config.id - a.config.id;
            }
        });

        this.init_bg();
    },

    init_bg : function() {
        var bg = NumUnit.initImage(0, 0, ShadowRes.shadow_defend_floor, this);

        var str = null;
        if(this._index == 0)
            str = ShadowRes.tean_1;
        else if(this._index == 1)
            str = ShadowRes.tean_2;
        else
            str = ShadowRes.tean_3;
        NumUnit.initImage(-210, 0, str, this);

        if(this._def_arr) {
            for(var i = 0; i < this._def_arr.length; i++) {
                var icon_id = Hero.getHeroAwakenIconId(this._def_arr[i]);
                var headImg = NumUnit.initImageTwo(-120 + 81*i, 0, "#head_" + icon_id + ".jpg", "#head_quality_" + this._def_arr[i].quality.quality + ".png", this, 0,0.5,0.5);
                headImg.setScale(0.7);
            }
        }
    }
});

