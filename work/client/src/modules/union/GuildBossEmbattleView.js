/**
 * T183b — BOSS GUILD: chọn đội (tab Ninja + tab Lính thuê) rồi phát lại trận (ReplayScene như Boss liên server).
 * Ninja đã đánh trong ngày (info.join_hero_ids) bị xám "Đã đánh". Tối đa info.rules.max_hires lính thuê, gửi hireKey
 * "<player_id>_<hero_id>". Trả lời GuildBossFight được giữ ở window.GuildBossAfter để màn bang hiện bảng kết quả.
 */
var GuildBossEmbattleView = BaseLayer.extend({
    _info: null,
    _tab: 0,                // 0 Ninja, 1 Lính thuê
    _sel: null,             // id ninja đã chọn (thứ tự chọn)
    _hire: null,            // dòng lính thuê đã chọn
    _hires: null,           // danh sách lính guild (GetGroupHires), null = chưa nạp
    _busy: false,

    ctor: function(info) {
        this._info = info;
        this._sel = [];
        this._super();
    },

    initLayer: function() {
        this._super();
        var W = WINSIZE.width, H = WINSIZE.height, maxHires = Number((this._info.rules || {}).max_hires) || 0;
        this.setFade(235);
        var bg = NumUnit.initScale9Sprite(W / 2, H / 2, Math.min(W - 40, 860), Math.min(H - 30, 600), this, 2);
        this._bg = bg;
        var di = NumUnit.initScale9Sprite(bg.x, bg.y + bg.height / 2 - 38, 600, 44, this, 6);
        NumUnit.initImage(di.x - 200, di.y, UiRes.explain_zs, this);
        NumUnit.initImage(di.x + 200, di.y, UiRes.explain_zs, this).scaleX = -1;
        NumUnit.initLabel(bg.x, di.y, this, 30, "Chọn đội đánh Boss");
        NumUnit.initBtnClose(bg.x + bg.width / 2 - 10, bg.y + bg.height / 2 - 10, this, this.onClose);

        this._left = bg.x - bg.width / 2;
        this._top = bg.y + bg.height / 2;
        // tab
        this._tabNinja = GuildBossUtil.button(this, this._left + 110, this._top - 100, "Ninja", function() { this.setTab(0); }, this, 0.9);
        if (maxHires > 0) this._tabHire = GuildBossUtil.button(this, this._left + 270, this._top - 100, "Lính thuê", function() { this.setTab(1); }, this, 0.9);
        this._hint = NumUnit.initLabel(bg.x + bg.width / 2 - 24, this._top - 100, this, 22, "", gameColor.gold, null, 0, 0, 1, 0.5);

        // vùng cuộn
        var sw = bg.width - 60, sh = bg.height - 330;
        this._sw = sw;
        this._scroll = ccui.ScrollView.create();
        this._scroll.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scroll.setTouchEnabled(true);
        this._scroll.setSize(cc.size(sw, sh));
        this._scroll.setPosition(bg.x - sw / 2, this._top - 135 - sh);
        this.addChild(this._scroll, 3);

        // dải đội đã chọn + nút
        this._stripY = bg.y - bg.height / 2 + 62;
        this._strip = cc.Node.create();
        this.addChild(this._strip, 4);
        this._startBtn = GuildBossUtil.button(this, bg.x + bg.width / 2 - 110, this._stripY, "Bắt đầu", this.onStart, this, 1.05);
        this._cnt = NumUnit.initLabel(this._left + 40, this._stripY + 52, this, 22, "", cc.color(255, 255, 255, 255), null, 0, 0, 0, 0.5);

        this.setTab(0);
    },

    // ninja của mình, sắp theo phẩm chất → cấp → id
    _myHeroes: function() {
        var arr = [];
        for (var i in gamePlayer.getHeros) arr.push(gamePlayer.getHeros[i]);
        arr.sort(function(a, b) {
            if (a.quality.quality != b.quality.quality) return b.quality.quality - a.quality.quality;
            if (a.level != b.level) return b.level - a.level;
            return a.config.id - b.config.id;
        });
        return arr;
    },

    _heroById: function(id) {
        for (var i in gamePlayer.getHeros) if (gamePlayer.getHeros[i].id == id) return gamePlayer.getHeros[i];
        return null;
    },

    _joined: function() {
        var m = {}, a = String(this._info.join_hero_ids || "").split(",");
        for (var i = 0; i < a.length; i++) if (a[i]) m[a[i]] = true;
        return m;
    },

    setTab: function(t) {
        if (t == 1 && this._hires === null) {
            var self = this;
            GuildBossUtil.ask(this, SVRCMD.GetGroupHires, [], function(d) {
                self._hires = (d && d.hires) || [];
                self._tab = 1;
                self.render();
            });
            return;
        }
        this._tab = t;
        this.render();
    },

    _slotsLeft: function() { return 5 - (this._hire ? 1 : 0); },

    render: function() {
        this._scroll.removeAllChildren();
        var cellW = 128, cellH = this._tab == 0 ? 132 : 168, cols = Math.max(1, Math.floor(this._sw / cellW));
        var items = [], i;
        if (this._tab == 0) items = this._myHeroes();
        else items = this._hires;
        var rows = Math.ceil(items.length / cols), innerH = Math.max(this._scroll.height, rows * cellH + 20);
        this._scroll.setInnerContainerSize(cc.size(this._sw, innerH));
        var x0 = (this._sw - cols * cellW) / 2 + cellW / 2;
        if (items.length == 0) {
            NumUnit.initLabel(this._sw / 2, innerH - 60, this._scroll, 24, this._tab == 0 ? "Chưa có ninja nào" : "Guild chưa có lính nào được phái", cc.color(200, 200, 200, 255), null, 0, 0, 0.5, 0.5);
        }
        var joined = this._joined(), usedH = {};
        var uh = this._info.used_hires || [];
        for (i = 0; i < uh.length; i++) usedH[String(uh[i])] = true;
        for (i = 0; i < items.length; i++) {
            var cx = x0 + (i % cols) * cellW, cy = innerH - 12 - cellH / 2 - Math.floor(i / cols) * cellH;
            if (this._tab == 0) this._ninjaCell(items[i], cx, cy, joined[String(items[i].id)]);
            else this._hireCell(items[i], cx, cy, usedH);
        }
        this._tabNinja.setColor(this._tab == 0 ? cc.color(255, 255, 255, 255) : cc.color(150, 150, 150, 255));
        if (this._tabHire) this._tabHire.setColor(this._tab == 1 ? cc.color(255, 255, 255, 255) : cc.color(150, 150, 150, 255));
        this.renderStrip();
    },

    _headBtn: function(parent, cx, cy, iconId, quality, cb) {
        var frame = "#head_quality_" + quality + ".png";
        var btn = NumUnit.initButtonUI(frame, frame, cb, this);
        btn.setPosition(cx, cy);
        parent.addChild(btn);
        var head = NumUnit.initImage(btn.width / 2, btn.height / 2, "#head_" + iconId + ".jpg", btn, -1);
        btn.setScale(0.9);
        return btn;
    },

    _ninjaCell: function(hero, cx, cy, done) {
        var self = this;
        var btn = this._headBtn(this._scroll, cx, cy + 14, Hero.getHeroAwakenIconId(hero), hero.quality.quality, function() { self.onPickNinja(hero, done); });
        NumUnit.initLabel(cx, cy - 46, this._scroll, 20, "Cấp " + hero.level, cc.color(255, 255, 255, 255), null, 0, 0, 0.5, 0.5);
        var picked = this._sel.indexOf(hero.id) >= 0;
        if (done) {
            btn.setColor(cc.color(90, 90, 90, 255));
            var t = NumUnit.initLabel(btn.width / 2, btn.height / 2, btn, 22, "Đã đánh", cc.color(255, 120, 100, 255), null, 0, 0, 0.5, 0.5);
            t.enableStroke(cc.color(0, 0, 0, 255), 3);
        }
        if (picked) this._tick(btn);
    },

    _hireCell: function(row, cx, cy, usedH) {
        var self = this, obj = {};
        try { obj = JSON.parse(row.hero); } catch (e) { obj = {}; }
        var key = row.player_id + "_" + row.hero_id, used = !!usedH[key];
        var quality = Number(obj.quality) || 1;
        var icon = Hero.getIconByHeroIdNQuality(row.hero_id, quality) || (Config.hero[row.hero_id] && Config.hero[row.hero_id].icon);
        var btn = this._headBtn(this._scroll, cx, cy + 40, icon, quality, function() { self.onPickHire(row, key, used); });
        NumUnit.initImage(20, btn.height - 18, UiRes.icon_hire, btn, 1);
        NumUnit.initLabel(cx, cy - 22, this._scroll, 18, row.player_name || "", gameColor.gold, null, 0, 0, 0.5, 0.5);
        NumUnit.initLabel(cx, cy - 44, this._scroll, 18, "Lực chiến " + GuildBossUtil.compact(row.power), cc.color(255, 255, 255, 255), null, 0, 0, 0.5, 0.5);
        NumUnit.initLabel(cx, cy - 66, this._scroll, 18, "Giá " + GuildBossUtil.dot(row.cost_gold) + " vàng", cc.color(255, 220, 90, 255), null, 0, 0, 0.5, 0.5);
        if (used) {
            btn.setColor(cc.color(90, 90, 90, 255));
            var t = NumUnit.initLabel(btn.width / 2, btn.height / 2, btn, 22, "Đã thuê", cc.color(255, 120, 100, 255), null, 0, 0, 0.5, 0.5);
            t.enableStroke(cc.color(0, 0, 0, 255), 3);
        }
        if (this._hire && this._hire.key == key) this._tick(btn);
    },

    _tick: function(btn) {
        var t = NumUnit.initLabel(btn.width / 2, 14, btn, 24, "Đã chọn", cc.color(120, 255, 140, 255), null, 0, 0, 0.5, 0.5);
        t.enableStroke(cc.color(0, 0, 0, 255), 3);
    },

    onPickNinja: function(hero, done) {
        if (done) { NumUnit.prompts("Ninja này đã đánh Boss Guild hôm nay"); return; }
        var k = this._sel.indexOf(hero.id);
        if (k >= 0) this._sel.splice(k, 1);
        else {
            if (this._sel.length >= this._slotsLeft()) { NumUnit.prompts("Đội đã đủ người"); return; }
            this._sel.push(hero.id);
        }
        this.render();
    },

    onPickHire: function(row, key, used) {
        if (used) { NumUnit.prompts("Bạn đã thuê lính này đánh Boss Guild hôm nay"); return; }
        if (this._hire && this._hire.key == key) { this._hire = null; this.render(); return; }
        if (gamePlayer.gold < Number(row.cost_gold)) { NumUnit.prompts(LANSTR.SkillItem_goldbuzu); return; }
        if (this._sel.length >= 5) this._sel.pop();    // nhường ô cho lính thuê
        this._hire = { key: key, row: row };
        this.render();
    },

    renderStrip: function() {
        this._strip.removeAllChildren();
        var n = this._sel.length + (this._hire ? 1 : 0), x = this._left + 70, i;
        for (i = 0; i < 5; i++) NumUnit.initScale9Sprite(x + i * 78, this._stripY, 70, 70, this._strip, 3);
        var k = 0;
        for (i = 0; i < this._sel.length; i++) {
            var h = this._heroById(this._sel[i]);
            if (!h) continue;
            var s = NumUnit.initImageTwo(x + k * 78, this._stripY, "#head_" + Hero.getHeroAwakenIconId(h) + ".jpg", "#head_quality_" + h.quality.quality + ".png", this._strip);
            s.setScale(0.68);
            k++;
        }
        if (this._hire) {
            var row = this._hire.row, o = {};
            try { o = JSON.parse(row.hero); } catch (e) { o = {}; }
            var q = Number(o.quality) || 1;
            var s2 = NumUnit.initImageTwo(x + k * 78, this._stripY, "#head_" + (Hero.getIconByHeroIdNQuality(row.hero_id, q) || "") + ".jpg", "#head_quality_" + q + ".png", this._strip);
            s2.setScale(0.68);
        }
        var maxHires = Number((this._info.rules || {}).max_hires) || 0;
        this._cnt.setString("Đã chọn " + n + "/5" + (maxHires > 0 ? "   Lính thuê " + (this._hire ? 1 : 0) + "/" + maxHires : ""));
        this._hint.setString(this._tab == 0 ? "Một ninja chỉ đánh 1 lần/ngày" : "Thuê tốn vàng, trả cho chủ lính");
    },

    onStart: function() {
        if (this._busy) return;
        if (this._sel.length + (this._hire ? 1 : 0) <= 0) { NumUnit.prompts("Hãy chọn ít nhất 1 ninja"); return; }
        this._busy = true;
        this._startBtn.setEnabled(false);
        var params = [this._sel.join(",")];
        if (this._hire) params.push(this._hire.key);
        var self = this;
        EventDispatcher.shared().addListener(SVRCMD.GuildBossFight, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(self, SVRCMD.GuildBossFight);
            if (pkgReader.getPkgError(data)) { self._finish(); return; }     // toast error.msg do getPkgError
            self.playReplay(data.data);
        }, this);
        Loading.add(LANSTR.Loading_txt2, 0);
        Netty.shared().sendPackage(SVRCMD.GuildBossFight, params);
    },

    _finish: function() {
        if (this._busy) Loading.remove();
        this._busy = false;
        if (this._startBtn) this._startBtn.setEnabled(true);
    },

    // phát lại trận (cùng đường với Boss liên server, useZip 0); xong về màn bang rồi hiện bảng kết quả
    playReplay: function(d) {
        try {
            if (typeof d.fightData !== "string" || !d.fightData) throw new Error("Missing battle recording");
            var recording = getBattleRecData(d.useZip, d.fightData);
            if (!recording || typeof recording.bm !== "string" || !recording.bm || typeof recording.result !== "boolean") throw new Error("Invalid battle recording");
            var model = BattleModle.getModleFromString(recording.bm.split(","));
            var replay = new ReplayData(model);
            replay.data = recording;
            model.replaydata = replay;
            model.result = recording.result;
            model.resetForReplay();
            var models = [model], bg = Cache.crossBossBg;
            var resources = NumUnit.prepareLoadingRes(models).concat(res_fight).concat([bg]);
            window.GuildBossAfter = d;
            MAINSCENE.currentViewStatus = MAINSCENE.UINION_VIEW;
            this._finish();
            this._startBtn.setEnabled(false);
            var started = false;
            Loading.loadRes(resources, function() {
                if (started) return;
                started = true;
                var scene = new ReplayScene();
                scene.setReplayData(bg, models[0], true, models);
                cc.director.runScene(scene);
            });
        } catch (e) {
            window.GuildBossAfter = null;
            this._finish();
            NumUnit.prompts(LANSTR.ERROR_REPLAYDATA);
        }
    }
});
