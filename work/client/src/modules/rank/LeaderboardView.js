/**
 * J165 — Màn "BẢNG XẾP HẠNG" (BXH) 2 tab: NẠP (tổng USD đã nạp) và LỰC CHIẾN (5 ninja mạnh nhất).
 *
 * Nguồn số + luật + vì sao phải đệm: work/server/leaderboard.js (đọc phần đầu file đó); lệnh server:
 * work/server/handlers/zzz_leaderboard.js `GetLeaderboard`. Client KHÔNG tính gì, chỉ hiển thị
 * {rows, me, explain} server trả về.
 *
 * Mở từ làng: icon BXH cạnh icon Battle Pass — work/client/src/MainScene.js hàm `installBadge`.
 * Khung/ nền/ huy hiệu: res/leaderboard/*.png (tự dựng bằng PIL từ ảnh có sẵn — xem chú thích trong
 * script dựng ảnh; nền lấy res/battlepass_dev/background.png, icon làng lấy bệ res/pvp.png "rank_floor").
 * Avatar người chơi lấy đúng nguồn màn đấu trường dùng:
 * work/client/src/modules/crossPK/CrossPkRankItemRender.js:37
 *   gamePlayer.getIcon(icon) / gamePlayer.getFrame(icon)  (Player.js:721-743).
 *
 * ES5, cocos2d-html5 3.12, chạy cả native (chỉ dùng cc.Sprite/LabelTTF/LabelBMFont/DrawNode/ScrollView).
 */
