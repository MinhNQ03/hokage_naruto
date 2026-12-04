/**
 * T183b — BOSS GUILD: ba bảng phụ — Xếp hạng (2 tab), Quà (theo bậc + theo tuần), Thể lệ (mọi số lấy từ info.rules).
 */
var GuildBossPanel = BaseLayer.extend({
    // khung chung: nền + thanh tiêu đề + nút đóng; con dùng this._bg
    _frame: function(title, w, h) {
        var W = WINSIZE.width, H = WINSIZE.height;
        var bg = NumUnit.initScale9Sprite(W / 2, H / 2, Math.min(w, W - 20), Math.min(h, H - 10), this, 2);
        this._bg = bg;
        this._top = bg.y + bg.height / 2;
        this._left = bg.x - bg.width / 2;
        var di = NumUnit.initScale9Sprite(bg.x, this._top - 36, 560, 44, this, 6);
        NumUnit.initImage(di.x - 190, di.y, UiRes.explain_zs, this);
        NumUnit.initImage(di.x + 190, di.y, UiRes.explain_zs, this).scaleX = -1;
        NumUnit.initLabel(bg.x, di.y, this, 30, title);
        NumUnit.initBtnClose(bg.x + bg.width / 2 - 10, this._top - 10, this, this.onClose);
        return bg;
    },
    _scrollArea: function(top, bottom, innerH) {
        var bg = this._bg, sw = bg.width - 50;
        if (this._scroll) this._scroll.removeFromParent(true);
        var sc = ccui.ScrollView.create();
        sc.setDirection(ccui.ScrollView.DIR_VERTICAL);
        sc.setTouchEnabled(true);
        sc.setSize(cc.size(sw, top - bottom));
        sc.setPosition(bg.x - sw / 2, bottom);
        sc.setInnerContainerSize(cc.size(sw, Math.max(top - bottom, innerH)));
        this.addChild(sc, 3);
        this._scroll = sc;
        return sc;
    },
    _tabs: function(names, cb, y) {
        var self = this, xs = this._bg.x - (names.length - 1) * 85;
        this._tabBtns = [];
        for (var i = 0; i < names.length; i++) {
            (function(idx) {
                self._tabBtns.push(GuildBossUtil.button(self, xs + idx * 170, y, names[idx], function() { cb.call(self, idx); }, self, 0.85));
            })(i);
        }
    },
    _markTab: function(t) {
        for (var i = 0; i < this._tabBtns.length; i++) this._tabBtns[i].setColor(i == t ? cc.color(255, 255, 255, 255) : cc.color(150, 150, 150, 255));
    }
});

