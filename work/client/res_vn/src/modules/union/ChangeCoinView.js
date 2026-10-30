/**
 * Created by Administrator on 2014/9/17.
 *
 * "修改公会图标"界面
 */
var ChangeCoinView = BaseLayer.extend({

    _bg:null,
    _headH:116,     // 单个图标高度
    gap:10,         // 间距
    scroll_W:0,     // 滚动条宽 高
    scroll_H:0,
    _icons : [],

    ctor : function() {
        this._super();
        this.bgTouch = true;

        this.init_bg();
        this.init_scroll();
    },

    init_bg : function() {
        var sprite = NumUnit.initScale9Sprite(0,0, 700, 500, null, 2);
        this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, sprite, this);

        this.scroll_W = this._bg.width - 60;
        this.scroll_H = this._bg.height - 80;

        var di = NumUnit.initScale9Sprite(this._bg.x, this._bg.y + this._bg.height/2 - 35, 600, 44, this, 6);
        var zs_left = NumUnit.initImage(di.x - 160, di.y, UiRes.explain_zs, this);
        var zs_right = NumUnit.initImage(di.x + 160, di.y, UiRes.explain_zs, this);
        zs_right.scaleX = -1;
        NumUnit.initLabel(this._bg.x, this._bg.y + this._bg.height/2 - 35, this, 28, LANSTR.ChangeCoinView_choose);
    },

    init_scroll : function() {
        for(var id in Config.equip) {
            var icon = Config.equip[id].img_id;
            var had = false;
            for(var j in this._icons) {
                if (this._icons[j] == icon) {
                    had = true;
                    break;
                }
            }
            if(had || icon == 0)
                continue;

            this._icons.push(icon);
        }

        var len = this._icons.length;
        if(len <= 0)
            return;
        var all_heroH = (this._headH + this.gap) * Math.ceil(len/5);
        if(all_heroH < this.scroll_H)
            all_heroH = this.scroll_H;

        var scrollView = ccui.ScrollView.create();
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_heroH));
        scrollView.setPosition(cc.p(this._bg.x - this._bg.width / 2 + 30, this._bg.y - this._bg.height / 2 + 20));
        this.addChild(scrollView, 2);

        for(var i in this._icons) {
            var icon = this._icons[i];
            var img = NumUnit.initImage(this.scroll_W * (i%5*3 + 2) / 16, all_heroH - this._headH / 2 - (this._headH + this.gap) * Math.floor(i/5), "#equip_" + icon + ".jpg", scrollView);
            var head = NumUnit.initButtonUI("#item_frame_3.png", "#item_frame_3.png", this.onSelect, this);
            head.setPosition(img.x, img.y);
            head.tag = icon; // icon 存入 tag
            scrollView.addChild(head, 1);
        }

    },

    onSelect:function(targe) {
        EventDispatcher.shared().dispatchEvent(EventConst.updateUnionIcon, [targe.tag]);
        this.onClose();
    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
})