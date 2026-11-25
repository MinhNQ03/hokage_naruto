// J408-A2: cơ chế đặc trưng của Vĩ thú làm boss (Huyết Nguyệt). Dữ liệu THEO BẢN GHI: Hero.beastRule = hero id Vĩ thú
// (server gắn data.beast_rule). beastRule = 0 (mặc định) ⇒ mọi hàm ở đây không được gọi / trả nguyên ⇒ trận khác giữ nguyên từng byte.
// Mọi ngẫu nhiên qua unit.getRdn (RNG engine) ⇒ server sim và phát lại ra cùng kết quả. Hiển thị = sự kiện onImmunityEvent
// kiểu mới (7.. ) đi qua pushAction ⇒ có cả ở FightScene lẫn ReplayScene; không đổi trạng thái sim, không dùng RNG.
var BEAST_RULES = {
    KOKUO: 16501, SAIKEN: 16601, CHOMEI: 16701, GYUKI: 16801, KURAMA: 16901,
    kokuoMove: 1.5, kokuoCooldown: 0.7, kokuoDodge: 40, kokuoLockedDmg: 1.2,
    acidMax: 5, acidHp: 0.02, acidCooldown: 0.1, acidMove: 0.08,
    gyukiCutCc: 2,
    chomeiDodge: 45, blindMiss: 30, blindRounds: 2, maxDodge: 80,
    gyukiRegen: 0.04, gyukiRegenCut: 0.3, gyukiDmg: 1.15, gyukiStagger: 25, gyukiStaggerMs: 1500,
    gyukiChargeEvery: 3, gyukiBombHp: 0.1, gyukiHalf: 0.5,
    kuramaCooldown: 0.8, kuramaBombEvery: 2, kuramaBombHp: 0.12, kuramaPierce: 1.25, guarded: 0.5
};
// Mã sự kiện hiển thị (onImmunityEvent): 7 tụ, 8 bị cắt, 9 nổ, 10+n axit n tầng, 20 mù.
var BEAST_FX = { CHARGE: 7, CUT: 8, BOMB: 9, ACID: 10, BLIND: 20 };

