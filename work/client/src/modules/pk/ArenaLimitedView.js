if (typeof ccui === "undefined") {
    var ccui = {
        ScrollView: { create: function() { return new (typeof cc !== "undefined" && cc.Layer ? cc.Layer : Object)(); } },
        Layout: { create: function() { return new (typeof cc !== "undefined" && cc.Layer ? cc.Layer : Object)(); } }
    };
}

var ArenaModeView = BaseLayer.extend({
    ctor: function(main) {
        this._main = main;
        this._super();
    },
    initLayer: function() {
        this._super();

        // 1. Full-screen dark immersive backdrop
        var backdrop = cc.LayerColor.create(cc.color(10, 15, 25, 240), WINSIZE.width, WINSIZE.height);
        this.addChild(backdrop);

        // 2. Top Header - Positioned safely below the main scene top resource bar
        // (MainScene top bar with Ramen/Gold/Diamonds spans y = WINSIZE.height - 70 to WINSIZE.height)
        var titleY = WINSIZE.height - 95;
        var subTitleY = WINSIZE.height - 120;

        var initYellow = NumUnit.initLabelYellow || NumUnit.initLabel;
        var titleLabel = initYellow.call(NumUnit, WINSIZE.width / 2, titleY, this, 26, "CHỌN CHẾ ĐỘ ĐẤU TRƯỜNG");
        if (titleLabel && titleLabel.enableStroke) {
            titleLabel.enableStroke(cc.color(50, 25, 0), 2);
        }

        var subLabel = NumUnit.initLabel(WINSIZE.width / 2, subTitleY, this, 14, "Khẳng định danh vọng Nhẫn Giả tại các võ đài Làng Lá", cc.color(190, 215, 240));

        // Decorative underline accent
        var dividerW = 420;
        var divider = cc.LayerColor.create(cc.color(210, 165, 75, 180), dividerW, 2);
        divider.setPosition(WINSIZE.width / 2 - dividerW / 2, WINSIZE.height - 134);
        this.addChild(divider);

        // Back button to village (aligned with standard back position)
        if (NumUnit.initBtnBack) {
            NumUnit.initBtnBack(50, WINSIZE.height - 45, this, this.onClose, 3);
        }

        // 3. Ba thẻ chế độ (J462: thêm ĐẤU HẠNG — thẻ 330 rộng, cách 350)
        var cardW = 330;
        var cardH = 445;
        var cardY = (WINSIZE.height - 145) / 2 + 10;
        var leftX = WINSIZE.width / 2 - 350;
        var midX = WINSIZE.width / 2, rightX = WINSIZE.width / 2 + 350;   // thứ tự: Xếp Hạng | Đấu Hạng | Giới Hạn

        // Card 1: Classic Arena (Team 7 Banner)
        this.createModeCard(leftX, cardY, cardW, cardH, {
            bgImage: "res/background/arena_mode_classic.jpg",
            badge: "CHẾ ĐỘ TRUYỀN THỐNG",
            badgeColor: cc.color(210, 120, 20, 240),
            borderColor: cc.color(240, 180, 50, 255),
            title: "ĐẤU TRƯỜNG XẾP HẠNG",
            titleColor: cc.color(255, 225, 100),
            lines: [
                "• Đội hình 5 tướng tự do theo sở thích",
                "• Khiêu chiến leo TOP 1 - 1000 Server",
                "• Nhận Kim Cương & Điểm Đấu Trường"
            ],
            btnText: "VÀO ĐẤU TRƯỜNG",
            isLimited: false
        });

        // Card 3: Limited Arena (Forbidden Altar / Apple & Key Banner) — bên phải
        this.createModeCard(rightX, cardY, cardW, cardH, {
            bgImage: "res/background/arena_mode_limited.jpg",
            badge: "MÙA GIẢI MỚI • CẤM TƯỚNG",
            badgeColor: cc.color(190, 30, 45, 240),
            borderColor: cc.color(220, 70, 90, 255),
            title: "ĐẤU TRƯỜNG GIỚI HẠN",
            titleColor: cc.color(255, 120, 140),
            lines: [
                "• Đội hình theo Tướng Cho Phép hôm nay",
                "• Cấm tuyệt đối toàn bộ tướng ngoài danh sách",
                RuleText.fmt("• {arena_mail_hour}:00 chốt hạng, nhận Táo đổi Chìa Khóa Vàng")   // J422b: bỏ điều kiện 3 trận
            ],
            btnText: "VÀO THỬ THÁCH",
            isLimited: true
        });

        // Card 2 (J462): Đấu Hạng Nhẫn Giả — RP theo mùa, liên server — ở GIỮA
        this.createModeCard(midX, cardY, cardW, cardH, {
            bgImage: "res/ranked/mode_card.jpg", bgW: 330, bgH: 445,
            badge: "MỚI • LIÊN SERVER",
            badgeColor: cc.color(120, 50, 200, 240),
            borderColor: cc.color(190, 130, 255, 255),
            title: "ĐẤU HẠNG NHẪN GIẢ",
            titleColor: cc.color(225, 190, 255),
            lines: [
                "• Leo bậc Hạ Nhẫn → Truyền Thuyết",
                "• Cấm – Chọn đội khắc đối thủ, loạt Bo3/Bo5",
                "• Quà thăng bậc + quà cuối mùa"
            ],
            btnText: "VÀO ĐẤU HẠNG",
            isRanked: true
        });
    },
    createModeCard: function(centerX, centerY, width, height, options) {
        var self = this;
        var cardX = centerX - width / 2;
        var cardY = centerY - height / 2;

        // Outer container
        var card = cc.LayerColor.create(cc.color(15, 22, 35, 255), width, height);
        card.setPosition(cardX, cardY);
        this.addChild(card);

        // Illustration Banner Sprite
        if (typeof cc.Sprite !== "undefined" && cc.Sprite.create) {
            var banner = cc.Sprite.create(options.bgImage);
            if (!banner && typeof jsb !== "undefined") {
                banner = cc.Sprite.create("res_" + (typeof curLanguage !== "undefined" ? curLanguage : "vn") + "/" + options.bgImage);
            }
            if (banner) {
                banner.setPosition(width / 2, height / 2);
                // J462: trên web ảnh chưa nạp ⇒ width = 0 ⇒ trước đây không co, tranh tràn khỏi thẻ. Dùng cỡ GỐC đã biết.
                var natW = banner.width > 0 ? banner.width : (options.bgW || 400);
                var natH = banner.height > 0 ? banner.height : (options.bgH || 560);
                banner.setScaleX(width / natW);
                banner.setScaleY(height / natH);
                card.addChild(banner);
            }
        }

        // Bottom dark scrim overlay (for text readability)
        var scrimH = 195;
        var scrim = cc.LayerColor.create(cc.color(8, 12, 20, 235), width, scrimH);
        scrim.setPosition(0, 0);
        card.addChild(scrim);

        // Outer border highlight
        var borderTop = cc.LayerColor.create(options.borderColor, width, 3);
        borderTop.setPosition(0, height - 3);
        card.addChild(borderTop);

        var borderBottom = cc.LayerColor.create(options.borderColor, width, 3);
        borderBottom.setPosition(0, 0);
        card.addChild(borderBottom);

        var borderLeft = cc.LayerColor.create(options.borderColor, 3, height);
        borderLeft.setPosition(0, 0);
        card.addChild(borderLeft);

        var borderRight = cc.LayerColor.create(options.borderColor, 3, height);
        borderRight.setPosition(width - 3, 0);
        card.addChild(borderRight);

        // Top Badge
        var badgeW = 210;
        var badgeH = 28;
        var badgeLayer = cc.LayerColor.create(options.badgeColor, badgeW, badgeH);
        badgeLayer.setPosition(14, height - 38);
        card.addChild(badgeLayer);

        var badgeBorder = cc.LayerColor.create(cc.color(255, 255, 255, 180), badgeW, 1);
        badgeBorder.setPosition(14, height - 38);
        card.addChild(badgeBorder);

        NumUnit.initLabel(14 + badgeW / 2, height - 24, card, 12, options.badge, cc.color(255, 255, 255));

        // Mode Title
        var titleLabel = NumUnit.initLabel(width / 2, 168, card, 20, options.title, options.titleColor);
        if (titleLabel && titleLabel.enableStroke) {
            titleLabel.enableStroke(cc.color(0, 0, 0), 2);
        }

        // Divider Line
        var divider = cc.LayerColor.create(options.borderColor, width - 40, 1);
        divider.setPosition(20, 150);
        card.addChild(divider);

        // Feature bullet lines (Strictly inside card, left-aligned)
        var lineY = 126;
        for (var i = 0; i < options.lines.length; i++) {
            NumUnit.initLabel(25, lineY, card, 13, options.lines[i], cc.color(225, 235, 245), null, width - 40, 0, 0, 0.5);
            lineY -= 22;
        }

        // Action button
        var onEnterMode = function() {
            if (options.isRanked) {
                self.onClose();
                Ranked.open();
                return;
            }
            if (options.isLimited) {
                self._main.addChild(new ArenaLimitedView(self._main), tagMain.NINJA_MAIN_LAYER, self._main.popupTag);
            } else {
                self._main.addChild(new PkView(self._main), tagMain.NINJA_MAIN_LAYER, self._main.popupTag);
            }
            self.onClose();
        };

        if (NumUnit.initButtonUI && typeof UiRes !== "undefined") {
            var btn = NumUnit.initButtonUI(UiRes.button_yellow_up, UiRes.button_yellow_down, onEnterMode, this);
            btn.setPosition(width / 2, 38);
            btn.setScale(1.1);
            card.addChild(btn);

            var initYellow = NumUnit.initLabelYellow || NumUnit.initLabel;
            var btnTextLabel = initYellow.call(NumUnit, btn.x, btn.y, card, 20, options.btnText);
            if (btnTextLabel && btnTextLabel.enableStroke) {
                btnTextLabel.enableStroke(cc.color(80, 40, 0), 2);
            }
        }
    }
});

