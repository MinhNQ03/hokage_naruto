/**
 * Created by chen36 on 2015/3/19.
 *
 * "选择玩家界面"
 */
var ChoosePlayerView = BaseLayer.extend({

    _bg : null,
    _data:null,
    _scrollView : null,

    ctor : function () {
        this._super();
        this.init_bg();
        this.init_scroll();
    },

    init_bg : function () {
        this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, LandingRes.choose_bg, this);

    },

    init_scroll : function () {
        var scroll_W = 260;
        var scroll_H = 330;
        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(scroll_W, scroll_H));
        this._scrollView.setPosition(cc.p(this._bg.x - scroll_W/2, this._bg.height/2 - 30));
        this._scrollView.setTouchEnabled(true);
        this.addChild(this._scrollView);
    },

    setData: function (data) {
        this._data = data;
        this.commitData();
    },

    commitData: function () {
        if(!this._data) return;
        var all_content_height = this._data.length * 110;
        this._scrollView.setInnerContainerSize(cc.size(260, all_content_height));
        for(var i = 0; i < this._data.length; i++)
        {
            var item = new ChoosePlayerItemRender();
            item.setData(this._data[i]);
            item.x = this._scrollView.width/2;
            item.y = this._scrollView.getInnerContainerSize().height - 55 - 110 * i;
            this._scrollView.addChild(item);
        }
    }
});