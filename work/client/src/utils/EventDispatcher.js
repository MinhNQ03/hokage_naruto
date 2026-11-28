/**
 * Created by Administrator on 2014/11/3.
 */

var _event_dispatcher_shared = null;

var EventDispatcher = cc.Class.extend({
    //_delegatesMap: [],
    keyMap:{},

    addListener: function (key, callback, delegate) {
        if (!delegate) return;
        if(!this.keyMap.hasOwnProperty(key)){
            this.keyMap[key] = [];
        }

        var delegateObj = this.getDelegateObjByDelegate(this.keyMap[key],delegate);

        if(!delegateObj){
            delegateObj = {"delegate":delegate,"callbackList":[]};
            this.keyMap[key].push(delegateObj);
        }

        var alreadyhascallback = false;
        for(var i=0;i<delegateObj["callbackList"].length;i++){
            if(delegateObj["callbackList"] == callback){
                alreadyhascallback = true;
                break;
            }
        }

        if(!alreadyhascallback){
            delegateObj["callbackList"].push(callback);
        }


        //if (!delegate) return;
        //var listeners = this.containsDelegate(delegate);
        //if (!listeners) {
        //    listeners = {};
        //    this._delegatesMap.push({delegate: delegate, listeners: listeners});
        //}
        //if (listeners[key]) {
        //    listeners[key].push(callback);
        //} else {
        //    listeners[key] = [callback];
        //}
    },

    getDelegateObjByDelegate:function(list,delegate){
        for(var i=0;i<list.length;i++){
            if(list[i].delegate == delegate){
                return list[i];
            }
        }
        return null;
    },

    //containsDelegate: function (delgate) {
    //    for (var i=0;i<this._delegatesMap.length;i++) {
    //        if (this._delegatesMap[i].delegate == delgate) {
    //            return this._delegatesMap[i].listeners;
    //        }
    //    }
    //    return null;
    //},

    /**
     * 删除所有相关事件类型的监听
     * @param key
     */
    removeListener: function (key) {
        delete this.keyMap[key];

        //for (var i = 0; i < this._delegatesMap.length; i++) {
        //    var listeners = this._delegatesMap[i].listeners;
        //    if(listeners.hasOwnProperty(key)){
        //        listeners[key] = null;
        //        delete listeners[key];
        //        var count = 0;
        //        for (var j in listeners) {
        //            if(listeners.hasOwnProperty(j)){
        //                count++;
        //            }
        //        }
        //        if (!count) {
        //            this._delegatesMap[i].delegate = null;
        //            this._delegatesMap[i].listeners = null;
        //            this._delegatesMap[i] = null;
        //            this._delegatesMap.splice(i, 1);
        //
        //            i--;
        //        }
        //    }
        //}
    },

    /**
     * 根据代理delegate删除相对应事件类型key监听
     * @param delegate
     * @param key（可选参数）
     */
    removeListenerByDelgate: function (delegate, key) {
        if(key){
            var list = this.keyMap[key];
            if(!list){
                return;
            }
            for(var i=0;i<list.length;i++){
                if(list[i].delegate == delegate){
                    list[i].callbackList.length = 0;
                    list.splice(i,1);
                    break;
                }
            }
            if(list.length == 0){
                delete this.keyMap[key];
            }
            return;
        }else{
            for (var n in this.keyMap){
                var list = this.keyMap[n];
                for(var i=0;i<list.length;i++){
                    if(list[i].delegate == delegate){
                        list[i].callbackList.length = 0;
                        list.splice(i,1);
                        break;
                    }
                }
                if(list.length == 0){
                    delete this.keyMap[n];
                }
            }
        }

        //var i,j;
        //for (i = 0; i < this._delegatesMap.length; i++) {
        //    if (this._delegatesMap[i].delegate == delegate) {
        //        var listeners = this._delegatesMap[i].listeners;
        //        if (key) {
        //            if(listeners.hasOwnProperty(key)){
        //                listeners[key] = null;
        //                delete listeners[key];
        //            }
        //            var count = 0;
        //            for (j in listeners) {
        //                if(listeners.hasOwnProperty(j)){
        //                    count++;
        //                }
        //            }
        //            if (!count) {
        //                this._delegatesMap[i].delegate = null;
        //                this._delegatesMap[i].listeners = null;
        //                this._delegatesMap[i] = null;
        //                this._delegatesMap.splice(i, 1);
        //            }
        //        } else {
        //            this._delegatesMap[i].listeners = null;
        //            this._delegatesMap[i].delegate = null;
        //            this._delegatesMap[i] = null;
        //            this._delegatesMap.splice(i, 1);
        //        }
        //        break;
        //    }
        //}
    },

    dispatchEvent: function (key) {
        var args = arguments;
        var list = this.keyMap[key];
        if(!list){
            return;
        }
        var clonelist = list.slice(0);
        for(var i=0;i<clonelist.length;i++){
            var delegateObj = clonelist[i];
            for (var j=0;j<delegateObj.callbackList.length;j++){
                var cb = delegateObj.callbackList[j];
                // T3q1: reply thiếu field/null làm listener ném là CẢ game chết: exception thoát ra
                // Netty.executeCommand, các gói sau trong hàng đợi không được xử lý và lớp Loading của
                // màn đang mở còn treo. Bắt tại MỘT chỗ cho mọi listener (mọi màn), không sửa từng
                // listener; ghi log để còn tìm được lỗi, không im lặng.
                try {
                    cb.apply(delegateObj.delegate,args);
                } catch (e) {
                    EventDispatcher.reportListenerError(key, e);
                }
            }
        }


        //var args = arguments;
        //var listenerArr = [];
        //var delegatesArr = [];
        //for (var i=0;i<this._delegatesMap.length;i++) {
        //    if (!this._delegatesMap[i] || !this._delegatesMap[i].delegate) {
        //        continue;
        //    }
        //    var listeners = this._delegatesMap[i].listeners;
        //    if(listeners.hasOwnProperty(key)){
        //        var l = listeners[key];
        //        for (var k = 0; k < l.length; k++) {
        //            listenerArr.push(l[k]);
        //            delegatesArr.push(this._delegatesMap[i].delegate);
        //        }
        //    }
        //}
        //
        //for (var m = 0; m < listenerArr.length; m++) {
        //    listenerArr[m].apply(delegatesArr[m], args);
        //}
    },

    /**
     *
     * @param delegate
     * @param event
     * @returns {boolean}
     */
    hasEventListenerByDelegate: function (delegate, event) {
        if(!this.keyMap.hasOwnProperty(event)){
            return false;
        }

        var delegateObj = this.getDelegateObjByDelegate(this.keyMap[event],delegate);
        if(delegateObj==null){
            return false;
        }

        if(delegateObj.callbackList.length > 0){
            return true;
        }

        return false;

        //for (var i=0;i<this._delegatesMap.length;i++) {
        //    if (this._delegatesMap[i].delegate == delegate) {
        //        var listeners = this._delegatesMap[i].listeners;
        //        if(listeners.hasOwnProperty(event) && listeners[event].length>0){
        //            return true;
        //        }
        //        break;
        //    }
        //}
        //return false;
    },

    /**
     *
     * @param delegate
     * @param event
     * @param args
     */
    dispatchEventByDelegate: function (delegate, event, target, args) {
        if(!this.keyMap.hasOwnProperty(event)){
            return;
        }
        var delegateObj = this.getDelegateObjByDelegate(this.keyMap[event],delegate);
        if(delegateObj==null){
            return;
        }

        for(var i=0;i<delegateObj.callbackList.length;i++){
            // Cùng một chỗ bắt lỗi như dispatchEvent: một callback ném không được làm chết khung hình.
            try {
                if(target){
                    delegateObj.callbackList[i].apply(target,args);
                }else{
                    delegateObj.callbackList[i].apply(delegate,args);
                }
            } catch (e) {
                EventDispatcher.reportListenerError(event, e);
            }
        }


        //for (var i=0;i<this._delegatesMap.length;i++) {
        //    if (this._delegatesMap[i].delegate == delegate) {
        //        var listeners = this._delegatesMap[i].listeners;
        //        if(listeners.hasOwnProperty(event)){
        //            var listenerArr = listeners[event];
        //            for (var k = 0; k < listenerArr.length; k++) {
        //                if (target == undefined) {
        //                    listenerArr[k].apply(delegate, args);
        //                } else {
        //                    listenerArr[k].apply(target, args);
        //                }
        //            }
        //        }
        //    }
        //}
    }

});

