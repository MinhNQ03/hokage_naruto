/**
 * Created by Administrator on 2014/7/16.
 */

var SelectHeadTails = BaseLayer.extend({

    _bg:null,
    _headH:140,     // 单个头像高度114 + 魂魄数字高度24
    gap:10,         // 间距
    scroll_W:0,     // 滚动条宽 高
    scroll_H:0,
    _excludeId:0,
    _onPick:null,       // T51: callback(hero) — nếu có thì chọn xong KHÔNG đổi ninja đang xem
    _bshowSoul:null,    // 是否显示魂魄数

    ctor: function (bshowSoul, onPick, excludeId) {
        this._super();

        this.bgTouch = true;
        this._bshowSoul = bshowSoul;
        this._onPick = onPick || null;
        this._excludeId = excludeId || 0;
        var sprite = NumUnit.initScale9Sprite(0,0, 600, 490, null, 2);
        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, sprite, this);

        this.scroll_W = bg.width - 30;
        this.scroll_H = bg.height - 100;

        NumUnit.initLabel(bg.width / 2, bg.height - 35, bg, 28, LANSTR.SelectHeadTails_choose);

        this.initScroll();
    },

    initScroll:function() {
        var all_heros = gamePlayer.getHeros;
        if(this._onPick && this._excludeId) {
            all_heros = all_heros.filter(function (h) { return h.id != this._excludeId; }, this);
        }
        var len = all_heros.length;
        if(len <= 0)
            return ;
        var all_heroH = (this._headH + this.gap) * Math.ceil(len/4);      // 全部 head 的总高度
        if(all_heroH < this.scroll_H)
            all_heroH = this.scroll_H;

        // 创建滚动条
        var scrollView = ccui.ScrollView.create();

        for(var i in all_heros) {
            var icon_id = Hero.getHeroAwakenIconId(all_heros[i]);
            var head = NumUnit.initButtonUI("#head_" + icon_id + ".jpg", "#head_" + icon_id + ".jpg", this.onSelect, this);
            head.setPosition(this.scroll_W * (i%4*3 + 2) / 13, all_heroH - 57 - (this._headH + this.gap) * Math.floor(i/4));
            head.tag = all_heros[i].id; // icon 存入 tag
            scrollView.addChild(head);
            NumUnit.initImage(head.x, head.y, "#head_quality_" + all_heros[i].quality.quality + ".png", scrollView, 1);
            if(this._onPick)
                NumUnit.initLabel(head.x, head.y - 73, scrollView, 22, all_heros[i].config.name, null, null, 120);
            else if(!this._bshowSoul)
                NumUnit.initLabel(head.x, head.y - 73, scrollView, 24, LANSTR.SelectHeadTails_soul + gamePlayer.findSoulNum(all_heros[i].id));
        }

        // 设置滑动方向
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // 可视区域大小
        scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        // 总区域大小
        scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_heroH));
        scrollView.setPosition(this._bg.x - this._bg.width / 2 + 15, this._bg.y - this._bg.height / 2 + 30);
        // 是否回弹
        //this.scrollView.setBounceEnabled(true);
        this.addChild(scrollView, 2);
    },

    onSelect:function(targe) {
        var selectHero = null;
        for(var i in gamePlayer.getHeros) {
            if(targe.tag == gamePlayer.getHeros[i].id) {
                selectHero = gamePlayer.getHeros[i];
                break ;
            }
        }
        if(!selectHero) {
            return ;
        }

        if(this._onPick) {  // T51: chế độ chọn ninja cho "Chuyển bí kíp"
            var cb = this._onPick;
            this.onClose();
            cb(selectHero);
            return;
        }
        EventDispatcher.shared().dispatchEvent(EventConst.updateTailsHero, selectHero);
        this.onClose();
    },

    onExit:function (){
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});