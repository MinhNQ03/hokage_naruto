/**
 * Created by Administrator on 2014/8/13.
 */
var BlacklistView = BaseLayer.extend({

    _blackListArr : [],
    _scrollView : null,
    _scroll_W : null,
    _scroll_H : null,

    ctor : function() {
        this._super();

        this.init_bg();

        // 获取黑名单
        EventDispatcher.shared().addListener(SVRCMD.BlackList, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BlackList);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            if(data.data.blacks)
                this._blackListArr = data.data.blacks;

            this._scroll_W = 500;
            this._scroll_H = 400;
            this.init_data();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.BlackList, []);

        // 更新黑名单列表
        var _this = this;
        EventDispatcher.shared().addListener(EventConst.updateBlacklist, function(cmd, data) {
            _this.updateList(data[0]);
        }, Delgate.delgate_BlackListView);
    },

    init_bg : function() {
        var bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 600, 500, this, 2);
        NumUnit.initBtnClose(bg.x + bg.width/2, bg.y + bg.height/2, this, this.onClose);

//        var title = NumUnit.initLabel(bg.x, bg.y + bg.height/2 - 30, this, 30, "聊天屏蔽黑名单", gameColor.gold);
        NumUnit.initImage(bg.x, bg.y + bg.height/2 - 30, resPlist.blackListTitle, this);
    },

    init_data : function() {

        if(this._scrollView) {
            this._scrollView.removeFromParent();
            this._scrollView = null;
        }

        var len = this._blackListArr.length;
        var total_height = 100 * len;

        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, total_height));
        this._scrollView.setPosition(cc.p(WINSIZE.width/2 - this._scroll_W/2, WINSIZE.height/2 - this._scroll_H/2 - 30));
        this._scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);

        for(var i = 0; i < len; i++)
        {
            var item = new BlacklistItemRedener(this._blackListArr[i]);
            item.x = this._scrollView.width/2;
            item.y = this._scrollView.getInnerContainerSize().height - 50 - 100 * i;
            this._scrollView.addChild(item);
        }

        this.addChild(this._scrollView);
    },

    updateList : function(target_id) {
        for(var i = 0; i < this._blackListArr.length; i++)
        {
            if(target_id == this._blackListArr[i].target_id)
            {
                this._blackListArr.splice(i, 1);
                this.init_data();
            }
        }
    },

    onExit : function() {
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_BlackListView);
        this._super();
    }
});