/**
 * Opponent Card in Arena Limited (matches PkFoeItemRender).
 */
// Embedded cards must not inherit BaseLayer: it adds a full-screen modal mask.
var ArenaLimitedFoeItemRender = cc.Layer.extend({
    _par: null,
    _targe: null,
    _data: null,
    _info: null,

    ctor: function(parent, targe, data, info) {
        this._super();
        this._par = parent;
        this._targe = targe;
        this._data = data;
        this._info = info;

        var bg = NumUnit.initImage(0, 0, resPlist.pvp_foe_floor, this);
        this.setContentSize(cc.size(bg.width, bg.height));

        var iconId = data.icon || 10010;
        if (data.fighter_id < 0) iconId = Number(Hero.getIconByHeroIdNQuality(iconId, 1)) || 10010;
        var foe_head = NumUnit.initImage(bg.width / 2, bg.height - 65, gamePlayer.getIcon(iconId), bg);
        foe_head.scale = 0.75;

        var frame = gamePlayer.getFrame(iconId);
        var foe_frame = NumUnit.initButtonUI(frame, frame, this.onDetial, this);
        foe_frame.setPosition(foe_head.x, foe_head.y);
        foe_frame.scale = 0.75;
        bg.addChild(foe_frame);

        var name = data.player_name || LANSTR.nonameteam || "Nhẫn giả";
        NumUnit.initLabel(foe_head.x, foe_head.y - 85, bg, 24, name);

        var level_floor = NumUnit.initImage(foe_head.x + 45, foe_head.y - 27, UiRes.team_level, bg, 1);
        NumUnit.initLabel(level_floor.width / 2, level_floor.height / 2, level_floor, 20, data.player_lv || 1);

        var img_rank = NumUnit.initImage(20, 140, resPlist.txt_rank, bg, 0, 0);
        var img_power = NumUnit.initImage(img_rank.x, img_rank.y - 35, resPlist.txt_fight_count, bg, 0, 0);
        NumUnit.initLabel(130, img_rank.y, bg, 26, data.rank, null, null, 0, 0, 0);
        NumUnit.initLabel(130, img_power.y, bg, 26, data.fight_value, null, null, 0, 0, 0);

        var foe_btn = NumUnit.initButtonUI(UiRes.button_small_up, UiRes.button_small_down, this.onPk, this);
        foe_btn.setPosition(foe_head.x, 45);
        bg.addChild(foe_btn);
        NumUnit.initLabelYellow(foe_btn.x, foe_btn.y, bg, 24, LANSTR.PkFoeItemRender_tiaozhan || "Khiêu chiến");
    },

    onPk: function() {
        if (!this._par || !this._par._info) return;
        var info = this._par._info;
        if (info.fightCount >= info.dailyFights) {
            NumUnit.prompts("Hôm nay đã hết lượt khiêu chiến!");
            return;
        }
        if (this._par.isCooling) {
            NumUnit.prompts("Đang trong thời gian chờ giữa 2 trận!");
            return;
        }

        var teamSet = new ArenaLimitedTeamSet(this._info, PkVo.TEAM_ATK, this._data, this._par);
        this._targe.addChild(teamSet, 20);
    },

    // T176: thẻ đối thủ (LimitedArenaOpponents → rowCard/npcRow) chỉ mang hero_id ⇒ dựng Hero từ đó ra cấp 1,
    // bậc thấp nhất. Đi ĐÚNG đường gốc (PkFoeItemRender.onDetial → PlayerArenaInfo; BXH Limited → info_cmd):
    // hỏi LimitedArenaPlayerInfo lấy đội thủ ĐẦY ĐỦ (cấp/bậc/sao) + chiến lực + số thắng rồi mới mở popup.
    onDetial: function() {
        var cmd = (this._data && this._data.info_cmd) || "LimitedArenaPlayerInfo";
        EventDispatcher.shared().addListener(cmd, function(c, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, cmd);
            Loading.remove();
            if (pkgReader.getPkgError(data)) { this.showDetial(null); return; } // server cũ: vẫn mở bằng dữ liệu thẻ
            var d = data.data || {};
            this.showDetial({
                def_heros: d.def_heros,
                fight_value: d.fight_value != null ? d.fight_value : this._data.fight_value,
                wins: d.win_count != null ? d.win_count : this._data.wins
            });
        }, this);
        Loading.add();
        Netty.shared().sendPackage(cmd, [this._data.fighter_id]);
    },

    showDetial: function(full) {
        var foe = this._data;
        var heroArr = [];
        var src = full && full.def_heros ? full.def_heros : foe.def_heros;
        var raw = typeof src === "string" ? JSON.parse(src || "[]") : (src || []);
        for (var k in raw) {
            var hData = raw[k];
            var hid = hData.hero_id || hData.id;
            if (Config.hero && Config.hero[hid]) {
                var hObj = new Hero(Config.hero[hid]);
                hObj.initUpdate(hData);
                heroArr.push(hObj);
            }
        }
        var detialData = {
            icon: foe.icon || 10010,
            player_name: foe.player_name || "Nhẫn giả",
            player_lv: foe.player_lv || 1,
            rank: foe.rank,
            win_count: (full && full.wins) || foe.wins || foe.win_count || 0,
            fight_value: full && full.fight_value != null ? full.fight_value : foe.fight_value,
            def_heros: heroArr
        };
        var detial = new PkFoeDetial(detialData);
        this._targe.addChild(detial, 20);
    }
});

/**
 * Team Setup Screen for Arena Limited (Defense Lineup or Attack Lineup).
 * Only heroes allowed in today's limited roster can be selected.
 * Banned heroes are clearly marked with a red "BỊ CẤM" badge and cannot be picked.
 */
