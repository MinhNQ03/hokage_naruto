/**
 * Created by Administrator on 2014/7/16.
 */
ccui.Layout.extend = cc.Class.extend;

var FriendshipLookItemFrame = ccui.Layout.extend({

    _obj : null,
    _getHeros_arr : null,
    _targe : null,
    _ishas : null,          // 是否拥有此头像
    _grey : null,
    _index : null,

    ctor : function (obj, getHeros_arr, targe) {
        this._super();

        this.setSize(cc.size(184, 143));

        this._obj = obj;
        this._getHeros_arr = getHeros_arr;
        this._targe = targe;
        this._ishas = false;
        this.init_bg();
    },

    init_bg : function () {

        for(var i = 0; i < this._getHeros_arr.length; i++) {
            if(this._obj == this._getHeros_arr[i])  // 判断是否有 头像框
            {
                this._ishas = true;
                break;
            }
        }

        var icon = this._obj;
        try { if(typeof LbReward !== "undefined") LbReward.ensure("frame", Number(icon)); } catch(e) {} // J366: alias #item_90x cho khung động
        var texture = "#item_" + icon + ".png";
        var npc_btn = NumUnit.initImage(0, 0, texture, this);
        npc_btn.setScale(0.85)


        // 遮罩
        this._grey = cc.Sprite.create();
        this._grey.setTextureRect(cc.rect(0, 0, 184, 143));
        this._grey.setColor(cc.color(0, 0, 0, 0));
        this._grey.setAnchorPoint(cc.p(0.5, 0.5));
        this.addNode(this._grey);
        this._grey.setVisible(false);
        this._grey.setOpacity(100);

        // // 魂魄数量显示
        // var soul = NumUnit.initLabel(0, -70, this, 20, LANSTR.FriendshipLookItem_soul + gamePlayer.findSoulNum(this._obj.config.id) + "/" + this._obj.config.sum_soul);
        // soul.setVisible(false);

        if(!this._ishas)
        {
            this._grey.setVisible(true);
            //oul.setVisible(true);
        }
    }
});