// T3q1: MỘT chỗ xử lý lỗi của listener. Ghi log (không nuốt im lặng), gỡ lớp Loading đang treo của
// màn vừa nhận reply, và báo người chơi bằng câu tiếng Việt — tối đa 1 lần / 3 s cho mỗi lệnh để một
// reply sai dạng không biến thành chục toast chồng nhau.
EventDispatcher._listenerErrorAt = {};
EventDispatcher._listenerErrorCount = 0;
EventDispatcher.reportListenerError = function (key, e) {
    EventDispatcher._listenerErrorCount++;
    cc.log("[listener] lỗi khi xử lý '" + key + "': " + ((e && (e.stack || e.message)) || e));
    try { Loading.remove(); } catch (err) {}
    // J425: lỗi TRONG lượt đăng nhập (chưa vào làng) ⇒ lưu chẩn đoán vào máy + đếm cho tự chữa gói nóng.
    try {
        if (typeof LoginHeal !== "undefined" && !LoginHeal.inGame)
            LoginHeal.fail(key + " " + String((e && (e.stack || e.message)) || e).split("\n").slice(0, 3).join(" | "));
    } catch (errH) {}
    // Gửi stack lên server (ClientDiag, 1 lần/30 s/khoá) để đọc trên VPS: máy thật lỗi mà log máy không đọc được.
    try {
        var dn = Date.now();
        EventDispatcher._diagAt = EventDispatcher._diagAt || {};
        if (dn - (EventDispatcher._diagAt[key] || 0) > 30000 && typeof Netty !== "undefined" && Netty && Netty.shared) {
            EventDispatcher._diagAt[key] = dn;
            var pk = EventDispatcher.diagPack(key, e);
            // J418: lỗi ở màn đăng nhập/lúc mất mạng ⇒ socket chưa nối, sendPackage bỏ im lặng ⇒ xếp hàng, gửi bù sau PlayerInfo.
            if (Netty.shared().isConnected() && typeof Cache !== "undefined" && Cache.currentPlayerId) Netty.shared().sendPackage("ClientDiag", pk);
            else { pk.late = 1; (EventDispatcher._pendingDiag = EventDispatcher._pendingDiag || []).length < 5 && EventDispatcher._pendingDiag.push(pk); }
        }
    } catch (err3) {}
    var now = Date.now();
    var last = EventDispatcher._listenerErrorAt[key] || 0;
    if (now - last < 3000) return;
    EventDispatcher._listenerErrorAt[key] = now;
    try { NumUnit.prompts("Có lỗi khi hiển thị dữ liệu, vui lòng thử lại"); } catch (err2) {}
};

