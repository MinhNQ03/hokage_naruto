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
    // Bố cục (khung ninjia_bg): 2 thẻ ninja 2 bên, cột giữa có mũi tên ⇄ cho TỪNG hàng (sáng = hàng đó sẽ đổi),
    // dưới cùng 2 công tắc (ô tích) + nút Hoán đổi. Chưa chọn B ⇒ thẻ phải là danh sách chọn ninja.
    CARD_W: 300,

    initBg: function() {
        var dim = cc.LayerColor.create(cc.color(0, 0, 0, 170), WINSIZE.width * 2, WINSIZE.height * 2);
        dim.setPosition(-WINSIZE.width / 2, -WINSIZE.height / 2);
        this.addChild(dim, 1);

        this.bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2, resPlist.ninjia_bg, this, 2);
        var w = this.bg.width, h = this.bg.height, CW = this.CARD_W;
        this._cy0 = 150;
        this._cy1 = h - 60;
        NumUnit.initBtnClose(w, h - 10, this.bg, this.onClose, 6, this);
        NumUnit.initLabelYellow(w / 2, h - 32, this.bg, 30, "Hoán đổi Gem / Equip");

        var cardX = [26, w - 26 - CW];
        var dn = cc.DrawNode.create();
        for (var c = 0; c < 2; c++) {
            dn.drawRect(cc.p(cardX[c], this._cy0), cc.p(cardX[c] + CW, this._cy1),
                cc.color(6, 18, 38, 185), 2, cc.color(110, 190, 255, 210));
        }
        this.bg.addChild(dn, 1);

        this.sideA = this.createSide(cardX[0], "Ninja đang xem");
        this.sideB = this.createSide(cardX[1], "Ninja tráo cùng");

        // cột giữa: mũi tên từng hàng
        this.arrowTool = NumUnit.initLabelBlack(w / 2, this.ROW_TOOL_Y, this.bg, 40, "⇄");
        this.arrowGem = NumUnit.initLabelBlack(w / 2, this.ROW_GEM_Y, this.bg, 40, "⇄");
        this.midPower = NumUnit.initLabelBlack(w / 2, 372, this.bg, 30, "VS", gameColor.gold);

        // danh sách chọn ninja B (nằm trong thẻ phải)
        var lx = cardX[1] + CW / 2;
        this.listLayer = cc.Node.create();
        this.bg.addChild(this.listLayer, 4);
        this.listTitle = NumUnit.initLabelYellow(lx, this._cy1 - 18, this.listLayer, 22, "Chọn ninja để tráo");
        this._scrollView = ccui.ScrollView.create();
        this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._scrollView.setBounceEnabled(true);
        this._scrollView.setSize(cc.size(CW - 16, this._cy1 - this._cy0 - 44));
        this._scrollView.setPosition(cardX[1] + 8, this._cy0 + 6);
        this.listLayer.addChild(this._scrollView, 1);

        // nút đổi ninja B (góc thẻ phải)
        this.btnRelist = NumUnit.initButtonUI(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onRelist, this);
        this.btnRelist.setPosition(cardX[1] + CW - 52, this._cy1 - 18);
        this.btnRelist.setScale(0.55);
        NumUnit.initLabelYellow(this.btnRelist.width / 2, this.btnRelist.height / 2, this.btnRelist, 30, "Đổi ninja");
        this.bg.addChild(this.btnRelist, 6);

        // thanh dưới
        this.hintLb = NumUnit.initLabel(w / 2, 122, this.bg, 20, "", null, null, 0, 0, 0.5);
        this.btnGem = this.createToggle(w / 2 - 262, 62, "Gem", this.onToggleGem);
        this.btnEquip = this.createToggle(w / 2 - 92, 62, "Equip", this.onToggleEquip);
        this.btnSwap = NumUnit.initButtonUI(UiRes.button_small_blue_up, UiRes.button_small_blue_down, this.onAskSwap, this);
        this.btnSwap.setPosition(w / 2 + 200, 62);
        this.btnSwap.setScale(0.95);
        NumUnit.initLabelYellow(this.btnSwap.width / 2, this.btnSwap.height / 2, this.btnSwap, 26, "Đổi ngay");
        this.bg.addChild(this.btnSwap, 6);

        this.refresh();
    },

    ROW_TOOL_Y: 280,
    ROW_GEM_Y: 196,

    createSide: function(x0, tag) {
        var CW = this.CARD_W, cx = x0 + CW / 2;
        var side = { root: cc.Node.create(), toolSlots: [], gemSlots: [], x0: x0 };
        this.bg.addChild(side.root, 3);
        var root = side.root;
        side.tagLb = NumUnit.initLabel(x0 + 12, this._cy1 - 18, root, 18, tag, cc.color(150, 190, 230), null, 0, 0, 0);
        side.head = NumUnit.initImage(x0 + 56, 370, "#head_10010.jpg", root);
        side.head.setScale(0.8);
        side.frame = NumUnit.initImage(x0 + 56, 370, "#head_quality_1.png", root);
        side.frame.setScale(0.8);
        side.nameLb = NumUnit.initLabelYellow(x0 + 106, 394, root, 24, "", null, null, 0, 0, 0);
        side.powerLb = NumUnit.initLabel(x0 + 106, 366, root, 20, "", gameColor.gold, null, 0, 0, 0);
        side.previewLb = NumUnit.initLabelBlack(x0 + 106, 340, root, 20, "", null, null, 0, 0, 0);

        side.toolTitle = NumUnit.initLabel(x0 + 12, this.ROW_TOOL_Y + 36, root, 18, "Equip", gameColor.gold, null, 0, 0, 0);
        side.gemTitle = NumUnit.initLabel(x0 + 12, this.ROW_GEM_Y + 36, root, 18, "Gem", gameColor.gold, null, 0, 0, 0);
        side.toolCnt = NumUnit.initLabel(x0 + CW - 12, this.ROW_TOOL_Y + 36, root, 18, "", null, null, 0, 0, 1);
        side.gemCnt = NumUnit.initLabel(x0 + CW - 12, this.ROW_GEM_Y + 36, root, 18, "", null, null, 0, 0, 1);
        for (var i = 1; i <= 6; i++) {
            var x = cx + (i - 3.5) * 47;
            side.toolSlots[i] = this.createSlot(root, x, this.ROW_TOOL_Y);
            side.gemSlots[i] = this.createSlot(root, x, this.ROW_GEM_Y);
        }
        return side;
    },

    createSlot: function(parent, x, y) {
        var bg = NumUnit.initImage(x, y, resPlist.tool_item_bg, parent);
        bg.setScale(0.6);
        bg.setCascadeOpacityEnabled(true);
        return bg;
    },

    // Công tắc kiểu ô tích: bật = nút sáng + dấu tích; tắt = nút xám, ô trống.
    createToggle: function(x, y, text, cb) {
        var btn = NumUnit.initButtonUI(UiRes.button_small_blue_up, UiRes.button_small_blue_down, cb, this);
        btn.setPosition(x, y);
        btn.setScale(0.85);
        var bh = btn.height / 2;
        var box = cc.DrawNode.create();
        box.drawRect(cc.p(14, bh - 12), cc.p(38, bh + 12), cc.color(0, 0, 0, 140), 2, cc.color(255, 255, 255, 230));
        btn.addChild(box, 2);
        btn.tick = cc.DrawNode.create();
        btn.tick.drawSegment(cc.p(19, bh), cc.p(25, bh - 7), 3, cc.color(110, 255, 120, 255));
        btn.tick.drawSegment(cc.p(25, bh - 7), cc.p(36, bh + 9), 3, cc.color(110, 255, 120, 255));
        btn.addChild(btn.tick, 3);
        btn.labelNode = NumUnit.initLabelYellow(50, bh, btn, 22, text, null, null, 0, 0, 0);
        this.fitName(btn.labelNode, btn.width - 60);
        this.bg.addChild(btn, 6);
        return btn;
    },

    setToggle: function(btn, on) {
        btn.tick.setVisible(!!on);
        btn.setColor(on ? cc.color(255, 255, 255) : cc.color(130, 130, 130));
    },

    fitName: function(lb, maxW) {
        lb.setScale(1);
        var bw = lb.getContentSize().width;
        if (bw > maxW) lb.setScale(maxW / bw);
    },

    // ---------- vẽ dữ liệu ----------

    drawSlots: function(side, hero) {
        var tools = this.toolsOf(hero), gems = this.gemsOf(hero);
        for (var i = 1; i <= 6; i++) {
            var node = side.toolSlots[i];
            node.removeAllChildren();
            node.item = null;
            var tool = tools[i];
            if (tool && tool.equipData) {
                var icon = NumUnit.initImage(node.width / 2, node.height / 2, "#equip_" + tool.equipData.img_id + ".jpg", node);
                icon.setScale(0.8);
                NumUnit.initImage(node.width / 2, node.height / 2, "#item_frame_" + tool.equipData.quality + ".png", node);
                node.item = tool;
            }
        }
        for (var j = 1; j <= 6; j++) {
            var gnode = side.gemSlots[j];
            gnode.removeAllChildren();
            gnode.item = null;
            gnode.locked = this.isSlot456Locked(j);
            if (gnode.locked) {
                NumUnit.initImage(gnode.width / 2, gnode.height / 2, resPlist.lock, gnode).setScale(0.9);
                continue;
            }
            for (var k = 0; k < gems.length; k++) {
                var gem = gems[k];
                if (!gem.equipData) continue;
                if (Number(gem.equipPos) !== j + Tactic.gemPosStart) continue;
                var gicon = NumUnit.initImage(gnode.width / 2, gnode.height / 2, "#equip_" + gem.equipData.img_id + ".jpg", gnode);
                gicon.setScale(0.8);
                NumUnit.initImage(gnode.width / 2, gnode.height / 2, "#item_frame_" + gem.equipData.quality + ".png", gnode);
                NumUnit.initLabelBlack(gnode.width - 6, 12, gnode, 22, "Lv" + gem.level, null, null, 0, 0, 1);
                gnode.item = gem;
                break;
            }
        }
        side.toolCnt.setString(this.toolNum(hero) + "/6");
        side.gemCnt.setString(this.gemNum(hero) + " món");
    },

    showSide: function(side, on) {
        side.root.setVisible(on);
    },

    refreshSide: function(side, hero) {
        var id = this.heroIdOf(hero);
        var q = (hero.quality && hero.quality.quality) || 1;
        var iconId = Hero.getIconByHeroIdNQuality(id, q) || "10010";
        side.head.setSpriteFrame("head_" + iconId + ".jpg");
        side.frame.setSpriteFrame("head_quality_" + q + ".png");
        side.nameLb.setString(hero.config && hero.config.name ? hero.config.name : ("Ninja " + id));
        this.fitName(side.nameLb, this.CARD_W - 120);
        side.powerLb.setString("Lực chiến: " + this.fmt(this.powerOf(hero)));
        this.drawSlots(side, hero);
    },

    // hàng nào sẽ đổi thì sáng, hàng không đổi mờ đi — người chơi nhìn là biết món nào đi đâu
    dimRows: function(side) {
        for (var i = 1; i <= 6; i++) {
            side.toolSlots[i].setOpacity(this._swapEquip ? 255 : 110);
            side.gemSlots[i].setOpacity(this._swapGem ? 255 : 110);
        }
        side.toolTitle.setOpacity(this._swapEquip ? 255 : 120);
        side.gemTitle.setOpacity(this._swapGem ? 255 : 120);
    },

    refresh: function() {
        // Không có ngọc/nhẫn cụ nào để tráo thì tự tắt công tắc đó (tránh lệnh bị server từ chối cả lượt).
        if (!this.gemNum(this._hero) && !this.gemNum(this._other)) this._swapGem = 0;
        if (!this.toolNum(this._hero) && !this.toolNum(this._other)) this._swapEquip = 0;
        var canB = !!this._other;

        this.refreshSide(this.sideA, this._hero);
        this.dimRows(this.sideA);
        this.showSide(this.sideB, canB);
        if (canB) {
            this.refreshSide(this.sideB, this._other);
            this.dimRows(this.sideB);
            this.setPreview(this.sideA, this._hero, this.previewPower(this._hero, this._other, this._swapGem, this._swapEquip));
            this.setPreview(this.sideB, this._other, this.previewPower(this._other, this._hero, this._swapGem, this._swapEquip));
        } else {
            this.sideA.previewLb.setString("");
        }

        var on = cc.color(120, 255, 140), off = cc.color(110, 110, 110);
        this.arrowTool.setColor(canB && this._swapEquip ? on : off);
        this.arrowGem.setColor(canB && this._swapGem ? on : off);
        this.arrowTool.setVisible(true);
        this.arrowGem.setVisible(true);
        this.setToggle(this.btnGem, this._swapGem);
        this.setToggle(this.btnEquip, this._swapEquip);

        var reason = this.blockedReason();
        this._canSwap = reason === "";
        this.btnSwap.setColor(this._canSwap ? cc.color(255, 255, 255) : cc.color(130, 130, 130));
        this.hintLb.setColor(this._canSwap ? cc.color(200, 230, 255) : cc.color(255, 200, 120));
        this.hintLb.setString(this._canSwap ? ("Sẽ đổi: " + this.kindText()) : reason);

        this.listLayer.setVisible(!canB);
        this.btnRelist.setVisible(canB);
        if (!canB) this.refreshList();
        return this;
    },

    kindText: function() {
        return (this._swapGem ? "Gem" : "") + (this._swapGem && this._swapEquip ? " + " : "") + (this._swapEquip ? "Equip" : "");
    },

    deltaText: function(now, after) {
        var d = after - now;
        if (d > 0) return "▲ +" + this.fmt(d);
        if (d < 0) return "▼ -" + this.fmt(-d);
        return "= 0";
    },

    setPreview: function(side, hero, power) {
        var d = power - this.powerOf(hero);
        side.previewLb.setColor(d > 0 ? cc.color(120, 255, 140) : d < 0 ? cc.color(255, 120, 120) : cc.color(220, 220, 220));
        side.previewLb.setString("Sau đổi: " + this.fmt(power) + "  " + this.deltaText(this.powerOf(hero), power));
        this.fitName(side.previewLb, this.CARD_W - 112);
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
            if (!this.hasGear(h) && !this.hasGear(this._hero)) continue;
            cand.push(h);
        }
        // ninja có đồ lên trước, rồi lực chiến giảm dần
        cand.sort(function(a, b) {
            var ga = self.hasGear(a) ? 1 : 0, gb = self.hasGear(b) ? 1 : 0;
            if (ga !== gb) return gb - ga;
            return self.powerOf(b) - self.powerOf(a);
        });
        this._rows = cand;

        var sv = this._scrollView.getSize();
        var rowW = sv.width, rowH = 62, gap = 6;
        var inner = Math.max(sv.height, cand.length * (rowH + gap));
        this._scrollView.setInnerContainerSize(cc.size(rowW, inner));
        this.listTitle.setString(cand.length ? "Chọn ninja để tráo" : "Chưa có ninja nào để tráo");

        for (var j = 0; j < cand.length; j++) {
            var hero = cand[j];
            var row = new ccui.Layout();
            row.setContentSize(cc.size(rowW, rowH));
            row.setBackGroundColorType(ccui.Layout.BG_COLOR_SOLID);
            row.setBackGroundColor(j % 2 ? cc.color(30, 60, 100) : cc.color(22, 48, 84));
            row.setBackGroundColorOpacity(220);
            row.setPosition(0, inner - (j + 1) * (rowH + gap) + gap);
            row.setTouchEnabled(true);
            row.index = j;
            row.addTouchEventListener(this.onRowTouch, this);
            this._scrollView.addChild(row);

            var q = (hero.quality && hero.quality.quality) || 1;
            var iconId = Hero.getIconByHeroIdNQuality(this.heroIdOf(hero), q) || "10010";
            var head = NumUnit.initImage(34, rowH / 2, "#head_" + iconId + ".jpg", row);
            head.setScale(0.56);
            NumUnit.initImage(34, rowH / 2, "#head_quality_" + q + ".png", row).setScale(0.56);
            var nm = NumUnit.initLabelYellow(70, rowH / 2 + 13, row, 20, hero.config && hero.config.name ? hero.config.name : "", null, null, 0, 0, 0);
            this.fitName(nm, rowW - 80);
            NumUnit.initLabel(70, rowH / 2 - 13, row, 17, "LC " + this.fmt(this.powerOf(hero)) +
                "   Equip " + this.toolNum(hero) + "  Gem " + this.gemNum(hero), gameColor.gold, null, 0, 0, 0);
        }
        this._scrollView.jumpToTop();
    },

    // ---------- tương tác ----------

    onRowTouch: function(row, type) {
        if (type === ccui.Widget.TOUCH_BEGAN) row.setBackGroundColor(cc.color(60, 110, 170));
        if (type === ccui.Widget.TOUCH_CANCELED) row.setBackGroundColor(row.index % 2 ? cc.color(30, 60, 100) : cc.color(22, 48, 84));
        if (type !== ccui.Widget.TOUCH_ENDED) return;
        this.onPickRow(row);
    },

    onPickRow: function(btn) {
        if (!btn || btn.index === undefined) return;
        var hero = this._rows[btn.index];
        if (!hero) return;
        this._other = hero;
        // chọn xong mặc định đổi CẢ 2 (refresh tự tắt loại không bên nào có)
        this._swapGem = 1;
        this._swapEquip = 1;
        this.refresh();
        this.sideB.root.setOpacity(0);
        this.sideB.root.setCascadeOpacityEnabled(true);
        this.sideB.root.runAction(cc.FadeIn.create(0.18));
    },

    onRelist: function() {
        this._other = null;
        this.refresh();
    },

    onToggleGem: function() {
        if (!this._swapGem && !this.gemNum(this._hero) && !this.gemNum(this._other)) {
            NumUnit.prompts("Không có Gem nào để đổi");
            return;
        }
        this._swapGem = this._swapGem ? 0 : 1;
        this.refresh();
    },

    onToggleEquip: function() {
        if (!this._swapEquip && !this.toolNum(this._hero) && !this.toolNum(this._other)) {
            NumUnit.prompts("Không có Equip nào để đổi");
            return;
        }
        this._swapEquip = this._swapEquip ? 0 : 1;
        this.refresh();
    },

    onClose: function() {
        if (this._busy) return;
        this.removeFromParent(true);
    },

    // ---------- xác nhận + gửi lệnh ----------

    onAskSwap: function() {
        if (!this._canSwap) {
            NumUnit.prompts(this.blockedReason());
            return;
        }
        var self = this;
        var W = WINSIZE.width, H = WINSIZE.height, bw = 540, bh = 250;
        var dialog = this.dialog = cc.LayerColor.create(cc.color(0, 0, 0, 150), W, H);
        this.addChild(dialog, 20);
        var swallow = cc.EventListener.create({ event: cc.EventListener.TOUCH_ONE_BY_ONE, swallowTouches: true,
            onTouchBegan: function() { return true; } });
        cc.eventManager.addListener(swallow, dialog);

        var box = cc.DrawNode.create();
        box.drawRect(cc.p(W / 2 - bw / 2, H / 2 - bh / 2), cc.p(W / 2 + bw / 2, H / 2 + bh / 2),
            cc.color(10, 26, 52, 245), 3, cc.color(255, 210, 90, 255));
        dialog.addChild(box, 1);

        var nameA = this._hero.config && this._hero.config.name || "",
            nameB = this._other.config && this._other.config.name || "";
        var pa = this.previewPower(this._hero, this._other, this._swapGem, this._swapEquip),
            pb = this.previewPower(this._other, this._hero, this._swapGem, this._swapEquip);
        NumUnit.initLabelYellow(W / 2, H / 2 + 92, dialog, 28, "Xác nhận hoán đổi " + this.kindText()).setLocalZOrder(2);
        var names = NumUnit.initLabel(W / 2, H / 2 + 50, dialog, 22, nameA + "   ⇄   " + nameB, null, null, 0, 0, 0.5);
        names.setLocalZOrder(2);
        this.fitName(names, bw - 40);
        var l1 = NumUnit.initLabel(W / 2, H / 2 + 14, dialog, 19, nameA + ": " + this.fmt(this.powerOf(this._hero)) + " → " +
            this.fmt(pa) + "  " + this.deltaText(this.powerOf(this._hero), pa), cc.color(220, 235, 255));
        var l2 = NumUnit.initLabel(W / 2, H / 2 - 14, dialog, 19, nameB + ": " + this.fmt(this.powerOf(this._other)) + " → " +
            this.fmt(pb) + "  " + this.deltaText(this.powerOf(this._other), pb), cc.color(220, 235, 255));
        l1.setLocalZOrder(2); l2.setLocalZOrder(2);
        this.fitName(l1, bw - 40); this.fitName(l2, bw - 40);

        var close = function() { if (self.dialog) { self.dialog.removeFromParent(true); self.dialog = null; } };
        var ok = NumUnit.initButtonUI(UiRes.button_small_blue_up, UiRes.button_small_blue_down, function() {
            close();
            self.doSend();
        }, this);
        ok.setPosition(W / 2 - 100, H / 2 - 78);
        ok.setScale(0.85);
        NumUnit.initLabelYellow(ok.width / 2, ok.height / 2, ok, 24, "Đồng ý");
        dialog.addChild(ok, 3);
        var no = NumUnit.initButtonUI(UiRes.button_small_blue_up, UiRes.button_small_blue_down, close, this);
        no.setPosition(W / 2 + 100, H / 2 - 78);
        no.setScale(0.85);
        no.setColor(cc.color(170, 170, 170));
        NumUnit.initLabelYellow(no.width / 2, no.height / 2, no, 24, "Huỷ");
        dialog.addChild(no, 3);
        dialog.setScale(0.85);
        dialog.runAction(cc.EaseBackOut.create(cc.ScaleTo.create(0.16, 1)));
    },

    doSend: function() {
        var self = this;
        var idA = this.heroIdOf(this._hero), idB = this.heroIdOf(this._other);
        EventDispatcher.shared().addListener("SwapHeroGear", function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, "SwapHeroGear");
            Loading.remove();
            if (pkgReader.getPkgError(data)) {
                self._busy = false;
                self.refresh();
                return;
            }
            var reply = (data && data.data) || {};
            self._swappedGem = self._swapGem;
            self._swappedEquip = self._swapEquip;
            self.playAnim(function() {
                self._busy = false;
                self.refresh();
                // số thật của server (đã gồm mọi buff) — hiện luôn để người chơi thấy kết quả chốt
                var pairs = [[self.sideA, reply.power_a], [self.sideB, reply.power_b]];
                for (var i = 0; i < pairs.length; i++) {
                    if (pairs[i][1] === undefined) continue;
                    pairs[i][0].previewLb.setColor(cc.color(255, 235, 140));
                    pairs[i][0].previewLb.setString("Đã đổi ✔  LC " + self.fmt(pairs[i][1]));
                    pairs[i][0].powerLb.runAction(cc.Sequence.create(cc.ScaleTo.create(0.12, 1.15), cc.ScaleTo.create(0.12, 1)));
                }
                NumUnit.prompts("Hoán đổi thành công");
            });
        }, this);
        this._busy = true;
        Loading.add();
        Netty.shared().sendPackage("SwapHeroGear", [idA, idB, this._swapGem, this._swapEquip]);
    },

    // Các món bay theo đường cong chéo sang ô đối diện (≤0,5 s), rồi mới vẽ lại số liệu.
    playAnim: function(done) {
        var movers = this.collect(this.sideA, this.sideB, 1).concat(this.collect(this.sideB, this.sideA, -1));
        if (!movers.length) {
            done();
            return;
        }
        for (var m = 0; m < movers.length; m++) {
            var mv = movers[m];
            var sp = cc.Sprite.create("#" + mv.frame);
            sp.setPosition(mv.from);
            sp.setScale(0.5);
            this.bg.addChild(sp, 9);
            var mid = cc.p((mv.from.x + mv.to.x) / 2, mv.from.y + 70 * mv.dir);
            sp.runAction(cc.Sequence.create(
                cc.DelayTime.create(mv.delay),
                cc.Spawn.create(cc.EaseSineInOut.create(cc.BezierTo.create(0.4, [mv.from, mid, mv.to])),
                    cc.Sequence.create(cc.ScaleTo.create(0.2, 0.65), cc.ScaleTo.create(0.2, 0.5))),
                cc.RemoveSelf.create(true)));
        }
        this.bg.scheduleOnce(function() { done(); }, 0.55);
    },

    // các icon sẽ bay: [equip, gem] theo cờ đã lưu trước khi gửi
    collect: function(fromSide, toSide, dir) {
        var out = [];
        var rows = [];
        if (this._swappedEquip) rows.push([fromSide.toolSlots, toSide.toolSlots]);
        if (this._swappedGem) rows.push([fromSide.gemSlots, toSide.gemSlots]);
        for (var r = 0; r < rows.length; r++) {
            var src = rows[r][0], dst = rows[r][1];
            for (var i = 1; i <= 6; i++) {
                var item = src[i] && src[i].item;
                if (!item || !item.equipData) continue;
                var frame = "equip_" + item.equipData.img_id + ".jpg";
                if (!cc.spriteFrameCache.getSpriteFrame(frame)) continue;
                var p1 = src[i].convertToWorldSpace(cc.p(src[i].width / 2, src[i].height / 2));
                var p2 = dst[i].convertToWorldSpace(cc.p(dst[i].width / 2, dst[i].height / 2));
                out.push({ frame: frame, from: this.bg.convertToNodeSpace(p1), to: this.bg.convertToNodeSpace(p2),
                    dir: dir, delay: i * 0.015 });
                src[i].setOpacity(60);
            }
        }
        return out;
    }
});
