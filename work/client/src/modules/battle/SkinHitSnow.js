// J366: tuyết rơi lả tả khi đòn của ninja mặc skin (Hero.SKIN_HIT_SNOW) trúng mục tiêu.
// Pool sprite tạo 1 lần/trận, trần cứng: 12 bông/lượt, 3 lượt đồng thời/người ra chiêu, 40 bông sống toàn cục,
// 1 lượt/0.25s/mục tiêu. KHÔNG dùng ParticleSystem (SIGSEGV trên bản native). Mọi lỗi ⇒ bỏ qua lượt đó.
var SkinHitSnow = {
    MAX_BURST: 12, MAX_CASTER: 3, MAX_ALIVE: 40, THROTTLE: 250,
    _pool: null, _layer: null, _alive: 0, _casters: {}, _last: {},
    aliveCount: function() { return SkinHitSnow._alive; },
    _ensure: function(layer) {
        var S = SkinHitSnow;
        if (S._layer !== layer || !S._pool) {
            S.clear();
            S._layer = layer; S._pool = [];
            for (var i = 0; i < S.MAX_ALIVE; i++) {
                var sp = cc.Sprite.create(i < 24 ? "res/xmas/snow_flake.png" : "res/xmas/snow_dot.png");
                if (!sp) continue;
                try { sp.setBlendFunc(cc.SRC_ALPHA, cc.ONE); } catch (e) { }
                sp.setVisible(false);
                layer.addChild(sp, 99990);
                S._pool.push({ sp: sp, busy: false, kind: i < 24 ? 0 : 1 });
            }
        }
        return S._pool.length > 0;
    },
    _acquire: function(kind) {
        var p = SkinHitSnow._pool, i, any = null;
        for (i = 0; i < p.length; i++) if (!p[i].busy) { if (p[i].kind === kind) return p[i]; if (!any) any = p[i]; }
        return any;
    },
    _release: function(it) {
        var S = SkinHitSnow;
        if (!it.busy) return;
        it.busy = false; S._alive = Math.max(0, S._alive - 1);
        try { it.sp.stopAllActions(); it.sp.setVisible(false); } catch (e) { }
    },
    /** caster: nhân vật ra chiêu; target: nhân vật bị đánh (có id); pos: vị trí mục tiêu trong characterLayer */
    burst: function(caster, target, pos) {
        var S = SkinHitSnow;
        try {
            var scene = cc.director.getRunningScene();
            if (!scene || !scene.layer || !scene.layer._characterLayer || !(scene instanceof FightScene || scene instanceof ReplayScene)) return;
            var hero = caster && caster.data && caster.data.hero;
            if (!hero || !hero.skinWear || !Hero.SKIN_HIT_SNOW[Hero.getModelId(hero)]) return;
            var now = Date.now(), tid = String((target && target.data && target.data.id) || "t"), cid = String(caster.data.id);
            if (S._last[tid] && now - S._last[tid] < S.THROTTLE) return;
            if ((S._casters[cid] || 0) >= S.MAX_CASTER || S._alive >= S.MAX_ALIVE) return;
            if (!S._ensure(scene.layer._characterLayer)) return;
            S._last[tid] = now;
            S._casters[cid] = (S._casters[cid] || 0) + 1;
            var n = Math.min(S.MAX_BURST, 8 + Math.floor(Math.random() * 5)), left = 0, done = false;
            var finish = function() { if (!done) { done = true; S._casters[cid] = Math.max(0, (S._casters[cid] || 1) - 1); } };
            var cx = pos.x, cy = pos.y + 60;
            // Vòng sáng băng lóe lên ở điểm trúng (1 chấm phóng to rồi tắt) — cho thấy rõ "toé tuyết".
            var fl = S._alive < S.MAX_ALIVE ? S._acquire(1) : null;
            if (fl) {
                fl.busy = true; S._alive++; left++;
                fl.sp.stopAllActions(); fl.sp.setPosition(cc.p(cx, cy)); fl.sp.setRotation(0);
                fl.sp.setColor(cc.color(200, 235, 255)); fl.sp.setOpacity(230); fl.sp.setScale(0.8); fl.sp.setVisible(true);
                fl.sp.runAction(cc.Sequence.create(cc.Spawn.create(cc.EaseOut.create(cc.ScaleTo.create(0.28, 4.2), 2), cc.FadeOut.create(0.32)),
                    cc.CallFunc.create((function(item) { return function() { try { S._release(item); left--; if (left <= 0) finish(); } catch (e) { } }; })(fl))));
            }
            for (var i = 0; i < n; i++) {
                if (S._alive >= S.MAX_ALIVE) break;
                var it = S._acquire(Math.random() < 0.65 ? 0 : 1);
                if (!it) break;
                it.busy = true; S._alive++; left++;
                var sp = it.sp, a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 45;
                var dur = 1.1 + Math.random() * 0.5, fall = 90 + Math.random() * 70, sw = (10 + Math.random() * 14) * (Math.random() < 0.5 ? -1 : 1);
                var sc = (it.kind === 0 ? 1.0 + Math.random() * 0.7 : 0.7 + Math.random() * 0.6), k = Math.random();
                sp.stopAllActions();
                sp.setPosition(cc.p(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6));
                sp.setScale(sc); sp.setOpacity(255); sp.setRotation(Math.random() * 360);
                sp.setColor(cc.color(255 - Math.floor(65 * k), 255 - Math.floor(30 * k), 255));
                sp.setVisible(true);
                var pop = cc.EaseOut.create(cc.MoveBy.create(0.15, cc.p(Math.cos(a) * r, Math.sin(a) * r)), 2);
                var sway = cc.Sequence.create(cc.EaseSineInOut.create(cc.MoveBy.create(dur / 2, cc.p(sw, 0))),
                    cc.EaseSineInOut.create(cc.MoveBy.create(dur / 2, cc.p(-sw, 0))));
                var fallAct = cc.Spawn.create(cc.MoveBy.create(dur, cc.p(0, -fall)), sway,
                    cc.RotateBy.create(dur, (Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 90)), cc.Sequence.create(cc.DelayTime.create(dur * 0.45), cc.FadeOut.create(dur * 0.55)));
                sp.runAction(cc.Sequence.create(pop, fallAct, cc.CallFunc.create((function(item) { return function() {
                    try { S._release(item); left--; if (left <= 0) finish(); } catch (e) { } }; })(it))));
            }
            if (!left) finish();
            if (left && !S._logged) { S._logged = true; try { cc.log("[snowfx] burst ok n=" + left + " alive=" + S._alive); } catch (e) { } }   // bằng chứng chạy trên máy thật (1 lần/trận)
        } catch (e) { }
    },
    clear: function() {
        var S = SkinHitSnow;
        S._logged = false;
        try {
            if (S._pool) for (var i = 0; i < S._pool.length; i++) {
                try { S._pool[i].sp.stopAllActions(); S._pool[i].sp.removeFromParent(true); } catch (e) { }
            }
        } catch (e) { }
        S._pool = null; S._layer = null; S._alive = 0; S._casters = {}; S._last = {};
    }
};
