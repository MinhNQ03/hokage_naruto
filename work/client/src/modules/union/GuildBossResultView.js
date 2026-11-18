/**
 * T183b — BOSS GUILD: bảng kết quả sau trận (sát thương gốc × hệ số = sát thương, máu còn, quà, kết liễu).
 * d = gói GuildBossFight, info = gói GuildBossInfo mới (lấy tên Boss/hp_max/rules).
 */
var GuildBossResultView = BaseLayer.extend({
    _d: null,
    _info: null,

    ctor: function(d, info) {
        this._d = d;
        this._info = info;
        this._super();
    },

    initLayer: function() {
        this._super();
        var d = this._d, info = this._info, U = GuildBossUtil, rw = d.reward || {}, kill = rw.kill;
        var W = WINSIZE.width, H = WINSIZE.height, pw = 640, ph = Math.min(H - 10, (kill ? 560 : 500) + (Number(d.spill_dmg) > 0 ? 34 : 0));
        var bg = NumUnit.initScale9Sprite(W / 2, H / 2, pw, ph, this, 2);
        var top = bg.y + ph / 2, lx = bg.x - pw / 2 + 50, rx = bg.x + pw / 2 - 50;
        var di = NumUnit.initScale9Sprite(bg.x, top - 38, 560, 44, this, 6);
        NumUnit.initImage(di.x - 190, di.y, UiRes.explain_zs, this);
        NumUnit.initImage(di.x + 190, di.y, UiRes.explain_zs, this).scaleX = -1;
        NumUnit.initLabel(bg.x, di.y, this, 30, d.killed ? "Hạ Boss!" : "Kết quả trận đánh");
        NumUnit.initBtnClose(bg.x + pw / 2 - 10, top - 10, this, this.onClose);

        var y = top - 84;
        if (d.killed) {
            var k = NumUnit.initLabel(bg.x, y, this, 30, "Bạn đã kết liễu " + (kill && kill.name ? kill.name : (info.name || "Boss")) + "!", gameColor.gold, null, 0, 0, 0.5, 0.5);
            k.enableStroke(cc.color(60, 20, 0, 255), 4);
            y -= 34;
        }
        var row = function(label, value, color) {
            NumUnit.initLabel(lx, y, bg.parent, 24, label, cc.color(255, 255, 255, 255), null, 0, 0, 0, 0.5);
            var v = NumUnit.initLabel(rx, y, bg.parent, 24, value, color || cc.color(255, 255, 255, 255), null, 0, 0, 1, 0.5);
            y -= 34;
            return v;
        };
        // số chạy lên rồi nảy; hệ số bay vào sau
        this._counts = [];
        var rawL = row("Sát thương gốc", "0");
        this._counts.push({ lb: rawL, to: Number(d.raw_damage) || 0 });
        var mulL = row("Hệ số guild (phá giáp + hiệu triệu)", U.mulText(d.mul));
        mulL.setScale(3);
        mulL.setOpacity(0);
        mulL.runAction(cc.Sequence.create(cc.DelayTime.create(0.9), cc.Spawn.create(cc.FadeIn.create(0.25), cc.EaseBackOut.create(cc.ScaleTo.create(0.35, 1)))));
        var dmgL = row("Sát thương gây ra", "0", gameColor.gold);
        this._counts.push({ lb: dmgL, to: Number(d.damage) || 0, bounce: true, delay: 1.3 });
        // J306: sát thương dư của đòn kết liễu tràn sang bậc kế (đã gồm trong "Sát thương gây ra")
        if (Number(d.spill_dmg) > 0) row("Tràn sang bậc " + d.spill_tier, "+" + U.dot(d.spill_dmg), cc.color(255, 190, 60, 255));
        this._t = 0;
        this.schedule(this.onCount, 0);

        // máu Boss còn
        var hmax = Number(d.hp_max) || Number(info.hp_max) || 1, ratio = Math.max(0, Math.min(1, (Number(d.hp) || 0) / hmax)), bw = pw - 100;
        var bb = cc.LayerColor.create(cc.color(20, 8, 4, 220), bw + 4, 28);
        bb.setPosition(lx - 2, y - 14);
        this.addChild(bb, 3);
        var fill = cc.LayerColor.create(cc.color(206, 36, 28, 255), Math.max(ratio > 0 ? 2 : 0, Math.round(bw * ratio)), 24);
        fill.setPosition(lx, y - 12);
        this.addChild(fill, 4);
        var ht = NumUnit.initLabel(bg.x, y, this, 20, "HP còn " + U.compact(d.hp) + " / " + U.compact(hmax), cc.color(255, 255, 255, 255), null, 0, 0, 0.5, 0.5);
        ht.enableStroke(cc.color(0, 0, 0, 255), 3);
        ht.setLocalZOrder(6);
        y -= 44;

        // quà trận
        NumUnit.initLabel(lx, y, this, 26, "Quà trận đánh", gameColor.gold, null, 0, 0, 0, 0.5);
        var cells = [];
        if (Number(rw.gold) > 0) cells.push({ type: 3, item_id: 0, amount: rw.gold });
        if (Number(rw.group_point) > 0) cells.push({ type: 9, item_id: 0, amount: rw.group_point });
        if (cells.length == 0) NumUnit.initLabel(rx, y, this, 22, "Hôm nay đã đạt trần quà trận", cc.color(200, 200, 200, 255), null, 0, 0, 1, 0.5);
        for (var i = 0; i < cells.length; i++) U.rewardCell(this, rx - 34 - (cells.length - 1 - i) * 74, y - 2, cells[i], 56);
        y -= 66;

        if (kill) {
            NumUnit.initLabel(lx, y, this, 24, "Quà hạ Boss", gameColor.gold, null, 0, 0, 0, 0.5);
            y -= 30;
            NumUnit.initLabel(lx, y, this, 20, "Kinh nghiệm bang +" + U.dot(kill.exp) + "  \u00b7  Quỹ bang +" + U.dot(kill.fund), cc.color(255, 255, 255, 255), null, 0, 0, 0, 0.5);
            y -= 28;
            var jh = (info.rules || {}).join_hours, mail = kill.eligible > 0 ? "Quà hạ Boss đã gửi vào thư của bạn" : "Vào bang chưa đủ " + jh + " giờ nên chưa nhận quà hạ Boss";
            var nxt = d.next_tier ? "Boss bậc " + d.next_tier + " đã xuất hiện" : "";
            if (kill.eligible > 0) {
                NumUnit.initLabel(lx, y, this, 19, mail + "  \u00b7  " + nxt, cc.color(210, 210, 210, 255), null, 0, 0, 0, 0.5);
            } else {
                NumUnit.initLabel(lx, y, this, 19, mail, cc.color(210, 210, 210, 255), null, 0, 0, 0, 0.5);
                y -= 26;
                if (nxt) NumUnit.initLabel(lx, y, this, 19, nxt, cc.color(210, 210, 210, 255), null, 0, 0, 0, 0.5);
            }
        }

        if (d.killed) this.killEffect(bg.x, bg.y);

        var self = this;
        U.button(this, bg.x, bg.y - ph / 2 + 34, "Đóng", function() { self.onClose(); }, this);
    },

    onCount: function(dt) {
        this._t += dt;
        var all = true;
        for (var i = 0; i < this._counts.length; i++) {
            var c = this._counts[i], t0 = c.delay || 0, k = Math.max(0, Math.min(1, (this._t - t0) / 0.9));
            if (this._t < t0 && c.bounce) { all = false; continue; }
            var e = 1 - Math.pow(1 - k, 3);
            c.lb.setString(GuildBossUtil.dot(c.to * e));
            if (k < 1) all = false;
            else if (c.bounce && !c.done) {
                c.done = true;
                c.lb.runAction(cc.Sequence.create(cc.ScaleTo.create(0.12, 1.3), cc.ScaleTo.create(0.12, 1)));
            }
        }
        if (all) this.unschedule(this.onCount);
    },

    // hạ boss: chớp sáng + hạt nổ + sao + chữ KẾT LIỄU! (toàn bộ tài nguyên có sẵn: weishou.plist, skeleton_tails_star)
    killEffect: function(x, y) {
        var W = WINSIZE.width, H = WINSIZE.height, self = this;
        var flash = cc.LayerColor.create(cc.color(255, 255, 255, 255), W * 1.5, H * 1.5);
        flash.setPosition(-W / 4, -H / 4);
        this.addChild(flash, 80);
        flash.runAction(cc.Sequence.create(cc.FadeOut.create(0.6), cc.RemoveSelf.create()));
        try {
            var ps = cc.ParticleSystem.create("res/weishou.plist");
            ps.setPosition(x, y + 40);
            ps.setAutoRemoveOnFinish(true);
            this.addChild(ps, 85);
            var star = DragonBonesNode.create("skeleton_tails_star", "texture_tails_star", "effect_tails_star");
            if (star) {
                star.setPosition(x, y + 40);
                star.setScale(3);
                this.addChild(star, 84);
                star.gotoAndPlay("effect");
                juggler.add(star);
                this._star = star;
                this.scheduleOnce(function() { self._dropStar(); }, 2.2);
            }
        } catch (e) { cc.log("GuildBoss killEffect: " + e); }
        var t = NumUnit.initLabel(W / 2, H / 2 + 40, this, 72, "KẾT LIỄU!", gameColor.gold, null, 0, 0, 0.5, 0.5);
        t.enableStroke(cc.color(120, 20, 0, 255), 6);
        t.setLocalZOrder(90);
        t.setScale(3);
        t.setOpacity(0);
        t.runAction(cc.Sequence.create(
            cc.Spawn.create(cc.FadeIn.create(0.15), cc.EaseBackOut.create(cc.ScaleTo.create(0.4, 1.2))),
            cc.DelayTime.create(0.6),
            cc.Spawn.create(cc.FadeOut.create(0.4), cc.ScaleTo.create(0.4, 0.6), cc.MoveBy.create(0.4, cc.p(0, 60))),
            cc.RemoveSelf.create()));
    },

    _dropStar: function() {
        if (this._star) { try { juggler.remove(this._star); } catch (e) { /* đã gỡ */ } this._star.removeFromParent(true); this._star = null; }
    },

    onExit: function() {
        this._dropStar();
        this._super();
    },

    onClose: function() {
        var p = this.getParent();
        this._super();
        if (p && p.reload) p.reload();
    }
});
