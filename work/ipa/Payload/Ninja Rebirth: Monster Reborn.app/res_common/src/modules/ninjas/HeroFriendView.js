/**
 * Created by Administrator on 2014/6/16.
 */

var HeroFriendView = BaseLayer.extend({

    _hero:null,
    scrollView:null,
    scrollBg:null,
    gap:10,             // 滚动条间距
    _missionH:110,      // 单个 item 的高度

    ctor:function(hero) {
        this._super();
        this.bgTouch = true;
        this._hero = hero;

        this.init();
        this.initScroll();
    },

    init:function () {

        var bg = this.scrollBg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.ninjia_baseboard, this);

        this.scroll_W = bg.width - 60;
        this.scroll_H = bg.height - 80;

        NumUnit.initBtnClose(bg.width - 10, bg.height - 10, bg, this.onClose, 0, this);
    },

    initScroll:function() {

        // 创建滚动条
        this.scrollView = ccui.ScrollView.create();

        var all_heroH = (this._missionH + this.gap) * 5;      // 全部 honors 的总高度
        if(all_heroH < this.scroll_H)
            all_heroH = this.scroll_H;

        for(var i = 0; i < 5; i++) {
            var item = new HeroFriendItemRender(this._hero);
            item.setPosition((this.scroll_W - item.width) / 2, all_heroH - this._missionH - (this._missionH + this.gap) * i);
            this.scrollView.addChild(item);
        }

        // 设置滑动方向
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // 可视区域大小
        this.scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        // 总区域大小
        this.scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_heroH));
        this.scrollView.setPosition(cc.p(this.scrollBg.x - this.scrollBg.width / 2 + 30, this.scrollBg.y - this.scrollBg.height / 2 + 40));
        // 是否回弹
        //this.scrollView.setBounceEnabled(true);
        this.addChild(this.scrollView, 2);
    },

    onExit : function() {
        if(this.scrollBg)
            cc.eventManager.removeListeners(this.scrollBg);
        this._super();
    }
});