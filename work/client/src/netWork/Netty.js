/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-13
 * Time: 下午4:50
 */

var _netty_shared = null;
// J466 hộp đen mạng: mọi lần lỗi HTTP / đứt WebSocket ghi vào localStorage (tắt tab vẫn còn), gửi lên server
// bằng ClientDiag k:"net" ngay sau lần đăng nhập kế tiếp ⇒ người chơi báo "lỗi mạng" là tra được journal theo pid.
var NetBox = {
    KEY: "ndiag_j466",
    add: function(o) {
        try {
            o.t = Date.now(); o.on = (typeof navigator !== "undefined" && navigator.onLine === false) ? 0 : 1;
            if (typeof document !== "undefined" && document.hidden) o.hid = 1;
            var a = JSON.parse(cc.sys.localStorage.getItem(NetBox.KEY) || "[]");
            if (!(a instanceof Array)) a = [];
            a.push(o); if (a.length > 25) a = a.slice(-25);
            cc.sys.localStorage.setItem(NetBox.KEY, JSON.stringify(a));
        } catch (e) {}
    },
    flush: function() {
        try {
            var raw = cc.sys.localStorage.getItem(NetBox.KEY);
            if (!raw || raw === "[]") return;
            cc.sys.localStorage.setItem(NetBox.KEY, "[]");
            var a = JSON.parse(raw), now = Date.now();
            for (var i = 0; i < a.length; i++) a[i].ago = Math.round((now - a[i].t) / 1000);   // giây trước (đồng hồ máy có thể lệch)
            Netty.shared().sendPackage("ClientDiag", { k: "net", ev: a, now: now,
                ver: (cc.sys && cc.sys.os) + " " + (cc.sys && cc.sys.browserType), native: cc.sys.isNative ? 1 : 0 });
        } catch (e) {}
    }
};