// ---------------------------------------------------------------------------------------------
var GuildBossRankView = GuildBossPanel.extend({
    _info: null,
    ctor: function(info) { this._info = info; this._super(); },

    initLayer: function() {
        this._super();
        this.setFade(200);
        this._frame("Xếp hạng Boss Guild", 780, 560);
        this._tabs(["Trong guild", "Guild toàn server"], this.setTab, this._top - 92);
        this._sum = NumUnit.initLabel(this._bg.x, this._bg.y - this._bg.height / 2 + 34, this, 22, "", gameColor.gold, null, 0, 0, 0.5, 0.5);
        this.setTab(0);
    },

    setTab: function(t) {
        var self = this;
        this._markTab(t);
        GuildBossUtil.ask(this, SVRCMD.GuildBossRank, [t], function(d) {
            if (!d) return;
            self.fill(t, d);
        });
    },

    // Tên dài: thu cỡ chữ theo bề rộng cột (tối thiểu 0.6); chỉ cắt "…" khi vẫn tràn ở cỡ tối thiểu.
    _fitName: function(sc, x, y, txt, color, maxW) {
        var lb = NumUnit.initLabel(x, y, sc, 22, txt, color, null, 0, 0, 0, 0.5);
        var w = lb.getContentSize().width;
        if (maxW <= 0 || w <= maxW) return lb;
        var k = maxW / w;
        if (k >= 0.6) { lb.setScale(k); return lb; }
        // Vẫn tràn ở cỡ tối thiểu 0.6 mới cắt "…" (chừa chỗ cho cả dấu "…").
        lb.setScale(0.6);
        var keep = Math.max(1, Math.floor(txt.length * maxW / (w * 0.6)) - 1);
        lb.setString(txt.slice(0, keep) + "…");
        return lb;
    },

    fill: function(t, d) {
        var U = GuildBossUtil, ranks = d.ranks || [], bg = this._bg, top = this._top - 150, bottom = bg.y - bg.height / 2 + 62;
        var rowH = 42, sc = this._scrollArea(top, bottom, ranks.length * rowH + 10), sw = sc.width, ih = sc.getInnerContainerSize().height;
        if (this._head) this._head.removeFromParent(true);
        var head = cc.Node.create();
        this.addChild(head, 4);
        this._head = head;
        var cols = t == 0
            ? [["Hạng", 40, 0.5], ["Tên", 130, 0], ["Sát thương tuần", sw - 230, 1], ["Hôm nay", sw - 95, 1], ["Trận", sw - 20, 1]]
            : [["Hạng", 40, 0.5], ["Guild", 130, 0], ["Boss", sw - 300, 1], ["Cấp", sw - 190, 1], ["Sát thương", sw - 20, 1]];
        var nameW = t == 0 ? sw - 420 : sw - 540;
        var hy = this._top - 128, ox = bg.x - sw / 2, i, c;
        for (i = 0; i < cols.length; i++) NumUnit.initLabel(ox + cols[i][1], hy, head, 20, cols[i][0], gameColor.gold, null, 0, 0, cols[i][2], 0.5);
        if (ranks.length == 0) NumUnit.initLabel(sw / 2, ih - 50, sc, 24, "Chưa có ai gây sát thương", cc.color(200, 200, 200, 255), null, 0, 0, 0.5, 0.5);
        for (i = 0; i < ranks.length; i++) {
            var r = ranks[i], y = ih - rowH / 2 - i * rowH - 4, col = r.rank <= 3 ? gameColor.gold : cc.color(255, 255, 255, 255);
            if (i % 2 == 0) { var band = cc.LayerColor.create(cc.color(255, 255, 255, 18), sw, rowH - 4); band.setPosition(0, y - rowH / 2 + 2); sc.addChild(band); }
            var vals = t == 0
                ? [r.rank, r.player_name, U.compact(r.damage_week), U.compact(r.damage_day), r.fights]
                : [r.rank, r.group_name, r.name + " B" + r.tier, r.level, U.compact(r.damage)];
            for (c = 0; c < cols.length; c++) {
                var txt = String(vals[c]);
                if (c == 1) this._fitName(sc, cols[c][1], y, txt, col, nameW);
                else NumUnit.initLabel(cols[c][1], y, sc, 22, txt, col, null, 0, 0, cols[c][2], 0.5);
            }
        }
        var mine = d.my_rank > 0 ? "Hạng của bạn: " + d.my_rank : "Bạn chưa có hạng";
        if (t == 0 && d.my_damage_week !== undefined) mine += "   Sát thương tuần: " + U.compact(d.my_damage_week);
        if (t == 1 && d.my_tier) mine = (d.my_rank > 0 ? "Hạng guild của bạn: " + d.my_rank : "Guild chưa có hạng") + "   Boss bậc " + d.my_tier;
        this._sum.setString(mine);
    }
});