var LeaderboardView = BaseLayer.extend({

    ctor: function () {
        this._super();
        this._tab = "recharge";
        this._rows = null;
        this._me = null;
        this._explain = "";
        this._serverId = 0;
        this._pending = false;
        this._message = "";
        this._listener = null;
        this.listen();
        this.render();
        this.request(this._tab);
    },

    // ------------------------------------------------------------------ mạng
    listen: function () {
        var self = this;
        if (this._listener) return;
        // Tên lệnh là chuỗi gói tin server trả (Netty.js:262-268 dispatchEvent theo func_name).
        this._listener = function (cmd, pkg) { self.onReply(pkg); };
        EventDispatcher.shared().addListener("GetLeaderboard", this._listener, this);
    },

    unlisten: function () {
        if (!this._listener) return;
        EventDispatcher.shared().removeListenerByDelgate(this, "GetLeaderboard");
        this._listener = null;
    },

    request: function (tab) {
        var self = this;
        this._pending = true;
        this._message = "";
        Netty.shared().sendPackage("GetLeaderboard", [tab]);
        // Không có phản hồi thì báo để người chơi bấm lại, không treo "Đang tải" mãi.
        this.scheduleOnce(function () {
            if (self._pending) {
                self._pending = false;
                self._message = "Chờ phản hồi quá lâu, bấm lại tab để thử lại.";
                self.render();
            }
        }, 12);
    },

    onReply: function (pkg) {
        var code = pkgReader.getPkgError(pkg);
        if (code) {
            this._pending = false;
            this._message = "Không tải được bảng xếp hạng.";
            this.render();
            return;
        }
        var d = (pkg && pkg.data) || {};
        this._pending = false;
        this._rows = d.rows || [];
        this._me = d.me || null;
        this._explain = d.explain || "";
        this._serverId = d.server_id || 0;
        this._message = "";
        this.render();
    },

    onClose: function () {
        this.unlisten();
        this.removeFromParent(true);
    },

    // ------------------------------------------------------------------ tiện ích vẽ
    panel: function (parent, x, y, w, h, color, border) {
        var n = cc.DrawNode.create(), radius = Math.min(10, h / 2, w / 2), points = [];
        for (var corner = 0; corner < 4; corner++) {
            var cx = corner === 0 || corner === 3 ? x + w - radius : x + radius;
            var cy = corner < 2 ? y + h - radius : y + radius;
            for (var step = 0; step <= 6; step++) {
                var angle = (corner * 90 + step * 15) * Math.PI / 180;
                points.push(cc.p(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)));
            }
        }
        var bc = border ? cc.color(226, 176, 78, 210) : cc.color(0, 0, 0, 0);
        n.drawPoly(points, cc.color(color[0], color[1], color[2], color.length > 3 ? color[3] : 255),
            border ? 1.4 : 0, bc);
        parent.addChild(n);
        return n;
    },

    text: function (parent, str, x, y, size, color, align) {
        var l = cc.LabelTTF.create(String(str), "Arial", size);
        l.setPosition(x, y);
        var c = color || [255, 245, 215];
        l.setColor(cc.color(c[0], c[1], c[2]));
        l.enableStroke(cc.color(45, 18, 8), 1.6, false);
        if (align !== undefined) l.setHorizontalAlignment(align);
        parent.addChild(l);
        return l;
    },

    button: function (parent, kind, labelText, x, y, w, h, fn, opts) {
        opts = opts || {};
        var self = this;
        var up = UiRes.button_middle_up, down = UiRes.button_middle_down;
        if (kind === "close") { up = UiRes.button_close_up; down = UiRes.button_close_down; }
        else if (kind === "active") { up = UiRes.button_middle_choose; down = UiRes.button_middle_choose; }
        else if (kind === "inactive") { up = UiRes.button_middle_down; down = UiRes.button_middle_down; }
        var node = cc.Node.create();
        node.setPosition(x, y);
        parent.addChild(node);
        var normal = cc.Sprite.create(up), pressed = cc.Sprite.create(down);
        var fit = function (sp) {
            var sz = sp.getContentSize();
            if (sz.width && sz.height) sp.setScale(w / sz.width, h / sz.height);
            else { sp.setScale(0); sp.addEventListener("load", function () { fit(sp); }); }
        };
        fit(normal); fit(pressed); fit = null;
        var item = new cc.MenuItemSprite(normal, pressed, function () { fn.call(self); }, self);
        var menu = cc.Menu.create(item);
        menu.setPosition(0, 0);
        node.addChild(menu);
        if (labelText) {
            var l = cc.LabelTTF.create(String(labelText), "Arial", opts.fontSize || 16);
            l.setPosition(0, 0);
            l.setColor(cc.color.apply(cc, opts.color || [255, 246, 220]));
            l.enableStroke(cc.color.apply(cc, opts.stroke || [50, 18, 8]), 2, false);
            node.addChild(l);
        }
        return node;
    },

    // "$6.505" (USD nguyên) — usd trong sổ là số $ NGUYÊN (recharge_gifts.js:99).
    fmt: function (tab, v) {
        var n = Math.floor(Number(v) || 0);
        var s = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
        return tab === "power" ? s : "$" + s;
    },

    // ------------------------------------------------------------------ màn hình
    render: function () {
        if (this._root) { this._root.removeFromParent(); this._root = null; }
        var win = cc.director.getWinSize();
        var root = cc.Node.create();
        root.setPosition(win.width / 2, win.height / 2);
        var s = Math.min(win.width / 1120, win.height / 628);
        root.setScale(s);
        this.addChild(root, 3);
        this._root = root;

        var gold = [255, 215, 90], white = [255, 245, 225], muted = [206, 178, 148];

        // Nền + khung (ảnh tự dựng: res/leaderboard/bg.png)
        var bg = cc.Sprite.create("res/leaderboard/bg.png");
        bg.setPosition(0, 0);
        bg.setScale(1120 / bg.getContentSize().width, 628 / bg.getContentSize().height);
        root.addChild(bg, -1);

        this.text(root, "BẢNG XẾP HẠNG", 0, 268, 27, gold);
        this.button(root, "close", null, 520, 262, 44, 44, function () { this.onClose(); });

        // 2 tab: NẠP / LỰC CHIẾN
        var tabs = [
            { key: "recharge", label: "BXH NẠP", x: -140 },
            { key: "power", label: "BXH LỰC CHIẾN", x: 140 }
        ];
        for (var t = 0; t < tabs.length; t++) {
            this.tabButton(root, tabs[t], this._tab === tabs[t].key);
        }

        // Vùng danh sách
        var listX = -508, listW = 1016;
        var top = 232, listH = 408;
        this.panel(root, listX, top - listH, listW, listH, [14, 7, 6, 190], true);

        if (this._pending) {
            this.text(root, "Đang tải bảng xếp hạng…", 0, top - listH / 2, 18, muted);
        } else if (!this._rows || !this._rows.length) {
            this.text(root, this._message || "Chưa có ai trong bảng xếp hạng.", 0, top - listH / 2, 17, muted);
        } else {
            this.renderRows(root, listX + 8, top - 6, listW - 16, listH - 12);
        }

        // Thanh đáy: SV<n> · <giải thích> · Bạn: #hạng | giá trị
        this.panel(root, listX, -296, listW, 56, [26, 12, 9, 225], true);
        var mine = this._me
            ? "Bạn: #" + this._me.rank + " | " + this.fmt(this._tab, this._me.value)
            : "Bạn chưa có thứ hạng";
        var line = "SV" + (this._serverId || 1) + "  ·  " + (this._explain || "") + "  ·  " + mine;
        this.text(root, line, 0, -268, 16, white);

        if (this._message) this.text(root, this._message, 0, -314, 14, [255, 180, 120]);
    },

    tabButton: function (root, tab, active) {
        this.button(root, active ? "active" : "inactive", tab.label, tab.x, 214, 210, 52, function () {
            if (this._pending || this._tab === tab.key) return;
            this._tab = tab.key;
            this._rows = null;
            this.render();
            this.request(tab.key);
        }, { fontSize: 15, color: active ? [255, 248, 222] : [198, 176, 148] });
    },

    renderRows: function (root, x, top, w, h) {
        var self = this, rowH = 58, gap = 6;
        var all = (rowH + gap) * this._rows.length;
        var innerH = Math.max(h, all);
        var scroll = ccui.ScrollView.create();
        scroll.setAnchorPoint(cc.p(0.5, 0));
        scroll.setDirection(ccui.ScrollView.DIR_VERTICAL);
        scroll.setSize(cc.size(w, h));
        scroll.setInnerContainerSize(cc.size(w, innerH));
        scroll.setPosition(x + w / 2, top - h);
        root.addChild(scroll, 2);
        this._scroll = scroll;

        for (var i = 0; i < this._rows.length; i++) {
            var row = this.row(this._rows[i], w, rowH);
            row.setPosition(0, innerH - rowH - (rowH + gap) * i);
            scroll.addChild(row);
        }
    },

    row: function (data, w, h) {
        var node = cc.Node.create();
        node.setContentSize(cc.size(w, h));
        var isMe = !!(this._me && this._me.id === data.id);
        var gold = [255, 215, 90], white = [255, 245, 225];
        // nền dòng: sọc tối/ sáng xen kẽ, dòng của chính mình viền vàng
        this.panel(node, 0, 0, w, h, isMe ? [64, 40, 12, 235] : [26, 14, 11, 205], isMe);

        // Hạng 1-3: huy hiệu vàng/ bạc/ đồng; từ 4: số thường
        if (data.rank <= 3) {
            var m = cc.Sprite.create("res/leaderboard/medal_" + data.rank + ".png");
            m.setPosition(40, h / 2);
            m.setScale(44 / 88);
            node.addChild(m);
        } else {
            NumUnit.initLabelBMF(40, h / 2, node, 22, String(data.rank), font.font_rank_fnt);
        }

        // Avatar + khung: đúng nguồn màn đấu trường (CrossPkRankItemRender.js:37)
        var icon = cc.Sprite.create(gamePlayer.getIcon(data.icon));
        var sz = icon.getContentSize();
        var sc = 48 / Math.max(sz.width || 48, sz.height || 48);
        icon.setScale(sc);
        icon.setPosition(104, h / 2);
        node.addChild(icon);
        var frame = null;
        try { frame = cc.Sprite.create(gamePlayer.getFrame(data.icon)); } catch (e) { frame = null; }
        if (frame) {
            var fsz = frame.getContentSize();
            if (fsz.width && fsz.height) {
                frame.setScale(48 / Math.max(fsz.width, fsz.height));
                frame.setPosition(104, h / 2);
                node.addChild(frame);
            }
        }

        var lv = NumUnit.initLabelBMF(150, h / 2, node, 22, "LV" + data.lv, font.font_rank_fnt);
        lv.anchorX = 0;
        var name = String(data.name || "").substring(0, 22);
        var n = this.text(node, name, 216, h / 2, 17, white, cc.TEXT_ALIGNMENT_LEFT);
        n.anchorX = 0;
        var v = this.text(node, this.fmt(this._tab, data.value), w - 26, h / 2, 20, gold, cc.TEXT_ALIGNMENT_RIGHT);
        v.anchorX = 1;
        return node;
    }
});
