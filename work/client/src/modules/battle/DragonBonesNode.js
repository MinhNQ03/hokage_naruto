/**
 * Created by YanNX on 2014/6/20.
 */

var DragonBonesNode = cc.Sprite.extend({

    update: function(dt) {

        if (this.mArmature)
            this.mArmature.advanceTime(dt);
    },

    ctor: function() {
        this._super();

        this.setCascadeColorEnabled(true);
        this.setCascadeOpacityEnabled(true);
    },

    updateDisplayedColor: function(parentColor) {

        this._super(parentColor);
    },

    getArmature: function() {
        return this.mArmature;
    },

    getDisplayNode: function() {

        return this.mArmature.getDisplay();
    },

    addEventListener: function(type, listener) {
        this.mArmature.addEventListener(type, listener);
    },

    hasEventListener: function(type) {
        return this.mArmature.hasEventListener(type);
    },

    dispatchEvent: function(event) {
        this.mArmature.dispatchEvent(event);
    },

    cleanup: function() {
        this.getDisplayNode().release();
        this.mArmature.removeAllEventListeners();
        this.mArmature.dispose();
        this._super();
    },

    gotoAndPlay: function(animationName, fadeInTime, duration, loop, layer, group, fadeOutMode, displayControl, pauseFadeOut, pauseFadeIn) {

        if (!animationName)
        {
            this.mArmature.animation.play();
            return;
        }
        this.mArmature.animation.gotoAndPlay(animationName, fadeInTime, duration, loop, layer, group, fadeOutMode, displayControl, pauseFadeOut, pauseFadeIn);
    },

    initWithArmature: function(arm) {
        this.mArmature = arm;
        this.addChild(this.mArmature.getDisplay());
    },

    getBoundingBox: function() {
        var minx = 0, miny = 0, maxx = 0, maxy = 0;
        var first = true;
        var boundingBox = cc.rect(0, 0, 0, 0);
        var children = this.getDisplayNode().getChildren();
        for (var i = 0; i < children.length; i++)
        {
            var bone = children[i];
            //            if (bone instanceof dragonBones) {
            var r = bone.getBoundingBox();
            if (first)
            {
                minx = cc.rectGetMinX(r);
                miny = cc.rectGetMinY(r);
                maxx = cc.rectGetMaxX(r);
                maxy = cc.rectGetMaxY(r);

                first = false;
            }
            else
            {
                minx = cc.rectGetMinX(r) < cc.rectGetMinX(boundingBox) ? cc.rectGetMinX(r) : cc.rectGetMinX(boundingBox);
                miny = cc.rectGetMinY(r) < cc.rectGetMinY(boundingBox) ? cc.rectGetMinY(r) : cc.rectGetMinY(boundingBox);
                maxx = cc.rectGetMaxX(r) > cc.rectGetMaxX(boundingBox) ? cc.rectGetMaxX(r) : cc.rectGetMaxX(boundingBox);
                maxy = cc.rectGetMaxY(r) > cc.rectGetMaxY(boundingBox) ? cc.rectGetMaxY(r) : cc.rectGetMaxY(boundingBox);
            }
            boundingBox = cc.rect(minx, miny, maxx - minx, maxy - miny);
            //            }
        }
        return cc.RectApplyAffineTransform(boundingBox, this.nodeToParentTransform());
    }

});


DragonBonesNode.buildArmature = function(skeletonFile, textureFile, armatureName, animationName, dragonBonesName) {

    var textureData = NumUnit.getJsonData(textureFile);
    if (!textureData)
    {
        cc.log(textureFile + "该文件尚未加载！");
        return;
    }

    var texturePath = cc.path.changeBasename(textureFile, textureData.imagePath || ".png");

    var texture = cc.textureCache.addImage(texturePath);
    DragonBonesNode.texGC.touch(texturePath);   // J405: ghi lần dùng để dọn ảnh model cũ trên web
    var skeletonData = NumUnit.getJsonData(skeletonFile);

    var factory = new dragonBones.factorys.Cocos2DFactory();
    factory.addSkeletonData(dragonBones.objects.DataParser.parseSkeletonData(skeletonData));
    factory.addTextureAtlas(new dragonBones.textures.Cocos2DTextureAtlas(texture, textureData), armatureName);
    var armature = factory.buildArmature(armatureName, animationName, dragonBonesName);
    return armature;
};


