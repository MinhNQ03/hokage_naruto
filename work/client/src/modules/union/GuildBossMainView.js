/**
 * T183b — BOSS GUILD (Vĩ thú): màn chính. Luật = work/docs/game_spec/boss_guild.md. ES5.
 * Server: GuildBossInfo/Fight/Rally/Rank/Rewards (server/guild_boss.js). Mọi số hiển thị lấy từ gói tin server.
 */
var GuildBossUtil = {
    // 1234567 -> "1.234.567"
    dot: function(n) {
        n = Math.floor(Number(n) || 0);
        var s = String(Math.abs(n)), out = "";
        while (s.length > 3) { out = "." + s.slice(-3) + out; s = s.slice(0, -3); }
        return (n < 0 ? "-" : "") + s + out;
    },
    // gọn: >= 1 tỷ "1,25 tỷ", >= 1 triệu "12,5 triệu", còn lại có dấu chấm nghìn
    compact: function(n) {
        n = Math.floor(Number(n) || 0);
        var f = function(v) { return String(Math.round(v * 100) / 100).replace(".", ","); };
        if (n >= 1e9) return f(n / 1e9) + " tỷ";
        if (n >= 1e6) return f(n / 1e6) + " triệu";
        return GuildBossUtil.dot(n);
    },
    pct: function(x) { return String(Math.round((Number(x) || 0) * 1000) / 10).replace(".", ",") + "%"; },
    mulText: function(x) { return "\u00d7" + String(Math.round((Number(x) || 1) * 100) / 100).replace(".", ","); },
    // engine cắt chữ có dấu GIỮA từ ⇒ tự xuống dòng theo TỪ rồi vẽ label không giới hạn chiều rộng
    wrap: function(str, maxChars) {
        var words = String(str).split(" "), lines = [], cur = "";
        for (var i = 0; i < words.length; i++) {
            if (cur && (cur + " " + words[i]).length > maxChars) { lines.push(cur); cur = words[i]; }
            else cur = cur ? cur + " " + words[i] : words[i];
        }
        if (cur) lines.push(cur);
        return lines.join("\n");
    },
    nowSec: function() { return Math.floor(Cache.getServerTime() / 1000); },
    // nút bấm theo kiểu nút có sẵn của UnionView (ảnh nút giữa + chữ vàng viền nâu)
    button: function(parent, x, y, text, cb, target, scale) {
        var b = new cc.MenuItemImage(UiRes.button_middle_up, UiRes.button_middle_down, cb, target);
        b.setPosition(x, y);
        if (scale) b.setScale(scale);
        NumUnit.initLabelWithStrParser(b.width / 2, b.height / 2, b, text, null, null, null, null, null, null, null, gameColor.btn_yellow, 3);
        var m = cc.Menu.create(b);
        m.setPosition(0, 0);
        parent.addChild(m, 5);
        return b;
    },
    // ô quà {type,item_id,amount}: icon theo hàm có sẵn (Activity.getItemIcon) + số lượng dưới ô
    rewardCell: function(parent, x, y, cell, size) {
        var frame = NumUnit.initImage(x, y, "#item_frame_3.png", parent, 1);
        var icon = Activity.getItemIcon(cell, "active");
        if (icon) {
            var ic = NumUnit.initImage(frame.width / 2, frame.height / 2, icon, frame, 0);
            ic.setScale(Math.min(1, (frame.width - 8) / Math.max(1, ic.width)));
        }
        var amt = NumUnit.initLabel(frame.width - 6, 6, frame, 20, GuildBossUtil.compact(cell.amount), cc.color.WHITE, null, 0, 0, 1, 0);
        amt.enableStroke(cc.color(0, 0, 0, 255), 3);
        if (size) frame.setScale(size / frame.width);
        return frame;
    },
    // gửi lệnh, chờ đúng 1 gói trả về; lỗi server ⇒ toast error.msg (getPkgError đã báo) ⇒ cb(null)
    ask: function(owner, cmd, params, cb) {
        EventDispatcher.shared().addListener(cmd, function(c, data) {
            EventDispatcher.shared().removeListenerByDelgate(owner, cmd);
            Loading.remove();
            if (pkgReader.getPkgError(data)) { cb(null); return; }
            cb(data.data || {});
        }, owner);
        Loading.add();
        Netty.shared().sendPackage(cmd, params || []);
    },
    // mở Boss Guild từ màn bang (hoặc sau trận: result = gói GuildBossFight để hiện bảng kết quả)
    open: function(parent, result) {
        var owner = parent;
        GuildBossUtil.ask(owner, SVRCMD.GuildBossInfo, [], function(info) {
            if (!info) return;
            GuildBossUtil.askTeam(owner, function(team) {
                var old = parent.getChildByTag(GuildBossUtil.TAG);
                if (old) old.removeFromParent(true);
                var v = new GuildBossMainView(info, team);
                parent.addChild(v, 50, GuildBossUtil.TAG);
                if (result) v.addChild(new GuildBossResultView(result, info), 60);
            });
        });
    },
    // đồng đội đã đánh hôm nay = bảng "Trong guild" có damage_day > 0 (lỗi ⇒ dải trống, không chặn màn)
    askTeam: function(owner, cb) {
        EventDispatcher.shared().addListener(SVRCMD.GuildBossRank, function(c, data) {
            EventDispatcher.shared().removeListenerByDelgate(owner, SVRCMD.GuildBossRank);
            Loading.remove();
            var out = [], rk = (data && data.data && data.data.ranks) || [];
            for (var i = 0; i < rk.length; i++) if (Number(rk[i].damage_day) > 0) out.push(rk[i]);
            cb(out);
        }, owner);
        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GuildBossRank, [0]);
    },
    TAG: 77183
};