var Netty = cc.Class.extend({
    _socket: null,
    _svr: null,
    _isconnected: false,
    _commands: [],
    _cachebuffs: "",
    //    _cacheData:[],

    connectToServer: function(svr) {
        if (this.isConnected() || (this._socket && (this._socket.readyState === 0 || this._socket.readyState === 1)))
        {
            return;
        }
        if (!svr)
        {
            cc.log("连接失败，无服务器信息");
            return;
        }
        this._svr = svr;

        var addr = "ws://" + this._svr.serverip;
        cc.log("正在连接服务器[" + addr + "]...");
        var socket = new WebSocket(addr);

        var self = this;
        socket.onopen = function(event) { if (self._socket === socket) self.nettyDidConnected(event); };
        socket.onmessage = function(event) { if (self._socket === socket) self.nettyDidRecieveData(event); };
        socket.onclose = function(event) { if (self._socket === socket) self.nettyDidDisConnected(event); };
        socket.onerror = function(event) { if (self._socket === socket) self.nettyDidError(event); };

        this._commands = [];
        this._cachebuffs = "";
        Netty.shared()._socket = socket;
    },

    reconnectToServer: function() {
        this.connectToServer(this._svr);
    },

    disconnect: function() {
        if (!this._socket && !this.isConnected())
        {
            return;
        }
        cc.log("正在断开与服务器的连接...");
        var socket = this._socket;
        this._isconnected = false;
        Cache.selectedServer = null;
        this._socket = null;
        this._commands = [];
        this._cachebuffs = "";
        LoginLogic.enableSendPackage = false;
        if (socket) socket.close();
        EventDispatcher.shared().dispatchEvent(SVRCMD.Disconnected);
    },

    isConnected: function() {
        return !!(this._isconnected && this._socket && this._socket.readyState === 1);
    },

    nettyDidConnected: function(event) {
        cc.log("已连接至服务器:[" + Netty.shared()._svr.serverip + "]:" + event);
        Netty.shared()._isconnected = true;
        LoginLogic.enableSendPackage = true;
        Cache.selectedServer = Netty.shared()._svr;
        EventDispatcher.shared().dispatchEvent(SVRCMD.Connected);
    },

    nettyDidDisConnected: function(event) {
        try { NetBox.add({ e: "close", c: event && event.code, r: event && event.reason ? String(event.reason).slice(0, 40) : undefined,
            cl: event && event.wasClean ? 1 : 0, last: Netty._lastCmd, ok: Netty.shared()._isconnected ? 1 : 0 }); } catch (e0) {}
        if (Netty._crossAccessPending) Netty._crossAccessPending();
        Loading.remove();
        cc.log("已断开与服务器:[" + Netty.shared()._svr.serverip + "]的连接:" + event);
        Netty.shared()._isconnected = false;
        Cache.selectedServer = null;
        Netty.shared()._socket = null;
        Netty.shared()._commands = [];
        Netty.shared()._cachebuffs = "";
        LoginLogic.enableSendPackage = false;
        EventDispatcher.shared().dispatchEvent(SVRCMD.Disconnected);
    },

    nettyDidError: function(event) {
        try { NetBox.add({ e: "wserr", last: Netty._lastCmd }); } catch (e0) {}
        Loading.remove();
        cc.log("连接发生错误！\n" + event);
        Game.netError();
        Netty.shared().disconnect();
    },

    nettyDidConnectTimeout: function() {
        cc.log("连接服务器:[" + Netty.shared()._svr.serverip + "]超时");
        Netty.shared().disconnect();
    },

    nettyDidRecieveData: function(event) {
        var zipstr = event.data;
        cc.log("接收到服务器消息：\n" + zipstr);
        Netty.shared()._cachebuffs = [Netty.shared()._cachebuffs, zipstr].join("");
        Netty.shared().generateCommand();
    },

    sendPackage: function(cmd, params) {
        if (cmd !== "ClientDiag" && cmd !== SVRCMD.Time) Netty._lastCmd = cmd;

        if (!LoginLogic.enableSendPackage && (this.isConnected() || !Cache.currentPlayerId || !this._svr)) return;

        var self = this;
        var sendPack = function() {
            var buff = [];
            buff.push("{\"func_name\":\"");
            buff.push(cmd);
            buff.push("\",\"params\":");
            buff.push(JSON.stringify(params));
            buff.push("}");

            var zippedstr = buff.join("");
            self._lastSent = cmd;   // J417: hộp đen web
            //cc.log(buff.join(""));
            //var zippedstr = encryptByDES(buff.join(""));
            cc.log("发送数据:\n" + buff.join(""));

            try {
                self._socket.send(zippedstr);
            } catch (error) {
                self.disconnect();
                Game.stopHeartBeat();
                if (!LoginLogic._reconnecting && !LoginLogic.isAutoReconnecting) {
                    Game.autoReconnect(function() { Loading.remove(); });
                }
            }
        };

        if (cmd != SVRCMD.Time && !this.isConnected() && !LoginLogic._reconnecting && !LoginLogic.isAutoReconnecting)
        {
            Game.stopHeartBeat();
            //            this._cacheData.push({
            //                "cmd":cmd,
            //                "params":params
            //            });

            Game.autoReconnect(sendPack);
            return;
        }

        if (this.isConnected())
        {
            sendPack();
        } else
        {
            if (cmd == SVRCMD.Time) return;
            //            this._cacheData.push({
            //                "cmd":cmd,
            //                "params":params
            //            });
        }
    },

    generateCommand: function() {
        if (Netty.shared()._cachebuffs.length <= 4)
        {
            return;
        }
        var cmdstr;

        var p1 = Netty.shared()._cachebuffs.charCodeAt(0);

        if (p1 == 0)
        {
            var cmdlen = -1;
            var alllen = 0;
            var threeByteNum = 0;
            do
            {
                var p2 = Netty.shared()._cachebuffs.charCodeAt(1);
                var p3 = Netty.shared()._cachebuffs.charCodeAt(2);
                var p4 = Netty.shared()._cachebuffs.charCodeAt(3);
                cmdlen = (p1 << 24) + (p2 << 16) + (p3 << 8) + p4;
                alllen = StringUtil.getUTF8StringLength(Netty.shared()._cachebuffs);
                threeByteNum = (alllen - Netty.shared()._cachebuffs.length) / 2;
                if (cmdlen <= alllen - 4)
                {
                    cmdstr = Netty.shared()._cachebuffs.substring(4, alllen);
                    Netty.shared()._commands.push(cmdstr);
                    Netty.shared()._cachebuffs = Netty.shared()._cachebuffs.substring(cmdlen + 4, alllen - threeByteNum);
                }
            }
            while (Netty.shared()._hasCommand());
        } else
        {
            cmdstr = Netty.shared()._cachebuffs;
            Netty.shared()._commands.push(cmdstr);
            Netty.shared()._cachebuffs = "";
        }

        Netty.shared().executeCommand();
    },

    _hasCommand: function() {
        if (Netty.shared()._cachebuffs.length == 0)
        {
            return false;
        }
        var p1 = Netty.shared()._cachebuffs.charCodeAt(0);
        var cmdlen = 0;
        var alllen = 0;
        if (p1 == 0)
        {
            var p2 = Netty.shared()._cachebuffs.charCodeAt(1);
            var p3 = Netty.shared()._cachebuffs.charCodeAt(2);
            var p4 = Netty.shared()._cachebuffs.charCodeAt(3);
            cmdlen = (p1 << 24) + (p2 << 16) + (p3 << 8) + p4;
            alllen = StringUtil.getUTF8StringLength(Netty.shared()._cachebuffs);

            if (cmdlen <= alllen - 4)
            {
                return true;
            } else
            {
                return false;
            }
        } else
        {
            return true;
        }
    },

    executeCommand: function() {
        while (Netty.shared()._commands.length > 0)
        {
            var pkg;
            try {
                pkg = JSON.parse(Netty.shared()._commands.shift());
                if (!pkg || typeof pkg !== "object" || Array.isArray(pkg) || typeof pkg[NETTYCMD] !== "string" || !pkg[NETTYCMD]) {
                    throw new Error("Invalid server packet");
                }
            } catch (e) {
                cc.log("Invalid server packet; closing connection");
                Loading.remove();
                Netty.shared().disconnect();
                return;
            }
            var nettycommand = pkg[NETTYCMD];
            Netty.shared()._lastRecv = nettycommand;   // J417: hộp đen web (WebMem.bbBeat)
            if (!cc.sys.isNative && typeof WebMem !== "undefined" && !WebMem._started) WebMem.start();
            // T3q1: một gói hỏng/thiếu field không được làm dừng cả hàng đợi gói tin (gói sau bị bỏ,
            // Loading còn treo). Listener đã được bọc lỗi trong EventDispatcher; ở đây bọc phần còn
            // lại của vòng xử lý để gói kế tiếp vẫn chạy.
            // J147: gói ghi đè tên/quà gói + thẻ (server gửi ngay sau Login) — áp NGAY tại đây, không qua
            // listener, để không phụ thuộc thứ tự khởi tạo model. Client cũ không có nhánh này thì
            // dispatchEvent bỏ qua func_name lạ (utils/EventDispatcher.js:171 `if(!list){ return; }`).
            if (nettycommand === "GoodsOverride" && Config && Config.applyGoodsOverride) {
                try { Config.applyGoodsOverride(pkg.data); } catch (e) { cc.log("GoodsOverride: " + e); }
            }
            // J159: gói ghi đè QUÀ XẾP HẠNG do admin sửa (gửi ngay sau Login + đẩy lại khi admin lưu).
            // Áp ngay tại đây để màn thưởng hạng vẽ đúng quà mà không phải chờ mở lại màn hình.
            if (nettycommand === "RankRewardOverride" && Config && Config.applyRankRewardOverride) {
                try { Config.applyRankRewardOverride(pkg.data); } catch (e) { cc.log("RankRewardOverride: " + e); }
            }
            try {
                EventDispatcher.shared().dispatchEvent(nettycommand, pkg);
            } catch (e) {
                EventDispatcher.reportListenerError(nettycommand, e);
            }
            Game.lastHeartBeat = Cache.getServerTime();
            if (nettycommand === "PlayerInfo") NetBox.flush();
            if (nettycommand === "PlayerInfo" && EventDispatcher._pendingDiag && EventDispatcher._pendingDiag.length) {
                var pd = EventDispatcher._pendingDiag; EventDispatcher._pendingDiag = [];   // J418: gửi bù lerr lúc chưa nối
                for (var q = 0; q < pd.length; q++) { try { Netty.shared().sendPackage("ClientDiag", pd[q]); } catch (eq) {} }
            }

            if (nettycommand == SVRCMD.Time && pkg.data)
            {
                Cache.setServerTime(pkg.data);
            }
        }
    },

    /**
     * 请求http数据
     */
    sendHttpRequest: function(command, onErrCallBack, onCallBack) {
        var xhr = cc.loader.getXMLHttpRequest();
        var host = String(gateip || '').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
        var port = Cache.authServerPort;
        if (host.indexOf(':') < 0 && port) host += ':' + port;
        var url = 'http://' + host + '/auth?api=' + encodeURIComponent(command);
        var body = JSON.stringify(Array.prototype.slice.call(arguments, 3));
        var completed = false, watchdog = null, statusTimer = null;
        function clearTimers() {
            if (watchdog !== null) clearTimeout(watchdog);
            if (statusTimer !== null) clearTimeout(statusTimer);
        }
        function fail(code) {
            if (completed) return;
            completed = true; clearTimers(); Loading.remove();
            // No credentials or response body are included in diagnostics.
            cc.log('[IOS AUTH] ' + command + ' failed: ' + code);
            NetBox.add({ e: 'http', api: command, c: String(code) });
            NumUnit.prompts(LANSTR.Netty_fail + ' [HTTP ' + code + ']');
            if (onErrCallBack) onErrCallBack();
        }
        function receive() {
            if (completed || xhr.readyState != 4) return;
            var status = Number(xhr.status || 0);
            // Some native JSB builds publish DONE before the final HTTP status.
            if (status === 0) {
                if (statusTimer === null) statusTimer = setTimeout(function() {
                    statusTimer = null;
                    if (Number(xhr.status || 0) === 0) fail('0-network');
                    else receive();
                }, 500);
                return;
            }
            if (status !== 200) { fail(String(status)); return; }
            var response;
            try { response = JSON.parse(String(xhr.responseText).replace(/^\uFEFF/, '')); }
            catch (error) { fail('invalid-json'); return; }
            if (!response || typeof response !== 'object') { fail('invalid-response'); return; }
            completed = true; clearTimers();
            if (onCallBack) onCallBack(response);
        }
        xhr.onreadystatechange = receive;
        xhr.onload = receive;
        xhr.onerror = function() { fail('network'); };
        xhr.onabort = function() { fail('aborted'); };
        try {
            // Explicit asynchronous mode avoids native default differences.
            xhr.open('POST', url, true);
            xhr.setRequestHeader('Content-Type', 'application/json');
            xhr.setRequestHeader('Accept', 'application/json');
            // JS watchdog avoids incompatible native timeout units/implementations.
            watchdog = setTimeout(function() { fail('timeout-30s'); try { xhr.abort(); } catch (_) {} }, 30000);
            xhr.send(body);
        } catch (error) { fail('native-request'); }
        return xhr;
    },

    openWebView: function(url, openKeyFlag) {
        var scene = cc.director.getRunningScene();
        var wvLayer = scene.getChildByName("webView");
        if (!wvLayer)
        {
            wvLayer = new webViewLayer(url);
            wvLayer.setName("webView");
            scene.addChild(wvLayer, 199);
        } else
        {
            wvLayer.setUrl(url);
        }

        wvLayer.openKeyFlag = openKeyFlag
    },

    closeWebView: function() {
        var scene = cc.director.getRunningScene();
        var wvLayer = scene.getChildByName("webView");
        if (!wvLayer)
        {
            return
        }

        if (wvLayer.openKeyFlag != openKeyFlag)
        {
            // 不是同一个
            return
        }

        wvLayer.onclose();
    }

});

