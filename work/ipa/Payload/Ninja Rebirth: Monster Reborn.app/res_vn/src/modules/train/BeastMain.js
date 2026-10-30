/**
 * Created by chen36 on 2015/1/30.
 * 
 * "尾兽讨伐-主界面"
 */
var BeastMain = BaseLayer.extend({

    _targe : null,
    _scrollView : null,

    _bOpenActivity : null,          // 是否活动期间都开放

    ctor : function (targe) {
        MAINSCENE.currentViewStatus = MAINSCENE.BEAST_VIEW;

        this._targe = targe;
        this._super();
    },

    addRes:function() {
        this._super(res_Train);
    },

    initLayer : function () {
        this._super();

        EventDispatcher.shared().addListener(SVRCMD.HasSepcialChapterOpenInEvent, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.HasSepcialChapterOpenInEvent);
            Loading.remove();
            var errorcode = pkgReader.getErrorCode(data);
            if (errorcode) {
                return;
            }

            this._bOpenActivity = data.data.hasOpenInEvent;
            this.init_bg();

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.HasSepcialChapterOpenInEvent, [Config.chapter[55051].difficult]);
    },

    init_bg : function () {

        var bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2 - 40, TrainRes.huodong_bg, this);
        NumUnit.initBtnBack(50, WINSIZE.height-50, this, this.onClose);
        var title_bg = NumUnit.initImage(bg.x - 170, bg.y + bg.height/2, TrainRes.beast_title_bg, this);
        NumUnit.initImage(title_bg.width/2, title_bg.height/2 - 5, TrainRes.wstf, title_bg);

        var len = 5;        // 开放到几尾
        var item_W = 280;
        var scroll_W = 750;
        var scroll_H = 420;
        var all_content_height = len * item_W;

        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        //this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(scroll_W, scroll_H));
        this._scrollView.setInnerContainerSize(cc.size(all_content_height, scroll_H));
        this._scrollView.setPosition(cc.p(bg.x - scroll_W/2, bg.y - scroll_H/2));
        this._scrollView.setTouchEnabled(true);
        this.addChild(this._scrollView);

        for(var i = 0; i < len; i++)
        {
            var item = new BeastItemRender(i, this._targe, this._bOpenActivity);
            item.x = item_W/2 + item_W * i;
            item.y = this._scrollView.height/2;
            this._scrollView.addChild(item);
        }

    }
});