DragonBonesNode.create = function(skeletonFile, textureFile, dragonBonesName, armatureName, animationName) {

    skeletonFile = "res/character/" + skeletonFile + ".json";
    textureFile = "res/character/" + textureFile + ".json";
    // J341: mùa tuyết ⇒ atlas bản tuyết (cùng rect, cùng cỡ). Chưa nạp xong/không có ⇒ atlas gốc.
    try { if (typeof SeasonFx !== "undefined") textureFile = SeasonFx.atlasFor(textureFile); } catch (e0) { /* giữ gốc */ }
    if (cc.sys.isNative)
    {
        DragonBonesNode.lowMem(textureFile.replace(/\.json$/, ".png"));   // J424: atlas ≥2048 ⇒ RGBA4444 trước khi factory dùng
        var factory = dgb.Cocos2dxFactory.getInstance();
        var node = factory.buildArmature(skeletonFile, textureFile, dragonBonesName, "", dragonBonesName);
        if (node)
        {
            return node;
        }
        cc.log("龙骨动画" + dragonBonesName + "创建失败！");
        return null;
    } else
    {
        var pNew = new DragonBonesNode();
        if (pNew)
        {
            var armature = DragonBonesNode.buildArmature(skeletonFile, textureFile, dragonBonesName, armatureName, animationName);
            if (!armature)
            {
                cc.log("龙骨动画" + dragonBonesName + "创建失败！");
                return null;
            }
            pNew.initWithArmature(armature);
            return pNew;
        }
    }
    return null;
};

// J409: skin băng (Hero.SKIN_ICE) — áp shader/tint ngay khi dựng mô hình ("character_<id>s<n>"), dùng chung cho trận/phát lại/màn ninja.
(function() {
    var raw = DragonBonesNode.create;
    DragonBonesNode.create = function(skeletonFile, textureFile, dragonBonesName) {
        var n = raw.apply(this, arguments);
        try { if (n && typeof Hero !== "undefined" && /^character_\d+s\d+$/.test(dragonBonesName)) Hero.applySkinIce(n, String(dragonBonesName).slice(10)); } catch (e) { }
        return n;
    };
})();


