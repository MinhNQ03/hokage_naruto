/**
 * Created by Administrator on 2014/7/16.
 */
ccui.Layout.extend = cc.Class.extend;

var FriendshipLookItem = ccui.Layout.extend({

    _obj : null,
    _getHeros_arr : null,
    _targe : null,
    _ishas : null,          // 是否拥有此英雄
    _grey : null,
    _index : null,

    ctor : function (obj, getHeros_arr, targe) {
        this._super();

        this.setSize(cc.size(100, 100));

        this._obj = obj;
        this._getHeros_arr = getHeros_arr;
        this._targe = targe;
        this._ishas = false;
        this.init_bg();
    },

    init_bg : function () {

        for(var i = 0; i < this._getHeros_arr.length; i++) {
            if(this._obj.config.id == this._getHeros_arr[i].config.id)  // 判断是否有此英雄
            {
                this._obj = this._getHeros_arr[i];
                this._ishas = true;
            }
        }

        var npc_btn = NumUnit.initButtonUI("#head_" + this._obj.config.icon + ".jpg", "#head_" + this._obj.config.icon + ".jpg", this.toSeeAttribute, this);
        npc_btn.setPosition(0, 0);
        this.addChild(npc_btn);
        var frame = NumUnit.initImage(0,0, "#head_quality_" + this._obj.quality.quality + ".png", this);

        // 遮罩
        this._grey = cc.Sprite.create();
        this._grey.setTextureRect(cc.rect(0, 0, 100, 100));
        this._grey.setColor(cc.color(0, 0, 0, 0));
        this._grey.setAnchorPoint(cc.p(0.5, 0.5));
        this.addNode(this._grey);
        this._grey.setVisible(false);
        this._grey.setOpacity(100);

        // 魂魄数量显示
        var soul = NumUnit.initLabel(0, -70, this, 20, LANSTR.FriendshipLookItem_soul + gamePlayer.findSoulNum(this._obj.config.id) + "/" + this._obj.config.sum_soul);
        soul.setVisible(false);

        if(!this._ishas)
        {
            this._grey.setVisible(true);
            soul.setVisible(true);
        }
    },

    toSeeAttribute : function () {
        cc.log("查看属性");
        if(this._ishas)
        {
            if(NinjaMainLayer.openFriend) // 若是从忍队界面打开
            {
                EventDispatcher.shared().dispatchEvent(EventConst.updateHeroView, this._obj.getUnzipObj());
                EventDispatcher.shared().dispatchEvent(EventConst.updateHero);
                EventDispatcher.shared().dispatchEvent(EventConst.delFriendView2);
                EventDispatcher.shared().dispatchEvent(EventConst.delFriendView);
            }
            else
            {
                var arr = new Array();
                for(var i = 0; i < gamePlayer.getHeros.length; i++) {
                    arr.push(gamePlayer.getHeros[i].getUnzipObj());
                    if(this._obj.config.id == gamePlayer.getHeros[i].config.id)
                        this._index = i;
                }
                var layer = new PartnerMain(arr, this._index);
                FriendshipView.openNinja = true;
//                var layer = new PartnerMain(gamePlayer.getHeros, this._index);
                this._targe.addChild(layer, 22);
            }
        }
        else
        {
            var layer = new SoulComingView(this._obj);
            this._targe.addChild(layer, 22);
        }
    }
});