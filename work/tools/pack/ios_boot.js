// ES5 only: runs before application scripts on the original iOS JS engine.
// J145: nạp theo lô 50 file mỗi lần cc.loader.loadJs (giữ đúng thứ tự jsFiles của Files.js),
// chỉ nhường một khung hình giữa các lô; màn chờ = nền màn đăng nhập có sẵn + thanh tiến trình.
var iosBoot = {
    BATCH: 50,          // số file mỗi lô; thứ tự trong mảng vẫn là thứ tự nạp
    label: null,
    barFill: null,
    barWidth: 0,
    barHeight: 14,
    scene: null,
    bgSprite: null,
    failed: false,
    started: 0,
    lastMs: 0,

    _build: function() {
        if (this.scene) return;
        var w = cc.winSize.width, h = cc.winSize.height;
        var scene = new cc.Scene();

        // Nền tối dự phòng (ảnh nền đăng nhập nạp sau, phủ lên trên).
        var base = cc.LayerColor.create(cc.color(12, 18, 30, 255));
        base.setContentSize(cc.size(w, h));
        scene.addChild(base, -2);

        var barW = Math.min(w * 0.62, 560), barH = this.barHeight;
        var barX = w / 2 - barW / 2, barY = 115 - barH / 2;   // cùng chỗ thanh tải của game (AssetsManager.js:792, y=115)
        this.barWidth = barW;

        var frame = cc.LayerColor.create(cc.color(255, 240, 205, 90));
        frame.setContentSize(cc.size(barW + 4, barH + 4));
        frame.setPosition(barX - 2, barY - 2);
        scene.addChild(frame, 1);
        this.barFrame = frame;

        var track = cc.LayerColor.create(cc.color(0, 0, 0, 170));
        track.setContentSize(cc.size(barW, barH));
        track.setPosition(barX, barY);
        scene.addChild(track, 2);
        this.barTrack = track;

        this.barFill = cc.LayerColor.create(cc.color(40, 150, 235, 255));
        this.barFill.setContentSize(cc.size(1, barH));
        this.barFill.setPosition(barX, barY);
        scene.addChild(this.barFill, 3);

        var label = new cc.LabelTTF("Đang tải…", "Arial", 26);
        label.setDimensions(cc.size(w - 60, 220));
        label.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        label.setFontFillColor(cc.color(255, 240, 205));
        try { label.enableStroke(cc.color(20, 10, 0), 3); } catch (e) { cc.log("[iOS boot] stroke: " + e); }
        label.setPosition(w / 2, 165);
        scene.addChild(label, 4);
        this.label = label;

        this.scene = scene;
        cc.director.runScene(scene);
        this.startBg();
    },

    // Nền màn đăng nhập: atlas có sẵn trong gói (res_vn/res/landing.png, frame landing_bg.jpg).
    startBg: function() {
        try { cc.spriteFrameCache.addSpriteFrames("res/landing.plist"); } catch (error) {
            cc.log("[iOS boot] khong nap duoc atlas nen: " + error);
        }
        this.tryBg();
    },

    tryBg: function() {
        if (this.bgSprite || !this.scene) return;
        if (this._bgTries === undefined) this._bgTries = 0;
        var frame = null;
        try { frame = cc.spriteFrameCache.getSpriteFrame("landing_bg.jpg"); } catch (error) { frame = null; }
        if (!frame) { this._bgTries++; return; }
        try {
            var sprite = cc.Sprite.create(frame);
            var size = sprite.getContentSize();
            var w = cc.winSize.width, h = cc.winSize.height;
            sprite.setScale(Math.max(w / size.width, h / size.height));
            sprite.setPosition(w / 2, h / 2);
            this.scene.addChild(sprite, -1);
            this.bgSprite = sprite;
            cc.log("[iOS boot] nen man dang nhap: landing_bg.jpg");
            this.useGameBar();
        } catch (error) { cc.log("[iOS boot] loi ve nen: " + error); }
    },

    // Thanh tải ĐÚNG của game (cùng ảnh + chỗ với màn cập nhật AssetsManager.js:792-798): frame có sẵn trong landing.plist.
    useGameBar: function() {
        if (this.timer || this.failed) return;
        try {
            var bgF = cc.spriteFrameCache.getSpriteFrame("progress_bar_bg.png");
            var fgF = cc.spriteFrameCache.getSpriteFrame("progress_bar.png");
            if (!bgF || !fgF) return;
            var w = cc.winSize.width;
            var bg = cc.Sprite.create(bgF);
            bg.setPosition(w / 2, 115);
            this.scene.addChild(bg, 5);
            var timer = new cc.ProgressTimer(cc.Sprite.create(fgF));
            timer.setType(cc.ProgressTimer.TYPE_BAR);
            timer.midPoint = cc.p(0, 0.5);
            timer.barChangeRate = cc.p(1, 0);
            timer.setPosition(w / 2, 115);
            timer.percentage = this.percent || 0;
            this.scene.addChild(timer, 6);
            this.timer = timer;
            if (this.barFrame) this.barFrame.setVisible(false);
            if (this.barTrack) this.barTrack.setVisible(false);
            if (this.barFill) this.barFill.setVisible(false);
            if (this.label) {
                try { this.label.disableStroke(); } catch (e) { /* bản engine cũ */ }
                this.label.setFontFillColor(cc.color(0, 0, 0));
            }
        } catch (error) { cc.log("[iOS boot] thanh tai game: " + error); }
    },

    show: function(message) {
        cc.log("[iOS boot] " + message);
        this._build();
        if (this.label) this.label.setString(message);
    },

    progress: function(loaded, total) {
        this._build();
        this.tryBg();
        var percent = total > 0 ? Math.min(100, Math.round(loaded * 100 / total)) : 100;
        this.percent = percent;
        if (this.label) this.label.setString("Đang tải… " + percent + "%");
        if (this.timer) { try { this.timer.percentage = percent; } catch (e) { /* bỏ qua */ } }
        if (this.barFill) this.barFill.setContentSize(cc.size(Math.max(1, this.barWidth * percent / 100), this.barHeight));
    },

    fail: function(stage, error) {
        this.failed = true;
        this._build();
        if (this.barFill) this.barFill.setVisible(false);
        if (this.timer) this.timer.setVisible(false);
        var message = "Không thể khởi động game\n" + stage + "\n" + String(error);
        cc.log("[iOS boot] FAIL " + message);
        if (this.label) {
            this.label.setString(message);
            this.label.setFontFillColor(cc.color(255, 120, 110));
        }
    },

    load: function(files, done) {
        var self = this;
        var total = files.length;
        var batchSize = this.BATCH || 50;
        var index = 0;
        this.started = Date.now();
        this.progress(0, total);
        function next() {
            if (self.failed) return;
            if (index >= total) {
                self.progress(total, total);
                self.lastMs = Date.now() - self.started;
                cc.log("[iOS boot] nap " + total + " file trong " + self.lastMs + "ms");
                try { done(); } catch (error) { self.fail("Khởi tạo màn hình", error); }
                return;
            }
            var part = files.slice(index, index + batchSize);
            index += part.length;
            try {
                cc.loader.loadJs(part, function(error) {
                    if (error) { self.fail(part.slice(0, 3).join(", ") + (part.length > 3 ? " …" : ""), error); return; }
                    self.progress(index, total);
                    // Nhường một khung hình giữa các lô để vẽ tiến trình (không phải mỗi file như trước).
                    if (self.label && self.label.scheduleOnce) self.label.scheduleOnce(next, 0);
                    else next();
                });
            } catch (error) { self.fail(part.slice(0, 3).join(", "), error); }
        }
        next();
    }
};