var ArenaLimitedTeamSet = BaseLayer.extend({
    ctor: function(info, type, foeData, parentView) {
        this._super();
        this.size = cc.director.getWinSize();
        this._info = info;
        this._type = type;
        this._foeData = foeData;
        this._parentView = parentView;
        this._selectTab = Hero.TROOP_ALL || 0;
        this.army_arr = [];
        this._allHeroes = [];
        this._curHeroes = [];
        this.gap = 30;

        this._allowedMap = {};
        var heroIds = (info && info.heroIds) || [];
        for (var i = 0; i < heroIds.length; i++) {
            this._allowedMap[heroIds[i]] = true;
        }

        this.tabName = [
            LANSTR.PkTeamSet_tabName01 || "Tất cả",
            LANSTR.PkTeamSet_tabName02 || "Tiền bài",
            LANSTR.PkTeamSet_tabName03 || "Trung bài",
            LANSTR.PkTeamSet_tabName04 || "Hậu bài"
        ];

        this.initBg();
        this.initData();
        this.initNinja();
        this.updateArmy();

        EventDispatcher.shared().addListener(EventConst.chooseHero, function(cmd, data) {
            this.onChooseHero(data[0]);
        }, this);
    },

    initBg: function() {
        this.bg = cc.Sprite.create(MapRes.board_fight_choose);
        this.bg.anchorX = 0.5;
        this.bg.anchorY = 0.5;
        this.bg.x = this.size.width / 2 - 50;
        this.bg.y = this.size.height / 2 + 80;
        this.addChild(this.bg);

        NumUnit.initBtnBack(50, WINSIZE.height - 50, this, this.onClose);

        // Header Title & Banned Notice
        var titleStr = this._type === PkVo.TEAM_ATK ? "ĐỘI HÌNH TẤN CÔNG (ARENA LIMITED)" : "ĐỘI HÌNH PHÒNG THỦ (ARENA LIMITED)";
        NumUnit.initLabelYellow(this.bg.x, this.bg.y + this.bg.height / 2 - 25, this, 24, titleStr);
        NumUnit.initLabel(this.bg.x, this.bg.y + this.bg.height / 2 - 52, this, 18, "LƯU Ý: Tướng không nằm trong danh sách hôm nay sẽ BỊ CẤM!", cc.color(255, 120, 120));

        // Selected Army Floor
        this.army_bg = NumUnit.initImage(this.size.width / 2 - 80, 40, MapRes.board_choosed, this);
        for (var j = 0; j < 5; j++) {
            var icon_bg = NumUnit.initImage(this.army_bg.x - 275 + j * 137, 48, UiRes.kuang_ninja, this);
            icon_bg.setTag(1004 - j);
            NumUnit.initImage(icon_bg.x, 93, MapRes.board_choosed_frame, this);
        }

        // Action Button (Fight or Confirm)
        var actionBtn = null;
        if (this._type === PkVo.TEAM_ATK) {
            actionBtn = new cc.MenuItemImage(MapRes.icon_fight_up, MapRes.icon_fight_down, this.onBattleClick, this);
        } else {
            actionBtn = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, this.onConfirmDefense, this);
            NumUnit.initLabelYellow(actionBtn.width / 2, actionBtn.height / 2, actionBtn, 24, LANSTR.PkTeamSet_sure || "Xác nhận");
        }
        var menuAction = cc.Menu.create(actionBtn);
        menuAction.x = this.size.width - 130;
        menuAction.y = 80;
        this.addChild(menuAction);

        // Power Display
        this._allPower = NumUnit.initLabel(menuAction.x, 150, this, 22, (LANSTR.PkFoeDetial_power || "Lực chiến") + "\n0");
        this._allPower.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);

        // Tabs
        var table_select = cc.Menu.create();
        for (var i = 0; i < 4; i++) {
            var btn = new cc.MenuItemImage(resPlist.tap_up, resPlist.tap_up, this.onTabSelect, this);
            btn.anchorX = 1;
            btn.x = this.bg.x + this.bg.width / 2 + btn.width - 38;
            btn.y = this.bg.y + this.bg.height / 2 - 85 * (i + 1);
            btn.tag = Hero.TROOP_ALL + i;
            NumUnit.initLabelBlack(btn.width - 30, btn.height / 2, btn, 20, this.tabName[i], null, null, 0, 0, 1);
            table_select.addChild(btn);
        }
        table_select.setPosition(0, 0);
        this.addChild(table_select, 0);

        this.sprite_select = cc.Sprite.create(resPlist.tap_down);
        this.sprite_select.anchorX = 1;
        this.sprite_select.x = btn.x;
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * 1;
        this.sprite_select.txt = NumUnit.initLabelBlue(this.sprite_select.width - 30, this.sprite_select.height / 2, this.sprite_select, 20, this.tabName[0], gameColor.brown, null, 0, 0, 1);
        this.addChild(this.sprite_select, 2);

        // ScrollView
        this.scrollView = ccui.ScrollView.create();
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this.scrollView.setTouchEnabled(true);
        this.scrollView.setSize(cc.size(700, 360));
        this.scrollView.x = this.bg.x - this.scrollView.width / 2;
        this.scrollView.y = this.scrollView.height / 2 + 15;
        this.addChild(this.scrollView);

        this.armyScrollView = ccui.ScrollView.create();
        this.armyScrollView.setDirection(ccui.ScrollView.DIR_HORIZONTAL);
        this.armyScrollView.setTouchEnabled(true);
        this.armyScrollView.setAnchorPoint(cc.p(0, 0));
        this.armyScrollView.setSize(cc.size(750, 180));
        this.armyScrollView.setPosition(this.army_bg.x - this.army_bg.width / 2 + 30, this.army_bg.y - 35);
        this.addChild(this.armyScrollView);
    },

    initData: function() {
        this.army_arr = [];
        this._allHeroes = [];
        if (!this._info) return;

        var myHeroes = (gamePlayer && gamePlayer.getHeros) || [];
        for (var i = 0; i < myHeroes.length; i++) {
            var cfg = new FightHeroConfig(myHeroes[i]);
            cfg.isLimitedAllowed = !!this._allowedMap[myHeroes[i].id];
            this._allHeroes.push(cfg);
        }

        var sourceTeam = this._type === PkVo.TEAM_ATK ? (this._info.attack || []) : (this._info.defense || []);
        var teamIds = sourceTeam.map(function(h) { return h.hero_id || h.id; });

        for (var j = 0; j < teamIds.length; j++) {
            for (var k = 0; k < this._allHeroes.length; k++) {
                if (this._allHeroes[k].id === teamIds[j] && this._allHeroes[k].isLimitedAllowed) {
                    this._allHeroes[k].isChosen = true;
                    this.army_arr.push(this._allHeroes[k]);
                    break;
                }
            }
        }
        if (this.army_arr.length > 5) this.army_arr = this.army_arr.slice(0, 5);
        this.onArmySort();
    },

    initNinja: function() {
        this._curHeroes = [];
        for (var i = 0; i < this._allHeroes.length; i++) {
            var heroCfg = this._allHeroes[i];
            if ((this._selectTab === Hero.TROOP_ALL) || (this._selectTab === heroCfg.hero.type)) {
                this._curHeroes.push(heroCfg);
            }
        }

        // Sort: Allowed heroes first, then quality, level, id
        this._curHeroes.sort(function(a, b) {
            if (a.isLimitedAllowed !== b.isLimitedAllowed) {
                return a.isLimitedAllowed ? -1 : 1;
            }
            if (a.quality !== b.quality) return b.quality - a.quality;
            if (a.level !== b.level) return b.level - a.level;
            return a.hero.id - b.hero.id;
        });

        this.scrollView.removeAllChildren();
        var innerWidth = this.scrollView.width;
        var innerHeight = (Math.floor(this._curHeroes.length / 5) + 1) * (100 + this.gap);
        this.scrollView.setInnerContainerSize(cc.size(innerWidth, innerHeight));

        for (var j = 0; j < this._curHeroes.length; j++) {
            var item = new FightEmbattleHeroItem(this._curHeroes[j]);
            var posX = innerWidth / 2 - (item.width + this.gap) * (2 - j % 5);
            var posY = this.scrollView.getInnerContainerSize().height - item.height / 2 - (item.height + this.gap) * Math.floor(j / 5) - this.gap / 2;
            item.setPosition(cc.p(posX, posY));

            // If hero is banned today, add dark overlay and red BỊ CẤM tag
            if (!this._curHeroes[j].isLimitedAllowed) {
                var banOverlay = cc.LayerColor.create(cc.color(20, 0, 0, 160), item.width, item.height);
                banOverlay.setPosition(0, 0);
                item.addChild(banOverlay, 5);

                var banTag = NumUnit.initLabel(item.width / 2, item.height / 2, item, 20, "BỊ CẤM", cc.color(255, 60, 60));
                banTag.setLocalZOrder(6);
            }

            this.scrollView.addChild(item);
        }
    },

    onTabSelect: function(btn) {
        if (this._selectTab === btn.tag) return;
        this._selectTab = btn.tag;
        this.initNinja();
        this.sprite_select.y = this.bg.y + this.bg.height / 2 - 85 * (this._selectTab + 1);
        this.sprite_select.txt.setString(this.tabName[this._selectTab]);
    },

    onChooseHero: function(data) {
        if (!this._allowedMap[data.hero.id]) {
            NumUnit.prompts("Tướng " + (data.hero.name || "") + " đang bị CẤM trong Arena Limited hôm nay!");
            return;
        }

        for (var i = 0; i < this.army_arr.length; i++) {
            if (this.army_arr[i].hero.id === data.hero.id) {
                data.isChosen = false;
                this.army_arr.splice(i, 1);
                this.onArmySort();
                this.updateArmy();
                EventDispatcher.shared().dispatchEvent(EventConst.updateHeroChoosedStatus, [data]);
                return;
            }
        }

        if (this.army_arr.length >= 5) {
            NumUnit.prompts("Chỉ chọn tối đa 5 tướng!");
            return;
        }

        data.isChosen = true;
        this.army_arr.push(data);
        this.onArmySort();
        this.updateArmy();
        EventDispatcher.shared().dispatchEvent(EventConst.updateHeroChoosedStatus, [data]);
    },

    onArmySort: function() {
        this.army_arr.sort(function(a, b) {
            var skillA = Config.skill[a.hero.id];
            var skillB = Config.skill[b.hero.id];
            var ptA = skillA ? skillA.getValByKey("target_point") : 0;
            var ptB = skillB ? skillB.getValByKey("target_point") : 0;
            if (ptA !== ptB) return ptA - ptB;
            return a.hero.id - b.hero.id;
        });
    },

    updateArmy: function() {
        this.armyScrollView.removeAllChildren();
        var power = 0;
        for (var i = 0; i < this.army_arr.length; i++) {
            var item = new EmbattleHeroItemRender();
            item.setData(this.army_arr[i]);
            item.setAnchorPoint(cc.p(0, 0.5));
            item.x = 8 + (4 - i) * 137;
            item.y = this.armyScrollView.height / 2;
            this.armyScrollView.addChild(item);
            power += this.army_arr[i].origin ? this.army_arr[i].origin.getPower() : 0;
        }
        this._allPower.setString((LANSTR.PkFoeDetial_power || "Lực chiến") + "\n" + power);
    },

    onConfirmDefense: function() {
        if (this.army_arr.length <= 0) {
            NumUnit.prompts("Vui lòng chọn ít nhất 1 tướng phòng thủ!");
            return;
        }
        var ids = this.army_arr.map(function(h) { return h.id; });
        var self = this;
        Loading.add();
        EventDispatcher.shared().addListener("LimitedArenaLineup", function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(self, "LimitedArenaLineup");
            Loading.remove();
            if (pkgReader.getPkgError(data)) {
                NumUnit.prompts("Không thể lưu đội hình phòng thủ!");
                return;
            }
            if (self._parentView) {
                self._parentView._info = data.data;
                self._parentView.updateDefTeam();
            }
            NumUnit.prompts("Đã lưu đội hình thủ thành công!");
            self.onClose();
        }, this);

        Netty.shared().sendPackage("LimitedArenaLineup", ["defense", ids.join(","), this._info.day, this._info.revision]);
    },

    onBattleClick: function() {
        if (this.army_arr.length <= 0) {
            NumUnit.prompts(LANSTR.PkTeamSet_choosehero || "Vui lòng chọn tướng chiến đấu!");
            return;
        }
        var self = this;
        var ids = this.army_arr.map(function(h) { return h.id; });

        Loading.add();
        // 1. Save attack lineup
        EventDispatcher.shared().addListener("LimitedArenaLineup", function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(self, "LimitedArenaLineup");
            if (pkgReader.getPkgError(data)) {
                Loading.remove();
                NumUnit.prompts("Đội hình tấn công không hợp lệ!");
                return;
            }
            if (self._parentView) self._parentView._info = data.data;

            // 2. Send fight request
            EventDispatcher.shared().addListener("LimitedArenaFight", function(fCmd, fData) {
                EventDispatcher.shared().removeListenerByDelgate(self, "LimitedArenaFight");
                Loading.remove();
                if (pkgReader.getPkgError(fData)) {
                    NumUnit.prompts("Không thể thực hiện khiêu chiến!");
                    return;
                }
                var result = fData.data;
                self.onClose();

                if (self._parentView) {
                    self._parentView._info.rank = result.newRank;
                    self._parentView._info.fightCount++;
                    // 22/11: trận dùng lượt ĐÃ MUA (sau lượt miễn phí) không có thời gian chờ — như server
                    var pi = self._parentView._info;
                    pi.lastFightTime = pi.fightCount > (pi.freeFights || 5) ? 0 : Math.floor(Date.now() / 1000);
                    self._parentView._lastResult = { result: result, foe: self._foeData };
                    self._parentView.refresh();
                }

                // Play live fight replay
                try {
                    var replay = getVideoBattleRecData(result.fight_data);
                    if (!replay || typeof replay.bm !== "string") throw new Error("Bad replay");
                    var bm = BattleModle.getModleFromString(replay.bm.split(","));
                    bm.replaydata = new ReplayData(bm);
                    bm.replaydata.data = replay;
                    bm.result = replay.result;
                    bm.atk_name = gamePlayer.team_name;
                    bm.atk_lv = gamePlayer.team_lv;
                    bm.def_name = self._foeData.player_name || "Arena Limited";
                    bm.def_lv = self._foeData.player_lv || 1;
                    bm.isAttackAvatar = true;
                    bm.arenaFoeId = self._foeData.fighter_id;
                    bm.arenaSeed = result.seed;
                    bm.arenaSettled = true;
                    bm.arenaReward = result.reward || {};
                    bm.resetForReplay();

                    var bg = Cache.pkBg || "res/background/bg_1001.jpg";
                    var resources = NumUnit.prepareLoadingRes([bm]).concat(res_fight).concat([bg]);
                    Loading.loadRes(resources, function() {
                        var scene = new ReplayScene();
                        scene.setReplayData(bg, bm, true, []);
                        cc.director.runScene(scene);
                    });
                } catch (e) {
                    NumUnit.prompts((result.isWin ? "CHIẾN THẮNG!" : "THẤT BẠI!") + " Hạng: " + result.newRank);
                }
            }, self);

            Netty.shared().sendPackage("LimitedArenaFight", [self._foeData.fighter_id, self._info.day, self._info.revision]);
        }, this);

        Netty.shared().sendPackage("LimitedArenaLineup", ["attack", ids.join(","), this._info.day, this._info.revision]);
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});

