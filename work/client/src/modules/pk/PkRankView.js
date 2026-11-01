/**
 * Created by Administrator on 2014/7/4.
 */

var PkRankView = BaseLayer.extend({

    _targe: null,
    _tableView: null,
    _ranks: [],          // 所有排名信息
    _len: 0,

    _itemH: 106,         // 单个 item 的高度
    gap: 8,              // 滚动条间距
    scroll_W: 0,         // 滚动条宽 高
    scroll_H: 0,

    ctor: function (targe) {
        this._super();

        this._targe = targe;
        this._ranks = [];

        var scrollBg = this.scrollBg = cc.Sprite.create(resPlist.shop_mainpanel);
        scrollBg.x = WINSIZE.width / 2;
        scrollBg.y = WINSIZE.height / 2 - 30;
        this.addChild(scrollBg);

        NumUnit.initImage(scrollBg.width / 2, scrollBg.height - 27, resPlist.pvp_rank_title, scrollBg);

        this.scroll_W = scrollBg.width - 40;
        this.scroll_H = scrollBg.height - 90;

        NumUnit.initBtnClose(scrollBg.x + scrollBg.width / 2 - 10, scrollBg.y + scrollBg.height / 2 - 10, this, this.onClose);
        this.addScroll();
    },

    addScroll: function () {
        EventDispatcher.shared().addListener(SVRCMD.ArenaRank, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ArenaRank);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            for (var i in data.data["ranks"]) {
                var pkVo = new PkVo(data.data["ranks"][i]);
                // `ranks` là MẢNG PkVo (mỗi dòng có `rank` — như LimitedArenaRank ở ArenaLimitedView.js:773-776):
                // lấy hạng của chính dòng. Lấy khoá mảng làm hạng thì dòng đầu = hạng 0, mà
                // PkRankItemRender.js:20-27 chọn ảnh `#pvp_panel_0.png` (không có) ⇒ cc.Sprite.create trả
                // undefined ⇒ listener ném "reading 'textureLoaded'" và cả bảng xếp hạng trắng.
                pkVo.rank = Number(pkVo.rank) || (parseInt(i) + 1);
                this._ranks.push(pkVo);
            }
            // 排序
            this._ranks.sort(function (foe_1, foe_2) {
                if (foe_1.rank < foe_2.rank) {
                    return -1;
                } else {
                    return 1;
                }
            });
            this.initScroll();
        }, this);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ArenaRank, []);
    },

    initScroll: function () {
        var len = this._ranks.length;
        if (len <= 0)
            return;
        var all_itemH = (this._itemH + this.gap) * len;      // 全部 items 的总高度
        if (all_itemH < this.scroll_H)
            all_itemH = this.scroll_H;

        // 创建滚动条
        this.scrollView = ccui.ScrollView.create();
        //this.scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);

        for (var i = 0; i < len; i++) {
            var item = new PkRankItemRender(this, this._ranks[i]);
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