var GuildBossMainView = BaseLayer.extend({
    _info: null,
    _team: null,
    _shown: 1,          // tỉ lệ máu đang hiển thị (chạy từ đầy về giá trị thật)
    _animT: 0,

    ctor: function(info, team) {
        this._info = info;
        this._team = team || [];
        this._super();
    },

    // thanh máu dùng ảnh khung/thanh máu của game (ui_fight) — nạp kèm, BaseLayer tự giải phóng khi đóng
    addRes: function() {
        this._super([res.Ui_fight_plist, res.Ui_fight_png]);
    },

    // thanh nền + thanh đầy kiểu 9-mảnh để kéo dài mà giữ viền
    _bar: function(x, y, w, h) {
        var board = cc.Scale9Sprite.createWithSpriteFrameName("progressbar_blood_board.png", cc.rect(8, 6, 95, 10));
        board.setContentSize(cc.size(w, h));
        board.setPosition(x, y);
        this.addChild(board, 3);
        var fill = cc.Sprite.create("#bar_red.png");     // ảnh thanh máu đỏ có sẵn (kéo giãn theo tỉ lệ)
        fill.setAnchorPoint(cc.p(0, 0.5));
        fill.setPosition(x - w / 2 + 3, y);
        fill.setScaleY((h - 8) / fill.height);
        this.addChild(fill, 4);
        this._fill = fill;
        this._fillMax = w - 6;
        this._fillH = h - 8;
    },

    // một dòng thông tin: icon nhỏ + chữ
    _row: function(x, y, iconFrame) {
        var ic = NumUnit.initImage(x + 18, y, iconFrame, this, 5);
        ic.setScale(Math.min(1, 34 / Math.max(ic.width, ic.height)));
        var lb = NumUnit.initLabel(x + 46, y, this, 22, "", cc.color(255, 255, 255, 255), null, 0, 0, 0, 0.5);
        lb.setLocalZOrder(5);
        return lb;
    },

    initLayer: function() {
        this._super();
        var W = WINSIZE.width, H = WINSIZE.height, info = this._info;
        this.setFade(235);
        // nền: ảnh có sẵn của Boss liên server (nạp riêng, lỗi nạp ⇒ giữ nền tối)
        var self = this;
        cc.loader.load([Cache.crossBossBg], function() {
            if (!self.getParent()) return;
            var bg = cc.Sprite.create(Cache.crossBossBg);
            bg.setPosition(W / 2, H / 2);
            bg.setScale(Math.max(W / bg.width, H / bg.height));
            bg.setOpacity(170);
            self.addChild(bg, -1);
        });
        NumUnit.initBtnBack(50, H - 50, this, this.onClose);

        var panelW = Math.min(350, W * 0.34), px = W - panelW / 2 - 18;
        var cx = (W - panelW - 36) / 2 + 40;

        // khung tên (như ảnh quảng bá): nhãn BOSS GUILD nhỏ + tên lớn + chip bậc
        var plaque = NumUnit.initScale9Sprite(cx, H - 82, 340, 120, this, 2);
        plaque.setOpacity(205);
        var tag = NumUnit.initLabel(cx, H - 42, this, 18, "BOSS GUILD", cc.color(255, 190, 110, 255), null, 0, 0, 0.5, 0.5);
        tag.enableStroke(cc.color(60, 20, 0, 255), 3);
        this._title = NumUnit.initLabel(cx, H - 82, this, 42, info.name || "", gameColor.gold, null, 0, 0, 0.5, 0.5);
        this._title.enableStroke(cc.color(60, 20, 0, 255), 4);
        NumUnit.initScale9Sprite(cx, H - 120, 130, 30, this, 6);
        this._tier = NumUnit.initLabel(cx, H - 120, this, 22, "Bậc " + info.tier, cc.color(255, 255, 255, 255), null, 0, 0, 0.5, 0.5);
        this._tier.setLocalZOrder(5);

        // hình vĩ thú (skeleton có sẵn theo beast_id 30001..30009)
        var bi = Math.max(1, Math.min(9, (Number(info.beast_id) || 30001) - 30000));
        var holder = cc.Node.create();
        holder.setPosition(cx, H * 0.5);
        this._holder = holder;
        holder.runAction(cc.RepeatForever.create(cc.Sequence.create(
            cc.Spawn.create(cc.ScaleTo.create(1.3, 1.025), cc.MoveBy.create(1.3, cc.p(0, 5))),
            cc.Spawn.create(cc.ScaleTo.create(1.3, 1), cc.MoveBy.create(1.3, cc.p(0, -5))))));
        this.addChild(holder, 2);
        var beast = DragonBonesNode.create("skeleton_tails_" + bi, "texture_tails_" + bi, "effect_tails_" + bi);
        if (beast) {
            beast.setScale(Math.min(0.5, H / 1300));
            holder.addChild(beast);
            beast.gotoAndPlay("effect");
            juggler.add(beast);
            this._beast = beast;
        }
        // bóng dưới chân
        var shadow = cc.LayerColor.create(cc.color(0, 0, 0, 70), 260, 18);
        shadow.setPosition(cx - 130, H * 0.5 - 150);
        this.addChild(shadow, 1);

        // thanh máu ngay dưới chân boss + dòng kết liễu
        var barW = Math.min(500, cx * 2 - 60), barY = 96;
        this._bar(cx, barY, barW, 36);
        this._hpTxt = NumUnit.initLabel(cx, barY, this, 22, "", cc.color(255, 255, 255, 255), null, 0, 0, 0.5, 0.5);
        this._hpTxt.enableStroke(cc.color(0, 0, 0, 255), 4);
        this._hpTxt.setLocalZOrder(6);
        var kc = NumUnit.initScale9Sprite(cx, barY - 46, 330, 36, this, 2);
        kc.setOpacity(190);
        this._killTxt = NumUnit.initLabel(cx, barY - 46, this, 22, "", cc.color(255, 230, 160, 255), null, 0, 0, 0.5, 0.5);
        this._killTxt.setLocalZOrder(5);

        // dải "Đồng đội hôm nay" (gắn với chip Phá giáp)
        this._teamNode = cc.Node.create();
        this._teamNode.setPosition(cx, 174);
        this._teamW = barW;
        this.addChild(this._teamNode, 5);

        // bảng thông tin bên phải
        var cardH = H - 36, cardY = H / 2;
        var card = NumUnit.initScale9Sprite(px, cardY, panelW, cardH, this, 2);
        card.setOpacity(225);
        var top = cardY + cardH / 2;
        var ttl = NumUnit.initScale9Sprite(px, top - 36, panelW - 40, 40, this, 6);
        NumUnit.initImage(px - panelW / 2 + 38, top - 36, UiRes.explain_zs, this);
        NumUnit.initImage(px + panelW / 2 - 38, top - 36, UiRes.explain_zs, this).scaleX = -1;
        NumUnit.initLabel(px, top - 36, this, 26, "Thông tin trận", cc.color(255, 255, 255, 255), null, 0, 0, 0.5, 0.5).setLocalZOrder(5);
        var lx = px - panelW / 2 + 22, y0 = top - 90, step = 42;
        this._rArmor = this._row(lx, y0, UnionRes.guild_fight_cs);
        this._rRally = this._row(lx, y0 - step, UnionRes.guild_fight_cs);
        this._rMul = this._row(lx, y0 - 2 * step, UnionRes.guild_fight_cs);
        this._rFight = this._row(lx, y0 - 3 * step, UnionRes.guild_yongbing);
        this._rDay = this._row(lx, y0 - 4 * step, UnionRes.guild_fight);
        this._rWeek = this._row(lx, y0 - 5 * step, UnionRes.guild_fight);
        this._rMul.setColor(gameColor.gold);

        // nút: Đánh to nhất, lưới 2x2 đều bên dưới, tất cả nằm trong khung
        var gx = panelW / 4 + 2, r1 = cardY - cardH / 2 + 118, r2 = cardY - cardH / 2 + 52;
        this._glow = NumUnit.initScale9Sprite(px, r1 + 92, 280, 118, this, 12);
        this._glow.setColor(cc.color(255, 210, 60, 255));
        this._glow.setVisible(false);
        this._glow.runAction(cc.RepeatForever.create(cc.Sequence.create(cc.FadeTo.create(0.7, 70), cc.FadeTo.create(0.7, 255))));
        this._fightBtn = GuildBossUtil.button(this, px, r1 + 92, "Đánh", this.onFight, this, 1.5);
        this._noTurn = NumUnit.initLabel(px, r1 + 92 + 66, this, 20, "Hết lượt, quay lại ngày mai", cc.color(255, 130, 110, 255), null, 0, 0, 0.5, 0.5);
        this._noTurn.setLocalZOrder(6);
        this._joinWait = NumUnit.initLabel(px, cardY + cardH / 2 - 298, this, 18, "", cc.color(255, 190, 60, 255), null, 0, 0, 0.5, 0.5);
        this._joinWait.setLocalZOrder(6);
        this._rallyBtn = GuildBossUtil.button(this, px - gx, r1, "Hiệu triệu", this.onRally, this, 0.95);
        this._rankBtn = GuildBossUtil.button(this, px + gx, r1, "Xếp hạng", this.onRank, this, 0.95);
        GuildBossUtil.button(this, px - gx, r2, "Quà", this.onRewards, this, 0.95);
        GuildBossUtil.button(this, px + gx, r2, "Thể lệ", this.onRules, this, 0.95);

        this.refreshView();
        this.schedule(this.onTick, 1);
        this.schedule(this.onPulse, 0.6);
        this.schedule(this.onAnim, 0);
    },

    _drawTeam: function() {
        var n = this._teamNode, info = this._info, U = GuildBossUtil, w = this._teamW, team = this._team, i;
        n.removeAllChildren();
        var bgp = NumUnit.initScale9Sprite(0, 0, w, 96, n, 2);
        bgp.setOpacity(195);
        var step = Number((info.rules || {}).armor_step) || 0, cap = Number((info.rules || {}).armor_cap) || 0;
        NumUnit.initLabel(-w / 2 + 14, 30, n, 20, "Đồng đội hôm nay: " + (info.distinct_today || 0) + " người = phá giáp +" + U.pct(info.armor), gameColor.gold, null, 0, 0, 0, 0.5);
        var full = cap > 0 && Number(info.armor) >= cap - 1e-9;
        NumUnit.initLabel(-w / 2 + 14, -34, n, 18, full ? "Đã đạt phá giáp tối đa" : "Gọi thêm 1 đồng đội đánh: phá giáp +" + U.pct(step), cc.color(210, 210, 210, 255), null, 0, 0, 0, 0.5);
        var shown = Math.min(team.length, 8);
        for (i = 0; i < shown; i++) {
            var ic = Number(team[i].icon) || 10010;
            var av = NumUnit.initImageTwo(-w / 2 + 36 + i * 42, -4, gamePlayer.getIcon(ic), gamePlayer.getFrame(ic), n);
            av.setScale(0.34);
        }
        if (team.length > shown) NumUnit.initLabel(-w / 2 + 36 + shown * 42, -4, n, 22, "+" + (team.length - shown), cc.color(255, 255, 255, 255), null, 0, 0, 0, 0.5);
        if (team.length == 0) NumUnit.initLabel(-w / 2 + 14, -4, n, 20, "Chưa ai đánh hôm nay, hãy là người đầu tiên", cc.color(200, 200, 200, 255), null, 0, 0, 0, 0.5);
    },

    // máu chạy từ đầy về giá trị thật; dừng khi tới nơi
    onAnim: function(dt) {
        var info = this._info, target = info.hp_max > 0 ? Math.max(0, Math.min(1, info.hp / info.hp_max)) : 0;
        if (this._animT >= 1) return;
        this._animT = Math.min(1, this._animT + dt / 0.9);
        var k = 1 - Math.pow(1 - this._animT, 3), r = this._from + (target - this._from) * k;
        this._shown = r;
        this._fill.setScaleX(Math.max(r > 0 ? 14 : 0, Math.round(this._fillMax * r)) / this._fill.width);
        this._fill.setVisible(r > 0);
        this._hpTxt.setString("HP còn " + GuildBossUtil.compact(info.hp_max * r) + " / " + GuildBossUtil.compact(info.hp_max));
    },

    // máu < 30%: boss nhấp nháy đỏ nhẹ
    onPulse: function() {
        if (!this._beast) return;
        var info = this._info, low = info.hp_max > 0 && info.hp / info.hp_max < 0.3 && info.hp > 0;
        this._pulse = !this._pulse;
        this._beast.setColor(low && this._pulse ? cc.color(255, 120, 110, 255) : cc.color(255, 255, 255, 255));
    },

    refreshView: function() {
        var info = this._info, ratio = info.hp_max > 0 ? Math.max(0, Math.min(1, info.hp / info.hp_max)) : 0;
        this._title.setString(info.name || "");
        this._tier.setString("Bậc " + info.tier);
        this._from = this._first === undefined ? 1 : this._shown;
        this._first = false;
        this._animT = 0;
        this._killTxt.setString(info.killer ? "Kết liễu: " + info.killer : "Chưa có người kết liễu");
        var rules = info.rules || {};
        this._rArmor.setString("Phá giáp +" + GuildBossUtil.pct(info.armor) + " (" + (info.distinct_today || 0) + " người)");
        this._rMul.setString("Hệ số sát thương " + GuildBossUtil.mulText(info.mul));
        this._rFight.setString("Lượt còn " + info.fights_left + "/" + (rules.daily_fights || 0));
        this._rDay.setString("Sát thương ngày: " + GuildBossUtil.compact(info.my_damage_day));
        this._rWeek.setString("Sát thương tuần: " + GuildBossUtil.compact(info.my_damage_week));
        var gray = cc.color(120, 120, 120, 255), white = cc.color(255, 255, 255, 255), noTurn = info.fights_left <= 0;
        this._fightBtn.setColor(noTurn ? gray : white);
        this._noTurn.setVisible(noTurn);
        var rw = Number(info.reward_wait_hours) || 0;   // J255: người mới vào bang chưa đủ join_hours
        this._joinWait.setVisible(rw > 0);
        if (rw > 0) this._joinWait.setString(GuildBossUtil.wrap("Bạn mới vào bang: còn ~" + rw + " giờ nữa mới nhận quà hạ Boss (vẫn đánh được)", 30));
        this._rallyBtn.setColor(info.can_rally ? white : gray);   // chỉ Chủ/Phó, 1 lần/ngày: xám + báo lý do khi bấm
        this._drawTeam();
        this.onTick();
    },

    onTick: function() {
        var now = GuildBossUtil.nowSec(), left = (Number(this._info.rally_until) || 0) - now, rb = (this._info.rules || {}).rally_bonus;
        var nx = (Number(this._info.rally_next_at) || 0) - now, used = Number(this._info.rally_used) || 0, max = Number(this._info.rally_max) || 1;
        var nextTxt = nx > 0 ? "Hiệu triệu lần " + (used + 1) + ": sau " + Math.floor(nx / 3600) + ":" + (Math.floor((nx % 3600) / 60) < 10 ? "0" : "") + Math.floor((nx % 3600) / 60) : "";
        this._glow.setVisible(left > 0);    // Hiệu triệu đang mở ⇒ ánh sáng vàng quanh nút Đánh
        if (left > 0 && !(nextTxt && now % 8 >= 5)) {   // J475d: đang hiệu triệu mà còn lượt sau ⇒ xen 3s/8s giờ lần sau
            var m = Math.floor(left / 60), s = left % 60;
            this._rRally.setString("Hiệu triệu +" + GuildBossUtil.pct(rb) + ": còn " + (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s);
            this._rRally.setColor(gameColor.gold);
        } else {
            this._rRally.setString(nextTxt || (used >= max && used > 0 ? "Hiệu triệu: hết lượt hôm nay (" + used + "/" + max + ")" : "Hiệu triệu: chưa kích hoạt"));
            this._rRally.setColor(nextTxt ? cc.color(120, 220, 255, 255) : cc.color(200, 200, 200, 255));
        }
    },

    reload: function() {
        var self = this;
        GuildBossUtil.ask(this, SVRCMD.GuildBossInfo, [], function(info) {
            if (!info) return;
            GuildBossUtil.askTeam(self, function(team) {
                self._info = info;
                self._team = team;
                self.refreshView();
            });
        });
    },

    onFight: function() {
        if (this._info.fights_left <= 0) { NumUnit.prompts("Hôm nay bạn đã hết lượt đánh Boss Guild"); return; }
        this.addChild(new GuildBossEmbattleView(this._info), 20);
    },

    onRally: function() {
        if (!this._info.can_rally) {
            // J475d: báo đúng trạng thái — đang hiệu triệu / chờ lần sau / hết lượt / không phải Bang chủ
            var now = GuildBossUtil.nowSec(), nx = (Number(this._info.rally_next_at) || 0) - now;
            var used = Number(this._info.rally_used) || 0, max = Number(this._info.rally_max) || 1;
            var wait = nx > 0 ? "lần " + (used + 1) + " mở sau " + Math.floor(nx / 3600) + " giờ " + Math.floor((nx % 3600) / 60) + " phút" : "";
            NumUnit.prompts((Number(this._info.rally_until) || 0) > now ? "Bang đang hiệu triệu" + (wait ? ", " + wait : "")
                : wait ? "Hiệu triệu " + wait
                : used >= max && used > 0 ? "Hôm nay bang đã dùng hết lượt hiệu triệu (" + used + "/" + max + ")"
                : "Chỉ Bang chủ / Phó bang được hiệu triệu");
            return;
        }
        var self = this;
        GuildBossUtil.ask(this, SVRCMD.GuildBossRally, [], function(d) {
            if (!d) return;
            NumUnit.prompts("Đã hiệu triệu! Sát thương cả bang tăng, tin đã gửi vào kênh chat bang");
            self.reload();
        });
    },

    onRank: function() { this.addChild(new GuildBossRankView(this._info), 20); },
    onRewards: function() { this.addChild(new GuildBossRewardsView(this._info), 20); },
    onRules: function() { this.addChild(new GuildBossRulesView(this._info), 20); },

    onExit: function() {
        if (this._beast) { try { juggler.remove(this._beast); } catch (e) { /* đã gỡ */ } }
        this._super();
    }
});