// J424: [NATIVE] Atlas model lớn (≥2048 px, vd 5 model quái tháp mở rộng 2050² = 16 MB RGBA8888 mỗi con) làm
// trận nạp ~93 MB texture ⇒ iOS giật (đo J424b: draw call bằng nhau, chỉ khác bộ nhớ texture). Tạo lại đúng các
// atlas đó ở RGBA4444 (8 MB): giữ nguyên kích thước, toạ độ, model, đội quái — chỉ giảm bộ nhớ.
// An toàn: chỉ native; chỉ thay khi chưa ai dùng texture (vừa tạo, hoặc cache giữ 1 ref); thiếu API ⇒ bỏ qua.
DragonBonesNode.lowMem = function (png) {
    if (!cc.sys.isNative || !png) return;
    var L = DragonBonesNode._lowMem || (DragonBonesNode._lowMem = { done: {}, n: 0 });
    var dbg = function (m) { try { cc.log("[J424dbg] " + m); } catch (e) {} };   // chẩn: in MỌI nhánh để hết test mù
    if (L.done[png]) return;
    try {
        var T = cc.Texture2D, F = T.PIXEL_FORMAT_RGBA4444;
        if (typeof T.setDefaultAlphaPixelFormat !== "function" || typeof T.getDefaultAlphaPixelFormat !== "function" || F === undefined) {
            if (!L.warned) { L.warned = 1; cc.log("J424 lowMem: không có API pixel format ⇒ bỏ qua"); }
            dbg("THIẾU API ⇒ bỏ (cần đường build/ảnh)");
            L.done[png] = 1;
            return;
        }
        var tc = cc.textureCache, t = tc.getTextureForKey(png), fresh = !t;
        if (!t) t = tc.addImage(png);
        if (!t) { dbg("addImage null ⇒ sai path?"); return; }
        L.done[png] = 1;
        var w = t.getPixelsWide(), h = t.getPixelsHigh();
        var rc = (t.getReferenceCount ? t.getReferenceCount() : -1);
        if (w < 2048 && h < 2048) return;
        if (!fresh && !(t.getReferenceCount && rc <= 1)) {
            // J424b: đã preload và ĐANG có sprite dùng. Vẫn ép 4444 (tải lại cùng key): sprite cũ giữ ref ảnh 8888
            // tới khi dựng lại, sprite MỚI lấy 4444 ⇒ trận tháp (model dựng mới mỗi trận) vẫn hưởng. Log rõ.
            dbg("preload ref>1 ⇒ VẪN ép 4444 (sprite mới hưởng)");
        }
        var old = T.getDefaultAlphaPixelFormat();
        T.setDefaultAlphaPixelFormat(F);
        try { tc.removeTextureForKey(png); tc.addImage(png); } finally { T.setDefaultAlphaPixelFormat(old); }
        L.n++;
        cc.log("J424 lowMem: " + png + " " + w + "x" + h + " -> RGBA4444 (#" + L.n + ")");
    } catch (e) { cc.log("J424 lowMem lỗi: " + e); }
};

