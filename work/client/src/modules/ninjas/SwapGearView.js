// J277 — Hoán đổi Gem + Equip (NHẪN CỤ) giữa 2 ninja.
// Trái = ninja đang mở; phải = danh sách ninja chọn để tráo (cuộn được, chỉ ninja đang có đồ, sắp theo lực chiến giảm dần).
// Mỗi bên: ảnh thân + tên + LỰC CHIẾN (Hero.getPower) + 6 ô nhẫn cụ + 6 ô ngọc + dòng xem trước lực chiến SAU khi tráo.
// Luật khớp server `work/server/handlers/zzz_swap_gear.js`: ô ngọc 4-6 khoá theo cấp đội, ninja đang bận thì chặn,
// và tráo là NGUYÊN TỬ (một lệnh `SwapHeroGear`, hoặc ăn trọn, hoặc không đổi gì).
var SwapGearView = BaseLayer.extend({

    ctor: function(heros, index) {
        this._super();
        this._heros = heros || [];
        this._index = index || 0;

        var viewHero = this._heros[this._index];
        var heroId = this.heroIdOf(viewHero);
        this._hero = this.findHero(heroId) || viewHero;

        this._other = null;        // ninja B
        this._swapGem = 1;         // 1 = đổi ngọc
        this._swapEquip = 1;       // 1 = đổi nhẫn cụ
        this._canSwap = false;
        this._rows = [];
    },

    addRes: function() {
        this._super(res_ninja_tool);
    },

    initLayer: function() {
        this.initBg();
    },

    // ---------- tiện ích dữ liệu ----------

    heroIdOf: function(hero) {
        if (!hero) return 0;
        if (hero.config && hero.config.id) return Number(hero.config.id);
        return Number(hero.id) || 0;
    },

    findHero: function(heroId) {
        var list = (gamePlayer && gamePlayer.getHeros) || [];
        for (var i = 0; i < list.length; i++) {
            if (this.heroIdOf(list[i]) === Number(heroId)) return list[i];
        }
        return null;
    },

    toolsOf: function(hero) {
        if (!hero || !hero.getNinjaTool) return [];
        return hero.getNinjaTool() || [];
    },

    gemsOf: function(hero) {
        if (!hero || !Tactic.getGemsByHeroId) return [];
        return Tactic.getGemsByHeroId(this.heroIdOf(hero)) || [];
    },

    hasGear: function(hero) {
        var tools = this.toolsOf(hero);
        for (var i = 1; i <= 6; i++) if (tools[i] && tools[i].equipData) return true;
        return this.gemsOf(hero).length > 0;
    },

    powerOf: function(hero) {
        if (!hero || !hero.getPower) return 0;
        return Number(hero.getPower()) || 0;
    },

    // Ô ngọc 4-6 chỉ mở khi cấp ĐỘI đạt ngưỡng (giống PartnerGem.isSlot456Locked / server secrets_store).
    isSlot456Locked: function(slot) {
        if (slot < 4) return false;
        return (Number(gamePlayer.team_lv) || 0) < Number(ConfigGlobalVar.GEM_SLOT456_OPEN_LV || 90);
    },

    // Các mục `{cfg, level}` của NGỌC đang mặc — dựng y như Player.updatePlayerHeroTactics (type 3).
    gemEntriesOf: function(hero) {
        var out = [], gems = this.gemsOf(hero);
        for (var i = 0; i < gems.length; i++) {
            var gem = gems[i];
            if (!gem.equipData) continue;
            var cfg = Config.skill[gem.equipData.skill];
            if (cfg) out.push({ cfg: cfg, level: gem.level });
        }
        return out;
    },

    // Phần lực chiến NGỌC đóng góp trong Hero.getPower: bảng equip_level + chỉ số cộng thêm (getGemStatPower).
    gemPowerOf: function(hero) {
        var entries = this.gemEntriesOf(hero), power = 0;
        for (var i = 0; i < entries.length; i++) {
            var e = entries[i];
            if (!Hero.gemSkillEnabled(hero, e.cfg)) continue;
            var row = Config.equip_level[e.level] && Config.equip_level[e.level][e.cfg.quality];
            if (row) power += Number(row.fight_value) || 0;
        }
        // Bản sao nông: giữ nguyên chỉ số gốc của ninja, chỉ thay danh sách ngọc.
        var probe = Object.create(hero);
        probe._tacticSkills = entries;
        return power + (Number(Hero.getGemStatPower(probe)) || 0);
    },

    gemNum: function(hero) {
        if (!hero) return 0;
        var gems = this.gemsOf(hero), n = 0;
        for (var i = 0; i < gems.length; i++) if (gems[i].equipData) n++;
        return n;
    },

    toolNum: function(hero) {
        if (!hero) return 0;
        var tools = this.toolsOf(hero), n = 0;
        for (var i = 1; i <= 6; i++) if (tools[i] && tools[i].equipData) n++;
        return n;
    },

    toolPowerOf: function(hero) {
        var tools = this.toolsOf(hero), power = 0;
        for (var i = 1; i <= 6; i++) {
            if (tools[i] && tools[i].equipData) power += Number(tools[i].equipData.fight_value) || 0;
        }
        return power;
    },

    // Lực chiến dự kiến sau khi tráo (ước tính cùng công thức client; server trả số thật trong `power_a/power_b`).
    previewPower: function(hero, other, swapGem, swapEquip) {
        var power = this.powerOf(hero);
        if (!other) return power;
        if (swapEquip) power += this.toolPowerOf(other) - this.toolPowerOf(hero);
        if (swapGem) power += this.gemPowerOf(other) - this.gemPowerOf(hero);
        return parseInt(power, 10);
    },

    // Đổi được không: đủ 2 ninja, ít nhất 1 cờ, không có ngọc nằm ở ô đang khoá (server từ chối cả lệnh).
    blockedReason: function() {
        if (!this._other) return "Chọn ninja thứ 2 để hoán đổi";
        if (!this._swapGem && !this._swapEquip) return "Bật Đổi Gem hoặc Đổi Equip";
        var sides = [this._hero, this._other];
        for (var s = 0; s < sides.length; s++) {
            var gems = this.gemsOf(sides[s]);
            for (var i = 0; i < gems.length; i++) {
                var gem = gems[i];
                if (!gem.equipData) continue;
                var slot = Number(gem.equipPos) - Tactic.gemPosStart;
                if (this.isSlot456Locked(slot)) return "Ô ngọc " + slot + " đang khoá (cần cấp đội)";
            }
        }
        return "";
    },

    fmt: function(n) {
        var s = String(Math.round(Number(n) || 0)), out = "", c = 0;
        for (var i = s.length - 1; i >= 0; i--) {
            out = s.charAt(i) + out;
            if (++c % 3 === 0 && i > 0) out = "." + out;
        }
        return out;
    },

    // ---------- dựng giao diện ----------

    initBg: function() {
        this.bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.tool_aboard, this, 2);
        var w = this.bg.width, h = this.bg.height;

        NumUnit.initBtnClose(w, h - 10, this.bg, this.onClose, 6, this);
        NumUnit.initLabelYellow(w / 2, h - 34, this.bg, 30, "Hoán đổi Gem / Equip");

        this.hintLb = NumUnit.initLabel(w / 2, h - 66, this.bg, 20, "Chọn ninja thứ 2 ở cột bên phải", null, null, 0, 0, 0.5);

        this.sideA = this.createSide(w * 0.27, h * 0.5);
        this.sideB = this.createSide(w * 0.73, h * 0.5);

        // danh sách chọn ninja B
        this.listLayer = cc.Layer.create();
        this.listLayer.setContentSize(this.bg.getContentSize());
        this.bg.addChild(this.listLayer, 4);
        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setAnchorPoint(cc.p(0.5, 0.5));
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setSize(cc.size(330, 250));
        this._scrollView.setPosition(w * 0.73, h * 0.5 + 10);
        this.listLayer.addChild(this._scrollView, 1);
        this.listTitle = NumUnit.initLabelYellow(w * 0.73, h * 0.5 + 158, this.listLayer, 22, "Ninja có đồ để tráo");

        // hai công tắc
        this.btnGem = this.createToggle(w / 2 - 205, 62, "Đổi Gem", this.onToggleGem);
        this.btnEquip = this.createToggle(w / 2 - 40, 62, "Đổi Equip", this.onToggleEquip);

        // nút chốt
        this.btnSwap = NumUnit.initButtonUI(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onAskSwap, this);
        this.btnSwap.setPosition(w / 2 + 195, 62);
        this.btnSwap.setScale(0.82);
        NumUnit.initLabelYellow(this.btnSwap.width / 2, this.btnSwap.height / 2, this.btnSwap, 24, "Xác nhận");
        this.bg.addChild(this.btnSwap, 6);

        // nút chọn lại ninja B
        this.btnRelist = NumUnit.initButtonUI(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onRelist, this);
        this.btnRelist.setPosition(w * 0.73, h * 0.5 - 172);
        this.btnRelist.setScale(0.7);
        NumUnit.initLabelYellow(this.btnRelist.width / 2, this.btnRelist.height / 2, this.btnRelist, 20, "Chọn ninja khác");
        this.bg.addChild(this.btnRelist, 6);
        this.btnRelist.setVisible(false);

        this.refresh();
    },

    createSide: function(cx, cy) {
        var root = cc.Layer.create();
        root.setAnchorPoint(cc.p(0, 0));
        root.setPosition(cx, cy);
        this.bg.addChild(root, 3);

        var side = { root: root, toolSlots: [], gemSlots: [] };
        side.head = NumUnit.initImage(0, 150, "#head_10010.jpg", root);
        side.frame = NumUnit.initImage(0, 150, "#head_quality_1.png", root);
        side.nameLb = NumUnit.initLabelYellow(0, 96, root, 26, "", null, null, 0, 0, 0.5);
        side.powerLb = NumUnit.initLabel(0, 68, root, 24, "", gameColor.gold, null, 0, 0, 0.5);
        side.previewLb = NumUnit.initLabel(0, 40, root, 22, "", null, null, 0, 0, 0.5);

        NumUnit.initLabel(-186, 0, root, 20, "Nhẫn cụ", gameColor.gold);
        NumUnit.initLabel(-186, -56, root, 20, "Ngọc", gameColor.gold);
        for (var i = 1; i <= 6; i++) {
            var x = (i - 3.5) * 54;
            side.toolSlots[i] = this.createSlot(root, x, 0);
            side.gemSlots[i] = this.createSlot(root, x, -56);
        }
        return side;
    },

    createSlot: function(parent, x, y) {
        var bg = NumUnit.initImage(x, y, resPlist.tool_item_bg, parent);
        bg.setScale(0.62);
        return bg;
    },

    createToggle: function(x, y, text, cb) {
        var btn = NumUnit.initButtonUI(UiRes.button_small_blue_up, UiRes.button_small_blue_down, cb, this);
        btn.setPosition(x, y);
        btn.setScale(0.78);
        btn.labelNode = NumUnit.initLabelYellow(btn.width / 2, btn.height / 2, btn, 22, text);
        this.bg.addChild(btn, 6);
        return btn;
    },

    // ---------- vẽ dữ liệu ----------

    drawSlots: function(side, hero) {
        var tools = this.toolsOf(hero), gems = this.gemsOf(hero);
        var locked = false;
        for (var i = 1; i <= 6; i++) {
            var node = side.toolSlots[i];
            node.removeAllChildren();
            node.item = null;
            var tool = tools[i];
            if (tool && tool.equipData) {
                var icon = NumUnit.initImage(0, 0, "#equip_" + tool.equipData.img_id + ".jpg", node);
                icon.setScale(0.72);
                NumUnit.initImage(0, 0, "#item_frame_" + tool.equipData.quality + ".png", node);
                node.item = tool;
            }
            // nhẫn cụ luôn tráo được: tráo không đổi túi, không đổi số ô (xem zzz_swap_gear.js)
            node.setOpacity(node.item ? 255 : 90);
        }
        for (var j = 1; j <= 6; j++) {
            var gnode = side.gemSlots[j];
            gnode.removeAllChildren();
            gnode.item = null;
            gnode.locked = this.isSlot456Locked(j);
            if (gnode.locked) {
                NumUnit.initImage(0, 0, resPlist.lock, gnode).setScale(0.7);
                gnode.setOpacity(120);
                locked = true;
                continue;
            }
            gnode.setOpacity(255);
            for (var k = 0; k < gems.length; k++) {
                var gem = gems[k];
                if (!gem.equipData) continue;
                if (Number(gem.equipPos) !== j + Tactic.gemPosStart) continue;
                var gicon = NumUnit.initImage(0, 0, "#equip_" + gem.equipData.img_id + ".jpg", gnode);
                gicon.setScale(0.72);
                NumUnit.initImage(0, 0, "#item_frame_" + gem.equipData.quality + ".png", gnode);
                NumUnit.initLabelBlack(14, -18, gnode, 18, "Lv" + gem.level);
                gnode.item = gem;
                break;
            }
        }
        return locked;
    },

    refreshSide: function(side, hero, previewLb) {
        var id = this.heroIdOf(hero);
        var iconId = Hero.getIconByHeroIdNQuality(id, hero.quality ? hero.quality.quality : 1) || "10010";
        side.head.setSpriteFrame("head_" + iconId + ".jpg");
        side.frame.setSpriteFrame("head_quality_" + ((hero.quality && hero.quality.quality) || 1) + ".png");
        side.nameLb.setString(hero.config && hero.config.name ? hero.config.name : ("Ninja " + id));
        side.powerLb.setString("Lực chiến: " + this.fmt(this.powerOf(hero)));
        if (!hero) {
            side.previewLb.setString("");
        }
        this.drawSlots(side, hero);
    },

    refresh: function() {
        var self = this;
        // Không có ngọc/nhẫn cụ nào để tráo thì tự tắt công tắc đó (tránh lệnh bị server từ chối cả lượt).
        if (!this.gemNum(this._hero) && !this.gemNum(this._other)) this._swapGem = 0;
        if (!this.toolNum(this._hero) && !this.toolNum(this._other)) this._swapEquip = 0;
        this.refreshSide(this.sideA, this._hero);

        var canB = !!this._other;
        var powerA = this.previewPower(this._hero, this._other, this._swapGem, this._swapEquip);
        var powerB = canB ? this.previewPower(this._other, this._hero, this._swapGem, this._swapEquip) : 0;

        this.setPreview(this.sideA, this._hero, powerA);
        if (canB) {
            this.refreshSide(this.sideB, this._other);
            this.setPreview(this.sideB, this._other, powerB);
        } else {
            this.sideB.head.setVisible(false);
            this.sideB.frame.setVisible(false);
            this.sideB.nameLb.setString("");
            this.sideB.powerLb.setString("");
            this.sideB.previewLb.setString("");
            for (var i = 1; i <= 6; i++) {
                this.sideB.toolSlots[i].removeAllChildren();
                this.sideB.gemSlots[i].removeAllChildren();
                this.sideB.toolSlots[i].setOpacity(0);
                this.sideB.gemSlots[i].setOpacity(0);
            }
        }

        // công tắc: bật = sáng, tắt = mờ
        this.btnGem.setOpacity(this._swapGem ? 255 : 120);
        this.btnEquip.setOpacity(this._swapEquip ? 255 : 120);

        var reason = this.blockedReason();
        this._canSwap = reason === "";
        this.btnSwap.setOpacity(this._canSwap ? 255 : 120);
        this.hintLb.setString(this._canSwap ? ("Đổi: " + (this._swapGem ? "Gem " : "") + (this._swapEquip ? "Equip" : ""))
            : reason);

        this.listLayer.setVisible(!canB);
        this.btnRelist.setVisible(canB);
        if (!canB) this.refreshList();
        return self;
    },

    setPreview: function(side, hero, power) {
        var now = this.powerOf(hero), d = power - now;
        var txt = "Sau tráo: " + this.fmt(power);
        if (!this._other) {
            side.previewLb.setString("");
            return;
        }
        if (d > 0) {
            side.previewLb.setColor(cc.color(120, 255, 140, 255));
            txt += "  ▲ +" + this.fmt(d);
        } else if (d < 0) {
            side.previewLb.setColor(cc.color(255, 120, 120, 255));
            txt += "  ▼ -" + this.fmt(-d);
        } else {
            side.previewLb.setColor(cc.color(230, 230, 230, 255));
        }
        side.previewLb.setString(txt);
    },

    refreshList: function() {
        var self = this;
        this._scrollView.removeAllChildren();
        this._rows = [];

        var list = (gamePlayer && gamePlayer.getHeros) || [];
        var cand = [];
        for (var i = 0; i < list.length; i++) {
            var h = list[i];
            if (this.heroIdOf(h) === this.heroIdOf(this._hero)) continue;
            if (!this.hasGear(h)) continue;
            cand.push(h);
        }
        cand.sort(function(a, b) { return self.powerOf(b) - self.powerOf(a); });
        this._rows = cand;

        var rowH = 60, inner = Math.max(250, cand.length * rowH + 10);
        this._scrollView.setInnerContainerSize(cc.size(330, inner));
        this.listTitle.setString(cand.length ? "Ninja có đồ để tráo" : "Không có ninja nào khác đang có đồ");

        for (var j = 0; j < cand.length; j++) {
            var hero = cand[j];
            var row = NumUnit.initButtonUI(resPlist.ninjia_kuang_up, resPlist.ninjia_kuang_down, this.onPickRow, this);
            row.index = j;
            row.setScale(0.62);
            row.setPosition(165, inner - 40 - j * rowH);
            this._scrollView.addChild(row);

            var iconId = Hero.getIconByHeroIdNQuality(this.heroIdOf(hero), hero.quality ? hero.quality.quality : 1) || "10010";
            var head = NumUnit.initImage(60, row.height / 2, "#head_" + iconId + ".jpg", row);
            NumUnit.initImage(head.x, head.y, "#head_quality_" + ((hero.quality && hero.quality.quality) || 1) + ".png", row);
            NumUnit.initLabelYellow(150, row.height / 2 + 14, row, 24, hero.config && hero.config.name ? hero.config.name : "", null, null, 0, 0, 0);
            NumUnit.initLabel(150, row.height / 2 - 18, row, 22, "Lực chiến " + this.fmt(this.powerOf(hero)), gameColor.gold, null, 0, 0, 0);
        }
    },

    // ---------- tương tác ----------

    onPickRow: function(btn) {
        if (!btn || btn.index === undefined) return;
        var hero = this._rows[btn.index];
        if (!hero) return;
        this._other = hero;
        this.refresh();
    },

    onRelist: function() {
        this._other = null;
        this.refresh();
    },

    onToggleGem: function() {
        if (!this._swapGem && !this.gemNum(this._hero) && !this.gemNum(this._other)) {
            NumUnit.prompts("Không có ngọc nào để đổi");
            return;
        }
        this._swapGem = this._swapGem ? 0 : 1;
        this.refresh();
    },

    onToggleEquip: function() {
        if (!this._swapEquip && !this.toolNum(this._hero) && !this.toolNum(this._other)) {
            NumUnit.prompts("Không có nhẫn cụ nào để đổi");
            return;
        }
        this._swapEquip = this._swapEquip ? 0 : 1;
        this.refresh();
    },

    onClose: function() {
        this.removeFromParent(true);
    },

    // ---------- xác nhận + gửi lệnh ----------

    onAskSwap: function() {
        if (!this._canSwap) {
            NumUnit.prompts(this.blockedReason());
            return;
        }
        var self = this;
        var w = this.bg.width, h = this.bg.height;
        this.dialog = cc.LayerColor.create(cc.color(0, 0, 0, 140), WINSIZE.width, WINSIZE.height);
        this.dialog.setPosition(0, 0);
        this.bg.addChild(this.dialog, 12);

        var nameA = this._hero.config && this._hero.config.name || "",
            nameB = this._other.config && this._other.config.name || "";
        var msg = (this._swapGem ? "Ngọc" : "") + (this._swapGem && this._swapEquip ? " + " : "") +
            (this._swapEquip ? "Nhẫn cụ" : "") + "\n" + nameA + "  ⇄  " + nameB;

        var plate = NumUnit.initImage(w / 2, h / 2, resPlist.name_frame, this.dialog);
        plate.setScale(Math.max(1, 620 / plate.width));
        NumUnit.initLabel(w / 2, h / 2 + 26, this.dialog, 26, "Hoán đổi " + msg, gameColor.gold, null, 640, 0, 0.5, 1);
        NumUnit.initLabel(w / 2, h / 2 - 30, this.dialog, 20, "Miễn phí. Sau khi đổi, đồ của mỗi ninja đổi chỗ cho nhau.",
            null, null, 620, 0, 0.5, 1);

        var ok = NumUnit.initButtonUI(UiRes.button_small_blue_up, UiRes.button_small_blue_down, function() {
            self.dialog.removeFromParent(true);
            self.dialog = null;
            self.doSend();
        }, this);
        ok.setPosition(w / 2 - 90, h / 2 - 96);
        ok.setScale(0.8);
        NumUnit.initLabelYellow(ok.width / 2, ok.height / 2, ok, 24, "Đồng ý");
        this.dialog.addChild(ok, 2);

        var no = NumUnit.initButtonUI(UiRes.button_small_blue_up, UiRes.button_small_blue_down, function() {
            self.dialog.removeFromParent(true);
            self.dialog = null;
        }, this);
        no.setPosition(w / 2 + 90, h / 2 - 96);
        no.setScale(0.8);
        NumUnit.initLabelYellow(no.width / 2, no.height / 2, no, 24, "Huỷ");
        this.dialog.addChild(no, 2);
    },

    doSend: function() {
        var self = this;
        var idA = this.heroIdOf(this._hero), idB = this.heroIdOf(this._other);
        EventDispatcher.shared().addListener("SwapHeroGear", function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, "SwapHeroGear");
            Loading.remove();
            if (pkgReader.getPkgError(data)) {
                self.refresh();
                return;
            }
            var reply = (data && data.data) || {};
            self._swappedGem = self._swapGem;
            self._swappedEquip = self._swapEquip;
            self.playAnim(function() {
                self.refresh();
                // số thật của server (đã gồm mọi buff) — hiện luôn để người chơi thấy kết quả chốt
                if (reply.power_a !== undefined) {
                    self.sideA.previewLb.setColor(cc.color(255, 235, 140, 255));
                    self.sideA.previewLb.setString("Lực chiến mới: " + self.fmt(reply.power_a));
                }
                if (reply.power_b !== undefined) {
                    self.sideB.previewLb.setColor(cc.color(255, 235, 140, 255));
                    self.sideB.previewLb.setString("Lực chiến mới: " + self.fmt(reply.power_b));
                }
                NumUnit.prompts("Đã hoán đổi");
            });
        }, this);
        Loading.add();
        Netty.shared().sendPackage("SwapHeroGear", [idA, idB, this._swapGem, this._swapEquip]);
    },

    // Bay chéo từng món sang ô đối diện (tổng 0.4s), rồi mới vẽ lại số liệu.
    playAnim: function(done) {
        var movers = [];
        var dirs = [[this.sideA, this.sideB], [this.sideB, this.sideA]];
        for (var d = 0; d < dirs.length; d++) {
            var fromSide = dirs[d][0], toSide = dirs[d][1];
            var fonts = this.collect(fromSide, toSide);
            for (var i = 0; i < fonts.length; i++) movers.push(fonts[i]);
        }
        if (!movers.length) {
            done();
            return;
        }
        for (var m = 0; m < movers.length; m++) {
            var mv = movers[m];
            var sp = cc.Sprite.create(mv.frame);
            sp.setPosition(mv.from);
            sp.setScale(0.8);
            this.bg.addChild(sp, 9);
            sp.runAction(cc.Sequence.create(cc.MoveTo.create(0.38, mv.to), cc.CallFunc.create(function(node) {
                node.removeFromParent(true);
            })));
        }
        this.bg.scheduleOnce(function() { done(); }, 0.45);
    },

    // các icon sẽ bay: [tool, gem] theo cờ đã lưu trước khi gửi
    collect: function(fromSide, toSide) {
        var out = [], gemMove = this._swappedGem, equipMove = this._swappedEquip;
        var rows = [];
        if (equipMove) rows.push([fromSide.toolSlots, toSide.toolSlots]);
        if (gemMove) rows.push([fromSide.gemSlots, toSide.gemSlots]);
        for (var r = 0; r < rows.length; r++) {
            var src = rows[r][0], dst = rows[r][1];
            for (var i = 1; i <= 6; i++) {
                var item = src[i] && src[i].item;
                if (!item || !item.equipData) continue;
                var frame = "equip_" + item.equipData.img_id + ".jpg";
                if (!cc.spriteFrameCache.getSpriteFrame(frame)) continue;
                var p1 = src[i].convertToWorldSpace(cc.p(0, 0));
                var p2 = dst[i].convertToWorldSpace(cc.p(0, 0));
                out.push({ frame: frame, from: this.bg.convertToNodeSpace(p1), to: this.bg.convertToNodeSpace(p2) });
            }
        }
        return out;
    }
});
