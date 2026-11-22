/**
 * Created by Administrator on 2014/7/16.
 *
 * "友情"主界面
 */
var FriendshipView = BaseLayer.extend({

    _targe : null,

    _friendship_arr : null, // 友情数组

    _bg : null,
    scrollView : null,
    _scroll_W : 0,          // 滚动条宽
    _scroll_H : 0,          // 滚动条高
    _itemH : 235,           // 单个物品的高度
    _gap : 10,              // 滚动条间个物品间距

    ctor : function (targe) {
        this.onEase = false;
        this._targe = targe;
        MAINSCENE.currentViewStatus = MAINSCENE.FRIEND_VIEW;
        this._super();
    },

    addRes:function() {
        this._super(res_friend);
    },

    initLayer:function() {
        this._super();
        this.init_bg();
        this.init_data();

        // 回退按钮
        NumUnit.initBtnBack(50, WINSIZE.height-50, this, this.onClose);
    },

    init_bg : function () {
        this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, FriendshipRes.tails_mainpanel, this);

        this._scroll_W = this._bg.width - 60;
        this._scroll_H = this._bg.height - 60;

        // 忍队打开友情用
        EventDispatcher.shared().addListener(EventConst.delFriendView, function() {
            this.onClose();
        }, this);
    },

    init_data : function () {

        this._friendship_arr = [];
        for(var i in Config.friendship) {
            this._friendship_arr.push(Config.friendship[i]);
        }

        var len = this._friendship_arr.length;
        var all_item_height = (this._itemH + this._gap) * (Math.ceil(len / 4)) + 200;

        // 创建滚动条
        this.scrollView = ccui.ScrollView.create();
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this.scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this.scrollView.setInnerContainerSize(cc.size(this._scroll_W, all_item_height));
        this.scrollView.setPosition(cc.p(this._bg.x - this._bg.width/2 + 30, this._bg.y - this._bg.height/2 + 30));
        this.scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
        this.addChild(this.scrollView);

        var hp_total = 0;
        var atk_total = 0;
        var mp_total = 0;
        var def_total = 0;
        var mp_def_total = 0;
        for(var i = 0; i < len; i++)
        {
            var hero_id_arr = this._friendship_arr[i].heros.split("/");
            var len_id = hero_id_arr.length;
            var len_getHeros = 0;
            var level = 0;
            var hero_arr = [];
            var getHeros_arr = [];

            if(this._friendship_arr[i].type == 1) // 英雄友情
            {
  
                for(var u = 0; u < hero_id_arr.length; u++) {
                    var hero = new Hero(Config.hero[hero_id_arr[u]]);
                    hero_arr.push(hero);
                }

                for(var u = 0; u < hero_id_arr.length; u++) {
                    for(var j = 0; j < gamePlayer.getHeros.length; j++) {
                        if(hero_id_arr[u] == gamePlayer.getHeros[j].config.id)
                            getHeros_arr.push(gamePlayer.getHeros[j]);
                    }
                }
                len_getHeros = getHeros_arr.length;

                getHeros_arr.sort(function(a, b) {
                    if(a.quality.quality < b.quality.quality)
                        return -1;
                    else
                        return 1;
                });

                if(len_getHeros == len_id)
                    level = getHeros_arr[0].quality.quality;

            }
            else // 头像框
            {
                for(var u = 0; u < hero_id_arr.length; u++) {
                    hero_arr.push(hero_id_arr[u]);
                }


                for(var u = 0; u < hero_id_arr.length; u++) {
                    var itemId = hero_id_arr[u];
                    // J366: khung động 901+ (vd 904 Bộ Băng Vương) không có trong Config.item ⇒ sở hữu theo LbReward (lb_owned)
                    if(!Config.item[itemId]) {
                        try { if(typeof LbReward !== "undefined" && LbReward.owns("frame", Number(itemId))) getHeros_arr.push(itemId); } catch(e) {}
                        continue;
                    }
                    if(Config.item[itemId].quality == 1) // vip头像
                    {

                        if(gamePlayer.vip_lv >= Config.item[itemId].sell_price){
                            getHeros_arr.push(itemId);
                        }
                    }
                    else{
                        if(gamePlayer.findItemNum(itemId) > 0){
                            getHeros_arr.push(itemId);
                        }
                    }
                }

                len_getHeros = getHeros_arr.length;
                if(len_getHeros == len_id)
                {
                    level = 1;
                }
            }

            

            if(len_getHeros == len_id)
            {
                if(this._friendship_arr[i].atk != 0) {
                    var atk = null;
                    if(level <= 10)
                        atk = this._friendship_arr[i].atk + (level - 1) * this._friendship_arr[i].atk_inc;
                    else
                        atk = (this._friendship_arr[i].atk + (level - 1) * this._friendship_arr[i].atk_inc) * 2;
                    atk_total += atk;
                }
                if(this._friendship_arr[i].mp != 0) {
                    var mp = null;
                    if(level <= 10)
                        var mp = this._friendship_arr[i].mp + (level - 1) * this._friendship_arr[i].mp_inc;
                    else
                        mp = (this._friendship_arr[i].mp + (level - 1) * this._friendship_arr[i].mp_inc) * 2;
                    mp_total += mp;
                }
                if(this._friendship_arr[i].def != 0) {
                    var def = null;
                    if(level <= 10)
                        def = this._friendship_arr[i].def + (level - 1) * this._friendship_arr[i].def_inc;
                    else
                        def = (this._friendship_arr[i].def + (level - 1) * this._friendship_arr[i].def_inc) * 2;
                    def_total += def;
                }
                if(this._friendship_arr[i].mp_def != 0) {
                    var mp_def = null;
                    if(level <= 10)
                        mp_def = this._friendship_arr[i].mp_def + (level - 1) * this._friendship_arr[i].mp_def_inc;
                    else
                        mp_def = (this._friendship_arr[i].mp_def + (level - 1) * this._friendship_arr[i].mp_def_inc) * 2;
                    mp_def_total += mp_def;
                }
                if(this._friendship_arr[i].hp != 0) {
                    var hp = null;
                    if(level <= 10)
                        hp = this._friendship_arr[i].hp + (level - 1) * this._friendship_arr[i].hp_inc;
                    else
                        hp = (this._friendship_arr[i].hp + (level - 1) * this._friendship_arr[i].hp_inc) * 2;
                    hp_total += hp;
                }
            }

            // 显示滚动条上物品
            var item = new FriendshipItemRender(this._friendship_arr[i], this._targe, len_getHeros, len_id, level, hero_arr, getHeros_arr);
            item.x = this._scroll_W / 8 * ((i % 4) * 2 + 1);
            item.y = all_item_height - this._itemH/2 - (this._itemH + this._gap) * parseInt(i/4) + this._gap/2 - 10 - 200;
            this.scrollView.addChild(item);
        }

        // 当前效果描述
        var shouji_txt = NumUnit.initLabelWithStrParser(this.scrollView.width/2, all_item_height - 20, this.scrollView,LANSTR.FriendshipView_wuxushangzhen,null, gameColor.gold);
        var xiaoguo_txt = NumUnit.initLabelWithStrParser(90, all_item_height - shouji_txt.height - 40, this.scrollView,LANSTR.FriendshipView_danqianxiaoguo,null, gameColor.gold);
        var hp_txt = NumUnit.initLabelTwoColor(xiaoguo_txt.x - 40, all_item_height - shouji_txt.height - xiaoguo_txt.height - 70, this.scrollView, Cache.languageConfig.FriendshipView_desSize, LANSTR.FriendshipView_xueliang, gameColor.gold, "+" + hp_total, cc.color.WHITE);
        var atk_txt = NumUnit.initLabelTwoColor(this.scrollView.width/2 - 100, all_item_height - shouji_txt.height - xiaoguo_txt.height - 70, this.scrollView, Cache.languageConfig.FriendshipView_desSize, LANSTR.FriendshipView_wugong, gameColor.gold, "+" + atk_total, cc.color.WHITE);
        var chagong_txt = NumUnit.initLabelTwoColor(this.scrollView.width - 260, all_item_height - shouji_txt.height - xiaoguo_txt.height - 70, this.scrollView, Cache.languageConfig.FriendshipView_desSize, LANSTR.FriendshipView_chagong, gameColor.gold, "+" + mp_total, cc.color.WHITE);
        var def_txt = NumUnit.initLabelTwoColor(xiaoguo_txt.x - 40, all_item_height - shouji_txt.height - xiaoguo_txt.height - 110, this.scrollView, Cache.languageConfig.FriendshipView_desSize, LANSTR.FriendshipView_wufang, gameColor.gold, "+" + def_total, cc.color.WHITE);
        var chafang_txt = NumUnit.initLabelTwoColor(this.scrollView.width/2 - 100, all_item_height - shouji_txt.height - xiaoguo_txt.height - 110, this.scrollView, Cache.languageConfig.FriendshipView_desSize, LANSTR.FriendshipView_chafang, gameColor.gold, "+" + mp_def_total, cc.color.WHITE);


        //for(var i = 0; i < len; i++)
        //{
        //    var item = new FriendshipItemRender(this._friendship_arr[i], this._targe);
        //    item.x = this._scroll_W / 8 * ((i % 4) * 2 + 1);
        //    item.y = all_item_height - this._itemH/2 - (this._itemH + this._gap) * parseInt(i/4) + this._gap/2 - 10 - 200;
        //    this.scrollView.addChild(item);
        //}

        if(mapMainIsAgain) {
            mapMainIsAgain = false;
            var targe = cc.director.getRunningScene();
            var difficult = parseInt(mapMainChapterId / 1000) % 10 + 1;
            var fightGo = new FightGoView(mapMainChapterId, targe, difficult);
            targe.addChild(fightGo, 25);
        }
    },

    onClose:function() {
        if(!NinjaMainLayer.openFriend)
            this.parent.selectNone();
        NinjaMainLayer.openFriend = false;
        MAINSCENE.currentViewStatus = MAINSCENE.NINJA_VIEW;
        if(MainSceneLayer.openDropMenu && this.parent.drop_menu)
            this.parent.drop_menu.openMenu();
        this._super();
    },

    onExit:function() {
        FriendshipView.openNinja = false;
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});

// 友情打开伙伴界面
FriendshipView.openNinja = false;