// J426: gói chẩn đoán ĐẦY ĐỦ cho mọi lỗi listener: câu lỗi (stack JSB không chứa message), 6 dòng stack đã bỏ
// tiền tố đường dẫn máy, phiên bản gói nóng, màn đang chạy. Thiếu câu lỗi/số dòng ⇒ chỉ đoán được (J426).
EventDispatcher._stripPath = function (s) {
    return String(s).replace(/\/var\/mobile\/Containers\/Data\/Application\/[^\/]+\/Documents\//g, "")
        .replace(/\/data\/user\/0\/[^\/]+\/files\//g, "").replace(/https?:\/\/[^\/\s]+\//g, "");
};
EventDispatcher.hfVersion = function () {
    if (EventDispatcher._hfVer !== undefined) return EventDispatcher._hfVer;
    EventDispatcher._hfVer = "";
    try {
        if (typeof HotfixFS !== "undefined" && typeof hotfixWritableRoot === "function") {
            var st = HotfixFS.readJson(hotfixWritableRoot() + "hf_vn/project.manifest");
            if (st && st.version) EventDispatcher._hfVer = String(st.version);
        }
    } catch (e) {}
    return EventDispatcher._hfVer;
};
EventDispatcher.diagPack = function (key, e) {
    var msg = "";
    try { msg = (e && e.name ? e.name + ": " : "") + ((e && e.message) || String(e)); } catch (e1) { msg = "?"; }
    var lines = [];
    try {
        lines = String((e && e.stack) || "").split("\n").filter(function (l) { return l && l.trim(); }).slice(0, 6)
            .map(function (l) { return EventDispatcher._stripPath(l).slice(0, 200); });
    } catch (e2) {}
    lines.unshift("key=" + key);
    var pk = {k: "lerr", msg: EventDispatcher._stripPath(msg).slice(0, 300), errs: lines,
        ver: (cc.sys && cc.sys.os) + " " + (cc.sys && cc.sys.osVersion)};
    var hf = EventDispatcher.hfVersion(); if (hf) pk.hf = hf;
    try { var sc = cc.director.getRunningScene(); if (sc && sc._className) pk.sc = sc._className; } catch (e3) {}
    try { if (typeof Cache !== "undefined" && Cache.currentPlayerId) pk.uid = Cache.currentPlayerId; } catch (e4) {}
    return pk;
};

EventDispatcher.shared = function () {
    if (_event_dispatcher_shared == null) {
        _event_dispatcher_shared = new EventDispatcher();
    }
    return _event_dispatcher_shared;
};