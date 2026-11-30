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
// BIG-ATLAS-BEGIN
DragonBonesNode.BIG = "character/texture_10011|character/texture_10020|character/texture_10021|character/texture_10031|character/texture_10051|character/texture_10070|character/texture_10071|character/texture_10080|character/texture_10081|character/texture_10100|character/texture_10101|character/texture_10120|character/texture_10121|character/texture_10141|character/texture_10150|character/texture_10151|character/texture_10161|character/texture_10170|character/texture_10171|character/texture_10211|character/texture_10220|character/texture_10221|character/texture_10250|character/texture_10251|character/texture_10261|character/texture_10291|character/texture_10310|character/texture_10311|character/texture_10320|character/texture_10321|character/texture_10331|character/texture_10340|character/texture_10341|character/texture_10370|character/texture_10371|character/texture_10381|character/texture_10400|character/texture_10401|character/texture_10420|character/texture_10421|character/texture_10440|character/texture_10441|character/texture_10451|character/texture_10460|character/texture_10461|character/texture_10470|character/texture_10471|character/texture_10481|character/texture_10490|character/texture_10491|character/texture_10501|character/texture_10520|character/texture_10521|character/texture_10530|character/texture_10531|character/texture_10560|character/texture_10560s1|character/texture_10560s2|character/texture_10560s3|character/texture_10561|character/texture_10561s1|character/texture_10561s2|character/texture_10561s3|character/texture_10570|character/texture_10571|character/texture_10601|character/texture_10610|character/texture_10611|character/texture_10631|character/texture_10640|character/texture_10641|character/texture_10650|character/texture_10650s1|character/texture_10651|character/texture_10651s1|character/texture_10660|character/texture_10661|character/texture_10680|character/texture_10681|character/texture_10690|character/texture_10691|character/texture_10710|character/texture_10711|character/texture_10711s1|character/texture_10720|character/texture_10721|character/texture_10731|character/texture_10740|character/texture_10741|character/texture_10750|character/texture_10751|character/texture_10760|character/texture_10761|character/texture_10770|character/texture_10771|character/texture_10780|character/texture_10781|character/texture_10790|character/texture_10791|character/texture_10800|character/texture_10801|character/texture_10820|character/texture_10821|character/texture_10840|character/texture_10841|character/texture_10851|character/texture_10860|character/texture_10861|character/texture_10890|character/texture_10891|character/texture_10900|character/texture_10901|character/texture_10910|character/texture_10911|character/texture_10930|character/texture_10931|character/texture_10940|character/texture_10941|character/texture_10950|character/texture_10951|character/texture_10960|character/texture_10960s1|character/texture_10961|character/texture_10961s1|character/texture_10980|character/texture_10981|character/texture_10990|character/texture_10991|character/texture_11000|character/texture_11000s1|character/texture_11001|character/texture_11001s1|character/texture_11010|character/texture_11011|character/texture_11020|character/texture_11021|character/texture_11030|character/texture_11031|character/texture_11050|character/texture_11051|character/texture_11060|character/texture_11061|character/texture_11070|character/texture_11071|character/texture_15313|character/texture_16101|character/texture_16201|character/texture_16301|character/texture_16401|character/texture_16501|character/texture_18004|character/texture_effect_1005|character/texture_effect_1020|character/texture_effect_1021|character/texture_effect_1024|character/texture_effect_1025|character/texture_effect_1036|character/texture_effect_1036s1|character/texture_effect_1054|character/texture_effect_1098|character/texture_effect_1104|character/texture_effect_1117|character/texture_effect_1140|character/texture_effect_1142|character/texture_effect_1143|character/texture_effect_1156|character/texture_effect_1158|character/texture_effect_1172|character/texture_effect_1173|character/texture_effect_1174|character/texture_effect_1175|character/texture_effect_1176|character/texture_effect_1177|character/texture_effect_1183|character/texture_effect_1190|character/texture_effect_1192|character/texture_effect_1196|character/texture_effect_1201|character/texture_effect_1203|character/texture_effect_1211|character/texture_effect_1212|character/texture_effect_1213|character/texture_effect_1214|character/texture_effect_1215|character/texture_effect_1216|character/texture_effect_1217|character/texture_effect_1219|character/texture_effect_1222|character/texture_effect_1229|character/texture_effect_1233|character/texture_effect_1237|character/texture_effect_1238|character/texture_effect_1241|character/texture_effect_18001|character/texture_effect_3012|character/texture_effect_3015|character/texture_effect_3016|character/texture_effect_3017|character/texture_effect_3018|character/texture_effect_3019|character/texture_effect_3030|character/texture_effect_3031|character/texture_effect_3032|character/texture_effect_3033|character/texture_effect_3035|character/texture_effect_30375|character/texture_effect_3043|character/texture_effect_30431|character/texture_effect_30441|character/texture_effect_3045|character/texture_effect_3046|character/texture_effect_30461|character/texture_effect_3053|character/texture_effect_30626|character/texture_effect_30627|character/texture_effect_30635|character/texture_effect_30653|character/texture_effect_30661|character/texture_effect_30662|character/texture_effect_30682|character/texture_effect_30700|character/texture_effect_30721|character/texture_effect_30753|character/texture_effect_30815|character/texture_effect_30822|character/texture_effect_30834|character/texture_effect_30904|character/texture_effect_30912|character/texture_effect_30943|character/texture_effect_30972|character/texture_effect_30974|character/texture_effect_30975|character/texture_effect_31002|character/texture_effect_31003|character/texture_effect_31004|character/texture_effect_31006|character/texture_effect_31022|character/texture_effect_31023|character/texture_effect_31026|character/texture_effect_31027|character/texture_effect_31051|character/texture_effect_3106|character/texture_effect_3108|character/texture_effect_3110|character/texture_effect_3111|character/texture_effect_3644|character/texture_effect_3645|character/texture_fight_end_light|character/texture_fight_scene|character/texture_guochang|character/texture_hero_new_down|character/texture_lottery_tree|character/texture_mainscene_losttower|character/texture_mainscene_tails|character/texture_tails_5|character/texture_tails_new_open|season/xmas/texture_mainscene_losttower|season/xmas/texture_mainscene_tails".split("|").reduce(function (o, k) { o[k] = 1; return o; }, {});
// BIG-ATLAS-END
DragonBonesNode.isBig = function (png) {
    var m = /res\/(.*)\.png$/.exec(png || "");
    return !!(m && DragonBonesNode.BIG && DragonBonesNode.BIG[m[1]]);
};
// J451: gọi TRƯỚC cc.loader.load — atlas lớn chưa có trong cache được nạp sẵn ở 4444 ⇒ loader thấy có rồi, bỏ qua.
DragonBonesNode.preLowMem = function (list) {
    if (!cc.sys.isNative || !list) return;
    for (var i = 0; i < list.length; i++) {
        var p = list[i];
        if (typeof p === "string" && DragonBonesNode.isBig(p)) DragonBonesNode.lowMem(p);
    }
};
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
        var t0 = Date.now(), tc = cc.textureCache, t = tc.getTextureForKey(png), fresh = !t;
        if (!t && DragonBonesNode.isBig(png)) {
            // J451: biết trước là atlas lớn ⇒ nạp thẳng 4444, CHỈ ĐỌC 1 LẦN (trước đây: 8888 rồi xoá, đọc lại 4444)
            var old1 = T.getDefaultAlphaPixelFormat();
            T.setDefaultAlphaPixelFormat(F);
            try { t = tc.addImage(png); } finally { T.setDefaultAlphaPixelFormat(old1); }
            if (!t) { dbg("addImage null ⇒ sai path?"); return; }
            L.done[png] = 1; L.n++; L.one = (L.one || 0) + 1;
            var a1 = Date.now() - t0; L.ms = (L.ms || 0) + a1; if (a1 > (L.max || 0)) L.max = a1;
            cc.log("J424 lowMem: " + png + " -> RGBA4444 1 lần (#" + L.n + ") " + a1 + "ms");
            return;
        }
        if (!t) t = tc.addImage(png);
        var t1 = Date.now();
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
        // J451: đo chi phí — đọc lần 1 (8888, nếu chưa có) + đọc lại 4444; Game.perf gửi tổng lên server (k:"fps" lm)
        var a = t1 - t0, b = Date.now() - t1;
        L.ms = (L.ms || 0) + a + b; if (a + b > (L.max || 0)) L.max = a + b;
        cc.log("J424 lowMem: " + png + " " + w + "x" + h + " -> RGBA4444 (#" + L.n + ") doc1=" + a + "ms doclai=" + b + "ms fresh=" + (fresh ? 1 : 0));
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
            // J457: ccui.Widget (ScrollView/Layout) cất con thật ở _protectedChildren (vd innerContainer của bản đồ làng).
            // Trước đây không duyệt ⇒ toà nhà làng (res/character/texture_mainscene_*) bị coi là "không dùng" ⇒ xoá GPU khi
            // đang hiện ⇒ WebGL vẽ bằng texture đang bind sẵn ⇒ làng VỠ HÌNH (30/11 pid 38, 29; nặng hơn sau J456 dọn ép).
            var pc = n._protectedChildren;
            if (pc) for (var q = 0; q < pc.length; q++) walk(pc[q]);
        };
        for (i = 0; i < roots.length; i++) walk(roots[i]);
        return used;
    },
    collect: function (budget, force) {
        if (cc.sys.isNative) return 0;
        var keep = (force && !this.inFight()) ? 0 : this.KEEP_MS;   // J456: dọn ép ở làng ⇒ chỉ giữ ảnh đang trên cây scene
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
            if (used[it.p] || now - it.t < keep) continue;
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