/**
 * Banned & Allowed Heroes Notice Popup (Modal dialog).
 */
var ArenaLimitedHeroPopup = BaseLayer.extend({
    ctor: function(info) {
        this._super();
        this._info = info;
        this.initBg();
    },
    initBg: function() {
        var scrollBg = NumUnit.initScale9Sprite(0, 0, 780, 520, null, 2);
        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, scrollBg, this);

        NumUnit.initLabelYellow(bg.width / 2, bg.height - 40, bg, 28, "TƯỚNG GIỚI HẠN & CẤM HÔM NAY");
        NumUnit.initBtnClose(bg.width - 25, bg.height - 25, bg, this.onClose, 10, this);

        var dateStr = (this._info && this._info.day) || "";
        NumUnit.initLabel(bg.width / 2, bg.height - 75, bg, 20, dateStr + " • Lượt & thưởng: mỗi ngày • BXH: theo kỳ", cc.color(255, 215, 120));

        var notice = NumUnit.initLabel(bg.width / 2, bg.height - 110, bg, 18, "Chỉ các tướng dưới đây được phép thi đấu hôm nay. Tất cả các tướng khác BỊ CẤM!", cc.color(240, 240, 240));
        notice.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);

        var heroes = (this._info && this._info.heroes) || [];
        var scrollW = bg.width - 40;
        var scrollH = bg.height - 180;
        var scrollView = ccui.ScrollView.create();
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scrollView.setTouchEnabled(true);
        scrollView.setSize(cc.size(scrollW, scrollH));
        scrollView.setPosition(20, 50);

        var cols = 5;
        var itemW = 140, itemH = 130;
        var rows = Math.ceil(heroes.length / cols);
        var totalH = Math.max(scrollH, rows * itemH + 20);
        scrollView.setInnerContainerSize(cc.size(scrollW, totalH));

        for (var i = 0; i < heroes.length; i++) {
            var h = heroes[i];
            var col = i % cols;
            var row = Math.floor(i / cols);
            var x = 80 + col * (scrollW / cols);
            var y = totalH - 70 - row * itemH;

            var head = NumUnit.initImage(x, y + 15, "#head_" + Hero.getIconByHeroIdNQuality(h.id, 1) + ".jpg", scrollView);
            var quality = (Config.hero && Config.hero[h.id] && Config.hero[h.id].quality) || 1;
            NumUnit.initImage(x, y + 15, "#head_quality_" + quality + ".png", scrollView);

            var nameLabel = NumUnit.initLabel(x, y - 35, scrollView, 17, h.name || String(h.id));
            nameLabel.setDimensions(cc.size(130, 22));
            nameLabel.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);

            if (h.owned) {
                NumUnit.initLabel(x, y - 55, scrollView, 16, "ĐÃ SỞ HỮU", cc.color(100, 255, 100));
            } else {
                NumUnit.initLabel(x, y - 55, scrollView, 16, "CHƯA CÓ", cc.color(180, 180, 180));
            }
        }
        bg.addChild(scrollView);

        NumUnit.initLabel(bg.width / 2, 25, bg, 17, RuleText.fmt("Chốt hạng {arena_mail_hour}:00 mỗi ngày, Táo gửi qua Thư theo hạng • {apples_per_key} Táo = {keys_per_exchange} Key Vàng"), cc.color(255, 205, 100));
    }
});