var BeastRules = {
    current: null,      // ngữ cảnh đòn đang tính {target, dodge, dmgRate, slowImmune}
    trace: null,        // móc đo đạc (chỉ test): function(kind, unit, val)

    of: function(unit) { return (unit && unit.hero && unit.hero.beastRule) ? unit.hero.beastRule : 0; },
    st: function(unit) { return unit.__br || (unit.__br = { acid: 0, acidRound: -1, blind: 0, charging: false, stagger: -1, baseMove: unit.moveSpeed }); },
    note: function(kind, unit, val) { if (BeastRules.trace) BeastRules.trace(kind, unit, val); },

    // Hiển thị: sự kiện thật cho UI + ghi vào phát lại. Không RNG, không đổi trạng thái.
    fx: function(unit, type, timepoint) {
        var bmg = BattleManager.shared();
        if (timepoint == null) timepoint = bmg.battleTime();
        EventDispatcher.shared().dispatchEvent(BattleEvent.onImmunityEvent, timepoint, unit, type);
        if (bmg.replaydata) bmg.replaydata.pushAction(timepoint, BattleEvent.onImmunityEvent, [timepoint, unit, type]);
    },

    isLocked: function(unit) { return !!unit.hasFaintBuff(); },
    hpRate: function(unit) { var m = unit.getMaxHp(); return m > 0 ? unit.getHp() / m : 1; },
    isGuarded: function(unit) {
        if (unit.hasImmunity() || unit.hasBuff(SKILLEFFECT_DAMAGESHEILD) || unit.hasBuff(SKILLEFFECT_DAMAGEIMMUNITY)) return true;
        var ab = [SKILLEFFECT_PHYSICDAMAGEABSORB, SKILLEFFECT_MAGICDAMAGEABSORB];
        for (var i = 0; i < ab.length; i++) { var b = unit.hasBuff(ab[i]); if (b && b.ske.buffEffVal > 0) return true; }
        return false;
    },
    isArea: function(arng) {
        return arng == SKILLARNG_AREALOCK || arng == SKILLARNG_LINEAREA || arng == SKILLARNG_MUTIRANDOMLOCK || arng == SKILLARNG_AREAUNLOCK ||
            arng == SKILLARNG_MUTIRANDOMUNLOCK || arng == SKILLARNG_JUMP || arng == SKILLARNG_ALLENEMY || arng == SKILLARNG_MUTIRANDOMLOCKRPEAT ||
            arng == SKILLARNG_GROUNDAREA || arng == SKILLARNG_AREADISTANCE;
    },
    isControl: function(e) {
        return e == SKILLEFFECT_STUN || e == SKILLEFFECT_STOP || e == SKILLEFFECT_SHUILAO || e == SKILLEFFECT_FROG ||
            e == SKILLEFFECT_SLEEP || e == SKILLEFFECT_CHARM || e == SKILLEFFECT_SILENT;
    },
    // Sát thương cộng dồn qua cơ chế "sát thương kèm" có sẵn của engine (hiện số + tôn trọng hồi sinh), xử lý ở tick kế.
    hurt: function(unit, n) {
        n = Math.floor(n);
        if (n <= 0 || unit.alreadyDead || unit.id == -1) return;
        unit.willKillHp = (unit.willKillHp > 0 ? unit.willKillHp : 0) + n;
        if (!(unit.willKillHpPoint > 0)) unit.willKillHpPoint = 1;
    },
    bomb: function(unit, rate, guardable) {
        var enemies = unit.getAliveEnemy(BattleManager.shared(), false, true) || [];
        BeastRules.fx(unit, BEAST_FX.BOMB);
        for (var i = 0; i < enemies.length; i++) {
            var e = enemies[i];
            if (!e || e.alreadyDead || e.id == -1) continue;
            var g = guardable && BeastRules.isGuarded(e);
            BeastRules.note(guardable ? (g ? 'kurama_bomb_guard' : 'kurama_bomb') : 'gyuki_bomb', e, 1);
            BeastRules.hurt(e, e.getMaxHp() * (g ? rate * BEAST_RULES.guarded : rate));
        }
    },
    applyAcidSpeed: function(unit) {
        var s = BeastRules.st(unit);
        unit.moveSpeed = Math.floor(s.baseMove * (1 - BEAST_RULES.acidMove * s.acid));
    },

    // --- móc từ BattleUnit ---
    onCreate: function(unit) {
        if (BeastRules.of(unit) == BEAST_RULES.KOKUO) unit.moveSpeed = Math.floor(unit.moveSpeed * BEAST_RULES.kokuoMove);
        BeastRules.st(unit);
    },
    // gọi cuối BattleUnit.roundIncrease (đã có roundCoolDown mới)
    onRound: function(unit) {
        if (unit.alreadyDead) return;
        var R = BEAST_RULES, b = BeastRules.of(unit), s = BeastRules.st(unit);
        if (b == R.KOKUO) { unit.roundCoolDown = Math.floor(unit.roundCoolDown * R.kokuoCooldown); BeastRules.note('kokuo_cd', unit, 1); }
        if (b == R.KURAMA) {
            unit.roundCoolDown = Math.floor(unit.roundCoolDown * R.kuramaCooldown); BeastRules.note('kurama_cd', unit, 1);
            if (unit.getRound() % R.kuramaBombEvery == 0) BeastRules.bomb(unit, R.kuramaBombHp, true);
        }
        if (b == R.GYUKI) {
            var regen = unit.getMaxHp() * R.gyukiRegen, cut = unit.hasBuff(SKILLEFFECT_HEALEFFECT);
            if (cut && cut.ske.buffEffVal < 0) { regen = regen * R.gyukiRegenCut; BeastRules.note('gyuki_regen_cut', unit, 1); }
            if (regen > 0 && unit.getHp() < unit.getMaxHp()) { unit.healHp(Math.min(Math.floor(regen), unit.getMaxHp() - unit.getHp())); BeastRules.note('gyuki_regen', unit, 1); }
            if (BeastRules.hpRate(unit) <= R.gyukiHalf) {
                if (s.charging) { s.charging = false; BeastRules.note('gyuki_charge_done', unit, 1); BeastRules.bomb(unit, R.gyukiBombHp, false); }
                else if (unit.getRound() % R.gyukiChargeEvery == 0) { s.charging = true; s.chargeCc = 0; s.chargeCcKey = null; BeastRules.note('gyuki_charge', unit, 1); BeastRules.fx(unit, BEAST_FX.CHARGE); }
            }
        }
        if (s.blind > 0) s.blind--;
        if (s.acid > 0) {
            unit.roundCoolDown = Math.floor(unit.roundCoolDown * (1 + R.acidCooldown * s.acid));
            var dmg = Math.floor(unit.getMaxHp() * R.acidHp * s.acid);
            BeastRules.note('acid_cd', unit, s.acid);
            if (dmg > 0) { BeastRules.note('acid_dmg', unit, dmg); BeastRules.hurt(unit, dmg); }
        }
    },
    // gọi đầu removeAllDebuff
    onCleanse: function(unit) {
        var s = unit.__br;
        if (!s) return;
        if (s.blind) BeastRules.note('blind_clear', unit, 1);
        s.blind = 0;
        if (s.acid) { s.acid = 0; BeastRules.applyAcidSpeed(unit); BeastRules.note('acid_clear', unit, 1); }
    },
    // hasShanbi: bổ sung xác suất né theo ngữ cảnh đòn; own = né sẵn có của đơn vị
    shanbi: function(unit, own) {
        var c = BeastRules.current;
        if (!c || c.target !== unit || !c.dodge) return own;
        var v = c.dodge - 1;   // getRdn(100) <= v ⇒ đúng dodge%
        if (own && own.buffEffVal2 >= v) return own;
        return { buffEffVal2: v, isactive: true, buffStatus: SKILLEFFECT_SHANBI };
    },
    // hasImmunity: Kokuo miễn làm chậm tốc đánh trong ngữ cảnh đòn
    immune: function(unit) { var c = BeastRules.current; return !!(c && c.target === unit && c.slowImmune); },

    // bọc BattleActionGenerater.countSkillEffectByAction: impl = hàm gốc
    count: function(gen, impl, args) {
        var R = BEAST_RULES, act = args[0], effindex = args[1], timepoint = args[3];
        var target = act.target, actor = act.actor, ab = BeastRules.of(actor), tb = BeastRules.of(target);
        if (!ab && !tb) return impl.apply(gen, args);
        var cfg = act.skill.config, effect = cfg.getValByKey("var_" + effindex + "_effect");
        var damaging = effect == SKILLEFFECT_PHYSICDAMAGE || effect == SKILLEFFECT_MAGICDAMAGE;
        var ultimate = cfg.getValByKey("type") == SKILLTYPE_DRIVING;
        var area = BeastRules.isArea(cfg.getValByKey("arng"));
        var hostile = actor && target && actor !== target && ab != tb && target.id != -1;
        var c = { target: target, dodge: 0, dmgRate: 1, slowImmune: false, base: 0 };
        var ast = ab ? null : (actor.__br || null);
        var blind = ast && ast.blind > 0;
        if (hostile && tb == R.KOKUO) {
            var locked = BeastRules.isLocked(target);
            if (!locked && !ultimate && effect == SKILLEFFECT_PHYSICDAMAGE) c.dodge = R.kokuoDodge;
            if (locked && damaging) c.dmgRate *= R.kokuoLockedDmg;
        }
        if (hostile && tb == R.CHOMEI && damaging && !area) c.dodge += R.chomeiDodge;
        c.base = c.dodge;
        if (hostile && blind && damaging && tb && !area) c.dodge += R.blindMiss;
        c.dodge = Math.min(R.maxDodge, c.dodge);
        if (hostile && damaging && ab == R.GYUKI && BeastRules.hpRate(actor) > R.gyukiHalf) c.dmgRate *= R.gyukiDmg;
        if (hostile && damaging && ab == R.KURAMA && !BeastRules.isGuarded(target)) c.dmgRate *= R.kuramaPierce;
        if (tb == R.KOKUO && effect == SKILLEFFECT_ATTACKSPEEDUP) c.slowImmune = true;
        var ske = act.skill.effects[effindex - 1], prev = BeastRules.current;
        var imm0 = ske ? ske.immunityType : 0;
        BeastRules.current = c;
        try {
            var result = impl.apply(gen, args);
            var hit = ske && (ske.physicDmg > 0 || ske.magicDmg > 0);
            if (c.dodge && ske && ske.immunityType == 6 && imm0 != 6 && !hit) {
                BeastRules.note(tb == R.KOKUO ? 'kokuo_dodge' : (tb == R.CHOMEI && c.base ? 'chomei_dodge' : 'dodge_other'), target, 1);
                if (blind && c.dodge > c.base) BeastRules.note('blind_miss_roll', actor, 1);
            }
            if (hit && c.dmgRate != 1) {
                if (ske.physicDmg > 0) ske.physicDmg = Math.floor(ske.physicDmg * c.dmgRate);
                if (ske.magicDmg > 0) ske.magicDmg = Math.floor(ske.magicDmg * c.dmgRate);
                BeastRules.note('dmg_mul', actor, c.dmgRate);
                if (hostile && tb == R.KOKUO && c.dmgRate >= R.kokuoLockedDmg) BeastRules.note('kokuo_locked_dmg', target, 1);
                if (hostile && ab == R.GYUKI) BeastRules.note('gyuki_dmg_up', actor, 1);
                if (hostile && ab == R.KURAMA) BeastRules.note('kurama_pierce', actor, 1);
            }
            if (hostile && hit) BeastRules.afterHit(act, ab, tb);
            // Gyūki đang tụ mà dính khống chế ⇒ mất đòn nổ
            if (hostile && tb == R.GYUKI && !(target.hero && target.hero.ccImmune) && BeastRules.isControl(effect) && target.__br && target.__br.charging && BeastRules.isLocked(target)) {
                var CUTN = (BEAST_RULES.gyukiCutCc || 2); var ccKey = actor.id + ':' + actor.getRound();
                if (target.__br.chargeCcKey !== ccKey) { target.__br.chargeCcKey = ccKey; target.__br.chargeCc = (target.__br.chargeCc || 0) + 1; }   // một đòn khống chế (nhiều hiệu ứng/tick) chỉ tính một lần
                if (target.__br.chargeCc >= CUTN) {
                    target.__br.charging = false;
                    BeastRules.note('gyuki_charge_cut', target, 1);
                    BeastRules.fx(target, BEAST_FX.CUT, timepoint);
                }
            }
            if (c.slowImmune && effect == SKILLEFFECT_ATTACKSPEEDUP) BeastRules.note('kokuo_slow_ctx', target, 1);
            return result;
        } finally {
            BeastRules.current = prev;
        }
    },
    afterHit: function(act, ab, tb) {
        var R = BEAST_RULES, actor = act.actor, target = act.target;
        if (tb == R.SAIKEN && !ab && actor.getRound() !== BeastRules.st(actor).acidRound) {
            var s = BeastRules.st(actor);
            s.acidRound = actor.getRound();
            s.acid = Math.min(R.acidMax, s.acid + 1);
            BeastRules.applyAcidSpeed(actor);
            BeastRules.note('acid_stack', actor, s.acid);
            BeastRules.fx(actor, BEAST_FX.ACID + s.acid);
        }
        if (ab == R.CHOMEI && !tb) {
            BeastRules.st(target).blind = R.blindRounds;
            BeastRules.note('blind_apply', target, 1);
            BeastRules.fx(target, BEAST_FX.BLIND);
        }
        if (ab == R.GYUKI && !tb && BeastRules.hpRate(actor) > R.gyukiHalf) {
            var ts = BeastRules.st(target);
            if (ts.stagger !== actor.getRound() && target.getRdn(100) < R.gyukiStagger) {
                ts.stagger = actor.getRound();
                target.roundCoolDown = (target.roundCoolDown || 0) + R.gyukiStaggerMs;
                BeastRules.note('gyuki_stagger', target, 1);
            }
        }
    }
};
