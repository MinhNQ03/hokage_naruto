/**
 * Created by Administrator on 2014/10/16.
 */

var MineralNotes = BaseLayer.extend({

    scrollView:null,
    scrollBg:null,
    _itemH:106,         // 单个 item 的高度
    gap:8,             // 滚动条间距
    scroll_W:0,         // 滚动条宽 高
    scroll_H:0,

    ctor: function (datas) {
        this._super();

        this.initBg();
        this.initScroll(datas);
    },

    initBg:function() {
        var scrollBg = this.scrollBg = cc.Sprite.create(resPlist.shop_mainpanel);
        scrollBg.x = WINSIZE.width / 2;
        scrollBg.y = WINSIZE.height / 2;
        this.addChild(scrollBg);

        NumUnit.initImage(scrollBg.width/2, scrollBg.height - 27, resPlist.pvp_note_title, scrollBg);

        this.scroll_W = scrollBg.width - 40;
        this.scroll_H = scrollBg.height - 90;

        NumUnit.initBtnClose(scrollBg.x + scrollBg.width / 2 - 10, scrollBg.y + scrollBg.height / 2 - 10, this, this.onClose);
    },

    initScroll:function(datas) {
        var len = datas.length;
        if(len <= 0)
            return ;
        var all_itemH = (this._itemH + this.gap) * len;      // 全部 items 的总高度
        if(all_itemH < this.scroll_H)
            all_itemH = this.scroll_H;

        // 创建滚动条
        this.scrollView = ccui.ScrollView.create();

        for(var i = 0; i < len; i++) {
            var item = new MineralNotesItem(datas[i]);
            item.setPosition((this.scroll_W - item.width) / 2, all_itemH - this._itemH - (this._itemH + this.gap) * i);
            this.scrollView.addChild(item);
        }

        // 设置滑动方向
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // 可视区域大小
        this.scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        // 总区域大小
        this.scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_itemH));
        this.scrollView.setPosition(this.scrollBg.x - this.scrollBg.width / 2 + 20, this.scrollBg.y - this.scrollBg.height / 2 + 20);
        // 是否回弹
        //this.scrollView.setBounceEnabled(true);
        this.addChild(this.scrollView, 2);
    }
});