/**
 * Rules and Explanation for Arena Limited.
 */
var ArenaLimitedExplain = BaseLayer.extend({
    ctor: function() {
        this._super();
        this.initBg();
    },
    initBg: function() {
        var scrollBg = NumUnit.initScale9Sprite(0, 0, 720, 500, null, 2);
        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, scrollBg, this);

        NumUnit.initLabelYellow(bg.width / 2, bg.height - 40, bg, 28, "THỂ LỆ ĐẤU TRƯỜNG GIỚI HẠN");
        NumUnit.initBtnClose(bg.width - 25, bg.height - 25, bg, this.onClose, 10, this);

        var rules = [
            "1. TƯỚNG GIỚI HẠN: Danh sách tướng áp dụng theo chu kỳ do admin cấu hình. Tất cả các tướng ngoài danh sách đều BỊ CẤM.",
            RuleText.fmt("2. ĐỘI HÌNH: Người chơi xếp đội công và đội thủ từ các tướng sở hữu nằm trong danh sách hôm nay (tối đa {limited_team} tướng)."),
            RuleText.fmt("3. LƯỢT ĐẤU: Mỗi ngày có {limited_daily} lượt đấu miễn phí. Giãn cách thời gian giữa 2 trận là {limited_cd_min} phút."),
            RuleText.fmt("4. RESET: BXH và đội hình chỉ reset khi sang kỳ mới (mỗi {limited_cycle}). Lượt đấu, lượt mua và thời gian chờ reset lúc 00:00 UTC+7 mỗi ngày."),
            RuleText.fmt("5. PHẦN THƯỞNG TÁO: {arena_mail_hour}:00 mỗi ngày (cùng giờ Đấu trường) tổng kết BXH và gửi Táo qua Thư theo hạng lúc chốt — không cần đánh đủ số trận (Hạng càng cao nhận càng nhiều)."),
            RuleText.fmt("6. ĐỔI KEY VÀNG: Thu thập {apples_per_key} Táo Đỏ để đổi {keys_per_exchange} Key Vàng trong mục Sự Kiện Đổi Thưởng!")
        ];

        var startY = bg.height - 85;
        for (var i = 0; i < rules.length; i++) {
            var lbl = NumUnit.initLabel(40, startY - i * 62, bg, 18, rules[i], cc.color(235, 240, 250), null, 0, 0, 0);
            lbl.setDimensions(cc.size(bg.width - 80, 60));
        }
    }
});

/**
 * Arena Limited Rankings View (matches PkRankView).
 */
var ArenaLimitedRankView = BaseLayer.extend({
    ctor: function(targe) {
        this._super();
        this._targe = targe;
        this._ranks = [];
        this._itemH = 106;
        this.gap = 8;

        var scrollBg = this.scrollBg = cc.Sprite.create(resPlist.shop_mainpanel);
        scrollBg.x = WINSIZE.width / 2;
        scrollBg.y = WINSIZE.height / 2 - 30;
        this.addChild(scrollBg);

        NumUnit.initImage(scrollBg.width / 2 - 185, scrollBg.height - 27, resPlist.pvp_rank_title, scrollBg);
        NumUnit.initLabelYellow(scrollBg.width / 2 + 40, scrollBg.height - 27, scrollBg, 22, "BXH ĐẤU TRƯỜNG GIỚI HẠN");

        this.scroll_W = scrollBg.width - 40;
        this.scroll_H = scrollBg.height - 90;

        NumUnit.initBtnClose(scrollBg.x + scrollBg.width / 2 - 10, scrollBg.y + scrollBg.height / 2 - 10, this, this.onClose);
        this.loadRanks();
    },
    loadRanks: function() {
        var self = this;
        Loading.add();
        EventDispatcher.shared().addListener("LimitedArenaRank", function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(self, "LimitedArenaRank");
            Loading.remove();
            if (pkgReader.getPkgError(data)) return;
            var ranks = data.data.ranks || [];
            self._ranks = [];
            for (var i = 0; i < ranks.length; i++) {
                var foe = ranks[i];
                var pkVo = new PkVo(foe);
                pkVo.rank = foe.rank;
                pkVo.fighter_id = foe.fighter_id;
                pkVo.fight_value = foe.fight_value;
                pkVo.player_name = foe.player_name;
                pkVo.player_lv = foe.player_lv;
                pkVo.icon = foe.fighter_id < 0 ? (Number(Hero.getIconByHeroIdNQuality(foe.icon, 1)) || 10010) : (foe.icon || 10010);
                self._ranks.push(pkVo);
            }
            self.initScroll();
        }, this);
        Netty.shared().sendPackage("LimitedArenaRank", []);
    },
    initScroll: function() {
        var len = this._ranks.length;
        if (len <= 0) return;
        var all_itemH = (this._itemH + this.gap) * len;
        if (all_itemH < this.scroll_H) all_itemH = this.scroll_H;

        this.scrollView = ccui.ScrollView.create();
        for (var i = 0; i < len; i++) {
            var item = new PkRankItemRender(this, this._ranks[i]);
            item.setPosition((this.scroll_W - item.width) / 2, all_itemH - this._itemH - (this._itemH + this.gap) * i);
            this.scrollView.addChild(item);
        }
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this.scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        this.scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_itemH));
        this.scrollView.setPosition(this.scrollBg.x - this.scrollBg.width / 2 + 20, this.scrollBg.y - this.scrollBg.height / 2 + 20);
        this.addChild(this.scrollView, 2);
    }
});

/**
 * Arena Limited Battle History View (matches PkFightNotes).
 */
