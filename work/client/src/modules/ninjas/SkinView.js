/* J269: reference coordinates are in the original 1536 x 1024 artwork. */
var SkinView = BaseLayer.extend({
    // Hình học 5 thẻ (x, top, rộng, cao) — dùng chung cho ảnh thẻ, viền "đang chọn" và nhãn.
    CARDS: [[15, 570, 235, 344], [245, 610, 208, 305], [450, 610, 210, 305], [657, 610, 211, 305], [865, 610, 195, 305]],
    CREAM: cc.color(255, 240, 200),
    BROWN: cc.color(78, 44, 24),
    DARK: cc.color(52, 26, 10),
    ctor: function(hero, info, onInfo) {
        this._super();
        // Nền tối của BaseLayer chỉ 150/255 (màn ninja vẫn đọc được). setOpacity không ăn ở build này
        // nên phủ thêm 1 lớp tối z -1 (trên lớp chặn touch của BaseLayer, dưới bảng) cho kín màn sau.
        this.bgTouch = false;
        var dim = cc.LayerColor.create(cc.color(0,0,0,245), this._winsizie.width * 3 / 2, this._winsizie.height * 3 / 2);
        dim.setPosition(-this._winsizie.width / 4, -this._winsizie.height / 4);
        this.addChild(dim, -1);
        this._hero = hero;
        this._info = info;
        this._onInfo = onInfo;
        this._selected = 0;
        this._cards = [];
        this._animations = [];
        this._closed = false;
        this._busy = false;
        var self = this;
        cc.loader.load([res.Skin_ui_plist, res.Skin_ui_png], function(error) {
            if (self._closed) return;
            if (error) { NumUnit.prompts("Không tải được giao diện Skin."); self.onClose(); return; }
            cc.spriteFrameCache.addSpriteFrames(res.Skin_ui_plist, res.Skin_ui_png);
            self.buildSkinUI();
        });
    },
    art: function(name, x, top, width, height, parent) {
        var sprite = cc.Sprite.create("#" + name);
        sprite.setAnchorPoint(0, 1);
        sprite.setPosition(x, 1024 - top);
        sprite.setScaleX(width / sprite.width);
        sprite.setScaleY(height / sprite.height);
        (parent || this._board).addChild(sprite);
        return sprite;
    },
    text: function(x, top, width, size, value, parent) {
        var label = NumUnit.initLabel(x, 1024 - top, parent || this._board, size, value,
            cc.color(65, 38, 25), null, width, 0, 0, 1);
        return label;
    },
    // Chữ canh giữa theo bề rộng (width), neo mép trên tại `top`, có thể viền đậm cho chữ kem.
    ctext: function(cx, top, width, size, value, color, stroke, parent) {
        var label = NumUnit.initLabel(cx, 1024 - top, parent || this._board, size, value,
            color || this.BROWN, null, width, 0, 0.5, 1);
        label.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        if (stroke) label.enableStroke(stroke, arguments[8] || 2);
        return label;
    },
    artButton: function(name, x, top, width, height, callback) {
        var button = new cc.MenuItemImage("#" + name, "#" + name, callback, this);
        button.setAnchorPoint(0, 1);
        button.setPosition(x, 1024 - top);
        button.setScaleX(width / button.width);
        button.setScaleY(height / button.height);
        this._menu.addChild(button);
        return button;
    },
    // Nút cam nhỏ của game (UiRes.button_small_up) — cùng dòng với nút "Dùng Skin" nhưng chữ do mình đặt.
    smallButton: function(x, top, width, height, callback) {
        var button = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, callback, this);
        button.setAnchorPoint(0.5, 0.5);
        button.setScale(width / button.width, height / button.height);
        button.setPosition(x + width / 2, 1024 - (top + height / 2));
        this._menu.addChild(button);
        return button;
    },
    // Nút luật của game: đúng cặp ảnh các màn khác dùng cho nút Quy tắc (SchoolView.js:44-47,
    // button_small_blue_up/down) — ở đây đặt nhãn "?" cho gọn chỗ. Thu nhỏ ĐỀU 2 chiều cho ảnh
    // không méo, vừa hộp width×height.
    blueButton: function(x, top, width, height, callback) {
        var button = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, callback, this);
        var k = Math.min(width / button.width, height / button.height);
        button.setAnchorPoint(0.5, 0.5);
        button.setScale(k, k);
        button.setPosition(x + width / 2, 1024 - (top + height / 2));
        this._menu.addChild(button);
        return button;
    },
    buildSkinUI: function() {
        this._board = new cc.Node();
        this._board.setContentSize(1536, 1024);
        this._board.setAnchorPoint(0.5, 0.5);
        this._board.setPosition(WINSIZE.width / 2, WINSIZE.height / 2);
        this._board.setScale(Math.min(WINSIZE.width / 1536, WINSIZE.height / 1024));
        this.addChild(this._board, 1);
        // 05_right_itachi_susanoo_preview đã bỏ: cột phải chỉ còn nút X + 2 nút, không còn tượng tĩnh.
        var decorations = [
            ["26_left_blue_preview_scene.png",78,155,537,368],
            ["27_description_parchment_panel.png",585,164,460,369],
            ["28_description_title_strip.png",640,176,349,80],
            ["03_left_fan_cloud_decor.png",0,0,309,164],
            ["25_left_hanging_rope_leaf_decor.png",0,165,92,155],
            ["04_top_right_shuriken_cloud_decor.png",690,12,365,157],
            ["02_title_banner.png",280,0,455,170],
            ["07_shuriken_icon.png",1364,258,114,122],
            ["08_right_hanging_red_tassel.png",1475,205,53,229],
            ["09_right_cloud_ornament_upper.png",1312,272,196,150],
            ["10_right_cloud_ornament_middle.png",1318,730,200,95],
            ["19_bottom_separator_bar.png",275,908,780,100],
            ["20_bottom_left_cloud_leaf.png",0,915,295,96],
            ["21_bottom_center_cloud_petal.png",1060,842,275,169],
            ["22_bottom_right_cloud.png",1190,858,346,153]
        ];
        for (var i = 0; i < decorations.length; i++) {
            var a = decorations[i]; this.art(a[0],a[1],a[2],a[3],a[4]);
        }
        this._menu = cc.Menu.create();
        this._menu.setPosition(0,0);
        this._board.addChild(this._menu, 5);
        // Cột phải: X ở trên, 2 nút xếp dọc giữa phần còn lại, mây/tua đặt ngoài vùng nút.
        this.artButton("06_close_x_button.png",1358,68,165,192,this.onClose);
        this._btn_skinClose = this.artButton("18_close_button_blue.png",1125,612,340,92,this.onClose);
        this._wearBtn = this._btn_skinWear = this.artButton("17_use_skin_button.png",1120,470,350,109,this.wearSkin);
        // Thẻ 1 dùng khung sạch (frame 13) như 4 ô kia; art 12 (Itachi + vệt tím + chữ chín) không dùng nữa.
        var names = ["13_locked_skin_slot_01.png","13_locked_skin_slot_01.png","14_locked_skin_slot_02.png","15_locked_skin_slot_03.png","16_locked_skin_slot_04.png"];
        this._cardContent = new cc.Node(); this._board.addChild(this._cardContent,6);
        for (i = 0; i < 5; i++) {
            var p = this.CARDS[i];
            var card = this.artButton(names[i],p[0],p[1],p[2],p[3],this.onCard);
            card.skinIndex = i; this._cards.push(card); this["_btn_skin" + i] = card;
        }
        // Bảng giấy: tên skin trên dải tiêu đề, mô tả canh giữa, hoa văn chia dòng, rồi chỉ số.
        // Nút "?" (J269e) nép góc trên-phải bảng mô tả, ngoài dải tiêu đề + ngoài vùng chữ nên không đè gì.
        this._ruleBtn = this._btn_skinRule = this.blueButton(990,186,52,40,this.toRule);
        var ruleTxt = NumUnit.initLabelBlue(this._ruleBtn.width / 2, this._ruleBtn.height / 2, this._ruleBtn, 20, "?");
        // Nút bị thu nhỏ ⇒ bù tỉ lệ cho chữ khỏi méo (như _upgradeLabel ở dưới).
        ruleTxt.setScale(1 / this._ruleBtn.getScaleX(), 1 / this._ruleBtn.getScaleY());
        this._description = this.ctext(815,260,380,20,"",this.BROWN);
        this.addDivider(306);
        this._effectHeader = this.ctext(815,314,320,22,"Hiệu ứng Skin:",cc.color(186,88,18));
        this._stat1 = this.ctext(815,342,380,19,"",this.BROWN);
        this._stat2 = this.ctext(815,364,380,19,"",this.BROWN);
        this._info1 = this.ctext(815,388,410,16,"",cc.color(70,40,20));
        this._info2 = this.ctext(815,406,410,16,"",cc.color(70,40,20));
        this._reason = this.ctext(815,424,410,16,"",cc.color(156,34,20));
        // Nút Nâng cấp: nút cam nhỏ, nằm gọn trong bảng giấy, xám + lý do khi không bấm được.
        this._upgradeBtn = this._btn_skinUpgrade = this.smallButton(730,442,170,56,this.upgradeSkin);
        this._upgradeLabel = NumUnit.initLabel(this._upgradeBtn.width / 2, this._upgradeBtn.height / 2,
            this._upgradeBtn, 20, "Nâng cấp", this.CREAM, null, 0, 0, 0.5, 0.5);
        this._upgradeLabel.enableStroke(cc.color(120,52,8), 2);
        this._upgradeLabel.setScale(1 / this._upgradeBtn.getScaleX(), 1 / this._upgradeBtn.getScaleY());
        this._upgradeShade = cc.LayerColor.create(cc.color(0,0,0), this._upgradeBtn.width, this._upgradeBtn.height);
        this._upgradeShade.setOpacity(140);
        this._upgradeShade.setPosition(0,0);
        this._upgradeBtn.addChild(this._upgradeShade, 3);
        this.addIdle();
        this.renderInfo();
    },
    // Tên skin trên dải tiêu đề: chữ kem + viền nâu đậm. enableStroke của build này không vẽ ra viền
    // (thử cả trước và sau setString) nên viền được làm bằng 8 bản chữ nâu lệch 2 px phía sau.
    setTitle: function(value) {
        if (this._titleNode) { this._titleNode.removeFromParent(true); this._titleNode = null; }
        var node = new cc.Node();
        node.setPosition(814, 1024 - 198);
        this._board.addChild(node, 2);
        var offsets = [[-2,0],[2,0],[0,-2],[0,2],[-2,-2],[2,2],[-2,2],[2,-2]];
        for (var i = 0; i < offsets.length; i++) {
            var edge = NumUnit.initLabel(offsets[i][0], offsets[i][1], node, 32, value, this.DARK, null, 330, 0, 0.5, 1);
            edge.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        }
        this._title = NumUnit.initLabel(0, 0, node, 32, value, this.CREAM, null, 330, 0, 0.5, 1);
        this._title.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        this._titleNode = node;
    },
    // Hoa văn chia dòng trong bảng giấy: 2 vạch vàng + viên kim cương nhỏ ở giữa.
    addDivider: function(top) {
        try {
            var y = 1024 - top, gold = cc.color(168,116,52);
            var dn = cc.DrawNode.create();
            // drawSegment bị một số build bỏ qua ⇒ vẽ vạch bằng hình chữ nhật mỏng cho chắc.
            dn.drawRect(cc.p(645,y - 1), cc.p(790,y + 1), gold, 0, gold);
            dn.drawRect(cc.p(840,y - 1), cc.p(985,y + 1), gold, 0, gold);
            dn.drawPoly([cc.p(815,y - 7), cc.p(823,y), cc.p(815,y + 7), cc.p(807,y)], gold, 0, gold);
            this._board.addChild(dn, 2);
        } catch (e) { /* thiếu API vẽ ⇒ bỏ hoa văn, chữ vẫn đúng chỗ */ }
    },
    addIdle: function() {
        var self = this, icon = Hero.getHeroAwakenIconId(this._hero);
        cc.loader.load(["res/character/skeleton_"+icon+".json","res/character/texture_"+icon+".json","res/character/texture_"+icon+".png"],function(error) {
            if (self._closed || error) return;
            // [0] hình lớn trong khung xem trước bên trái; [1] hình nhỏ đứng trong thẻ 1 (che chỗ khoá chín của frame).
            var locations = [[340,1024-482,1.75],[132,1024-780,0.6]];
            for (var i=0;i<locations.length;i++) {
                var node = DragonBonesNode.create("skeleton_"+icon,"texture_"+icon,"character_"+icon);
                if (!node) continue;
                var p = locations[i]; node.setPosition(p[0],p[1]); node.setScale(p[2]);
                self._board.addChild(node, i ? 7 : 2);
                node.gotoAndPlay("wait"); juggler.add(node); self._animations.push(node);
                if (!i) self._previewIdle = node;
            }
            self.renderInfo();
        });
    },
    // `info.slots` có cả bản ghi skin_id 0 (mặc định) — bỏ ra để thẻ 1 không trùng thẻ mặc định.
    slot: function(index) { return index ? this.skinSlots()[index-1] : null; },
    skinSlots: function() {
        if (!this._skinSlots) this._skinSlots = (this._info.slots || []).filter(function(s) { return Number(s.skin_id) !== 0; });
        return this._skinSlots;
    },
    isOwned: function(slot) {
        if (!slot) return false;
        if (slot.owned === true || slot.owned === 1) return true;
        var owned = this._info.owned || [];
        for (var i=0;i<owned.length;i++) if (String(owned[i]) === String(slot.skin_id)) return true;
        return false;
    },
    onCard: function(sender) { this.selectSkin(sender.skinIndex); },
    selectSkin: function(index) {
        if (index < 0 || index > 4) return;
        this._selected = index;
        this.renderInfo();
    },
    // "+0,3%" — dấu phẩy thập phân, ngăn cách bằng ", " (không dùng "·" kiểu debug).
    pct: function(v) { return String(Math.round(v * 100) / 100).replace(".", ","); },
    bonusText: function(bonus, div) {
        var names = {hp:"HP",atk:"Công",mp:"Thuật",def:"Thủ",mp_def:"Kháng thuật",cri:"Chí mạng",mp_cri:"Chí mạng thuật"};
        var text = [];
        div = div || 1;
        for (var key in names) {
            var v = Number(bonus && bonus[key]) / div;
            if (!v) continue;
            text.push(names[key] + " +" + this.pct(v) + (key === "cri" || key === "mp_cri" ? "" : "%"));
        }
        return text.join(", ");
    },
    // Nút "?" (J269e): mở popup Quy tắc Skin — chữ luật đọc từ RuleVars (t181).
    toRule: function() {
        if (this._ruleView && this._ruleView.getParent()) return;
        var rule = this._ruleView = new SkinRuleView();
        this.addChild(rule, 8);
    },
    renderInfo: function() {
        if (!this._board) return;
        var info = this._info, slot = this.slot(this._selected), collect = info.collect || {};
        var isDefault = this._selected === 0, owned = isDefault || this.isOwned(slot);
        var defSlot = (info.slots || [])[0] || null;
        var heroName = (this._hero.config && this._hero.config.name) || "ninja";
        var lv = Number(info.default_lv) || 0, maxLv = Number(info.default_max) || 0;
        // ---- bảng giấy ----
        this.setTitle(isDefault ? "Skin mặc định" : slot ? slot.name : "Sắp ra mắt");
        var description = isDefault ? "Ngoại hình mặc định của " + heroName + "."
            : slot ? (slot.description || slot.source_text || (owned ? "Skin đã sở hữu." : "Skin chưa sở hữu."))
            : "Skin mới sẽ sớm ra mắt.";
        this._description.setString(description);
        var stats = [];
        if (isDefault) {
            var per = lv > 0 ? this.bonusText(defSlot && defSlot.bonus, lv) : "";
            stats.push(per ? per + " mỗi cấp" : "Chưa cộng chỉ số — nâng cấp để tăng.");
        } else if (slot) stats.push(this.bonusText(slot.bonus) || "Chưa có chỉ số cộng thêm");
        else stats.push("Chưa có chỉ số.");
        var total = this.bonusText(info.bonus);
        stats.push("Tổng hiện có: " + (total || "chưa cộng chỉ số"));
        this._stat1.setString(stats[0]);
        this._stat2.setString(stats[1] || "");
        this._stat2.setVisible(!!stats[1]);
        // ---- 2 dòng nhỏ ngay trên nút Nâng cấp ----
        this._info1.setString("Cấp mặc định: " + info.default_lv + "/" + info.default_max +
            "     Đá Skin: " + info.stone + " (" + (info.next_cost == null ? "tối đa" : "cần " + info.next_cost) + ")");
        this._info2.setString("Sưu tầm: " + (collect.score || 0) + "     Hạng: " + (collect.rank || "chưa có") +
            (collect.next_rank_score ? " (" + (collect.score || 0) + "/" + collect.next_rank_score + ")" : ""));
        var canUp = !this._busy && info.enabled === true && lv < maxLv && info.next_cost != null && Number(info.stone) >= Number(info.next_cost);
        var reason = "";
        if (!canUp && !this._busy) {
            if (info.enabled !== true) reason = "Chưa mở nâng cấp Skin.";
            else if (lv >= maxLv || info.next_cost == null) reason = "Đã đạt cấp tối đa.";
            else reason = "Cần thêm " + (Number(info.next_cost) - Number(info.stone)) + " Đá Skin.";
        }
        this._reason.setString(reason);
        this._reason.setVisible(!!reason);
        this._upgradeBtn.setEnabled(canUp);
        this._upgradeShade.setVisible(!canUp);
        this._upgradeLabel.setColor(canUp ? this.CREAM : cc.color(196,196,196));
        // Dùng Skin luôn bấm được khi đã sở hữu (mặc định luôn sở hữu) — bấm lại vẫn gọi SkinWear thật;
        // nhãn "Đang dùng" mới là chỗ báo skin đang mặc.
        this._wearBtn.setEnabled(!this._busy && info.enabled === true && owned);
        this._wearBtn.setOpacity(this._wearBtn.isEnabled() ? 255 : 150);
        // ---- 5 thẻ ----
        this._cardContent.removeAllChildren(true);
        this._badge = null; this._badgeSkinId = null;
        for (var i = 0; i < 5; i++) {
            var p = this.CARDS[i], cx = p[0] + p[2] / 2, cardSlot = this.slot(i), cardOwned = !i || this.isOwned(cardSlot);
            this._cards[i].setColor(i === this._selected ? cc.color.WHITE : cc.color(210,210,210));
            if (!i) {
                // Thẻ mặc định: nền phẳng sạch trong khung (không dùng art 12: dính Itachi, vệt tím, chữ chín).
                var panel = cc.LayerColor.create(cc.color(46,21,90), p[2] - 34, p[3] - 44);
                panel.setPosition(p[0] + 17, 1024 - (p[1] + p[3] - 22));
                this._cardContent.addChild(panel, 0);
                this.ctext(cx, p[1] + 36, p[2] - 40, 20, "Skin mặc định", this.CREAM, this.DARK, this._cardContent);
            } else if (!cardSlot) {
                // Ô khoá: tự vẽ ổ khoá (art thẻ không có khoá rõ) rồi đặt "Sắp ra mắt" NGAY DƯỚI ổ khoá.
                this.art("23_lock_icon.png", cx - 26, 688, 52, 64, this._cardContent);
                this.ctext(cx, 776, p[2] - 20, 20, "Sắp ra mắt", this.CREAM, this.DARK, this._cardContent);
            } else {
                this.ctext(cx, p[1] + 12, p[2] - 20, 20, cardSlot.name || "", this.CREAM, this.DARK, this._cardContent);
                var cardFrame = cardSlot.card ? String(cardSlot.card).replace(/^#/,"") : "";
                if (cardFrame && cc.spriteFrameCache.getSpriteFrame(cardFrame)) {
                    this.art(cardFrame, cx - 72, 675, 144, 145, this._cardContent);
                }
                if (!cardOwned) {
                    this.art("23_lock_icon.png", cx - 26, 700, 52, 64, this._cardContent);
                    this.ctext(cx, 776, p[2] - 20, 20, "Chưa sở hữu", this.CREAM, this.DARK, this._cardContent);
                }
            }
            var id = i ? cardSlot && cardSlot.skin_id : 0;
            if (id != null && String(info.wear) === String(id)) {
                this._badge = this.art("24_active_status_badge.png", cx - 81, 852, 163, 44, this._cardContent);
                this._badgeSkinId = id;
            }
        }
        // Viền sáng cho thẻ đang chọn.
        var sel = this.CARDS[this._selected];
        var dn = cc.DrawNode.create();
        dn.drawRect(cc.p(sel[0] - 3, 1024 - (sel[1] + sel[3]) - 3), cc.p(sel[0] + sel[2] + 3, 1024 - sel[1] + 3),
            cc.color(0,0,0,0), 4, cc.color(255,240,176,255));
        this._cardContent.addChild(dn, 4);
        if (this._selectedPreview) { this._selectedPreview.removeFromParent(true); this._selectedPreview = null; }
        var frame = slot && slot.preview ? String(slot.preview).replace(/^#/,"") : "";
        var hasPreview = frame && cc.spriteFrameCache.getSpriteFrame(frame);
        if (this._previewIdle) this._previewIdle.setVisible(!hasPreview);
        if (hasPreview) this._selectedPreview = this.art(frame,180,200,310,280);
    },
    request: function(command, params) {
        if (this._busy || this._closed) return;
        this._busy = true; this.renderInfo();
        EventDispatcher.shared().addListener(command,function(cmd,pkg) {
            if (pkg.data && pkg.data.hero_id != null && String(pkg.data.hero_id) !== String(this._hero.id)) return;
            EventDispatcher.shared().removeListenerByDelgate(this,command);
            this._busy = false;
            if (!pkgReader.getPkgError(pkg) && pkg.data && String(pkg.data.hero_id) === String(this._hero.id)) {
                this._info = pkg.data;
                if (this._onInfo) this._onInfo(pkg.data);
            }
            this.renderInfo();
        },this);
        Netty.shared().sendPackage(command,params);
    },
    wearSkin: function() {
        var slot = this.slot(this._selected);
        if (!this._info.enabled || (this._selected && !this.isOwned(slot))) return;
        this.request("SkinWear",{hero_id:this._hero.id,skin_id:this._selected ? slot.skin_id : 0});
    },
    upgradeSkin: function() {
        var info = this._info;
        if (!info.enabled || info.default_lv >= info.default_max || info.next_cost == null || Number(info.stone) < Number(info.next_cost)) return;
        this.request("SkinUpgrade",{hero_id:this._hero.id});
    },
    onExit: function() {
        this._closed = true;
        for (var i=0;i<this._animations.length;i++) juggler.remove(this._animations[i]);
        this._animations = [];
        this._super();
    }
});
