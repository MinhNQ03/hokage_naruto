/**
 * Created by Administrator on 2014/10/17.
 *
 * "战况-进攻或防守战况"界面
 */
var CrossLogbuchAttackView = cc.Layer.extend({

    _arr : null,
    _scroll_W : null,
    _scroll_H : null,
    _scrollView : null,
    _all_content_height : null,

    ctor : function(arr) {
        this._super();
        this._arr = arr;

        this._scroll_W = 760;
        this._scroll_H = 400;
        this.init_scroll();
    },

    init_scroll : function() {
        if(this._scrollView) {
            this._scrollView.removeFromParent();
            this._scrollView = null;
        }

        var len = this._arr.length;
        if(len <= 0)    return;
        this._all_content_height = 100 * len;

        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, this._all_content_height));
        this._scrollView.setPosition(cc.p(WINSIZE.width/2 - this._scroll_W/2, 50));
        //this._scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
        this._scrollView.setTouchEnabled(true);
        this.addChild(this._scrollView);

        for(var i = 0; i < len; i++)
        {
            var itemRender = new CrossWarLogItemRender();
            itemRender.setData(this._arr[i]);
            itemRender.x = 20;
            itemRender.y = this._scrollView.getInnerContainerSize().height- 100 - 100 * i;
            this._scrollView.addChild(itemRender);
        }
    },

    onExit : function() {
        this._arr = [];
        this._super();
    }
});