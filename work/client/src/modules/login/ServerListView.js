/**
 * Created by Administrator on 2014/8/12.
 */

var ServerListView = cc.Layer.extend({

    last_server: null,       // 上次选择服务器
    select_server: null,     // 当前选择服务器
    servers: null,
    _bg: null,
    all_height: null,
    hua_bg: null,
    scroll_hua: null,
    _serverNode: null,
    _btn_server: null,       // 选服按钮
    _btn_play: null,         // 进入游戏按钮
    _txt_play: null,

    enableShowAll: function() {
        if (!Cache.isUseSdk)
            return true;

        if (Cache.currentSdkName &&
            Cache.sdk_userId &&
            Cache.configData &&
            Cache.configData["show_all_server"] &&
            Cache.configData["show_all_server"][Cache.currentSdkName + "_" + Cache.sdk_userId])
            return true;

        return false;
    },

    onEnter: function() {
        this._super();

        cc.spriteFrameCache.addSpriteFrames(res.Landing_plist);

        var bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, "res/server_bg.jpg", this);
        var scale = 1;
        if (WINSIZE.height > 640)
        {
            scale = WINSIZE.height / 640;
            bg.scale = scale;
        }
        if (WINSIZE.width > 1136)
        {
            scale = WINSIZE.width / 1136;
            bg.scale *= scale;
        }

        if (cc.sys.isNative)
        {
            var appInfo = Game.getPackageVersion();
            NumUnit.initLabel(10, WINSIZE.height - 10, this, Cache.VERSION_FONT_SIZE, appInfo, null, null, 0, 0, 0, 1);
        }

        // 服务器列表
        var _this = this;
        Loading.add();

        var show_all = 0;
        if (this.enableShowAll())
        {
            show_all = 1;
        }

        Netty.shared().sendHttpRequest(LoginLogic.GET_SERVET_LIST, null, function(data) {
            var servers = data["servers"];
            var len = servers.length;
            if (len <= 0)
            {
                NumUnit.prompts(LANSTR.serverlistfail);
                _this.initNotice();
                return;
            }

            var last_id = cc.sys.localStorage.getItem("last_server_" + Cache.accountInfo.userId);

            _this.servers = [];
            var j = 0;
            for (var i = 0; i < len; i++)
            {
                if (i % 10 == 0)
                    _this.servers[j] = [];
                _this.servers[j].unshift(servers[i]);
                if (i % 10 == 9)
                    j++;

                // 上次登陆
                if (servers[i].id == last_id)
                {
                    _this.last_server = servers[i];
                }

                // Bản gốc: không dùng SDK thì "hiện tất cả" và ÉP status = 1 ⇒ server GM đã đóng/bảo trì vẫn
                // hiện "Mới" và bấm vào được. Giữ status thật của server (5 = đóng, 7 = bảo trì): nhãn đúng,
                // toPlay() báo ngay; server cũng tự chặn Login (mã 5/7).
            }

            if (!_this.last_server)
            {
                // J71 #146: server đã lưu trong máy có thể KHÔNG còn trong danh sách (GM ẩn server khỏi
                // màn chọn) ⇒ chọn server ĐẦU TIÊN của danh sách. Bản gốc lấy `servers[len-1]` (server
                // cuối), trái với ý "server mặc định" và dễ chọn nhầm server vừa mở.
                _this.last_server = servers[0];
            }

            _this.initServer();
            _this.initNotice();
        }, Cache.accountInfo.account, show_all);

        if (Cache.isUseSdk && SdkManager.instance().isNeedLogoutBtn())
        {
            //切换账号按钮
            var switchBtn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, SdkManager.instance().logout);
            if (Cache.currentSdkName == "gv" || Cache.currentSdkName == "gv_thailand")
                switchBtn.setPosition(WINSIZE.width - 120, WINSIZE.height - 60);
            else
                switchBtn.setPosition(WINSIZE.width / 2 - 345, 60);
            this.addChild(switchBtn, 2);
            var switchTxt = NumUnit.initLabelYellow(switchBtn.x, switchBtn.y, this, 24, LANSTR.changeaccount);
            switchTxt.setLocalZOrder(3);
        }
    },

    // 服务器数据
    initServer: function() {

        this.select_server = this.last_server;

        var btn_server = this._btn_server = NumUnit.initButtonUI(UiRes.aboard_select, UiRes.aboard_select, this.onSelect, this);
        btn_server.setScale9Enabled(true);
        btn_server.setCapInsets(cc.rect(20, 20, 20, 20));
        btn_server.width = 440;
        btn_server.height = 70;
        btn_server.setPosition(WINSIZE.width / 2, 150);
        this.addChild(btn_server, 1);
        this.changeName(this.last_server);

        var change = NumUnit.initLabel(btn_server.x + btn_server.width / 2 - 30, btn_server.y, this, 26, LANSTR.clickchangequ, null, null, 0, 0, 1);
        change.setLocalZOrder(3);

        var btn_play = this._btn_play = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.toPlay, this);
        btn_play.setPosition(WINSIZE.width / 2, 60);
        this.addChild(btn_play, 2);
        this._txt_play = NumUnit.initLabelYellow(btn_play.x, btn_play.y, this, 28, LANSTR.entergame);
        this._txt_play.setLocalZOrder(3);
        this._btn_server.visible = false;
        this._btn_play.visible = false;
        this._txt_play.visible = false;

        EventDispatcher.shared().addListener(EventConst.changeServer, function(svr, data) {
            this.changeName(data);
        }, this);
    },

    onSelect: function() {
        var select = new ServerListPopup(this.servers, this.last_server);
        this.addChild(select, 5);
    },

    // 换区
    changeName: function(server) {
        this.select_server = server;

        if (this._serverNode)
        {
            this._serverNode.removeFromParent();
            this._serverNode = null;
        }
        this._serverNode = new cc.Node();
        this._serverNode.setContentSize(440, 70);
        this._serverNode.setPosition(WINSIZE.width / 2 - 220, 150 - 35);
        this.addChild(this._serverNode, 2);

        var serverZoneStr = cc.formatStr(LANSTR.serverZone, server.id);
        NumUnit.initLabel(35, this._serverNode.height / 2, this._serverNode, 26, serverZoneStr, gameColor.gold, null, 0, 0, 0);
        // Tên server tiếng Việt dài hơn tên gốc: giới hạn bề rộng còn lại của hàng (tới chỗ nhãn
        // "Đổi server" bắt đầu) để tên không tràn sang đè lên nhãn đó (T3q9 #13/#20/#50).
        var nameLabel = NumUnit.initLabel(110, this._serverNode.height / 2, this._serverNode, 26, server.name, gameColor.gold, null, 0, 0, 0);
        NumUnit.fitLabelToParent(nameLabel, this._serverNode, 190);
    },

    // 进入游戏
    toPlay: function() {
        // 这里的 this 同 data
        if (this.select_server.status == 5)
        {
            NumUnit.prompts(LANSTR.server_close);
            return;
        } else if (this.select_server.status == 7)
        {
            NumUnit.prompts(LANSTR.server_safe);
            return;
        }

        cc.sys.localStorage.setItem("last_server_" + Cache.accountInfo.userId, this.select_server.id);
        Cache.currentSvrName = this.select_server.name;
        var svr = new ServerInfo(this.select_server);
        LoginLogic.getLogin(svr);
    },

    // 公告
    initNotice: function() {
        var _this = this;
        Netty.shared().sendHttpRequest(LoginLogic.GET_NOTIFICATIONS, null, function(data) {
            Loading.remove();
            if (data && data.length <= 0)
            {
                _this._btn_server.visible = true;
                _this._btn_play.visible = true;
                _this._txt_play.visible = true;
                return;
            }

            var bg = _this._bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, LandingRes.server_floor, _this, 10);
            var di = NumUnit.initScale9Sprite(bg.width / 2, bg.height - 55, 700, 44, bg, 6);
            var zs_left = NumUnit.initImage(di.x - 160, di.y, UiRes.explain_zs, bg);
            var zs_right = NumUnit.initImage(di.x + 160, di.y, UiRes.explain_zs, bg);
            zs_right.scaleX = -1;
            var txt_notice = NumUnit.initLabel(di.width / 2, di.height / 2, di, 30, LANSTR.notice);
            txt_notice.setLocalZOrder(2);

            _this.all_height = 0;
            var scrollW = bg.width - 60;
            var scrollH = 370;
            var nodes = [];
            var nodesHeight = [];

            // 滑条
            _this.hua_bg = cc.LayerColor.create(cc.color.BLACK, 3, scrollH);
            _this.hua_bg.setPosition(26, 110);
            bg.addChild(_this.hua_bg);
            _this.scroll_hua = NumUnit.initImage(23, bg.height - 97, UiRes.scroll_hua, bg, 1, 0, 1);
            _this.hua_bg.setOpacity(0);
            _this.scroll_hua.setOpacity(0);

            // 公告滚动条
            var scrollView = ccui.ScrollView.create();
            //通用公告内容
            _this.getNotificationContent(data.common, scrollW, nodesHeight, nodes, scrollView);
            //特殊渠道公告内容
            _this.getNotificationContent(data.special, scrollW, nodesHeight, nodes, scrollView);

            if (_this.all_height < scrollH)
                _this.all_height = scrollH;

            for (var j in nodes)
            {
                nodes[j].setPosition(0, _this.all_height - nodesHeight[j]);
            }

            // 设置滑动方向
            scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
            // 可视区域大小
            scrollView.setSize(cc.size(scrollW, scrollH));
            // 总区域大小
            scrollView.setInnerContainerSize(cc.size(scrollW, _this.all_height));
            scrollView.setPosition(cc.p(30, 110));
            bg.addChild(scrollView, 2);

            scrollView.addEventListener(function(targe, event) {
                var point = targe.getInnerContainer().getPosition();

                var now_p = _this.all_height + point.y - scrollH;
                var all_p = _this.all_height - scrollH;
                var all_h = scrollH - _this.scroll_hua.height;
                _this.scroll_hua.y = _this._bg.height - 97 - (now_p / all_p * all_h);

                _this.hua_bg.setOpacity(255);
                _this.scroll_hua.setOpacity(255);
            });

            var btn_close = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, function() {
                _this.unschedule(_this.onDisappear);
                _this._bg.removeFromParent();
                _this._bg = null;
                _this._btn_server.visible = true;
                _this._btn_play.visible = true;
                _this._txt_play.visible = true;
            }, _this);
            NumUnit.initLabelYellow(btn_close.width / 2, btn_close.height / 2, btn_close, 30, LANSTR.iknown);
            var menu = cc.Menu.create(btn_close);
            menu.setPosition(bg.width / 2, 65);
            bg.addChild(menu);

            _this.schedule(_this.onDisappear, 0.02);

            //NumUnit.easeLayer(bg);
        }, Cache.accountInfo.userId);
    },

    onDisappear: function() {
        var op = this.scroll_hua.getOpacity();
        if (op == 0)
            return;
        op -= 10;
        op = op < 0 ? 0 : op;
        this.hua_bg.setOpacity(op);
        this.scroll_hua.setOpacity(op);
    },

    /**
     * 获取公告内容
     * @param data
     * @param scrollW
     * @param all_height
     * @param nodesHeight
     * @param nodes
     * @param scrollView
     */
    getNotificationContent: function(data, scrollW, nodesHeight, nodes, scrollView) {
        for (var i in data)
        {
            var node = cc.Node.create();
            node.setContentSize(cc.size(scrollW, 100));
            var title = NumUnit.initLabel(node.width / 2, node.height - 30, node, 26, data[i].title, null, null, 0, 0, 0.5, 1);
            var create_time = NumUnit.initLabel(title.x, title.y - 40, node, 22, data[i].create_time, null, null, 0, 0, 0.5, 1);
            //                var str = data[i].content.replace(/</p>/ig,"\n");
            //                var str1 = str.replace(/<p>/ig,"");
            //                var str2 = str1.replace(/(<([^>]+)>)/ig,"");
            //                var str3 = str2.replace(/&nbsp;/ig, " ");
            var contents = data[i].content.split("\n");
            var hh = 0;
            var txt = [];
            for (var j in contents)
            {
                if (contents[j].length == 0)
                {   // 当为0时，是换行
                    contents[j] = "  ";
                }
                txt[j] = NumUnit.initLabel(50, title.y - 85 - hh, node, 22, contents[j], gameColor.gold, null, scrollW - 100, 0, 0, 1);
                hh += txt[j].getContentSize().height;
            }

            hh += 140;
            node.setContentSize(cc.size(scrollW, hh));

            // 重设坐标
            title.y = node.height - 30;
            create_time.y = title.y - 40;
            hh = 0;
            for (var j in txt)
            {
                txt[j].y = title.y - 85 - hh;
                hh += txt[j].getContentSize().height;
            }
            hh += 140;

            nodes.push(node);
            this.all_height += hh;
            nodesHeight.push(this.all_height);
            scrollView.addChild(node);
        }
    },

    onExit: function() {
        SoundManager.stopAllSound();
        EventDispatcher.shared().removeListenerByDelgate(this);
        cc.spriteFrameCache.removeSpriteFramesFromFile(res.Landing_plist);
        cc.textureCache.removeTextureForKey(res.Landing_png);
        cc.loader.release(res.Landing_png);
        cc.loader.release(res.Landing_plist);

        if (this._bg)
            cc.eventManager.removeListeners(this._bg);

        this._super();
    }
});

var ServerListScene = cc.Scene.extend({
    onEnter: function() {
        this._super();

        var layer = new ServerListView();
        this.addChild(layer);
    }
});
