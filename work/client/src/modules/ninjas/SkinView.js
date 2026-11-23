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
        try { this._selected = this.wornIndex(); } catch (e) { this._selected = 0; }   // J386d: mở màn chọn sẵn thẻ ĐANG DÙNG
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
        var sprite = null;
        try { sprite = cc.Sprite.create(/^res\//.test(name) ? name : "#" + name); } catch (e) { sprite = null; }   // "res/..." = file rời (skin sự kiện), còn lại = frame atlas
        // J386: thiếu ảnh (gói nóng chưa tải xong/hỏng) ⇒ JSB trả null. Trước đây ném TypeError giữa renderInfo ⇒
        // cc.Menu kẹt TRACKING_TOUCH (CCMenu activate ném lỗi) ⇒ thẻ + "Dùng Skin" chết, SkinWear không bao giờ gửi
        // (người chơi 152, 23/11). Nay bỏ qua ảnh đó, màn vẫn dùng được.
        if (!sprite || !(sprite.width > 0)) { cc.log("[SkinView] thiếu ảnh " + name); return null; }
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
        // Bảng giấy (J269f): tên → độ hiềm/sao → cấp + đá → từng chỉ số (lưới 2 cột) → sao kế tiếp.
        this._description = this.ctext(815,262,410,26,"",this.BROWN);
        this._rarityLine = this.ctext(815,296,410,24,"",cc.color(186,88,18));
        this._info1 = this.ctext(1295,262,360,26,"",this.CREAM,this.DARK);
        this._info2 = this.ctext(1295,296,360,26,"",this.CREAM,this.DARK);
        this._info3 = this.ctext(1295,330,360,22,"",this.CREAM,this.DARK);
        this.addDivider(332);
        this._effectHeader = this.ctext(815,342,360,30,"Hiệu ứng Skin:",cc.color(186,88,18));
        // Mỗi chỉ số một ô (2 cột × 4 hàng) thay cho 2 dòng dồn — chữ không còn thành 1 khối dày (T269_17).
        this._statCells = [];
        for (var sc = 0; sc < 8; sc++) {
            this._statCells.push(this.ctext(sc % 2 ? 915 : 715, 376 + Math.floor(sc / 2) * 27, 200, 22, "", this.BROWN));   // J386e: 27/22 (32/26 chạm dòng sao)
        }
        // "Sao kế tiếp"/"Cách nhận" ngay dưới lưới chỉ số, trên nút Nâng cấp (456) — không đè chữ.
        this._nextStar = this.ctext(815,470,410,22,"",cc.color(150,60,16));
        this._reason = this.ctext(1295,432,360,22,"",cc.color(255,150,120),this.DARK);
        // Nút Nâng cấp: nút cam nhỏ, nằm gọn trong bảng giấy, xám + lý do khi không bấm được.
        this._upgradeBtn = this._btn_skinUpgrade = this.smallButton(1195,364,200,62,this.upgradeSkin);
        this._upgradeLabel = NumUnit.initLabel(this._upgradeBtn.width / 2, this._upgradeBtn.height / 2,
            this._upgradeBtn, 28, "Nâng cấp", this.CREAM, null, 0, 0, 0.5, 0.5);
        this._upgradeLabel.enableStroke(cc.color(120,52,8), 2);
        this._upgradeLabel.setScale(1 / this._upgradeBtn.getScaleX(), 1 / this._upgradeBtn.getScaleY());
        this._upgradeShade = cc.LayerColor.create(cc.color(0,0,0), this._upgradeBtn.width, this._upgradeBtn.height);
        this._upgradeShade.setOpacity(140);
        this._upgradeShade.setPosition(0,0);
        this._upgradeBtn.addChild(this._upgradeShade, 3);
        this.addIdle();
        this.safeRender();
    },
    // Tên skin trên dải tiêu đề: chữ kem + viền nâu đậm. enableStroke của build này không vẽ ra viền
    // (thử cả trước và sau setString) nên viền được làm bằng 8 bản chữ nâu lệch 2 px phía sau.
    setTitle: function(value) {
        if (this._titleNode) { this._titleNode.removeFromParent(true); this._titleNode = null; }
        var node = new cc.Node();
        node.setPosition(814, 1024 - 198);
        this._board.addChild(node, 2);
        var offsets = [[-2,0],[2,0],[0,-2],[0,2],[-2,-2],[2,2],[-2,2],[2,-2]];
        var tsize = this.fitSize(value, 34, 320);   // tên dài ⇒ co chữ, giữ 1 dòng trên dải tiêu đề
        for (var i = 0; i < offsets.length; i++) {
            var edge = NumUnit.initLabel(offsets[i][0], offsets[i][1], node, tsize, value, this.DARK, null, 330, 0, 0.5, 1);
            edge.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        }
        this._title = NumUnit.initLabel(0, 0, node, tsize, value, this.CREAM, null, 330, 0, 0.5, 1);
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
    // J386d: mô hình của THẺ index (0 = mặc định; thẻ skin = <id>s<skin> nếu có mô hình skin).
    modelFor: function(index) {
        var base = Hero.getHeroAwakenIconId(this._hero), s = index ? this.slot(index) : null;
        var key = s ? base + "s" + Number(s.skin_id) : "";
        return (key && Hero.SKIN_MODELS && Hero.SKIN_MODELS[key]) ? key : base;
    },
    addIdle: function() {
        // J386d: [0] hình lớn = mô hình THẺ ĐANG CHỌN (trước: luôn skin đang mặc ⇒ chọn "Mặc định" vẫn thấy skin);
        // [1] hình nhỏ trong thẻ Mặc định = LUÔN mô hình mặc định.
        var self = this, icons = [this.modelFor(this._selected), this.modelFor(0)];
        this._idleModel = icons[0];
        var files = [];
        for (var f = 0; f < 2; f++) files.push("res/character/skeleton_"+icons[f]+".json","res/character/texture_"+icons[f]+".json","res/character/texture_"+icons[f]+".png");
        cc.loader.load(files,function(error) {
            if (self._closed || error) return;
            // [0] hình lớn trong khung xem trước bên trái; [1] hình nhỏ đứng trong thẻ 1 (che chỗ khoá chín của frame).
            var locations = [[340,1024-482,1.75],[132,1024-780,0.6]];
            for (var i=0;i<locations.length;i++) {
                var icon = icons[i];
                var node = DragonBonesNode.create("skeleton_"+icon,"texture_"+icon,"character_"+icon);
                if (!node) continue;
                var p = locations[i]; node.setPosition(p[0],p[1]); node.setScale(p[2]);
                self._board.addChild(node, i ? 7 : 2);
                node.gotoAndPlay("wait"); juggler.add(node); self._animations.push(node);
                if (!i) self._previewIdle = node;
            }
            self.safeRender();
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
    onCard: function(sender) { this.selectSkin(sender.skinIndex); },   // selectSkin dùng safeRender (J386)
    selectSkin: function(index) {
        if (index < 0 || index > 4) return;
        this._selected = index;
        if (this.modelFor(index) !== this._idleModel) this.rebuildIdle();   // J386d
        this.safeRender();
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
    // ---- J269f: độ hiếm + sao skin (hợp đồng SkinInfo J268d §2.1/§2.4) ----
    // Màu lấy từ bảng màu sẵn có của game (GameColor.js): Hiếm = btn_blue, Sử thi = purple,
    // Huyền thoại = orange, Giới hạn = say_red + gold (viền đỏ, lấp lánh vàng).
    rarity: function(r) {
        r = Number(r) || 0;
        var g = (typeof gameColor !== "undefined") ? gameColor : null;
        if (r === 4) return {rank:4, name:"Giới hạn", edge:(g ? g.say_red : cc.color(182,19,15)), sparkle:(g ? g.gold : cc.color(255,203,29))};
        if (r === 3) return {rank:3, name:"Huyền thoại", edge:(g ? g.orange : cc.color(225,128,0)), sparkle:null};
        if (r === 2) return {rank:2, name:"Sử thi", edge:(g ? g.purple : cc.color(189,99,197)), sparkle:null};
        if (r === 1) return {rank:1, name:"Hiếm", edge:(g ? g.btn_blue : cc.color(11,117,139)), sparkle:null};
        return {rank:0, name:"Mặc định", edge:null, sparkle:null};
    },
    // Sao theo reply: {stars, max}. Reply cũ (server chưa gộp J268d) không có stars/star_max
    // ⇒ đã sở hữu coi như 1 sao, tối đa 3 (đúng mặc định tunable skin.star_max).
    starInfo: function(slot) {
        if (!slot || Number(slot.skin_id) === 0) return {stars:0, max:0};
        var max = Number(slot.star_max);
        if (!(max > 0)) max = Number(this._info && this._info.star_max);
        if (!(max > 0)) max = 3;
        var stars = Number(slot.stars);
        if (!(stars > 0)) stars = this.isOwned(slot) ? 1 : 0;
        stars = Math.max(0, Math.min(Math.floor(stars), max));
        return {stars:stars, max:max};
    },
    // Từng chỉ số của skin (giá trị server đã nhân sao), bỏ chỉ số 0.
    statList: function(bonus) {
        var names = {hp:"HP", atk:"Công", mp:"Thuật", def:"Thủ", mp_def:"Kháng thuật", cri:"Chí mạng", mp_cri:"Chí mạng thuật"};
        var out = [];
        for (var key in names) {
            var v = Number(bonus && bonus[key]);
            if (!v) continue;
            out.push({key:key, name:names[key], value:v,
                text:names[key] + " +" + this.pct(v) + (key === "cri" || key === "mp_cri" ? "" : "%")});
        }
        return out;
    },
    // Dòng "Sao kế tiếp: +x%": mỗi sao cộng skin.star_pct% chỉ số của RIÊNG skin đó,
    // nên chỉ số gốc = bonus / (1 + (sao-1) * star_pct/100) rồi nhân lại với số sao kế tiếp.
    nextStarText: function(slot) {
        var si = this.starInfo(slot);
        if (!si.max) return "";
        if (si.stars >= si.max) return "Đã đủ " + si.max + " sao.";
        var pct = 20, vars = (typeof RuleText !== "undefined") ? RuleText.vars : null;
        if (vars && vars.skin_star_pct != null) pct = Number(vars.skin_star_pct) || 0;
        var mul = 1 + Math.max(0, si.stars - 1) * pct / 100;
        var list = this.statList(slot && slot.bonus).sort(function(x, y) { return y.value - x.value; }), parts = [];
        for (var i = 0; i < list.length && i < 1; i++) {   // 1 chỉ số chính cho vừa 1 dòng
            var add = list[i].value / (mul || 1) * (1 + si.stars * pct / 100) - list[i].value;
            if (!(add > 0)) continue;
            parts.push(list[i].name + " +" + this.pct(add) + (list[i].key === "cri" || list[i].key === "mp_cri" ? "" : "%"));
        }
        // Ngắn gọn để đọc được trên giấy (chi tiết từng chỉ số đã có ở lưới phía trên).
        return "Sao kế tiếp: +" + this.pct(pct) + "% (" + si.stars + "/" + si.max + ")" + (parts.length ? ": " + parts.join(", ") : "");
    },
    // Cách nhận skin khi chưa sở hữu: ưu tiên chữ server gửi (source_text/event), không tự đặt luật.
    // Nguồn: work/server/handlers/zzz_skin.js — SkinUnlock: rarity !== 1 ⇒ "nhận từ phần thưởng chế độ
    // hoặc sự kiện", rarity 1 ⇒ mở bằng Đá Skin.
    acquireText: function(slot) {
        if (!slot) return "chưa xác định";
        if (slot.source_text) return String(slot.source_text);
        if (slot.event) return "sự kiện " + slot.event;
        return this.rarity(slot.rarity).rank === 1 ? "mở bằng Đá Skin" : "phần thưởng chế độ hoặc sự kiện";
    },
    // Đặt chữ vừa 1 dòng trong bề rộng width (thu nhỏ cỡ chữ, KHÔNG để label tự ngắt giữa từ).
    // Đo bề rộng chữ thật bằng label dò (không đặt dimensions); chỉ thu cỡ chữ khi dài hơn width.
    // (NumUnit.fitLabelToParent đo label có dimensions ⇒ thu nhầm mọi chữ xuống tí hon — T269_21.)
    fitSize: function(str, size, width) {
        if (!this._probe) {
            this._probe = cc.LabelTTF.create("", font.font_name, size);
            // J386b: label dò KHÔNG gắn vào màn ⇒ JSB autorelease hết khung hình ⇒ lần vẽ sau (bấm thẻ/Dùng Skin)
            // ném "LabelTTF_setFontSize : Invalid Native Object" (Waydroid 23/11, người chơi 152). Giữ lại, nhả ở onExit.
            if (cc.sys.isNative && this._probe.retain) this._probe.retain();
        }
        this._probe.setFontSize(size);
        this._probe.setString(String(str));
        var w = this._probe.getContentSize().width;
        return (w > width && w > 0) ? Math.max(14, Math.floor(size * width / w)) : size;
    },
    fitText: function(label, size, width) {
        if (!label) return label;
        label.setFontSize(this.fitSize(label.getString(), size, width));
        return label;
    },
    // Vẽ 1 ngôi sao 5 cánh (đặc = sao đã có, rỗng = sao chưa có) — không phụ thuộc asset/ảnh.
    starShape: function(dn, cx, cy, r, filled, color) {
        var pts = [];
        for (var i = 0; i < 10; i++) {
            var a = Math.PI / 2 + i * Math.PI / 5;
            var rr = (i % 2 === 0) ? r : r * 0.45;
            pts.push(cc.p(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr));
        }
        if (filled) dn.drawPoly(pts, color, 0, color);
        else dn.drawPoly(pts, cc.color(0,0,0,0), 1.5, color);
    },
    // Viền + nhãn độ hiềm + hàng sao của 1 thẻ (J269f). Màu theo bảng màu sẵn có của game;
    // Giới hạn (4) thêm lấp lánh vàng nhấp nháy + tên sự kiện; sao rỗng = sao chưa có.
    decorateCard: function(i, slot, p) {
        var rf = this.rarity(slot.rarity), si = this.starInfo(slot), top = p[1];
        if (rf.edge) {
            var frame = cc.DrawNode.create();
            frame.drawRect(cc.p(p[0] + 1, 1024 - (top + p[3]) + 1), cc.p(p[0] + p[2] - 1, 1024 - top - 1),
                cc.color(0,0,0,0), 3, rf.edge);
            this._cardContent.addChild(frame, 3);
        }
        if (rf.sparkle) {
            // 3 chấm vàng nhấp nháy so le — "lấp lánh nhẹ", không dùng asset ảnh.
            var dots = [[p[0] + 12, top + 12], [p[0] + p[2] - 12, top + 16], [p[0] + 12, top + p[3] - 96]];
            for (var d = 0; d < dots.length; d++) {
                var dot = cc.LayerColor.create(rf.sparkle, 7, 7);
                dot.setPosition(dots[d][0], 1024 - dots[d][1]);
                dot.setOpacity(d % 2 ? 130 : 230);
                this._cardContent.addChild(dot, 5);
                dot.runAction(cc.repeatForever(cc.sequence(cc.fadeTo(0.7, 70), cc.fadeTo(0.7, 235))));
            }
        }
        // Nhãn độ hiềm (kèm tên sự kiện với skin Giới hạn) ngay dưới tên skin.
        // J386e: DƯỚI ảnh thẻ (trước top+80 ⇒ chữ đỏ đè lên ảnh). Chỉ tên độ hiếm; tên sự kiện đã có ở bảng bên phải.
        var label = this.ctext(p[0] + p[2] / 2, top + p[3] - 112, p[2] - 16, 18,
            rf.name, rf.edge || this.CREAM, this.DARK, this._cardContent);
        this.fitText(label, 18, p[2] - 16);
        // Hàng sao (1..3 sao): sao đặc = đã có, sao rỗng = chưa có. Trên dải huy hiệu "Đang dùng" (852).
        if (si.max) {
            var sd = cc.DrawNode.create(), gap = 22;
            var sx = p[0] + p[2] / 2 - (si.max - 1) * gap / 2, sy = 1024 - (top + p[3] - 84);   // J386e: theo thẻ, trên huy hiệu (trước cố định 838 ⇒ đè "Đang dùng" khi thẻ nổi)
            for (var s = 0; s < si.max; s++) {
                var has = s < si.stars;
                this.starShape(sd, sx + s * gap, sy, 9, has, has ? (rf.sparkle || gameColor.gold) : cc.color(126,100,60));
            }
            this._cardContent.addChild(sd, 5);
        }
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
        // ---- bảng giấy: tên, độ hiềm + sao, từng chỉ số (đã nhân sao), sao kế tiếp / cách nhận ----
        this.setTitle(isDefault ? "Skin mặc định" : slot ? slot.name : "Sắp ra mắt");
        var rf = this.rarity(slot ? slot.rarity : 0);
        var si = this.starInfo(slot);
        this._description.setString(isDefault ? "Skin mặc định · " + heroName : slot ? String(slot.name || "Skin") : "Sắp ra mắt");
        this.fitText(this._description, 19, 400);
        var rarLine;
        if (isDefault) rarLine = "Mặc định · Cấp " + lv + "/" + maxLv;
        else if (slot) rarLine = rf.name + (slot.event ? " · " + slot.event : "") + " · " + si.stars + "/" + si.max + " sao" + (owned ? "" : " · chưa sở hữu");
        else rarLine = "Chưa có thông tin skin";
        this._rarityLine.setString(rarLine);
        this._rarityLine.setColor(rf.edge || this.BROWN);
        this.fitText(this._rarityLine, 19, 400);
        // Từng chỉ số: mỗi chỉ số 1 ô trong lưới 2 cột (giá trị server đã nhân sao).
        var cells = [], q;
        if (isDefault) {
            var raw = (defSlot && defSlot.bonus) || {}, per = {};
            if (lv > 0) for (q in raw) per[q] = Number(raw[q]) / lv;
            var perList = this.statList(lv > 0 ? per : null);
            for (q = 0; q < perList.length; q++) cells.push(perList[q].text + "/cấp");
            if (!cells.length) cells.push("Chưa cộng chỉ số — nâng cấp để tăng.");
        } else if (slot) {
            var list = this.statList(slot.bonus);
            for (q = 0; q < list.length; q++) cells.push(list[q].text);
            if (!cells.length) cells.push("Skin chưa có chỉ số cộng thêm.");
        } else cells.push("Chưa có chỉ số.");
        for (q = 0; q < this._statCells.length; q++) {
            var cell = this._statCells[q];
            cell.setVisible(q < cells.length);
            if (q < cells.length) { cell.setString(cells[q]); this.fitText(cell, 22, 200); }
        }
        // J386e: "Sao kế tiếp"/"Cách nhận" đặt NGAY DƯỚI hàng chỉ số cuối (trước cố định 470 ⇒ đè hàng 3 "Chí mạng").
        var statRows = Math.max(1, Math.ceil(Math.min(cells.length, this._statCells.length) / 2));
        this._nextStar.setPositionY(1024 - (376 + statRows * 27 + 6));
        var total = this.bonusText(info.bonus), nextLine = "";
        if (isDefault) nextLine = "Tổng hiện có: " + (total || "chưa cộng chỉ số");
        else if (slot) nextLine = owned ? this.nextStarText(slot) : "Cách nhận: " + this.acquireText(slot);
        this._nextStar.setString(nextLine);
        this.fitText(this._nextStar, 22, 400);
        // ---- 2 dòng nhỏ ngay trên nút Nâng cấp ----
        this._info1.setString("Cấp mặc định: " + info.default_lv + "/" + info.default_max);
        this.fitText(this._info1, 26, 360);
        this._info2.setString("Đá Skin: " + info.stone + (info.next_cost == null ? " (tối đa)" : " / cần " + info.next_cost));
        this.fitText(this._info2, 26, 360);
        // J374: hạng sưu tầm + skin giới hạn cộng cho MỌI ninja ⇒ ghi rõ "+x% toàn đội".
        var teamPct = (Number(collect.rank_bonus) || 0) + (Number(collect.limited_aura) || 0);
        this._info3.setString("Sưu tầm: " + (collect.score || 0) + " điểm · Hạng " + (collect.rank || "chưa có") +
            (collect.next_rank_score ? " (" + (collect.score || 0) + "/" + collect.next_rank_score + ")" : "") +
            (teamPct > 0 ? " · +" + (Math.round(teamPct * 10) / 10) + "% toàn đội" : ""));
        this.fitText(this._info3, 22, 360);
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
        this.placeCards();   // J386c
        this._cardContent.removeAllChildren(true);
        this._badge = null; this._badgeSkinId = null;
        // Trạng thái vẽ được của từng thẻ (độ hiềm + sao) — scenario j269_skin.js đọc để đối chiếu reply.
        this._cardRarity = []; this._cardStars = []; this._cardEvent = [];
        for (var i = 0; i < 5; i++) {
            var p = this._layout[i], cx = p[0] + p[2] / 2, cardSlot = this.slot(i), cardOwned = !i || this.isOwned(cardSlot);
            var dy = p[1] - this.CARDS[i][1];   // J386c: nội dung thẻ đặt theo toạ độ thiết kế cũ ⇒ dời theo thẻ
            this._cards[i].setColor(i === this._selected ? cc.color.WHITE : cc.color(210,210,210));
            this._cardRarity[i] = cardSlot ? this.rarity(cardSlot.rarity).rank : 0;
            var csi = this.starInfo(cardSlot);
            this._cardStars[i] = csi;
            this._cardEvent[i] = cardSlot && cardSlot.event ? String(cardSlot.event) : "";
            if (!i) {
                // Thẻ mặc định: nền phẳng sạch trong khung (không dùng art 12: dính Itachi, vệt tím, chữ chín).
                var panel = cc.LayerColor.create(cc.color(46,21,90), p[2] - 34, p[3] - 44);
                panel.setPosition(p[0] + 17, 1024 - (p[1] + p[3] - 22));
                this._cardContent.addChild(panel, 0);
                this.fitText(this.ctext(cx, p[1] + 34, p[2] - 30, 26, "Skin mặc định", this.CREAM, this.DARK, this._cardContent), 26, p[2] - 30);
            } else if (!cardSlot) {
                // Ô khoá: tự vẽ ổ khoá (art thẻ không có khoá rõ) rồi đặt "Sắp ra mắt" NGAY DƯỚI ổ khoá.
                this.art("23_lock_icon.png", cx - 26, 688 + dy, 52, 64, this._cardContent);
                this.ctext(cx, 770 + dy, p[2] - 20, 26, "Sắp ra mắt", this.CREAM, this.DARK, this._cardContent);
            } else {
                this.fitText(this.ctext(cx, p[1] + 20, p[2] - 30, 22, cardSlot.name || "", this.CREAM, this.DARK, this._cardContent), 22, p[2] - 30);   // 1 dòng, thu cỡ chữ (không ngắt giữa từ)
                var cardFrame = cardSlot.card ? String(cardSlot.card).replace(/^#/,"") : "";
                if (cardFrame && (/^res\//.test(cardFrame) || cc.spriteFrameCache.getSpriteFrame(cardFrame))) {
                    this.art(cardFrame, cx - 64, p[1] + 46, 128, 129, this._cardContent);   // J386e: ngay dưới tên, chừa chỗ độ hiếm + sao
                }
                if (!cardOwned) {
                    this.art("23_lock_icon.png", cx - 26, 700 + dy, 52, 64, this._cardContent);
                    this.ctext(cx, 770 + dy, p[2] - 20, 26, "Chưa sở hữu", this.CREAM, this.DARK, this._cardContent);
                }
                this.decorateCard(i, cardSlot, p);
            }
            // Thẻ mặc định: không có sao, hiện cấp đang có (cấp là nguồn chỉ số của skin mặc định).
            if (!i) this.ctext(cx, 812 + dy, p[2] - 20, 26, "Cấp " + lv + "/" + maxLv, this.CREAM, this.DARK, this._cardContent);
            var id = i ? cardSlot && cardSlot.skin_id : 0;
            if (id != null && String(info.wear) === String(id)) {
                this._badge = this.art("24_active_status_badge.png", cx - 76, p[1] + p[3] - 64, 152, 42, this._cardContent);   // J386e: đáy thẻ
                this._badgeSkinId = id;
            }
        }
        // Viền sáng cho thẻ đang chọn.
        var sel = this._layout[this._selected];
        var dn = cc.DrawNode.create();
        dn.drawRect(cc.p(sel[0] - 3, 1024 - (sel[1] + sel[3]) - 3), cc.p(sel[0] + sel[2] + 3, 1024 - sel[1] + 3),
            cc.color(0,0,0,0), 4, cc.color(255,240,176,255));
        this._cardContent.addChild(dn, 4);
        if (this._selectedPreview) { this._selectedPreview.removeFromParent(true); this._selectedPreview = null; }
        var frame = slot && slot.preview ? String(slot.preview).replace(/^#/,"") : "";
        var hasPreview = frame && (/^res\//.test(frame) || cc.spriteFrameCache.getSpriteFrame(frame));
        if (hasPreview) this._selectedPreview = this.art(frame,256,170,150,345);   // J386: null nếu thiếu ảnh
        if (this._previewIdle) this._previewIdle.setVisible(!this._selectedPreview);
    },
    request: function(command, params) {
        if (this._busy || this._closed) return;
        this._busy = true;
        EventDispatcher.shared().addListener(command,function(cmd,pkg) {
            if (pkg.data && pkg.data.hero_id != null && String(pkg.data.hero_id) !== String(this._hero.id)) return;
            EventDispatcher.shared().removeListenerByDelgate(this,command);
            this._busy = false;
            if (!pkgReader.getPkgError(pkg) && pkg.data && String(pkg.data.hero_id) === String(this._hero.id)) {
                this._info = pkg.data;
                this.applyWear(pkg.data.wear);   // J386: mặc xong ⇒ ninja đổi skin ngay (mô hình + skinWear)
                if (this._onInfo) this._onInfo(pkg.data);
            }
            this.safeRender();
        },this);
        Netty.shared().sendPackage(command,params);   // J386: GỬI trước, vẽ sau — lỗi vẽ không còn chặn SkinWear
        this.safeRender();
    },
    // J386c: thẻ ĐANG DÙNG nổi cao (khung 570/344 như thẻ mặc định cũ), các thẻ khác cùng hàng 610/305.
    // Trước đây thẻ 0 (Skin mặc định) LUÔN to hơn ⇒ mặc skin khác vẫn trông như mặc định đang được chọn.
    wornIndex: function() {
        var w = Number(this._info && this._info.wear) || 0;
        if (!w) return 0;
        for (var i = 1; i < 5; i++) { var s = this.slot(i); if (s && Number(s.skin_id) === w) return i; }
        return 0;
    },
    cardLayout: function() {
        var up = this.wornIndex(), out = [];
        for (var i = 0; i < 5; i++) {
            var c = this.CARDS[i], x = c[0], w = c[2];
            if (i === 0) { x = 28; w = 208; }                       // thẻ 0 cỡ thường (gốc 15/235 là cỡ nổi)
            out.push(i === up ? [x - 12, 570, w + 24, 344] : [x, 610, w, 305]);
        }
        return out;
    },
    placeCards: function() {
        var L = this._layout = this.cardLayout(), up = this.wornIndex();
        for (var i = 0; i < this._cards.length && i < 5; i++) {
            var b = this._cards[i], p = L[i];
            b.setPosition(p[0], 1024 - p[1]);
            b.setScaleX(p[2] / b.width); b.setScaleY(p[3] / b.height);
            b.setLocalZOrder(i === up ? 2 : 1);
        }
        var mini = this._animations && this._animations[1];   // hình Haku nhỏ đứng trong thẻ 0 (addIdle [1])
        if (mini) mini.setPositionY(1024 - 780 - (L[0][1] - this.CARDS[0][1]));
    },
    // J386: đồng bộ skin đang mặc vào ninja phía client (server cũng đẩy "Hero" mới kèm chỉ số) rồi dựng lại
    // mô hình xem trước theo Hero.getModelId (10190 ⇒ 10190s1 khi mặc skin 1).
    applyWear: function(wear) {
        var w = Number(wear) || 0, h = this._hero;
        if (!h || Number(h.skinWear || 0) === w) return;
        h.skinWear = w;
        if (h.link && h.link !== h) h.link.skinWear = w;
        this.rebuildIdle();
    },
    rebuildIdle: function() {
        for (var i = 0; i < this._animations.length; i++) { try { juggler.remove(this._animations[i]); this._animations[i].removeFromParent(true); } catch (e) {} }
        this._animations = []; this._previewIdle = null; this._idleModel = null;
        this.addIdle();
    },
    // J386: renderInfo ném lỗi (ảnh lạ, dữ liệu thiếu) không được làm kẹt _busy hay cc.Menu.
    safeRender: function() {
        try { this.renderInfo(); } catch (e) { cc.log("[SkinView] renderInfo lỗi: " + e); }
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
        if (this._probe && cc.sys.isNative && this._probe.release) { try { this._probe.release(); } catch (e) {} }   // J386b
        this._probe = null;
        this._super();
    }
});