// ---------------------------------------------------------------------------------------------
var GuildBossRewardsView = GuildBossPanel.extend({
    _info: null,
    _data: null,
    _tier: 1,
    // J383: bảng quà server có N dòng (gb_rewards TIER_ROWS = 9), bậc ≥ N dùng dòng N ⇒ dòng cuối là "Bậc N trở lên".
    // Trước đây chặn cứng 9 và ghi "Kokuo +1 - Bậc 9" khi Boss đang bậc 10 ⇒ người chơi tưởng sai bậc.
    ctor: function(info) { this._info = info; this._bossTier = Math.max(1, Math.floor(Number(info.tier) || 1)); this._tier = this._bossTier; this._super(); },

    initLayer: function() {
        this._super();
        this.setFade(200);
        this._frame("Quà Boss Guild", 780, 580);
        this._tabs(["Theo bậc", "Theo tuần"], this.setTab, this._top - 92);
        var self = this;
        GuildBossUtil.ask(this, SVRCMD.GuildBossRewards, [], function(d) {
            if (!d) { self.onClose(); return; }
            self._data = d;
            self._tier = Math.min(self._tier, Math.max(1, d.tiers.length));
            self.setTab(0);
        });
    },

    setTab: function(t) {
        if (!this._data) return;
        this._markTab(t);
        this._mode = t;
        if (this._nav) this._nav.setVisible(t == 0);
        if (t == 0) this.fillTier(); else this.fillWeekly();
    },

    _group: function(sc, y, label, cells, w) {
        NumUnit.initLabel(10, y, sc, 22, label, gameColor.gold, null, 0, 0, 0, 0.5);
        for (var i = 0; i < cells.length; i++) GuildBossUtil.rewardCell(sc, 250 + i * 76, y, cells[i], 58);
        return y - 72;
    },

    fillTier: function() {
        var U = GuildBossUtil, d = this._data, bg = this._bg, row = d.tiers[this._tier - 1] || d.tiers[d.tiers.length - 1], self = this;
        var ny = this._top - 140;
        // Nav (2 mũi tên + tên bậc) dựng MỘT lần; đổi bậc chỉ setString + dựng lại ô quà (scroll tự gỡ bản cũ).
        if (!this._nav) {
            var nav = cc.Node.create();
            this.addChild(nav, 4);
            this._nav = nav;
            var l = new cc.MenuItemImage(UnionRes.button_left_up, UnionRes.button_left_down, function() { var n = self._data.tiers.length; self._tier = self._tier > 1 ? self._tier - 1 : n; self.fillTier(); }, this);
            var r = new cc.MenuItemImage(UnionRes.button_right_up, UnionRes.button_right_down, function() { var n = self._data.tiers.length; self._tier = self._tier < n ? self._tier + 1 : 1; self.fillTier(); }, this);
            l.setPosition(bg.x - 150, ny); r.setPosition(bg.x + 150, ny);
            var m = cc.Menu.create(l, r);
            m.setPosition(0, 0);
            nav.addChild(m);
            this._navLabel = NumUnit.initLabel(bg.x, ny, nav, 28, "", cc.color(255, 255, 255, 255), null, 0, 0, 0.5, 0.5);
        }
        this._nav.setVisible(true);
        var nRows = d.tiers.length, last = this._tier >= nRows && nRows > 1;
        this._navLabel.setString(last ? "Bậc " + nRows + " trở lên" + (this._bossTier > nRows ? " (đang bậc " + this._bossTier + ")" : "") : row.name + "  -  Bậc " + this._tier);
        var top = ny - 34, bottom = bg.y - bg.height / 2 + 24, sc = this._scrollArea(top, bottom, 6 * 72 + 100), ih = sc.getInnerContainerSize().height, y = ih - 44;
        var names = [["member", "Mọi người đã đánh"], ["top1", "Top 1 sát thương"], ["top2", "Top 2 sát thương"], ["top3", "Top 3 sát thương"], ["killer", "Người kết liễu"], ["killer_bonus", "Kết liễu + đóng góp từ " + (Math.round(Number(((this._info && this._info.rules) || {}).killer_bonus_share || 0.1) * 100)) + "% (thêm)"]];
        for (var i = 0; i < names.length; i++) y = this._group(sc, y, names[i][1], row[names[i][0]] || []);
        NumUnit.initLabel(10, y + 10, sc, 22, "Bang nhận khi hạ Boss: kinh nghiệm +" + U.dot(row.guild_exp) + ", quỹ +" + U.dot(row.guild_fund), cc.color(255, 255, 255, 255), null, 0, 0, 0, 0.5);
    },

    fillWeekly: function() {
        var d = this._data, bg = this._bg, w = d.weekly || [];
        var top = this._top - 130, bottom = bg.y - bg.height / 2 + 24, sc = this._scrollArea(top, bottom, w.length * 72 + 90), ih = sc.getInnerContainerSize().height, y = ih - 20;
        NumUnit.initLabel(10, y, sc, 20, GuildBossUtil.wrap("Thư quà gửi cuối tuần cho thành viên có đánh Boss, theo hạng guild trên bảng xếp hạng toàn server.", 70), cc.color(210, 210, 210, 255), null, 0, 0, 0, 1);
        y -= 66;
        for (var i = 0; i < w.length; i++) {
            var label = w[i].from == w[i].to ? "Hạng " + w[i].from : "Hạng " + w[i].from + "-" + w[i].to;
            y = this._group(sc, y, label, w[i].items || []);
        }
    }
});

