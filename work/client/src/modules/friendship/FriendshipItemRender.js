/**
 * Created by Administrator on 2014/7/16.
 */
ccui.Layout.extend = cc.Class.extend;

var FriendshipItemRender = ccui.Layout.extend({

    _obj : null,
    _targe : null,
    _hero_id_arr : [],     // 英雄id数组
    _hero_arr : [],        // 英雄数组
    _getHeros_arr : [],    // 已获得英雄数组
    _len_id : null,        // 英雄id数组长度
    _len_getHeros : null,  // 已获得英雄数组长度
    _level : null,         // 友情等级
    _txt : null,

    ctor : function (obj, targe, len_getHeros, len_id, level, hero_arr, getHeros_arr) {
        this._super();

//        this.setSize(cc.size(192, 235));

        this._obj = obj;
        this._targe = targe;
        this._len_getHeros = len_getHeros;
        this._len_id = len_id;
        this._level = level;
        this._hero_arr = hero_arr;
        this._getHeros_arr = getHeros_arr;
        this._type = this._obj.type;

        this._hero_id_arr = this._obj.heros.split("/");
        //this._len_id = this._hero_id_arr.length;
        this.init_bg();
    },

    init_bg : function () {
        if(this._type == 1) // 英雄友情
        {
            var heroFirst = new Hero(Config.hero[this._hero_id_arr[0]]);
            //this._hero_arr = [];
            //for(var i = 0; i < this._hero_id_arr.length; i++) {
            //    var hero = new Hero(Config.hero[this._hero_id_arr[i]]);
            //    this._hero_arr.push(hero);
            //}
            //
            //this._getHeros_arr = [];
            //for(var i = 0; i < this._hero_id_arr.length; i++) {
            //    for(var j = 0; j < gamePlayer.getHeros.length; j++) {
            //        if(this._hero_id_arr[i] == gamePlayer.getHeros[j].config.id)
            //            this._getHeros_arr.push(gamePlayer.getHeros[j]);
            //    }
            //}
            //this._len_getHeros = this._getHeros_arr.length;

            var bg = NumUnit.initImage(0, 0, FriendshipRes.friend_panel, this);
            var headImg = NumUnit.initImageTwo(0, 65, gamePlayer.getIcon(heroFirst.config.icon), gamePlayer.getFrame(heroFirst.config.icon), this);
            headImg.setScale(0.75);
            var name_floor = NumUnit.initImage(0, -5, FriendshipRes.pvp_mainpanel_02, this);
            var foe_name = NumUnit.initLabel(name_floor.x, name_floor.y, this, 22, this._obj.name);
        }
        else{

            var bg = NumUnit.initImage(0, 0, FriendshipRes.friend_panel, this);
            try { if(typeof LbReward !== "undefined") LbReward.ensure("frame", Number(this._hero_id_arr[0])); } catch(e) {} // J366: alias #item_90x cho khung động
            var texture = "#item_" + this._hero_id_arr[0] + ".png";
            var headImg = NumUnit.initImage(0, 65, texture, this);
            headImg.setScale(0.68);
            var name_floor = NumUnit.initImage(0, -5, FriendshipRes.pvp_mainpanel_02, this);
            var foe_name = NumUnit.initLabel(name_floor.x, name_floor.y, this, 22, this._obj.name);
        }



        // 增加属性
        this._txt = NumUnit.initLabel(0, -35, this, 20, LANSTR.FriendshipItemRender_all, cc.color.ORANGE);

        // 查看按钮
        var look_btn = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, this.toLookFriendHero, this);
        look_btn.setPosition(0, -80);
        this.addChild(look_btn);
        NumUnit.initLabelYellow(look_btn.x, look_btn.y, this, 24, LANSTR.FriendshipItemRender_look);

        // 友情等级
        //this._getHeros_arr.sort(function(a, b) {
        //    if(a.quality.quality < b.quality.quality)
        //        return -1;
        //    else
        //        return 1;
        //});
        var level_floor = NumUnit.initImage(65, 40, UiRes.team_level, headImg);
        //if(this._len_getHeros == this._len_id)
        //    this._level = this._getHeros_arr[0].quality.quality;
        //else {
        //    this._level = 0;
        //
        //}

        var foe_level = NumUnit.initLabel(level_floor.width/2, level_floor.height/2, level_floor, 20, this._level);

        if(this._len_getHeros == this._len_id){
            var str = "";
            if(this._obj.atk != 0) {
                str = this._obj.atk + (this._level - 1) * this._obj.atk_inc;
                if(this._level > 10)
                    str = str*2;
                this._txt.setString(LANSTR.FriendshipItemRender_atk + str);
            }
            if(this._obj.mp != 0) {
                str = this._obj.mp + (this._level - 1) * this._obj.mp_inc;
                if(this._level > 10)
                    str = str*2;
                this._txt.setString(LANSTR.FriendshipItemRender_mp + str);
            }
            if(this._obj.def != 0) {
                str = this._obj.def + (this._level - 1) * this._obj.def_inc;
                if(this._level > 10)
                    str = str*2;
                this._txt.setString(LANSTR.FriendshipItemRender_def + str);
            }
            if(this._obj.mp_def != 0) {
                str = this._obj.mp_def + (this._level - 1) * this._obj.mp_def_inc;
                if(this._level > 10)
                    str = str*2;
                this._txt.setString(LANSTR.FriendshipItemRender_mp_def + str);
            }
            if(this._obj.cri != 0) {
                str = this._obj.cri + (this._level - 1) * this._obj.cri_inc;
                if(this._level > 10)
                    str = str*2;
                this._txt.setString(LANSTR.FriendshipItemRender_cri + str);
            }
            if(this._obj.mp_cri != 0) {
                str = this._obj.mp_cri + (this._level - 1) * this._obj.mp_cri_inc;
                if(this._level > 10)
                    str = str*2;
                this._txt.setString(LANSTR.FriendshipItemRender_mp_cri + str);
            }
            if(this._obj.hp != 0) {
                str = this._obj.hp + (this._level - 1) * this._obj.hp_inc;
                if(this._level > 10)
                    str = str*2;
                this._txt.setString(LANSTR.FriendshipItemRender_hp + str);
            }
        } else {
            this._txt.setString(LANSTR.FriendshipItemRender_weijihuo);
        }
    },

    toLookFriendHero : function () {
        cc.log("查看");
        var layer = new FriendshipLookPopup(this._obj, this._level, this._txt.getString(), this._hero_arr, this._getHeros_arr, this._targe);
        this._targe.addChild(layer, 21);
    }
});