// J405: [WEB] Dọn ảnh model nhân vật. Mỗi model (res/character/texture_*.png, ~2048² ⇒ ~16 MB khi giải nén) nạp qua
// cc.textureCache.addImage và engine web GIỮ MÃI (cả ảnh giải nén lẫn texture GPU) ⇒ chơi ~20 phút nhiều trận
// (24/11 người chơi Brave: 188 ảnh ≈ 919 MB) thì tab Chrome/Brave sập "Out of Memory".
// Luật dọn (an toàn): chỉ ảnh do DragonBonesNode nạp; KHÔNG nằm trong cây của bất kỳ scene nào (đang chạy, sắp chạy,
// chồng scene); KHÔNG dùng trong 90 s gần nhất; và chỉ khi tổng vượt ngân sách ⇒ bỏ ảnh dùng lâu nhất trước.
// Cần lại ⇒ đường nạp sẵn có (cc.loader.load trước trận) tải lại từ cache HTTP của trình duyệt.
// Native (JSB) không đụng: engine C++ tự quản lý.
DragonBonesNode.texGC = {
    BUDGET: 256 * 1024 * 1024,   // byte ảnh giải nén (RGBA) được giữ
    KEEP_MS: 90000,
    _use: {},                    // đường dẫn -> lần dùng cuối (ms)
    _pre: {},                    // J442: ảnh chỉ NẠP SẴN (chưa từng build) — nhận vào _use lúc thấy lần đầu
    released: 0,
    _armed: false,
    touch: function (path) {
        if (cc.sys.isNative || !path) return;
        this._use[path] = Date.now();
        delete this._pre[path];
        this.arm();
        try { WebMem.start(); } catch (e) { /* van khẩn cấp + báo bộ nhớ */ }
    },
    arm: function () {
        if (this._armed) return;
        this._armed = true;
        var self = this;
        // đổi scene: dọn ngay sau khi scene mới vào (scene cũ đã gỡ khỏi cây)
        var orig = cc.director.setNextScene;
        cc.director.setNextScene = function () {
            orig.apply(this, arguments);
            try { self.collect(); } catch (e) { cc.log("J405 texGC: " + e); }
        };
        // ở lâu trong một scene (AFK nhiều trận): kiểm mỗi 60 s
        setInterval(function () { try { self.collect(); } catch (e) { cc.log("J405 texGC: " + e); } }, 60000);
    },
    // J442: 29/11 pid 21 (Chrome) đen màn rồi sập tab sau ~75 phút đánh Tháp/Đấu trường: ảnh "eff" lên 480 MB, tổng ảnh
    // giải nén ~1,1 GB, texGcN vẫn tăng nhưng tổng không giảm. Gốc: NumUnit nạp sẵn MỌI hiệu ứng skill của cả 2 đội + model
    // gọi ra (cc.loader.load) nhưng chỉ ảnh nào được buildArmature mới vào _use ⇒ hiệu ứng không nổ / đội đối thủ cũ
    // nằm lại mãi (đo slot: sau 2 trận đã 42/58 ảnh res/character không được theo dõi). Nay: mọi ảnh res/character/*
    // trong cache đều được nhận (mốc = lần thấy đầu); ĐANG trong trận (FightScene/ReplayScene) thì ảnh nạp sẵn chưa build
    // được làm mới mốc liên tục ⇒ không bao giờ bị bỏ giữa trận (chiêu nổ muộn vẫn có ảnh); ra khỏi trận 90 s mới dọn.
    inFight: function () {
        var s = cc.director.getRunningScene();
        return !!(s && ((typeof FightScene !== "undefined" && s instanceof FightScene) || (typeof ReplayScene !== "undefined" && s instanceof ReplayScene)));
    },
    adopt: function (now) {
        var T = cc.textureCache && cc.textureCache._textures, fight = this.inFight(), k;
        if (!T) return;
        for (k in T) {
            if (!T.hasOwnProperty(k) || k.indexOf("res/character/") !== 0) continue;
            if (!this._use[k]) { this._use[k] = now; this._pre[k] = 1; }
            else if (fight && this._pre[k]) this._use[k] = now;
        }
    },
    bytesOf: function (tex) {
        if (!tex) return 0;
        var w = tex.getPixelsWide ? tex.getPixelsWide() : 0, h = tex.getPixelsHigh ? tex.getPixelsHigh() : 0;
        return w * h * 4;
    },
    // Ảnh đang được node nào đó trong các scene dùng.
    inUse: function () {
        var used = {}, d = cc.director, roots = [], i;
        if (d._runningScene) roots.push(d._runningScene);
        if (d._nextScene) roots.push(d._nextScene);
        for (i = 0; d._scenesStack && i < d._scenesStack.length; i++) roots.push(d._scenesStack[i]);
        var walk = function (n) {
            var t = n._texture || (n.getTexture && n.getTexture());
            if (t && t.url) used[t.url] = 1;
            var ch = n._children;
            if (ch) for (var k = 0; k < ch.length; k++) walk(ch[k]);
        };
        for (i = 0; i < roots.length; i++) walk(roots[i]);
        return used;
    },
    collect: function (budget) {
        if (cc.sys.isNative) return 0;
        budget = budget === undefined ? this.BUDGET : budget;
        var tc = cc.textureCache, now = Date.now(), list = [], total = 0, p;
        this.adopt(now);
        for (p in this._use) {
            if (!this._use.hasOwnProperty(p)) continue;
            var tex = tc.getTextureForKey(p);
            if (!tex) { delete this._use[p]; continue; }
            var b = this.bytesOf(tex);
            total += b;
            list.push({ p: p, t: this._use[p], b: b, tex: tex });
        }
        if (total <= budget) return 0;
        var used = this.inUse(), n = 0;
        list.sort(function (a, b) { return a.t - b.t; });
        for (var i = 0; i < list.length && total > budget; i++) {
            var it = list[i];
            if (used[it.p] || now - it.t < this.KEEP_MS) continue;
            try { it.tex.releaseTexture(); } catch (e1) { /* */ }   // xoá texture GPU + cc.loader.release(url)
            tc.removeTextureForKey(it.p);
            delete this._use[it.p]; delete this._pre[it.p];
            total -= it.b; n++;
        }
        this.released += n;
        if (n) cc.log("J405 texGC: bỏ " + n + " ảnh model, còn " + Math.round(total / 1048576) + " MB");
        return n;
    }
};