var ArenaLimitedFightNotes = BaseLayer.extend({
    ctor: function() {
        this._super();
        this._itemH = 106;
        this.gap = 8;
        this.initBg();
        this.loadHistory();
    },
    initBg: function() {
        var scrollBg = this.scrollBg = cc.Sprite.create(resPlist.shop_mainpanel);
        scrollBg.x = WINSIZE.width / 2;
        scrollBg.y = WINSIZE.height / 2;
        this.addChild(scrollBg);

        NumUnit.initImage(scrollBg.width / 2, scrollBg.height - 27, resPlist.pvp_note_title, scrollBg);
        // T180: ảnh pvp_note_title đã in sẵn chữ "Lịch sử" ⇒ không chồng label lên.

        this.scroll_W = scrollBg.width - 40;
        this.scroll_H = scrollBg.height - 90;

        NumUnit.initBtnClose(scrollBg.x + scrollBg.width / 2 - 10, scrollBg.y + scrollBg.height / 2 - 10, this, this.onClose);
    },
    loadHistory: function() {
        var self = this;
        Loading.add();
        EventDispatcher.shared().addListener("LimitedArenaHistory", function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(self, "LimitedArenaHistory");
            Loading.remove();
            if (pkgReader.getPkgError(data)) return;
            var history = data.data.history || [];
            self.initScroll(history);
        }, this);
        Netty.shared().sendPackage("LimitedArenaHistory", []);
    },
    initScroll: function(history) {
        var len = history.length;
        if (len <= 0) return;
        var all_itemH = (this._itemH + this.gap) * len;
        if (all_itemH < this.scroll_H) all_itemH = this.scroll_H;

        this.scrollView = ccui.ScrollView.create();
        for (var i = 0; i < len; i++) {
            var row = history[i];
            var item = this.createHistoryItem(row);
            item.setPosition((this.scroll_W - item.width) / 2, all_itemH - this._itemH - (this._itemH + this.gap) * i);
            this.scrollView.addChild(item);
        }
        this.scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this.scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        this.scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_itemH));
        this.scrollView.setPosition(this.scrollBg.x - this.scrollBg.width / 2 + 20, this.scrollBg.y - this.scrollBg.height / 2 + 20);
        this.addChild(this.scrollView, 2);
    },
    // T179: dòng chiến báo = ĐÚNG PkNotesItemRender của Đấu trường thường (tên/cấp/avatar đối thủ, thắng/thua,
    // nút chia sẻ → PkSharePopup/chat, nút xem lại → GetChatFightData [id]) + nhãn vai & hạng mới ở khoảng trống.
    createHistoryItem: function(row) {
        var d = {};
        for (var k in row) d[k] = row[k];
        var res = row.result || {};
        var legacy = !d.atk_name && !d.def_name;           // dòng cũ (trước T179) thiếu tên đối thủ
        if (legacy) { d.def_name = "?"; d.atk_name = "?"; d.def_lv = d.atk_lv = 0; }
        if (d.is_atk_win === undefined) d.is_atk_win = (res.isWin === 1 || res.isWin === true) ? 1 : 0;
        var vo = new PkNoteVo(d);
        if (legacy) vo.is_win = (res.isWin === 1 || res.isWin === true) ? 1 : -1;
        var item = new PkNotesItemRender(vo, this);
        var asAtk = Netty.isHistoryAttacker(vo);
        var rankStr = res.newRank ? ("Hạng " + res.newRank) : (d.day || "");
        NumUnit.initLabel(525, 24, item, 22, (asAtk ? "Tấn công" : "Phòng thủ") + "  ·  " + rankStr,
            asAtk ? cc.color(255, 205, 120) : cc.color(150, 210, 255));
        return item;
    }
});

/**
 * Apple Exchange Notice Popup.
 */
var ArenaLimitedExchangePopup = BaseLayer.extend({
    ctor: function() {
        this._super();
        this.initBg();
    },
    initBg: function() {
        var scrollBg = NumUnit.initScale9Sprite(0, 0, 640, 420, null, 2);
        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, scrollBg, this);

        NumUnit.initLabelYellow(bg.width / 2, bg.height - 40, bg, 28, "ĐỔI THƯỞNG TÁO ĐỎ");
        NumUnit.initBtnClose(bg.width - 25, bg.height - 25, bg, this.onClose, 10, this);

        NumUnit.initLabel(bg.width / 2, bg.height - 90, bg, 22, RuleText.fmt("Sự kiện: {apples_per_key} Táo Đỏ = {keys_per_exchange} Key Vàng"), cc.color(255, 215, 120));

        NumUnit.initLabel(bg.width / 2, bg.height * 0.52, bg, 20, "Táo Đỏ (#10150)  ➔  Key Vàng (#10430)", cc.color(255, 220, 150));

        var note = NumUnit.initLabel(bg.width / 2, bg.height * 0.32, bg, 18, RuleText.fmt("Phần thưởng Táo được phát tự động qua THƯ lúc {arena_mail_hour}:00 mỗi ngày\n(theo hạng lúc tổng kết, không cần đánh đủ số trận).\nVui lòng vào mục SỰ KIỆN để tiến hành đổi Key Vàng!"), cc.color(200, 220, 240));
        note.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        note.setDimensions(cc.size(540, 70));

        var btn = new cc.MenuItemImage(UiRes.button_yellow_up, UiRes.button_yellow_down, function() {
            NumUnit.prompts("Vui lòng vào mục 'SỰ KIỆN' trên màn hình chính để đổi Key Vàng!");
            this.onClose();
        }, this);
        btn.setPosition(bg.width / 2, 45);
        NumUnit.initLabelYellow(btn.width / 2, btn.height / 2, btn, 22, "Vào Sự Kiện Đổi");
        var menu = cc.Menu.create(btn);
        menu.setPosition(0, 0);
        bg.addChild(menu);
    }
});

/**
 * Main Arena Limited Layer.
 * Full visual parity with PkView, complete with banned hero notice banner,
 * 3 opponent cards, defense lineup, rank, daily limit & cooldown.
 */
