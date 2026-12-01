// J149 lưới an toàn (native): KHÔNG BAO GIỜ đưa frame ảnh rỗng/đã giải phóng xuống C++.
// Waydroid 11/11: SIGSEGV trong cocos2d::Sprite::setSpriteFrame (frame native null) lúc Ải tiếp/Auto
// sang ải 2. Web bỏ qua được, native thì văng. Gặp frame hỏng: ghi log 1 lần, giữ ảnh cũ, KHÔNG văng.
(function () {
    if (typeof cc === "undefined" || !cc.Sprite || cc.Sprite.__frameGuard) return;
    cc.Sprite.__frameGuard = true;
    var seen = {};
    function badFrame(a) {
        if (a === null || a === undefined) return "null";
        if (typeof a === "string") {
            try { return cc.spriteFrameCache.getSpriteFrame(a.replace(/^#/, "")) ? null : "notfound"; } catch (e) { return null; }
        }
        try { if (cc.sys.isNative && cc.sys.isObjectValid && !cc.sys.isObjectValid(a)) return "freed"; } catch (e) { return "freed"; }
        return null;
    }
    function note(where, why, a) {
        var k = where + why + String(a);
        if (seen[k]) return;
        seen[k] = 1;
        cc.log("[FRAMEGUARD] " + where + " " + why + " " + String(a));
    }
    function guardProto(key) {
        var orig = cc.Sprite.prototype[key];
        if (typeof orig !== "function") return;
        cc.Sprite.prototype[key] = function (a) {
            var why = badFrame(a);
            if (why) { note(key, why, a); return key.indexOf("init") === 0 ? false : undefined; }
            return orig.apply(this, arguments);
        };
    }
    function guardStatic(key) {
        var orig = cc.Sprite[key];
        if (typeof orig !== "function") return;
        cc.Sprite[key] = function (a) {
            var why = badFrame(a);
            if (why) { note(key, why, a); return new cc.Sprite(); }
            return orig.apply(this, arguments);
        };
    }
    ["setSpriteFrame", "setDisplayFrame", "initWithSpriteFrame", "initWithSpriteFrameName"].forEach(guardProto);
    ["createWithSpriteFrameName", "createWithSpriteFrame"].forEach(guardStatic);
})();
/**
 * Created by Administrator on 2014/6/14.
 */

var Loading = {};

Loading.add = function(str, dt) {
    if (str == undefined)
        str = LANSTR.Loading_txt;
    if (dt == undefined)
        dt = 1.0;

    if (Loading.bg)
    {
        // J149: Loading.bg có thể là node của CẢNH CŨ (runScene đã huỷ cảnh đó) mà con trỏ chưa dọn.
        // Node đã giải phóng vẫn truthy ⇒ bản cũ bỏ qua Loading.add() (mất lớp phủ) rồi
        // Loading.remove() gọi vào node đã giải phóng (native iOS văng / kẹt màn). Chỉ coi là
        // "đang có Loading" khi node CÒN nằm trong cảnh.
        var alive = false;
        try { alive = !!(Loading.bg.getParent && Loading.bg.getParent()); } catch (e) { alive = false; }  // node native đã giải phóng ⇒ JSB ném "Invalid Native Object"
        if (alive)
        {
            cc.log("重复Loading");
            return;
        }
        Loading.bg = null;
    }
    Loading.bg = new cc.LayerColor(cc.color(0, 0, 0, 1));

    var txt = NumUnit.initLabel(0, 0, null, 30, str + ".", null, null, 0, 0, 0);

    var bg = NumUnit.initScale9Sprite(WINSIZE.width / 2, WINSIZE.height / 2, txt.getContentSize().width + 60, 42, null, 2);
    bg.visible = false;
    Loading.bg.addChild(bg, 2);

    txt.setPosition(15, bg.height / 2);
    bg.addChild(txt);

    cc.eventManager.addListener(cc.EventListener.create({
        event: cc.EventListener.TOUCH_ONE_BY_ONE,
        swallowTouches: true,
        onTouchBegan: function() {
            return true;
        }
    }), Loading.bg);
    cc.director.getRunningScene().addChild(Loading.bg, 200);

    var delay = cc.delayTime(dt);
    var callfunc = cc.callFunc(function() {
        if (bg)
            bg.visible = true;
        if (Loading.bg)
            Loading.bg.setOpacity(50);
    }, this);
    Loading.bg.runAction(cc.sequence(delay, callfunc));

    var index = 0;
    var delay1 = cc.delayTime(0.5);
    var func1 = cc.callFunc(function() {
        index++;
        if (index % 3 == 0)
            txt.setString(str + ".");
        else if (index % 3 == 1)
            txt.setString(str + "..");
        else if (index % 3 == 2)
            txt.setString(str + "...");
    }, this);
    var seq = cc.sequence(delay1, func1);
    Loading.bg.runAction(cc.repeatForever(seq));
};

Loading.remove = function() {
    var bg = Loading.bg;
    Loading.bg = null;      // J149: dọn cờ TRƯỚC khi đụng node — node đã giải phóng thì cờ không bị kẹt
    if (!bg)
    {
        cc.log("没有Loading");
        return;
    }

    try
    {
        bg.stopAllActions();
        cc.eventManager.removeListeners(bg);
        bg.removeFromParent(true);
    } catch (e)
    {
        cc.log("[Loading.remove] " + (e && e.message || e));
    }
};


Loading.loadingScene = cc.Scene.extend({
    cb: null,
    _show: false,
    _interval: null,
    _length: 0,
    _count: 0,
    _label: null,
    _texture: null,
    _className: "MyLoaderScene",

    initBg: function(show, type) {
        var size = cc.director.getWinSize();
        this._show = show;

        var bg;
        if (!type)
        {
            bg = cc.LayerColor.create(cc.color(0, 0, 0, 255));
        } else
        {
            if (type == 1)
                this._texture = LandingRes.landing_bg;
            else if (type == 2)
                this._texture = "res/server_bg.jpg";

            bg = cc.Sprite.create(this._texture);
            bg.setPosition(size.width / 2, size.height / 2);

            var scale = 1;
            if (size.height > bg.height)
            {
                scale = size.height / bg.height;
                bg.scale = scale;
            }
            if (size.width > bg.width)
            {
                scale = size.width / bg.width;
                bg.scale *= scale;
            }
        }
        this.addChild(bg);

        var sprite = cc.Sprite.create("res/icon_loading.png");
        sprite.setPosition(size.width / 2, size.height / 2);
        this.addChild(sprite, 1);
        var rotate = cc.RotateBy.create(1, 360);
        sprite.runAction(cc.RepeatForever.create(rotate));

        if (show)
            this._label = cc.LabelTTF.create("Loading... 0%", null, 24);
        else
            this._label = cc.LabelTTF.create("Loading...", null, 24);
        this._label.setPosition(size.width / 2, 150);
        this._label.setColor(cc.color.BLACK);
        this.addChild(this._label, 2);
    },

    onEnter: function() {
        var self = this;
        cc.Node.prototype.onEnter.call(self);
        self.schedule(self.startLoading, 0.3);
    },

    startLoading: function() {
        var self = this;
        self.unschedule(self.startLoading);
        var res = self.resources = Loading.filterRes(self.resources);
        self._length = res.length;
        self._count = 0;
        if (!res.length) { self.cb(); return; }
        // J451: atlas lớn nạp thẳng 4444 trước loader (1 lần đọc thay vì 2)
        try { if (cc.sys.isNative && typeof DragonBonesNode !== "undefined" && DragonBonesNode.preLowMem) DragonBonesNode.preLowMem(res); } catch (e) {}
        cc.loader.load(self.resources, function(result, count) {
            self._count = count;
        }, function() {
            // J424: còn ở màn Loading ⇒ tạo lại atlas model lớn ở RGBA4444 trước khi vào trận (chỉ native)
            if (cc.sys.isNative && typeof DragonBonesNode !== "undefined" && DragonBonesNode.lowMem) {
                for (var i = 0; i < res.length; i++) {
                    if (typeof res[i] === "string" && /res\/character\/texture_[^\/]*\.png$/.test(res[i])) DragonBonesNode.lowMem(res[i]);
                }
            }
            self.cb();
        });
        self.schedule(self._updatePercent);
    },

    _updatePercent: function() {
        var self = this;
        var count = self._count;
        var length = self._length;
        var percent = (count / length * 100 * self.per) | 0;
        percent = Math.min(percent, 100 * self.per);
        if (this._show)
            self._label.setString("Loading... " + percent + "%");
        else
            self._label.setString("Loading...");
        if (count >= length) self.unschedule(self._updatePercent);
    },

    initWithResources: function(resources, cb, per) {
        this.cb = cb;
        this.resources = resources || [];
        this.per = per || 1;
    },

    onExit: function() {
        if (this._texture && this._texture == "res/server_bg.jpg")
        {
            cc.textureCache.removeTextureForKey(this._texture);
            cc.loader.release(this._texture);
        }
        Loading.loadscene = null;
        this._super();
    }
});

Loading.filterRes = function(resources) {
    var newRes = [];

    if (resources instanceof Array)
    {
        for (var i = 0; i < resources.length; ++i)
        {
            if (cc.loader.getRes(resources[i]))
                continue;

            newRes.push(resources[i])
        }
    } else
    {
        newRes = resources
    }

    return newRes;
}

// per 显示最大加载量 0.0 - 1.0
// show 显示 %
Loading.loadRes = function(resources, cb, per, show, type) {
    var newRes = resources || []
    // J459: màn Loading bị runScene khác thay TRƯỚC khi vào (không bao giờ onExit) ⇒ Loading.loadscene mồ côi và
    // MỌI loadRes sau im lặng không làm gì (01/12 web: Huyết Nguyệt Đánh Đơn đứng ở hub "ĐANG XEM TRẬN").
    // Không còn chạy/chờ chạy và đã quá 3 s ⇒ bỏ cái cũ, tải bình thường.
    if (Loading.loadscene) {
        var lsRun = cc.director.getRunningScene(), lsNext = cc.director._nextScene;
        if (Loading.loadscene !== lsRun && Loading.loadscene !== lsNext && Date.now() - (Loading._loadAt || 0) > 3000) {
            try {
                if (typeof Netty !== "undefined" && Netty.shared().isConnected())
                    Netty.shared().sendPackage("ClientDiag", {k: "loadstale", age: Math.round((Date.now() - (Loading._loadAt || 0)) / 1000), run: (lsRun && lsRun.constructor && lsRun.constructor.name) || "", ver: (cc.sys && cc.sys.os) + " " + (cc.sys && cc.sys.browserType)});
            } catch (e) {}
            Loading.loadscene = null;
        }
    }
    if (!Loading.loadscene)
    {
        if (show === undefined)
            show = false;
        Loading.loadscene = new Loading.loadingScene();
        Loading._loadAt = Date.now();
        Loading.loadscene.initBg(show, type);
        Loading.loadscene.initWithResources(newRes, cb, per);

        cc.director.runScene(Loading.loadscene);
    } else
    {
        cc.log("肯定有错！！");
    }
};

Loading.removeRes = function(resources) {
    for (var i in resources)
    {
        if (resources[i].indexOf(".plist") >= 0)
        {
            cc.spriteFrameCache.removeSpriteFramesFromFile(resources[i]);
            cc.loader.release(resources[i]);
        }
    }
    for (var i in resources)
    {
        if (resources[i].indexOf(".png") >= 0 || resources[i].indexOf(".jpg") >= 0)
        {
            cc.textureCache.removeTextureForKey(resources[i]);
            cc.loader.release(resources[i]);
        }
    }

    //cc.textureCache.dumpCachedTextureInfo();
};

Loading.addPlist = function(resources) {
    for (var i in resources)
    {
        if (resources[i].indexOf(".plist") >= 0)
        {
            cc.spriteFrameCache.addSpriteFrames(resources[i]);
        }
    }
};
