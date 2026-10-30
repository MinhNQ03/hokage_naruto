/**
 * Created by Administrator on 2014/9/16.
 *
 * "加入公会"界面
 */
var JoinUnionView = cc.Layer.extend({

    _groups : null,
    _logs : null,

    _scroll_W : null,
    _scroll_H : null,

    _scrollView : null,
    _all_content_height : null,

    ctor : function() {
        this._super();

        EventDispatcher.shared().addListener(SVRCMD.BestMatchGroups,function(cmd, data){
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.BestMatchGroups);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return ;
            }

            this._scroll_W = 800;
            this._scroll_H = 370;
            this._groups = data.data.groups;
            this._logs = data.data.logs;
            this.init_content();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.BestMatchGroups, []);
    },

    init_content : function() {

        if(this._scrollView) {
            this._scrollView.removeFromParent();
            this._scrollView = null;
        }

        var len = this._groups.length;
        this._all_content_height = 100 * len;

        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, this._all_content_height));
        this._scrollView.setPosition(cc.p(WINSIZE.width/2 - 400, 60));
        //this._scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
        this._scrollView.setTouchEnabled(true);
        this.addChild(this._scrollView);

        for(var i = 0; i < len; i++)
        {
            var item = new JoinUnionItemRender(this._groups[i], this._logs);
            item.x = this._scrollView.width/2;
            item.y = this._scrollView.getInnerContainerSize().height - 50 - 100 * i;
            this._scrollView.addChild(item);
        }
    },

    onExit : function() {
        this._groups = null;
        this._logs = null;
        this._super();
    }
});