var ArenaLimitedView = BaseLayer.extend({
    _bg: null,
    _targe: null,
    _myPkData: null,
    _foeItem: null,
    _foeData: null,
    _def_team: null,
    _def_menu: null,

    _txt_rank_my: null,
    _txt_power: null,
    isCooling: false,

    _txt_remain: null,
    _txt_times: null,
    _txt_time_cold: null,

    _info: null,
    _pending: false,
    _message: "",
    _lastResult: null,

    // Test-runner compatibility properties
    _tab: "heroes",
    _side: "attack",
    _selected: [],
    _page: 0,
    _rows: [],

    ctor: function(targe) {
        this.onEase = false;
        this._super();
        this._targe = targe;
        MAINSCENE.currentViewStatus = MAINSCENE.ARENA_LIMITED_VIEW;
        this._foeItem = [];
        this._foeData = [];
        this._def_team = [];
    },

    addRes: function() {
        this._super(res_pk);
    },

    initLayer: function() {
        this._super();
        var bg = this._bg = NumUnit.initImage(WINSIZE.width / 2, WINSIZE.height / 2 - 20, MapRes.Map_fightgo_bg, this);
        NumUnit.initImage(bg.width / 2, bg.height - 170, MapRes.intro_bg, bg, 1);
        NumUnit.initBtnBack(50, WINSIZE.height - 50, this, this.onClose, 3);

        this.refresh();
    },

    finishLoading: function() {
        if (this._loadingRequest && typeof Loading !== "undefined" && Loading.remove) Loading.remove();
        this._loadingRequest = false;
    },

    request: function(cmd, args, callback) {
        if (this._pending) return;
        var self = this;
        this._pending = true;
        this._message = "Đang xử lý…";
        this._loadingRequest = true;
        if (typeof Loading !== "undefined" && Loading.add) Loading.add();
        var fail = function(message) {
            self._message = message;
            if (typeof NumUnit !== "undefined" && NumUnit.prompts) NumUnit.prompts(message);
            if (self.render) self.render();
        };
        var timeout = function() {
            EventDispatcher.shared().removeListenerByDelgate(self, cmd);
            self._pending = false;
            self.finishLoading();
            fail("Chưa nhận được kết quả. Tải lại để kiểm tra trước khi đấu tiếp.");
        };
        this.scheduleOnce(timeout, 30);
        EventDispatcher.shared().addListener(cmd, function(_cmd, packet) {
            EventDispatcher.shared().removeListenerByDelgate(self, cmd);
            self.unschedule(timeout);
            self._pending = false;
            self.finishLoading();
            if (pkgReader.getPkgError(packet)) {
                fail("Không thể tải dữ liệu Arena Limited. Hãy thử lại hoặc kiểm tra backend.");
                return;
            }
            self._message = "";
            try {
                callback.call(self, packet.data);
                if (self.render) self.render();
            } catch (error) {
                self.finishLoading();
                if (typeof cc !== "undefined" && cc.log) cc.log("Arena Limited " + cmd + ": " + error);
                fail("Không thể hiển thị Arena Limited. Hãy tải lại và kiểm tra bản cập nhật.");
            }
        }, this);
        try { Netty.shared().sendPackage(cmd, args); }
        catch (error) { self.unschedule(timeout); timeout(); }
    },

    refresh: function() {
        var self = this;
        this.request("LimitedArenaInfo", [], function(data) {
            self._info = data;
            self._selected = self.ids(data[self._side] || data.attack);

            if (self._bg) {
                self.initBg();
                self.updateDefTeam();
                self.refreshOpponents();
            }
        });
    },

    initBg: function() {
        if (!this._bg || !this._info) return;

        // Clean any previously created dynamic views in this._bg
        if (this._dynamicLayer) {
            this._dynamicLayer.removeFromParent();
            this._dynamicLayer = null;
        }

        var layer = this._dynamicLayer = new cc.Layer();
        this._bg.addChild(layer, 2);

        // Defense Team Label & Combat Power
        NumUnit.initImage(25, this._bg.height - 70, resPlist.txt_def_team, layer, 2, 0);
        var txt_power = NumUnit.initImage(this._bg.width - 180, this._bg.height - 40, resPlist.txt_fight_count, layer, 2, 0);
        this._txt_power = NumUnit.initLabel(txt_power.x + txt_power.width + 3, txt_power.y - 1, layer, 28, "0", null, null, 0, 0, 0);

        // Adjust Defense Team Button
        var btn_team_change = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onTeamChange, this);
        btn_team_change.setPosition(this._bg.width - 100, this._bg.height - 95);
        NumUnit.initLabelYellow(btn_team_change.width / 2, btn_team_change.height / 2, btn_team_change, 24, LANSTR.PkView_tiaozheng || "Điều chỉnh");

        // My Rank Section (Middle)
        var txt_rank_my = NumUnit.initImage(25, this._bg.height - 170, resPlist.txt_rank_my, layer, 2, 0);
        if (this._info.rank > 0) {
            this._txt_rank_my = NumUnit.initLabelBMF(txt_rank_my.x + 120, txt_rank_my.y + 15, layer, 24, this._info.rank, font.font_rank_fnt, 0);
        } else {
            this._txt_rank_my = NumUnit.initLabel(txt_rank_my.x + 130, txt_rank_my.y + 15, layer, 22, "Chưa xếp hạng", cc.color(255, 205, 120));
        }

        // Control Buttons in Middle
        var btn_explain = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onExplain, this);
        btn_explain.setPosition(345, txt_rank_my.y);
        NumUnit.initLabelYellow(btn_explain.width / 2, btn_explain.height / 2, btn_explain, 22, "Thể lệ");

        var btn_banned = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onHeroPopup, this);
        btn_banned.setPosition(btn_explain.x + 125, txt_rank_my.y);
        NumUnit.initLabelYellow(btn_banned.width / 2, btn_banned.height / 2, btn_banned, 22, "Tướng cấm");

        var btn_rank = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onPkRank, this);
        btn_rank.setPosition(btn_banned.x + 125, txt_rank_my.y);
        NumUnit.initLabelYellow(btn_rank.width / 2, btn_rank.height / 2, btn_rank, 22, "Xếp hạng");

        var btn_fight_notes = new cc.MenuItemImage(UiRes.button_small_up, UiRes.button_small_down, this.onFightNotes, this);
        btn_fight_notes.setPosition(btn_rank.x + 125, txt_rank_my.y);
        NumUnit.initLabelYellow(btn_fight_notes.width / 2, btn_fight_notes.height / 2, btn_fight_notes, 22, "Chiến báo");

        // Remaining Battles & Refresh Opponents (Bottom-Left)
        this._txt_remain = NumUnit.initImage(120, 290, resPlist.txt_last_time, layer);
        var remCount = Math.max(0, this._info.dailyFights - this._info.fightCount);
        this._txt_times = NumUnit.initLabelTwoColor(this._txt_remain.x - 15, this._txt_remain.y - 60, layer, 26, remCount, cc.color.WHITE, "/" + this._info.dailyFights, cc.color.WHITE);

        this._txt_time_cold = NumUnit.initLabel(this._txt_remain.x, this._txt_remain.y - 105, layer, 20, "Chờ hồi chiêu", cc.color.RED);
        this._txt_time_cold.visible = false;

        var btn_change = new cc.MenuItemImage(UiRes.button_yellow_up, UiRes.button_yellow_down, this.onChange, this);
        btn_change.setPosition(120, 75);
        NumUnit.initLabelYellow(btn_change.width / 2, btn_change.height / 2, btn_change, 24, LANSTR.PkView_change || "Đổi đối thủ");

        var btn_clear = this._btn_clear_cd = new cc.MenuItemImage(UiRes.button_yellow_up, UiRes.button_yellow_down, this.onClearCooldown, this);
        btn_clear.setPosition(120, 145);
        btn_clear.scale = 0.85;
        NumUnit.initLabelYellow(btn_clear.width / 2, btn_clear.height / 2, btn_clear, 19, "Xóa CD · " + this._info.clearCooldownCost + " KC");
        var btn_buy = this._btn_buy_fights = new cc.MenuItemImage(UiRes.button_yellow_up, UiRes.button_yellow_down, this.onBuyFights, this);
        btn_buy.setPosition(120, 145);
        btn_buy.scale = 0.85;
        btn_buy.visible = this._info.fightCount >= this._info.dailyFights;
        btn_buy.setEnabled(!!this._info.buyAvailable);
        NumUnit.initLabelYellow(btn_buy.width / 2, btn_buy.height / 2, btn_buy, 18, this._info.buyAvailable ? ("Mua " + this._info.buyFights + " lượt · " + this._info.buyPrice + " KC") : "Hết lượt mua / VIP");
        var menu = cc.Menu.create(btn_team_change, btn_explain, btn_banned, btn_rank, btn_fight_notes, btn_change, btn_clear, btn_buy);
        menu.setPosition(0, 0);
        layer.addChild(menu, 3);

        // Banned Notice Banner Bar
        var heroes = this._info.heroes || [];
        var allowedNames = heroes.map(function(h) { return h.name; });
        var tickerText = "Chỉ được dùng tướng trong danh sách hôm nay. Bấm Tướng cấm để xem.";
        var banner = NumUnit.initLabel(this._bg.width / 2, this._bg.height - 212, layer, 18, tickerText, cc.color(255, 215, 140));
        banner.setDimensions(cc.size(this._bg.width - 60, 44));

        this.checkCooldown();
    },

    checkCooldown: function() {
        this.isCooling = false;
        if (this._btn_clear_cd) this._btn_clear_cd.visible = false;
        var info = this._info;
        if (!info) return;

        var now = Math.floor(Date.now() / 1000);
        var diff = now - info.lastFightTime;
        if (info.fightCount < info.dailyFights && info.fightCount > 0 && diff < info.cooldown) {
            this.isCooling = true;
            if (this._btn_clear_cd) this._btn_clear_cd.visible = true;
            this.schedule(this.timeRunning, 1.0);
        } else {
            this.unschedule(this.timeRunning);
            if (this._txt_time_cold) this._txt_time_cold.visible = false;
        }
    },

    onClearCooldown: function() {
        var info = this._info;
        this.request("LimitedArenaClearCD", [info.day, info.revision, info.lastFightTime], function(data) {
            this._info = data; this.initBg(); this.updateDefTeam();
            NumUnit.prompts("Đã xóa thời gian chờ.");
        });
    },

    onBuyFights: function() {
        var info = this._info;
        this.request("LimitedArenaBuyFights", [info.day, info.revision, info.buyCount], function(data) {
            this._info = data; this.initBg(); this.updateDefTeam();
            NumUnit.prompts("Đã mua thêm lượt Arena Limited.");
        });
    },

    timeRunning: function() {
        if (!this._info) return;
        var now = Math.floor(Date.now() / 1000);
        var diff = now - this._info.lastFightTime;
        var rem = this._info.cooldown - diff;
        if (rem > 0) {
            if (this._txt_time_cold) {
                this._txt_time_cold.setString("Chờ " + NumUnit.getTimeString(rem));
                this._txt_time_cold.visible = true;
            }
        } else {
            this.unschedule(this.timeRunning);
            if (this._txt_time_cold) this._txt_time_cold.visible = false;
            this.isCooling = false;
            if (this._btn_clear_cd) this._btn_clear_cd.visible = false;
        }
    },

    updateDefTeam: function() {
        if (!this._bg || !this._info) return;
        for (var j in this._def_team) {
            if (this._def_team[j]) this._def_team[j].removeFromParent();
        }
        this._def_team = [];
        if (this._def_menu) this._def_menu.removeFromParent();
        this._def_menu = cc.Menu.create();
        this._def_menu.setPosition(0, 0);
        var team = this._info.defense || [];
        for (var idx = 0; idx < 5; idx++) {
            var x = 200 + idx * 122, y = this._bg.height - 75;
            var hero = team[idx];
            if (hero) {
                var quality = hero.quality || 1;
                var icon = Hero.getIconByHeroIdNQuality(hero.hero_id || hero.id, quality);
                var portrait = this._def_team[idx] = NumUnit.initImage(x, y, "#head_" + icon + ".jpg", this._bg, 3);
                portrait.scale = 1;
                var frame = new cc.MenuItemImage("#head_quality_" + quality + ".png", "#head_quality_" + quality + ".png", this.onTeamChange, this);
                frame.setPosition(x, y);
                frame.scale = 1;
                this._def_menu.addChild(frame);
            } else {
                this._def_team[idx] = null;   // T307 (người dùng 19/11): ô thủ trống không vẽ khung gạch kuang_ninja
            }
        }
        this._bg.addChild(this._def_menu, 4);
        // Server computes power from the authoritative combat snapshot. Rebuilding
        // client Hero objects from this numeric transport format produces NaN.
        var power = Number(this._info.defensePower);
        if (this._txt_power) this._txt_power.setString(isFinite(power) && power >= 0 ? Math.floor(power) : 0);
    },

    refreshOpponents: function() {
        var self = this;
        this.request("LimitedArenaOpponents", [], function(data) {
            self._foeData = data.fighters || [];
            self.updateFoeData();
        });
    },

    updateFoeData: function() {
        if (!this._bg) return;

        for (var i = 0; i < 3; i++) {
            if (this._foeItem[i]) {
                this._foeItem[i].removeFromParent();
                this._foeItem[i] = null;
            }
            if (this._foeData && this._foeData[i]) {
                this._foeItem[i] = new ArenaLimitedFoeItemRender(this, this._targe, this._foeData[i], this._info);
                this._foeItem[i].setPosition(340 + i * 235, 180);
                this._bg.addChild(this._foeItem[i], 3);
            }
        }
    },

    onChange: function() {
        this.refreshOpponents();
    },

    onTeamChange: function() {
        var teamSet = new ArenaLimitedTeamSet(this._info, PkVo.TEAM_DEF, null, this);
        this._targe.addChild(teamSet, 20);
    },

    onExplain: function() {
        var explain = new ArenaLimitedExplain();
        this._targe.addChild(explain, 20);
    },

    onHeroPopup: function() {
        var popup = new ArenaLimitedHeroPopup(this._info);
        this._targe.addChild(popup, 20);
    },

    onPkRank: function() {
        var rankView = new ArenaLimitedRankView(this._targe);
        this._targe.addChild(rankView, 20);
    },

    onFightNotes: function() {
        var notesView = new ArenaLimitedFightNotes();
        this._targe.addChild(notesView, 20);
    },