// ---------------------------------------------------------------------------------------------
var GuildBossRulesView = GuildBossPanel.extend({
    _info: null,
    ctor: function(info) { this._info = info; this._super(); },

    // mọi số lấy từ info.rules (server/guild_boss.js rules()) — không viết cứng số nào
    lines: function() {
        var R = this._info.rules || {}, U = GuildBossUtil;
        var pc = function(x) { return (Math.round(Number(x) * 10000) / 100 + "").replace(".", ",") + "%"; };
        var spill = Number(R.spill_on) !== 0;
        var L = [
            "THỂ LỆ BOSS GUILD (đọc kỹ để biết cách nhận quà)",
            "1. Mở Boss: bang đạt cấp " + R.open_guild_lv + 
                " thì mở. Bang nào cũng có một Vĩ thú riêng, thanh máu CHUNG cho cả bang cùng đánh.",
            "2. Lượt đánh: mỗi người có " + R.daily_fights + " lượt/ngày, làm mới lúc " + "00:00" +
                ". Một ninja chỉ đánh 1 lần/ngày. Đội tối đa 5 ninja, thuê thêm tối đa " + R.max_hires + " lính của bang (Trại Lính), một lính chỉ thuê 1 lần/ngày.",
            "3. Bậc Boss: bậc càng cao máu, giáp và sát thương của Vĩ thú càng mạnh. Máu bậc 1 là " + U.dot(R.hp_t1) + ", bậc 5 là " +
                U.dot(R.hp_t5) + ", bậc 10 là " + U.dot(R.hp_t10) + ". Hạ Boss thì bậc kế xuất hiện ngay; đầu tuần (thứ Hai 00:00) Boss lùi " + R.retreat_tiers + " bậc.",
            "4. Phá giáp: thêm một thành viên khác nhau đã đánh trong ngày, cả bang gây thêm +" + U.pct(R.armor_step) + " sát thương, cộng dồn tối đa +" + U.pct(R.armor_cap) + ".",
            "5. Hiệu triệu: Bang chủ/Phó bang bấm 1 lần/ngày, trong " + R.rally_min + " phút cả bang gây thêm +" + U.pct(R.rally_bonus) + " sát thương." +
                ((Number(R.rally_hi_daily) || 1) > 1 ? " Boss từ bậc " + R.rally_hi_tier + " trở lên: được " + R.rally_hi_daily + " lần/ngày, lần sau cách lần trước ít nhất " + R.rally_gap_h + " giờ." : ""),
            "6. Sát thương = sát thương gốc x (1 + phá giáp + hiệu triệu)." + (spill
                ? " Đòn kết liễu còn dư thì sát thương dư TRÀN sang bậc kế và tính là đóng góp của bạn ở bậc đó (một trận không hạ được 2 bậc)."
                : " Đòn kết liễu chỉ tính phần máu còn lại."),
            "7. Quà mỗi trận: " + U.dot(R.fight_gold) + " vàng (tối đa " + U.dot(R.fight_gold_day_cap) + " vàng/ngày) và điểm cống hiến: " + R.point_base +
                " điểm, cứ " + U.dot(R.dmg_per_point) + " sát thương được thêm 1 điểm, tối đa " + R.point_fight_cap + " điểm/trận và " + R.point_day_cap + " điểm/ngày.",
            "8. Quà hạ Boss theo ĐÓNG GÓP: đóng góp = sát thương của bạn ở bậc đó chia máu tối đa của bậc. Đóng góp từ " + pc(R.full_share) +
                " trở lên nhận ĐỦ quà thành viên; thấp hơn thì quà giảm theo tỉ lệ (ví dụ " + pc(Number(R.full_share) / 2) + " nhận một nửa), vàng luôn được tối thiểu " +
                pc(R.min_gold_share) + ".",
            "9. Top 1, 2, 3 sát thương của bậc nhận thêm quà riêng, lớn hơn quà thành viên (xem chi tiết ở mục Quà hạ Boss).",
            "10. Người kết liễu (đòn hạ Boss) được bang thông báo trên chat và nhận quà kết liễu " + U.dot(R.killer_gold) + " vàng x bậc nếu đóng góp từ " + pc(R.full_share) + "." +
                (R.killer_bonus_share !== undefined ? " Nếu đóng góp từ " + pc(R.killer_bonus_share) + " trở lên thì nhận THÊM quà kết liễu lớn (" + U.dot(R.killer_bonus_gold) +
                " vàng x bậc, Kim cương, Chìa khóa vàng, từ bậc 5 có Rương Nhẫn cụ huyền thoại). Quà top 1-3 vẫn giữ nguyên, người kết liễu nằm trong top vẫn nhận cả hai." : ""),
            "11. Điều kiện nhận quà hạ Boss: ở trong bang ít nhất " + R.join_hours + " giờ lúc Boss bị hạ (vẫn đánh được nhưng chưa có quà). Quà gửi qua thư ngay khi hạ Boss; người không online nhận ở lần đăng nhập sau.",
            "12. Cuối tuần, bang có đánh Boss nhận thư quà theo hạng bang trên bảng xếp hạng toàn server."
        ];
        return L;
    },

    initLayer: function() {
        this._super();
        this.setFade(200);
        var bg = this._frame("Thể lệ Boss Guild", 780, 580);
        var lines = this.lines(), wrapped = [], total = 0, i, fs = 22, lh = 28;
        for (i = 0; i < lines.length; i++) {
            var w = GuildBossUtil.wrap(lines[i], 58);
            wrapped.push(w);
            total += (w.split("\n").length) * lh + 12;
        }
        var top = this._top - 76, bottom = bg.y - bg.height / 2 + 24, sc = this._scrollArea(top, bottom, total + 20), y = sc.getInnerContainerSize().height - 8;
        for (i = 0; i < wrapped.length; i++) {
            var t = NumUnit.initLabel(12, y, sc, fs, wrapped[i], i == 0 ? cc.color(255, 190, 60, 255) : cc.color(255, 255, 255, 255), null, 0, 0, 0, 1);
            y -= t.getContentSize().height + 12;
        }
    }
});
