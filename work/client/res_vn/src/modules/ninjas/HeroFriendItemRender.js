/**
 * Created by Administrator on 2014/6/16.
 */
ccui.Layout.extend = cc.Class.extend;

var HeroFriendItemRender = ccui.Layout.extend({

    _data: null,

    ctor: function (data) {
        this._super();

        this._data = data;

        this.init();
    },

    init:function() {

        var itemBg = NumUnit.initButtonUI(resPlist.board_skill_get, resPlist.board_skill_get, function() {
            cc.log("onTouch");

        }, this);
        itemBg.anchorX = itemBg.anchorY = 0;
        this.addChild(itemBg);

        this.setSize(cc.size(itemBg.width, itemBg.height));

        for(var i = 0; i < 2; i++) {
            NumUnit.initImage(60 + 110 * i, itemBg.height / 2, resPlist.ninjia_pic, this);
        }
    }
});