getPower: function(team) {
        var power = 0;
        for (var i = 0; i < team.length; i++) {
            if (team[i] && team[i].getPower) power += team[i].getPower();
        }
        return power;
    },

    // Compatibility methods for test suite
    ids: function(team) {
        return (team || []).map(function(h) { return h.hero_id || h.id; });
    },

    selectHero: function(hero) {
        if (!hero.owned) return;
        var index = this._selected.indexOf(hero.id);
        if (index >= 0) this._selected.splice(index, 1);
        else if (this._selected.length < 5) this._selected.push(hero.id);
        else this._message = "Chỉ chọn tối đa 5 tướng.";
    },

    save: function() {
        var info = this._info;
        var self = this;
        this.request("LimitedArenaLineup", [this._side, this._selected.join(","), info.day, info.revision], function(data) {
            self._info = data;
            self._selected = self.ids(data[self._side]);
            self._message = "Đã lưu đội " + (self._side === "attack" ? "công." : "thủ.");
        });
    },

    loadTab: function(tab) {
        this._tab = tab;
        this._page = 0;
        this._rows = [];
        if (tab === "heroes") return;
        var cmd = tab === "foes" ? "LimitedArenaOpponents" : tab === "rank" ? "LimitedArenaRank" : "LimitedArenaHistory";
        var self = this;
        this.request(cmd, [], function(data) {
            if (tab !== "history" && (data.day !== self._info.day || data.revision !== self._info.revision)) {
                self._message = "Danh sách tướng đã đổi. Bấm Tải lại.";
                return;
            }
            self._rows = data.fighters || data.ranks || data.history || [];
        });
    },

    fight: function(foe) {
        var info = this._info;
        var self = this;
        this.request("LimitedArenaFight", [foe.fighter_id, info.day, info.revision], function(result) {
            self._lastResult = { result: result, foe: foe };
            self._message = (result.isWin ? "THẮNG" : "THUA") + " — Hạng " + result.newRank;
            self._info.rank = result.newRank;
            self._info.fightCount++;
            self._info.lastFightTime = self._info.fightCount > (self._info.freeFights || 5) ? 0 : Math.floor(Date.now() / 1000);   // 22/11: lượt mua không CD
        });
    },

    replay: function(result, foe) {
        try {
            var replay = getVideoBattleRecData(result.fight_data);
            if (!replay || typeof replay.bm !== "string" || replay.seed !== result.seed || replay.arena_protocol !== 2) throw Error("Replay");
            var bm = BattleModle.getModleFromString(replay.bm.split(","));
            bm.replaydata = new ReplayData(bm);
            bm.replaydata.data = replay;
            bm.result = replay.result;
            bm.atk_name = gamePlayer.team_name;
            bm.atk_lv = gamePlayer.team_lv;
            bm.def_name = (foe && foe.player_name) || "Arena Limited";
            bm.def_lv = (foe && foe.player_lv) || 1;
            bm.isAttackAvatar = true;
            bm.arenaSettled = true;
            bm.resetForReplay();
            var bg = Cache.pkBg || "res/background/bg_1001.jpg";
            Loading.loadRes(NumUnit.prepareLoadingRes([bm]).concat(res_fight).concat([bg]), function() {
                var scene = new ReplayScene();
                scene.setReplayData(bg, bm, false, []);
                cc.director.runScene(scene);
            });
        } catch (e) {
            NumUnit.prompts(LANSTR.ERROR_REPLAYDATA || "Lỗi xem lại trận đấu");
        }
    },

    render: function() {
        if (!this._content) return;
        var self = this, w = WINSIZE.width, h = WINSIZE.height;
        this._content.removeAllChildren();
        if (this._info && this._info.heroes) {
            var heroes = this._info.heroes;
            for (var i = 0; i < heroes.length; i++) {
                var row = heroes[i];
                var label = new cc.LabelTTF(row.name + " #" + row.id);
                var item = new cc.MenuItemLabel(label, function() {}, this);
                item.setEnabled(row.owned);
                this._content.addChild(item);
            }
        }
    },

    onClose: function() {
        MAINSCENE.currentViewStatus = null;
        this._super();
    },

    onExit: function() {
        this.finishLoading();
        this.unscheduleAllCallbacks();
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});
