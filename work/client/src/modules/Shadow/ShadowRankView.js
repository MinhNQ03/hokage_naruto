/**
 * Created by Administrator on 2014/12/8.
 *
 * "排行榜"界面
 */
var ShadowRankView = BaseLayer.extend({

    _tableView:null,
    _ranks:null,        // 所有排名信息
    _len:0,

    _itemH:106,         // 单个 item 的高度
    gap:8,              // 滚动条间距
    scrollBg : null,
    scroll_W : null,
    scroll_H : null,

    ctor : function(ranks) {
        this._super();

        this._ranks = [];

        for(var i in ranks) {
            this._ranks.push(ranks[i]);
        }
        // 排序
        this._ranks.sort(function(foe_1,foe_2) {
            if(foe_1.rank < foe_2.rank) {
                return -1;
            } else {
                return 1;
            }
        });

        var scrollBg = this.scrollBg = cc.Sprite.create(resPlist.shop_mainpanel);
        scrollBg.x = WINSIZE.width / 2;
        scrollBg.y = WINSIZE.height / 2 - 30;
        this.addChild(scrollBg);

        NumUnit.initImage(scrollBg.width / 2, scrollBg.height - 27, resPlist.pvp_rank_title, scrollBg);

        this.scroll_W = scrollBg.width - 40;
        this.scroll_H = scrollBg.height - 90;

        NumUnit.initBtnClose(scrollBg.x + scrollBg.width / 2 - 10, scrollBg.y + scrollBg.height / 2 - 10, this, this.onClose);

        var len = this._ranks.length;
        if(len <= 0)
            return;

        var all_itemH = (this._itemH + this.gap) * len;      // 全部 items 的总高度
        if(all_itemH < this.scroll_H)
            all_itemH = this.scroll_H;

        // 创建滚动条
        this.scrollView = ccui.ScrollView.create();
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this.scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        this.scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_itemH));
        this.scrollView.setPosition(this.scrollBg.x - this.scrollBg.width / 2 + 20, this.scrollBg.y - this.scrollBg.height / 2 + 20);
        this.addChild(this.scrollView, 2);

        for(var i = 0; i < len; i++) {
            var item = new ShadowRankItemRender(this._ranks[i]);
            item.setPosition((this.scroll_W - item.width) / 2, all_itemH - this._itemH - (this._itemH + this.gap) * i);
            this.scrollView.addChild(item);
        }
    },

    onExit : function() {
        this._ranks = null;
        this._super();
    }
});