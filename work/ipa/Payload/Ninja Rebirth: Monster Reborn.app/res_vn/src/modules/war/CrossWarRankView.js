/**
 * Created by Administrator on 2014/10/14.
 *
 * "公会战绩排行"界面
 */
var CrossWarRankView = BaseLayer.extend({

    _rank_arr : null,   // 公会排行榜数组
    _bg : null,
    _itemH:106,         // 单个 item 的高度
    gap:8,              // 滚动条间距
    scroll_W:0,         // 滚动条宽 高
    scroll_H:0,

    ctor : function(rank_arr) {
        this._super();

        this._rank_arr = rank_arr;

        this.scroll_W = 900;
        this.scroll_H = 490;

        this.init_bg();
        this.init_scroll();
    },

    init_bg : function() {
//        this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, resPlist.shop_mainpanel, this);
        var bg = this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 - 30, UnionRes.war_floor, this);
        var di = NumUnit.initScale9Sprite(bg.x, bg.y + bg.height/2 + 20, 650, 50, this, 7);
        var zs_left = NumUnit.initImage(di.x - 160, di.y, UiRes.explain_zs, this);
        var zs_right = NumUnit.initImage(di.x + 160, di.y, UiRes.explain_zs, this);
        zs_right.scaleX = -1;
        var title = NumUnit.initLabel(bg.x, bg.y + bg.height/2 + 20, this, 30, LANSTR.WarRankView_title, cc.color.YELLOW);
        NumUnit.initBtnClose(this._bg.x + this._bg.width / 2 - 10, this._bg.y + this._bg.height / 2 - 10, this, this.onClose);

    },

    init_scroll : function() {
        var len = this._rank_arr.length;
        if(len <= 0)
            return;
        else if(len >= 50)
            len = 50;
        var all_itemH = (this._itemH + this.gap) * len;     // 全部items的总高度
        if(all_itemH < this.scroll_H)
            all_itemH = this.scroll_H;

        this.scrollView = ccui.ScrollView.create();
//        this.scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this.scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        this.scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_itemH));
        this.scrollView.setPosition(this._bg.x - 450, this._bg.y - 250);
        this.addChild(this.scrollView, 2);

        for(var i = 0; i < len; i++) {
            var item = new CrossWarRankItemRender(i, this._rank_arr[i]);
            item.x = (this.scroll_W - item.width) / 2;
            item.y = all_itemH - this._itemH/2 - (this._itemH + this.gap) * i;
            this.scrollView.addChild(item);
        }
    }
});