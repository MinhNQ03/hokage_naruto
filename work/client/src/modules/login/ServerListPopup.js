/**
 * Created by Administrator on 2014/11/7.
 */

var ServerListPopup = BaseLayer.extend({

    _select_num:0,          // 当前选择的大区
    _select_left:null,      // 左边选中图
    _select_right:null,     // 右边选中图
    _node:null,             // 右边 node
    _bg_server:null,

    _servers:null,

    ctor:function(servers, last_server) {
        this._super();
        this.bgTouch = true;

        this._servers = servers;

        var bg = NumUnit.initPopupBg(WINSIZE.width/2, WINSIZE.height/2, LandingRes.server_floor, this);

        var bg_left = NumUnit.initScale9Sprite(40, 40, 200, bg.height - 80, bg, 13, 0, 0, 0);
        this._bg_server = NumUnit.initScale9Sprite(bg.width/2 + 105, 40, 550, bg.height - 160, bg, 13, 0, 0.5, 0);

        var bg_top = ccui.Button.create("aboard_server.png", "aboard_server.png", "aboard_server.png", ccui.Widget.PLIST_TEXTURE);
        bg_top.setScale9Enabled(true);
        bg_top.setCapInsets(cc.rect(20, 20, 10, 10));
        bg_top.width = 550;
        bg_top.height = 60;
        bg_top.anchorY = 1;
        bg_top.setPosition(this._bg_server.x, bg.height - 40);
        bg.addChild(bg_top);

        var _this = this;
        var touchEvent = function(sender, type) {
            switch (type) {
                case ccui.Widget.TOUCH_BEGAN:
                    if(_this._select_right) {
                        _this._select_right.removeFromParent();
                        _this._select_right = null;
                    }
                    _this._select_right = NumUnit.initImage(bg_top.width/2+50, bg_top.height/2, LandingRes.sever_right, bg_top);
                    NumUnit.initImage(0, _this._select_right.height/2, LandingRes.landing_biao, _this._select_right);
                    break;
                case ccui.Widget.TOUCH_MOVED:
                    break;
                case ccui.Widget.TOUCH_ENDED:
                    _this.onSelectFu(last_server);    // 选中服
                    break;
                case ccui.Widget.TOUCH_CANCELED:
                    if(_this._select_right) {
                        _this._select_right.removeFromParent();
                        _this._select_right = null;
                    }
                    break;
                default:
                    break;
            }
        };
        bg_top.addTouchEventListener(touchEvent ,this);


        NumUnit.initImage(bg_left.width/2, bg_left.height - 30, LandingRes.sever_list, bg_left, 2);
        NumUnit.initImage(20, bg_top.height/2, LandingRes.sever_last, bg_top, 2, 0);

        // 上次登录
        var serverZoneStr = cc.formatStr(LANSTR.serverZone, last_server.id);
        var last_id = NumUnit.initLabel(bg_top.width/2 - 8, bg_top.height/2, bg_top, 26, serverZoneStr, gameColor.gold, null,0,0,1);
        last_id.setLocalZOrder(2);
        var last_name = NumUnit.initLabel(bg_top.width/2 + 8, bg_top.height/2, bg_top, 26, last_server.name, gameColor.gold, null, 0,0,0);
        last_name.setLocalZOrder(2);

        var status = last_server["status"];
        if(status > 7)
            status = 0;
        if(status != 0 && status != 6)
            NumUnit.initImage(bg_top.width - 50, bg_top.height/2, "#sever_" + status + ".png", bg_top, 2);

        // 左边选择大区
        var gap = 10;
        var scroll_H = bg_left.height - 60;
        var scroll_W = 190;
        var itemH = 44;

        var len = servers.length;

        var allItemH = (itemH + gap) * len;      // 全部 head 的总高度
        if(allItemH < scroll_H)
            allItemH = scroll_H;

        var scrollView = ccui.ScrollView.create();

        var j = 0;
        for(var i = len-1; i >= 0; i--) {
            var btn = NumUnit.initButtonUI(LandingRes.sever_line, LandingRes.sever_line, this.onSelectQu, this);
            btn.setPosition(scroll_W/2, allItemH - itemH/2 - (itemH + gap)*j);
            btn.tag = i;
            btn.scaleX = 0.8;
            scrollView.addChild(btn);
            var txt = NumUnit.initLabel(btn.x, btn.y+5, scrollView, 26, this.getAllQuName(i), gameColor.gold);
            txt.setLocalZOrder(2);
            j++;
        }

        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setSize(cc.size(scroll_W, scroll_H));
        scrollView.setInnerContainerSize(cc.size(scroll_W, allItemH));
        scrollView.setPosition((bg_left.width-scroll_W)/2, 10);
        bg_left.addChild(scrollView, 1);

        // 显示最新区
        this._select_num = len-1;
        this._select_left = NumUnit.initImage(scroll_W/2, allItemH - itemH/2, LandingRes.sever_left, scrollView, 1);

        // 右边选择区
        this.addSelectQu();
    },

    // 添加右边选择区
    addSelectQu:function() {
        if(this._node) {
            this._node.removeFromParent();
            this._node = null;
        }

        this._node = new cc.Node();
        this._node.setContentSize(this._bg_server.width, this._bg_server.height);
        this._bg_server.addChild(this._node, 1);

        NumUnit.initLabel(this._node.width/2, this._node.height - 30, this._node, 28, this.getQuName(this._select_num));

        var servers = this._servers[this._select_num];
        for(var i = servers.length-1; i >= 0; i--) {
            var btn = this.addButton(servers[i]);
            btn.setPosition(this._node.width/2 - 135 + 270*(i%2), this._node.height - 100 - 65*Math.floor(i/2));
            this._node.addChild(btn);
            var serverZoneStr = cc.formatStr(LANSTR.serverZone, servers[i].id);
            var txt_id = NumUnit.initLabel(btn.x - btn.width/2 + 10, btn.y, this._node, 24, serverZoneStr, gameColor.gold, null, 0,0,0);
            txt_id.setLocalZOrder(2);
            var txt_name = NumUnit.initLabel(btn.x - 40, btn.y, this._node, 24, servers[i].name, gameColor.gold, null, 0,0,0);
            txt_name.setLocalZOrder(2);
            // Tên server tiếng Việt dài hơn tên gốc: giới hạn trong nửa trái của nút (chừa chỗ cho
            // huy hiệu trạng thái "Mới"/"Bảo trì" ở mép phải) để tên không đè lên huy hiệu và server
            // ở cột bên cạnh (T3q9 #13/#20/#50).
            NumUnit.fitLabelToParent(txt_name, this._node, btn.width - 100);

            var status = servers[i]["status"];
            if(status > 7)
                status = 0;
            if(status != 0 && status != 6)
                NumUnit.initImage(btn.x+btn.width/2-20 , btn.y+2, "#sever_" + status + ".png", this._node, 2);
        }
    },

    addButton:function(targe) {
        var _this = this;
        var btn = ccui.Button.create("sever_line.png", "sever_line.png", "sever_line.png", ccui.Widget.PLIST_TEXTURE);
        var touchEvent = function(sender, type) {
            switch (type) {
                case ccui.Widget.TOUCH_BEGAN:
                    if(_this._select_right) {
                        _this._select_right.removeFromParent();
                        _this._select_right = null;
                    }
                    _this._select_right = NumUnit.initImage(sender.x, sender.y, LandingRes.sever_right, sender.parent, 1);
                    NumUnit.initImage(0, _this._select_right.height/2, LandingRes.landing_biao, _this._select_right);
                    break;
                case ccui.Widget.TOUCH_MOVED:
                    break;
                case ccui.Widget.TOUCH_ENDED:
                    if(_this._select_right) {
                        _this._select_right.removeFromParent();
                        _this._select_right = null;
                    }
                    _this.onSelectFu(targe);    // 选中服
                    break;
                case ccui.Widget.TOUCH_CANCELED:
                    if(_this._select_right) {
                        _this._select_right.removeFromParent();
                        _this._select_right = null;
                    }
                    break;
                default:
                    break;
            }
        };

        btn.addTouchEventListener(touchEvent ,this);
        return btn;
    },

    // 选中大区
    onSelectQu:function(targe) {
        if(this._select_num == targe.tag)
            return ;

        this._select_num = targe.tag;
        this._select_left.y = targe.y + 5;
        this.addSelectQu();
    },

    // 选中服
    onSelectFu:function(targe) {
        if(targe.status == 5) {
            NumUnit.prompts(LANSTR.server_close);
            return ;
        } else if(targe.status == 7) {
            NumUnit.prompts(LANSTR.server_safe);
            return ;
        }
        EventDispatcher.shared().dispatchEvent(EventConst.changeServer, targe);
        this.onClose();
    },

    // 获取总区名
    getAllQuName:function(num) {
        if(num < 9) {
            return cc.formatStr(LANSTR.serverZone, "0" + num + "1-0" + (num + 1) + "0");
        } else if(num == 9) {
            return cc.formatStr(LANSTR.serverZone, "091-100");
        } else {
            return cc.formatStr(LANSTR.serverZone, num + "1-" + (num + 1) + "0");
        }
    },

    // 获取小区名
    getQuName:function(num) {
        return LANSTR.server + cc.formatStr(LANSTR.serverZone, (num*10+1) + "-" + (num+1)*10);
    }
});
