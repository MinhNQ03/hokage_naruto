/**
 * Created by Administrator on 2014/9/18.
 *
 * "入会申请"界面
 */
var InitiationApplyView = BaseLayer.extend({

    _applyLogs_arr : null,
    _bg : null,
    _scrollView : null,
    _scroll_W : null,
    _scroll_H : null,
    _all_content_height : null,

    ctor : function(applyLogs_arr) {
        this._super();

        this._applyLogs_arr = applyLogs_arr;

        this._scroll_W = 700;
        this._scroll_H = 360;
        this.init_bg();
        this.init_scroll();

        var _this = this;
        EventDispatcher.shared().addListener(EventConst.updateGroupApplyLog, function(cmd, data) {
            for(var i = 0; i < _this._applyLogs_arr.length; i++){
                if(data[0] == _this._applyLogs_arr[i].player_id){
                    _this._applyLogs_arr.splice(i,1);
                }
            }
            _this.init_scroll();
        }, Delgate.delgate_UnionApplyLog);
    },

    init_bg : function() {
//        this._bg = NumUnit.initScale9Sprite(WINSIZE.width/2, WINSIZE.height/2, 800, 500, this, 2);
        this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, UiRes.guild_panel_middle, this);
        NumUnit.initBtnClose(this._bg.x + this._bg.width/2 - 10, this._bg.y + this._bg.height/2 - 10, this, this.onClose);

        var di = NumUnit.initScale9Sprite(this._bg.x, this._bg.y + this._bg.height/2 - 50, 600, 44, this, 6);
        var zs_left = NumUnit.initImage(di.x - 160, di.y, UiRes.explain_zs, this);
        var zs_right = NumUnit.initImage(di.x + 160, di.y, UiRes.explain_zs, this);
        zs_right.scaleX = -1;
        var title = NumUnit.initLabel(this._bg.x, this._bg.y + this._bg.height/2 - 50, this, 30, LANSTR.InitiationApplyView_title);
    },

    init_scroll : function() {
        if(this._scrollView) {
            this._scrollView.removeFromParent();
            this._scrollView = null;
        }

        var len = this._applyLogs_arr.length;
        this._all_content_height = 80 * len;

        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
        this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, this._all_content_height));
        this._scrollView.setPosition(cc.p(this._bg.x-350,this._bg.y -210));
//        this._scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
        this.addChild(this._scrollView);

        for(var i = 0; i < len; i++)
        {
            var item = new InitiationApplyItemRender(this._applyLogs_arr[i]);
            item.x = this._scrollView.width/2;
            item.y = this._scrollView.getInnerContainerSize().height - 80 * i - 40;
            this._scrollView.addChild(item);
        }

    },

    onExit : function() {
        this._applyLogs_arr = null;
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_UnionApplyLog);
        this._super();
    }
});