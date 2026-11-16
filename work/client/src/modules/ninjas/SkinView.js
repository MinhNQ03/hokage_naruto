/* J269: reference coordinates are in the original 1536 x 1024 artwork. */
var SkinView = BaseLayer.extend({
    ctor: function(hero, info, onInfo) {
        this._super();
        this.bgTouch = true;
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
    artButton: function(name, x, top, width, height, callback) {
        var button = new cc.MenuItemImage("#" + name, "#" + name, callback, this);
        button.setAnchorPoint(0, 1);
        button.setPosition(x, 1024 - top);
        button.setScaleX(width / button.width);
        button.setScaleY(height / button.height);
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
        var decorations = [
            ["26_left_blue_preview_scene.png",78,155,537,368],
            ["27_description_parchment_panel.png",585,164,460,369],
            ["28_description_title_strip.png",625,176,349,80],
            ["03_left_fan_cloud_decor.png",0,0,309,164],
            ["25_left_hanging_rope_leaf_decor.png",0,165,92,155],
            ["04_top_right_shuriken_cloud_decor.png",690,12,365,157],
            ["02_title_banner.png",280,0,455,170],
            ["05_right_itachi_susanoo_preview.png",1015,120,345,390],
            ["07_shuriken_icon.png",1364,258,114,122],
            ["08_right_hanging_red_tassel.png",1475,205,53,229],
            ["09_right_cloud_ornament_upper.png",1330,365,196,150],
            ["10_right_cloud_ornament_middle.png",1325,520,200,95],
            ["11_skin_list_header.png",150,535,755,90],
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
        this.artButton("06_close_x_button.png",1358,68,165,192,this.onClose);
        this._btn_skinClose = this.artButton("18_close_button_blue.png",1090,742,401,108,this.onClose);
        this._wearBtn = this._btn_skinWear = this.artButton("17_use_skin_button.png",1090,608,424,132,this.wearSkin);
        var positions = [[15,570,235,344],[245,610,208,305],[450,610,210,305],[657,610,211,305],[865,610,195,305]];
        var names = ["12_default_skin_card.png","13_locked_skin_slot_01.png","14_locked_skin_slot_02.png","15_locked_skin_slot_03.png","16_locked_skin_slot_04.png"];
        this._cardContent = new cc.Node(); this._board.addChild(this._cardContent,6);
        for (i = 0; i < 5; i++) {
            var p = positions[i];
            var card = this.artButton(names[i],p[0],p[1],p[2],p[3],this.onCard);
            card.skinIndex = i; this._cards.push(card); this["_btn_skin" + i] = card;
        }
        this._title = this.text(650,193,315,28,"",this._board);
        this._description = this.text(625,261,370,22,"",this._board);
        this._upgradeBtn = this._btn_skinUpgrade = new cc.MenuItemImage(UiRes.button_small_blue_up,UiRes.button_small_blue_down,this.upgradeSkin,this);
        this._upgradeBtn.setPosition(810,1024-490);
        this._upgradeBtn.setScale(1.4);
        this._menu.addChild(this._upgradeBtn);
        NumUnit.initLabelYellow(this._upgradeBtn.width/2,this._upgradeBtn.height/2,this._upgradeBtn,19,"Nâng cấp");
        this.addIdle();
        this.renderInfo();
    },
    addIdle: function() {
        var self = this, icon = Hero.getHeroAwakenIconId(this._hero);
        cc.loader.load(["res/character/skeleton_"+icon+".json","res/character/texture_"+icon+".json","res/character/texture_"+icon+".png"],function(error) {
            if (self._closed || error) return;
            var locations = [[340,1024-482,1.75],[132,1024-837,0.85]];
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
    bonusText: function(bonus) {
        var names = {hp:"HP",atk:"Công",mp:"Thuật",def:"Thủ",mp_def:"Kháng thuật",cri:"Chí mạng",mp_cri:"Chí mạng thuật"};
        var text = [];
        for (var key in names) if (bonus && Number(bonus[key])) text.push(names[key]+" +"+bonus[key]+(key === "cri" || key === "mp_cri" ? "" : "%"));
        return text.length ? text.join(" · ") : "Chưa có chỉ số cộng thêm";
    },
    renderInfo: function() {
        if (!this._board) return;
        var info = this._info, slot = this.slot(this._selected), collect = info.collect || {};
        var isDefault = this._selected === 0, owned = isDefault || this.isOwned(slot);
        var selectedId = isDefault ? 0 : slot && slot.skin_id;
        this._title.setString(isDefault ? "Skin mặc định" : slot ? slot.name : "Sắp ra mắt");
        var description = isDefault ? this._hero.config.name + " · Mặc định" : slot ? (slot.description || slot.source_text || "") : "Skin mới sẽ sớm ra mắt.";
        var lines = [description];
        if (!isDefault) lines.push((owned ? "Đã sở hữu" : slot ? "Chưa sở hữu" : "Sắp ra mắt") + (slot ? " · " + this.bonusText(slot.bonus) : ""));
        lines.push("Cấp mặc định: " + info.default_lv + "/" + info.default_max);
        lines.push("Đá Skin: " + info.stone + " · " + (info.next_cost == null ? "Tối đa" : "Cần: " + info.next_cost));
        lines.push("Sưu tầm: " + (collect.score || 0) + " · " + (collect.rank || "Chưa có hạng") + (collect.next_rank_score ? " / " + collect.next_rank_score : ""));
        if (collect.rank_bonus) lines.push("Thưởng hạng: " + (typeof collect.rank_bonus === "object" ? this.bonusText(collect.rank_bonus) : "+" + collect.rank_bonus + "%"));
        lines.push("Tổng: " + this.bonusText(info.bonus));
        this._description.setString(lines.join("\n"));
        // Dùng Skin luôn bấm được khi đã sở hữu (mặc định luôn sở hữu) — bấm lại vẫn gọi SkinWear thật;
        // nhãn "Đang dùng" mới là chỗ báo skin đang mặc.
        this._wearBtn.setEnabled(!this._busy && info.enabled === true && owned);
        this._wearBtn.setOpacity(this._wearBtn.isEnabled() ? 255 : 150);
        // Vùng "Cấp skin mặc định + Nâng cấp" là khu cố định của bảng giấy (đề J269 mục 2), không ẩn theo thẻ.
        this._upgradeBtn.setVisible(true);
        this._upgradeBtn.setEnabled(!this._busy && info.enabled === true && info.default_lv < info.default_max && info.next_cost != null && Number(info.stone) >= Number(info.next_cost));
        this._cardContent.removeAllChildren(true);
        this._badge = null; this._badgeSkinId = null;
        for (var i=0;i<5;i++) {
            var cardSlot = this.slot(i), x = i ? [0,349,555,762,962][i] : 132;
            var cardOwned = !i || this.isOwned(cardSlot);
            this._cards[i].setColor(i === this._selected ? cc.color.WHITE : cc.color(205,205,205));
            if (i && !cardOwned) this.art("23_lock_icon.png",x-22,735,45,56,this._cardContent);
            if (i && cardSlot && cardSlot.card && cc.spriteFrameCache.getSpriteFrame(String(cardSlot.card).replace(/^#/,""))) this.art(String(cardSlot.card).replace(/^#/,""),x-72,675,144,145,this._cardContent);
            var label = this.text(x-90, i ? 827 : 615,180,22,i ? cardSlot ? cardSlot.name : "Sắp ra mắt" : "Skin mặc định",this._cardContent);
            label.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
            var id = i ? cardSlot && cardSlot.skin_id : 0;
            if (id != null && String(info.wear) === String(id)) { this._badge = this.art("24_active_status_badge.png",x-81,850,163,44,this._cardContent); this._badgeSkinId = id; }
        }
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