Netty.shared = function() {
    if (_netty_shared == null)
    {
        _netty_shared = new Netty();
    }
    return _netty_shared;
}


// Always fetch the current world policy before opening a cross-server view.
Netty.withCrossAccess = function(feature, owner, onOpen) {
    if (Netty._crossAccessPending) Netty._crossAccessPending();
    if (!Netty.shared().isConnected()) {
        NumUnit.prompts("Mất kết nối máy chủ. Vui lòng kết nối lại.");
        return;
    }
    var delegate = {}, finished = false;
    function finish() {
        if (finished) return false;
        finished = true;
        owner.unschedule(timeout);
        EventDispatcher.shared().removeListenerByDelgate(delegate, "CrossServerStatus");
        Netty._crossAccessPending = null;
        Loading.remove();
        return true;
    }
    function timeout() {
        if (finish()) NumUnit.prompts("Không tải được lịch liên server. Vui lòng thử lại.");
    }
    Netty._crossAccessPending = finish;
    EventDispatcher.shared().addListener("CrossServerStatus", function(cmd, packet) {
        if (!finish() || (owner.isRunning && !owner.isRunning())) return;
        if (pkgReader.getPkgError(packet)) return;
        var list = packet.data && packet.data.features;
        var status = null;
        if (Array.isArray(list)) for (var i = 0; i < list.length; i++) {
            if (list[i].feature === feature) { status = list[i]; break; }
        }
        if (!status || status.enabled !== true) {
            NumUnit.prompts(status && status.message || "Liên server chưa mở.");
            return;
        }
        onOpen.call(owner);
    }, delegate);
    Loading.add();
    owner.scheduleOnce(timeout, 10);
    Netty.shared().sendPackage("CrossServerStatus", []);
};


// History identity includes the world: local player IDs can repeat across servers.
Netty.isHistoryAttacker = function(data) {
    if (typeof data.viewer_is_attacker === "boolean") return data.viewer_is_attacker;
    var selected = Cache.selectedServer;
    var world = selected && (selected.serverId || selected.id);
    return Number(data.atk_id) === Number(gamePlayer.id) &&
        (data.atk_server_id === undefined || !world || Number(data.atk_server_id) === Number(world));
};
