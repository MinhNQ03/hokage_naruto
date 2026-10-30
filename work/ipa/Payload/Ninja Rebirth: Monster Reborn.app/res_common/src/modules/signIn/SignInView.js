/**
 * Created by Administrator on 2014/7/9.
 */

var SignInView = BaseLayer.extend({

    _bg:null,
    scrollView:null,
    _txt_count:null,
    _signInCount:0,     // 签到次数
    _items:null,        // 本月奖励
    isSignIn:false,     // 是否已签到

    _itemH:118,         // 单个 item 的高度
    //gap:5,              // 滚动条间距
    scroll_W:0,         // 滚动条宽 高
    scroll_H:0,

    ctor:function() {
        this._super();
    },

    addRes:function() {
        this._super(res_signIn);
    },

    initLayer:function() {
        this._super();
        this.initBg();
        this.addScroll();
    },

    addScroll:function() {
        EventDispatcher.shared().addListener(SVRCMD.SignInInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.SignInInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            var date = new Date(Cache.getServerTime());
            var hasDays = data.data["days"];
            this._signInCount = hasDays ? hasDays.length : 0;
            var accumulatedDays = NumUnit.stringParser(LANSTR.SignInView_leiji, this._signInCount);
            this._txt_count.setString(accumulatedDays);

            this.isSignIn = false;
            for(var i in hasDays) {
                if(hasDays[i].day == date.getDate()) {
                    this.isSignIn = true;
                    break ;
                }
            }

            this.initScroll();

            if(!this.isSignIn) {
                Loading.add();
                Netty.shared().sendPackage(SVRCMD.SignIn, []);
            }
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.SignInInfo, []);
    },

    initBg:function() {
        var bg = this._bg = NumUnit.initImage(WINSIZE.width/2, WINSIZE.height/2, resPlist.signin_mainpanel, this);
        NumUnit.initImage(bg.width/2, bg.height - 27, resPlist.signin_title, bg);
        var intro_bg = NumUnit.initImage(bg.width/2, bg.height - 85, MapRes.intro_bg, bg);

        this.scroll_W = bg.width - 20;
        this.scroll_H = bg.height - 135;

        // 获取本月奖励
        var date = new Date(Cache.getServerTime());
        var month = date.getMonth() + 1;
        this._items = [];
        for(var i in Config.signIn[month]) {
            this._items.push(Config.signIn[month][i]);
        }
        // 满格35格
        for(var j = this._items.length; j < 35; j++) {
            this._items.push(null);
        }

        this._txt_count = NumUnit.initLabelWithStrParser(intro_bg.x, intro_bg.y, bg,LANSTR.SignInView_leiji,[this._signInCount], gameColor.gold);

        var btn_explain = new cc.MenuItemImage(UiRes.button_blue_up, UiRes.button_blue_down, this.onExplain, this);
        btn_explain.setPosition(bg.x - bg.width/2 + 80, bg.y + bg.height/2 - 85);
        NumUnit.initLabelWithStrParser(btn_explain.width/2, btn_explain.height/2, btn_explain,LANSTR.SignInView_explain,null, null, null, null, null,null,null,gameColor.btn_blue, 3);

        var menu = cc.Menu.create(btn_explain);
        menu.setPosition(0, 0);
        this.addChild(menu, 1);

        NumUnit.initBtnClose(bg.x + bg.width/2 - 10, bg.y + bg.height/2 - 10, this, this.onClose, 1);

        EventDispatcher.shared().addListener(EventConst.updateSignIn, function() {
            EventDispatcher.shared().removeListenerByDelgate(this, EventConst.updateSignIn);

            this._signInCount += 1;
            var accumulatedDays = NumUnit.stringParser(LANSTR.SignInView_leiji, this._signInCount);
            this._txt_count.setString(accumulatedDays);
        }, this);
    },

    initScroll:function() {

        var len = this._items.length;
        if(len <= 0)
            return ;
        var all_itemH = this._itemH * 7 + 10;
        if(all_itemH < this.scroll_H)
            all_itemH = this.scroll_H;

        // 创建滚动条
        this.scrollView = ccui.ScrollView.create();
        this.scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);

        for(var i = 0; i < len; i++) {
            var item = new SignInItemRender(this._items, i, this, this._signInCount);
            item.x = 10 + item.width * (i%5);
            item.y = all_itemH - this._itemH * (1 + Math.floor(i/5));
            this.scrollView.addChild(item);
        }

        // 设置滑动方向
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // 可视区域大小
        this.scrollView.setContentSize(cc.size(this.scroll_W, this.scroll_H));
        // 总区域大小
        this.scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_itemH));
        this.scrollView.setPosition(cc.p(this._bg.x - this.scroll_W/2, this._bg.y - this._bg.height/2 + 20));
        // 是否回弹
        //this.scrollView.setBounceEnabled(true);
        this.addChild(this.scrollView, 2);
    },

    onExplain:function() {
        var explain = new SignInExplain();
        this.addChild(explain, 5);
    }
});