/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-19
 * Time: 上午10:54
 */


var BATTLELASTTIME = 90000;                      //战斗最长时间
var _battle_check_time = 16;
var _battle_runningout_split = 16;
var battleMap = cc.rect(0, 0, 1920, 240);
var _timemax_ = 999999999999;
var BATTLE_SPEED = 1

/**
 * J261 — DUYÊN RA TRẬN. Dữ liệu: BALANCE_PATCH.battle_bonds = { cap_total, bonds: { <id friendship>: { effects: [...] } } }.
 * Nhóm tướng lấy từ Config.friendship[id].heros. Chỉ kích hoạt khi ĐỦ cả nhóm CÙNG ra trận (cùng phía).
 * Hiệu ứng: on = start | every(every_ms) | death(of: [id]); kind = summon | buff(stats,power) | heal | power.
 * Hệ số theo bậc: tier = [[phẩm TB, giá trị],...] (phẩm TB = trung bình phẩm các thành viên, làm tròn xuống).
 * Xác định (16ms/khung, không random); client và bản vendor server dùng CHUNG mã này (chép nguyên văn).
 */
var DuyenBattle = {
    // J390 duyên ra trận v2: mỗi nhóm một cơ chế (học từ nghiên cứu Hồi Ức Ninja 1.1.0.165 + cốt truyện), hết cảnh "A chết → B được buff" lặp lại.
    // Trigger (e.on): start | every (every_ms, while:"all_alive", src: phải còn sống) | death (of) | ult (khi thành viên trong of tung ulti) | last (chỉ còn 1 người trong nhóm)
    //   | hit (J401: mỗi e.every ĐÒN TRÚNG ĐỊCH của từng thành viên (of rỗng = mọi thành viên), đếm theo đòn, không random;
    //     attack:"normal" = chỉ đếm đòn đánh thường. Mặc định đếm cả chiêu: đo 90s thì đa số ninja chỉ đánh thường 0–4 lần.)
    // J401: cấp duyên = phẩm THẤP NHẤT trong nhóm (inst.minq) ⇒ phải nâng đều cả nhóm, không dồn 1 ninja.
    // Kind: buff | ramp (cộng dồn mỗi lần, tối đa max) | power | heal | summon | drain (trừ nộ địch, trừ boss) | debuff (giảm % chỉ số địch) | mod (dmg/red/lifesteal/crit/vuln/antiheal)
    // who: [id…] | "members" | "survivor" | "others" (thành viên trừ người tung ulti) | "target" (chỉ drain/debuff: địch vừa trúng đòn). Không dùng random ⇒ xem lại trận giữ nguyên.
    STATS: { hp: "Máu", atk: "Công", mp: "C.Công", def: "Thủ", mp_def: "C.Thủ" },
    MODS: { dmg: "sát thương gây ra", red: "giảm sát thương nhận", lifesteal: "hút máu", crit: "tỷ lệ chí mạng", vuln: "sát thương nhận thêm", antiheal: "giảm hồi máu của địch trúng đòn" },
    MOD_CAP: { dmg: 0.3, red: 0.4, lifesteal: 0.2, crit: 0.15, vuln: 0.3, antiheal: 0.5 },
    DEBUFF_CAP: 0.3,
    onlySide: null,
    ANTIHEAL_MS: 5000,
    cfg: function() {
        var p = (typeof BALANCE_PATCH !== "undefined" && BALANCE_PATCH) ? BALANCE_PATCH.battle_bonds : null;
        return p && p.bonds ? p : null;
    },
    members: function(fid) {
        var f = (typeof Config !== "undefined" && Config.friendship) ? Config.friendship[fid] : null;
        var out = [], arr = f ? String(f.heros || "").split("/") : [];
        for (var i = 0; i < arr.length; i++) if (arr[i]) out.push(Number(arr[i]));
        return out;
    },
    tierValue: function(e, avgq) {
        if (!e.tier) return Number(e.v) || 0;
        var v = e.tier[0][1];
        for (var i = 0; i < e.tier.length; i++) if (avgq >= e.tier[i][0]) v = e.tier[i][1];
        return v;
    },
    heroName: function(id) {
        var h = (typeof Config !== "undefined" && Config.hero) ? Config.hero[id] : null;
        return h && h.name ? h.name : String(id);
    },
    snapshot: function(u) {
        if (u.duyenBase) return;
        u.duyenBase = { hp: u.getMaxHp(), atk: u.physicDmg, mp: u.magicDmg, def: u.physicDef, mp_def: u.magicDef };
        u.duyenGain = {};
    },
    isBoss: function(u) { return !!(u.isboss || (u.hero && u.hero.isboss)); },
    alive: function(inst) {
        var n = 0;
        for (var k in inst.units) if (inst.units[k].getHp() > 0) n++;
        return n;
    },
    // Dựng danh sách duyên đủ nhóm cho mỗi phía lúc vào trận; áp hiệu ứng "start". bm = BattleModle.
    begin: function(bm) {
        var cfg = this.cfg();
        if (!cfg) return null;
        var st = { list: [], capTotal: cfg.cap_total > 0 ? cfg.cap_total : 0.5 };
        var groups = [bm.attackGroup, bm.defenceGroup];
        for (var g = 0; g < 2; g++)
        {
            if (this.onlySide != null && g != this.onlySide) continue;   // chỉ công cụ đo (sim gương): null trong game thật
            for (var fid in cfg.bonds)
            {
                if (!Object.prototype.hasOwnProperty.call(cfg.bonds, fid)) continue;
                var mem = this.members(fid), units = {}, minq = 0, ok = mem.length > 0;
                for (var m = 0; m < mem.length && ok; m++)
                {
                    var found = null;
                    for (var i = 0; i < groups[g].length; i++)
                    {
                        var u = groups[g][i];
                        if (!u.calledUnit && u.getHp() > 0 && u.hero.config.id == mem[m]) { found = u; break; }
                    }
                    if (!found) ok = false; else { units[mem[m]] = found; var q = Number(found.hero.quality.quality) || 0; minq = m == 0 ? q : Math.min(minq, q); }
                }
                if (!ok) continue;
                var inst = { fid: Number(fid), side: g, units: units, size: mem.length, minq: minq,
                    effects: cfg.bonds[fid].effects || [], next: [], fired: {}, stacks: [], hits: [] };
                for (var k in units) this.snapshot(units[k]);
                st.list.push(inst);
                for (var x = 0; x < inst.effects.length; x++)
                {
                    var e = inst.effects[x];
                    if (e.on == "start") this.fire(bm, st, inst, e, 0, x, null);
                    else if (e.on == "every") inst.next[x] = e.first_ms || e.every_ms;
                }
            }
        }
        return st.list.length ? st : null;
    },
    // Gọi mỗi khung trước vòng unit.onProcess. mgr = BattleManager.
    tick: function(mgr, tp) {
        var st = mgr._duyen, bm = mgr.battleModle;
        if (!st) return;
        for (var a = 0; a < st.list.length; a++)
        {
            var inst = st.list[a], o, u, key;
            for (var x = 0; x < inst.effects.length; x++)
            {
                var e = inst.effects[x];
                if (e.on == "every")
                {
                    if (tp < inst.next[x] || mgr.castingBigSkill.length > 0) continue;   // đang ulti ⇒ hoãn như hồi chiêu của unit
                    inst.next[x] += e.every_ms;
                    if (inst.next[x] <= tp) inst.next[x] = tp + e.every_ms;
                    if (e.while == "all_alive" && this.alive(inst) < inst.size) continue;
                    if (e.src && !(inst.units[e.src] && inst.units[e.src].getHp() > 0)) continue;
                    this.fire(bm, st, inst, e, tp, x, null);
                }
                else if (e.on == "death")
                {
                    for (o = 0; o < e.of.length; o++)
                    {
                        u = inst.units[e.of[o]]; key = x + ":" + e.of[o];
                        if (!u || inst.fired[key] || u.getHp() > 0 || (u.hasRevie && u.hasRevie())) continue;
                        inst.fired[key] = true;
                        this.fire(bm, st, inst, e, tp, x, u);
                    }
                }
                else if (e.on == "last")
                {
                    if (inst.fired[x] || inst.size < 2 || this.alive(inst) != 1) continue;
                    for (var lk in inst.units) if (inst.units[lk].getHp() > 0) { u = inst.units[lk]; break; }
                    inst.fired[x] = true;
                    this.fire(bm, st, inst, e, tp, x, u);
                }
            }
        }
    },
    // Gọi từ BattleUnit ngay khi unit tung tuyệt kỹ (trừ nộ về 0): kích hoạt mọi hiệu ứng on:"ult" của nhóm có unit (of rỗng = mọi thành viên).
    onUlt: function(mgr, unit, tp) {
        var st = mgr && mgr._duyen;
        if (!st || !unit || unit.calledUnit) return;
        if (unit.duyenUltTp != null && tp - unit.duyenUltTp < 1000) return;   // cùng 1 lần ulti đi qua 2 đường (BAG + BU) ⇒ chỉ tính 1
        unit.duyenUltTp = tp;
        for (var a = 0; a < st.list.length; a++)
        {
            var inst = st.list[a];
            if (inst.units[unit.hero.config.id] !== unit) continue;
            for (var x = 0; x < inst.effects.length; x++)
            {
                var e = inst.effects[x];
                if (e.on != "ult" || (e.of && e.of.length && e.of.indexOf(Number(unit.hero.config.id)) < 0)) continue;
                this.fire(mgr.battleModle, st, inst, e, tp, x, unit);
            }
        }
    },
    // J401 trigger "hit": gọi từ BAG sau khi một đòn gây sát thương (countSkillEffectByAction). Đòn thường = chiêu id < 20000
    // (cùng quy ước engine gốc BattleUnit "除了普攻外"). Một act = một đòn lên một mục tiêu ⇒ đòn nhiều hit chỉ đếm 1;
    // chiêu diện rộng trúng 3 địch = 3 đòn.
    onHit: function(actor, target, act, tp) {
        var mgr = BattleManager.shared(), st = mgr && mgr._duyen;
        if (!st || !actor || !target || actor === target || actor.calledUnit || !actor.hero || !act || !act.skill || !act.skill.config) return;
        if (actor._duyenHitAct === act) return;
        actor._duyenHitAct = act;
        var hid = Number(actor.hero.config.id), normal = Number(act.skill.config.id) < 20000;
        for (var a = 0; a < st.list.length; a++)
        {
            var inst = st.list[a];
            if (inst.units[hid] !== actor) continue;
            for (var x = 0; x < inst.effects.length; x++)
            {
                var e = inst.effects[x];
                if (e.on != "hit" || (e.attack == "normal" && !normal) || (e.of && e.of.length && e.of.indexOf(hid) < 0)) continue;
                var h = inst.hits[x] = inst.hits[x] || {};
                h[hid] = (h[hid] || 0) + 1;
                if (h[hid] % (e.every > 0 ? e.every : 1)) continue;
                this.fire(mgr.battleModle, st, inst, e, tp, x, actor, target);
            }
        }
    },
    addStat: function(st, u, stat, v) {
        this.snapshot(u);
        var used = u.duyenGain[stat] || 0, add = Math.min(v, st.capTotal - used);
        if (!(add > 0)) return;
        u.duyenGain[stat] = used + add;
        this.applyStat(u, stat, u.duyenBase[stat] * add);
    },
    applyStat: function(u, stat, d) {
        d = Math.floor(d);
        if (stat == "hp") { u.setMaxHp(Math.max(1, u.getMaxHp() + d)); u.setHp(Math.max(1, Math.min(u.getMaxHp(), u.getHp() + Math.max(d, 0)))); }
        else if (stat == "atk") u.physicDmg += d;
        else if (stat == "mp") u.magicDmg += d;
        else if (stat == "def") u.physicDef += d;
        else if (stat == "mp_def") u.magicDef += d;
    },
    addMod: function(u, k, v) {
        u.duyenMod = u.duyenMod || {};
        var cur = u.duyenMod[k] || 0, nv = Math.min(this.MOD_CAP[k] || 0, cur + v);
        if (k == "crit") { u.physicCirt += nv - cur; u.magicCirt += nv - cur; }
        u.duyenMod[k] = nv;
    },
    // Đơn vị nhận hiệu ứng: mảng id | "members" | "survivor"/"self" (người kích hoạt) | "others" (thành viên trừ người kích hoạt).
    targets: function(inst, e, who0) {
        var out = [], k, u, w = e.who || "members";
        if (w == "survivor" || w == "self") { if (who0 && who0.getHp() > 0) out.push(who0); return out; }
        if (w == "members" || w == "others")
        {
            for (k in inst.units) { u = inst.units[k]; if (u.getHp() > 0 && !(w == "others" && u === who0)) out.push(u); }
            return out;
        }
        for (var i = 0; i < w.length; i++) { u = inst.units[w[i]]; if (u && u.getHp() > 0) out.push(u); }
        return out;
    },
    enemies: function(bm, inst) {
        var grp = inst.side == 0 ? bm.defenceGroup : bm.attackGroup, out = [];
        for (var i = 0; i < grp.length; i++) if (grp[i].getHp() > 0) out.push(grp[i]);
        return out;
    },
    fire: function(bm, st, inst, e, tp, x, who0, tgt) {
        var v = this.tierValue(e, inst.minq), i, s, u, who;
        if (e.kind == "summon")
        {
            var owner = inst.units[e.owner];
            if (!owner || owner.getHp() <= 0) return;
            var fg = owner.getFriends(bm), cnt = 0;
            for (i = 0; i < fg.length; i++) if (fg[i].duyenBond == inst.fid && fg[i].getHp() > 0) cnt++;
            if (cnt >= e.cap) return;
            BattleActionGenerater.instance().spawnDuyenUnit(bm, owner, e, v, inst.fid, tp);
            return;
        }
        if (e.kind == "drain" || e.kind == "debuff")
        {
            var foes = e.who == "target" ? (tgt && tgt.getHp() > 0 ? [tgt] : []) : this.enemies(bm, inst);
            for (i = 0; i < foes.length; i++)
            {
                u = foes[i];
                if (this.isBoss(u)) continue;
                if (e.kind == "drain") { u.setPower(Math.max(0, u.getPower() - v)); continue; }
                this.snapshot(u);
                u.duyenDebuff = u.duyenDebuff || {};
                for (s = 0; e.stats && s < e.stats.length; s++)
                {
                    var used = u.duyenDebuff[e.stats[s]] || 0, take = Math.min(v, this.DEBUFF_CAP - used);
                    if (!(take > 0)) continue;
                    u.duyenDebuff[e.stats[s]] = used + take;
                    this.applyStat(u, e.stats[s], -u.duyenBase[e.stats[s]] * take);
                }
            }
            return;
        }
        who = this.targets(inst, e, who0);
        if (e.kind == "buff" || e.kind == "ramp")
        {
            if (e.kind == "ramp")
            {
                inst.stacks[x] = inst.stacks[x] || 0;
                if (inst.stacks[x] >= e.max) return;
                inst.stacks[x]++;
            }
            for (i = 0; i < who.length; i++)
            {
                for (s = 0; e.stats && s < e.stats.length; s++) this.addStat(st, who[i], e.stats[s], v);
                if (e.power) who[i].setPower(who[i].getPower() + e.power);
            }
        }
        else if (e.kind == "mod")
        {
            for (i = 0; i < who.length; i++)
            {
                for (s = 0; e.mods && s < e.mods.length; s++) this.addMod(who[i], e.mods[s], v);
                for (var fk in (e.fixed || {})) this.addMod(who[i], fk, e.fixed[fk]);
            }
        }
        else if (e.kind == "power")
        {
            var n = e.per_alive ? this.alive(inst) : 1;
            for (i = 0; i < who.length; i++) who[i].setPower(who[i].getPower() + v * n);
        }
        else if (e.kind == "heal")
        {
            for (i = 0; i < who.length; i++)
            {
                var real = who[i].healHp(Math.floor(who[i].getMaxHp() * v));
                if (real > 0) this.healEvent(who[i], real, tp);
            }
        }
    },
    healEvent: function(u, real, tp) {
        EventDispatcher.shared().dispatchEvent(BattleEvent.onHeal, tp, u, -Math.floor(real));
        var bmg = BattleManager.shared();
        if (bmg.replaydata) bmg.replaydata.pushAction(tp, BattleEvent.onHeal, [tp, u, -Math.floor(real)]);
    },
    // Móc sát thương (BAG, sau chí mạng): ×(1+dmg của actor)×(1−red của target)×(1+vuln của target). key = "physicDmg" | "magicDmg".
    hitMod: function(actor, target, ske, key) {
        var a = actor && actor.duyenMod, t = target && target.duyenMod;
        if (!a && !t) return;
        var f = (1 + (a && a.dmg || 0)) * (1 - (t && t.red || 0)) * (1 + (t && t.vuln || 0));
        if (f != 1 && ske[key] > 0) stat_add(ske, key, Math.max(1, Math.floor(ske[key] * f)) - ske[key]);
    },
    // Sau khi trừ máu: hút máu cho actor, đánh dấu giảm hồi máu lên target.
    afterHit: function(actor, target, dmg, tp) {
        var a = actor && actor.duyenMod;
        if (!a || !(dmg > 0) || actor === target) return;
        if (a.lifesteal > 0 && actor.getHp() > 0)
        {
            var real = actor.healHp(Math.floor(dmg * a.lifesteal));
            if (real > 0) this.healEvent(actor, real, tp);
        }
        if (a.antiheal > 0 && target) target.duyenAH = { until: tp + this.ANTIHEAL_MS, mult: 1 - a.antiheal };
    },
    healMul: function(u, n) {
        var ah = u.duyenAH;
        if (!ah || !(n > 0)) return n;
        var now = BattleManager.shared().battleTime();
        if (now > ah.until) { u.duyenAH = null; return n; }
        return Math.floor(n * ah.mult);
    },
    pct: function(v) { return Math.round(v * 1000) / 10; },
    // Chữ "Ra trận: …" sinh từ chính dữ liệu. minq = phẩm THẤP NHẤT trong nhóm (0 ⇒ chưa đủ người: hiện mốc đầu).
    text: function(fid, minq) {
        var cfg = this.cfg(), b = cfg && cfg.bonds ? cfg.bonds[fid] : null;
        if (!b || !b.effects || !b.effects.length) return "";
        var self = this, q = minq > 0 ? minq : 0, parts = [];
        function isPct(e) { return !(e.kind == "power" || e.kind == "drain"); }
        function val(e) {
            var cur = self.tierValue(e, q);
            return isPct(e) ? self.pct(cur) + "%" : String(cur);
        }
        function tail(e) {
            if (!e.tier) return "";
            var cur = self.tierValue(e, q), max = e.tier[e.tier.length - 1][1];
            return cur < max ? " (tối đa " + (isPct(e) ? self.pct(max) + "%" : max) + ")" : " (đã tối đa)";
        }
        function names(ids) { var o = []; for (var i = 0; i < ids.length; i++) o.push(self.heroName(ids[i])); return o.join("/"); }
        function whoStr(e) {
            var w = e.who || "members";
            if (w == "members") return "cả nhóm";
            if (w == "others") return "đồng đội còn lại";
            if (w == "survivor" || w == "self") return "người đó";
            if (w == "target") return "mục tiêu trúng đòn";
            return names(w);
        }
        function statStr(e) { var o = []; for (var i = 0; i < e.stats.length; i++) o.push(self.STATS[e.stats[i]]); return o.join("+"); }
        function when(e) {
            var c = "";
            if (e.on == "start") c = "đầu trận: ";
            else if (e.on == "every") c = "mỗi " + (e.every_ms / 1000) + " giây" + (e.src ? " khi " + self.heroName(e.src) + " còn sống" : "") + (e.while == "all_alive" ? " khi cả nhóm còn sống" : "") + ": ";
            else if (e.on == "death") c = "khi " + names(e.of) + " ngã xuống: ";
            else if (e.on == "ult") c = "mỗi khi " + (e.of && e.of.length ? names(e.of) : "một thành viên") + " tung tuyệt kỹ: ";
            else if (e.on == "last") c = "khi chỉ còn 1 người trong nhóm đứng vững: ";
            else if (e.on == "hit") c = "mỗi " + (e.every > 1 ? e.every + " " : "") + (e.attack == "normal" ? "đòn đánh thường" : "đòn trúng địch") + " của " + (e.of && e.of.length ? names(e.of) : "mỗi thành viên") + ": ";
            return c;
        }
        for (var i = 0; i < b.effects.length; i++)
        {
            var e = b.effects[i], t = "";
            if (e.kind == "summon")
                t = self.heroName(e.owner) + " gọi " + self.heroName(e.hero) + " mỗi " + (e.every_ms / 1000) + " giây (" + val(e) + " chỉ số " + self.heroName(e.owner) + ", tối đa " + e.cap + " con)" + (e.no_power_gain ? "; đòn của " + self.heroName(e.hero) + " không tăng nộ địch" : "");
            else if (e.kind == "buff" || e.kind == "ramp")
            {
                var eff = [];
                if (e.stats) eff.push(whoStr(e) + " +" + val(e) + " " + statStr(e) + (e.kind == "ramp" ? " (cộng dồn tối đa " + e.max + " lần)" : ""));
                if (e.power) eff.push((e.stats ? "" : whoStr(e) + " ") + "+" + e.power + " nộ");
                t = when(e) + eff.join(", ");
            }
            else if (e.kind == "mod")
            {
                var ms = [];
                for (var m = 0; e.mods && m < e.mods.length; m++) ms.push(self.MODS[e.mods[m]] + " +" + val(e));
                for (var fk in (e.fixed || {})) ms.push(self.MODS[fk] + " +" + self.pct(e.fixed[fk]) + "%");
                t = when(e) + whoStr(e) + " " + ms.join(", ") + (e.mods && e.mods.indexOf("antiheal") >= 0 ? " (" + (self.ANTIHEAL_MS / 1000) + " giây)" : "");
            }
            else if (e.kind == "heal")
                t = when(e) + whoStr(e) + " hồi " + val(e) + " máu tối đa";
            else if (e.kind == "power")
                t = when(e) + whoStr(e) + " +" + val(e) + " nộ" + (e.per_alive ? " cho mỗi thành viên còn sống" : "");
            else if (e.kind == "drain")
                t = when(e) + (e.who == "target" ? "mục tiêu (trừ boss)" : "mọi địch (trừ boss)") + " mất " + val(e) + " nộ";
            else if (e.kind == "debuff")
                t = when(e) + (e.who == "target" ? "mục tiêu (trừ boss)" : "mọi địch (trừ boss)") + " −" + val(e) + " " + statStr(e) + (e.who == "target" ? " (cộng dồn, tối đa " + self.pct(self.DEBUFF_CAP) + "%)" : "");
            if (t) parts.push(t + tail(e));
        }
        return parts.length ? "Ra trận: " + parts.join("; ") + "." : "";
    }
};

var _battle_manager_shared = null;
var BattleManager = cc.Class.extend({
    /**
     * 战斗数据模型
     */
    battleModle: null,

    /**
     * 战斗AI
     */
    ai: null,


    //    /**
    //     * log 堆栈
    //     */
    //    logStack:[],

    /**
     * 战斗结束回调
     */
    _endCallBack: null,
    _endDelgate: null,


    /**
     * 记录产生时回调
     */
    //    _onLogCallBack:null,
    //    _onLogDelgate:null,


    /**
     * 初始化消息是否已广播
     */
    _isInitMsgSended: false,


    _lastBeat: 0,

    _battlePause: 0,
    _pausePoint: 0,
    _resumePoint: 0,
    _battlePausing: false,

    _battleBeginPoint: 0,

    //立即计算战斗结果时缓存属性
    _runningout: 0,


    //地板目标数组
    groundGrounp: [],

    isBattleInRunning: false,

    signCode: null,

    castingBigSkill: [],
    castingBigSkillRemoveOnPoint: [],
    castingBigSkillIds: [],

    pauseByMaturl: true,
    _runningprocess: 0,

    runtime: 0,

    _isRunning: null,

    replaydata: null,

    battleTimeup: false,

    openlog: true,


    lostTargetLastCheckTime: 0,
    lostTargetCache: false,

    cheat: false,

    // 服务端验证相关数据
    randomNode: null,
    checkPara: null,
    fightLastTime: 0,   // >0: thời gian trận riêng (Tháp mở rộng, server gửi fight_ms); 0 = BATTLELASTTIME
    skillCastList: null,
    clientSkillCastList: null,
    isSendBattleEndEvent : false,

    _battleSpeed: 1,
    _randActtack: 0,

    setSpeed: function(rate) {
        BATTLE_SPEED = rate
        this._battleSpeed = rate
        if (cc.director)
        {
            cc.director.getScheduler().setTimeScale(rate)
        }
    },

    resetActionSpeed: function(rate)
    {
        if (cc.director)
        {
            cc.director.getScheduler().setTimeScale(rate)
        }
    },

    getSpeed: function() {
        return BATTLE_SPEED
    },

    init: function() {
        this.battleModle = null;
        this._duyen = null;
        this.ai = BattleAI.shared();
        //        this.logStack.length = 0;
        this._endCallBack = null;
        this._endDelgate = null;
        //        this._onLogCallBack = null;
        //        this._onLogDelgate = null;
        this._isInitMsgSended = false;
        this._lastBeat = 0;
        this._battlePause = 0;
        this._pausePoint = 0;
        this._resumePoint = 0;
        this._battlePausing = false;
        this._battleBeginPoint = 0;
        this._runningout = 0;
        this.groundGrounp.length = 0;
        this.isBattleInRunning = false;
        //        this.retain();
        this._isRunning = false;
        this._checkcd = 2;
        this._checkTime = 0;
        this._isSendBattleEndEvent = false;

        EventDispatcher.shared().addListener("_game_event_hide_", this.pauseProcess, this);
        EventDispatcher.shared().addListener("_game_event_show_", this.resumeProcess, this);
    },

    battleTime: function() {
        if (!this.isBattleInRunning)
        {
            return 0;
        }

        var rtn = 0;

        if (this._runningout == 0)
        {
            if (this.replaydata)
            {
                /***
                 * 轮询时间制
                 */
                rtn = this._runningprocess * _battle_check_time;
            } else
            {
                /**
                 * 真实时间制
                 */
                rtn = this._runningprocess * _battle_check_time;
                // rtn = Cache.getServerTime() - this._battleBeginPoint - this._battlePause;
            }
        } else
        if (this._runningout > 0)
        {
            rtn = _battle_runningout_split * this._runningout;
        }

        return rtn;
    },

    onEnter: function() {
        //        this._super();
        this.openlog = !cc.sys.isNative;
        if (this.openlog)
        {
            /* ======== 输出队伍 =========*/
            var agn = [];
            var dgn = [];
            for (var i = 0; i < this.battleModle.attackGroup.length; i++)
            {
                agn.push(this.battleModle.attackGroup[i].hero.config.name);
            }
            for (var i = 0; i < this.battleModle.defenceGroup.length; i++)
            {
                dgn.push(this.battleModle.defenceGroup[i].hero.config.name);
            }

            cc.log("\n********************* 战斗开始 【" +
                agn.join("、") +
                " vs " +
                dgn.join("、") +
                "】 *********************");
            /* =================*/
        }

        this._isInitMsgSended = false;
        this._battleBeginPoint = Cache.getServerTime();
        this._lastBeat = 0;
        this._battlePausing = false;
        this._battlePause = 0;
        this.scheduleUpdate();
    },

    onExit: function() {
        BattleAI.destroyInstance();
        BattleActionGenerater.destroyInstance();
    },

    update: function(dt) {
        if (!this._isRunning) return;

        if (!this.replaydata && ! this.isCheck())
        {
            this._checkTime += dt;
        }

        var ntime = this._lastBeat == 0 ? 1 : Math.floor((Cache.getServerTime() - this._battlePause - this._lastBeat) / _battle_check_time)
        ntime = ntime > 3 ? 3 : ntime
        if(ntime > 0) {
            for(var i = 0; i < ntime * this._battleSpeed; i++)
            {
                if(this.onProcess()){
                    return
                }
            }

            this._lastBeat = this._lastBeat == 0 ? Cache.getServerTime() :  this._lastBeat + _battle_check_time * ntime;
        }

        // Kiểm dữ liệu trận (checkBattleModel) dựng lại cả chuỗi mọi unit: O(unit×skill×keys).
        // Chạy mỗi khung trên điện thoại (không JIT) gây giật, nên chỉ kiểm theo nhịp _checkcd = 2 s.
        if(!this.replaydata && ! this.isCheck() && this._checkTime > this._checkcd)
        {
            if (!checkBattleModel([this.orgMode]))
            {
                this.battleEnd();
                return
            }
            this._checkTime = this._checkTime - this._checkcd
        }
    },

    // Thời gian tối đa của trận hiện tại (ms): mặc định BATTLELASTTIME.
    lastTime: function() {
        return this.fightLastTime > 0 ? this.fightLastTime : BATTLELASTTIME;
    },

    // 是否是检测流程
    isCheck: function() {
        if (this.checkPara == null || this.checkPara == undefined) {
            return false;
        }

        return true;
    },

    // 插入操作记录
    pushBattleRecord: function(type, unit_id, timepoint) {
        if (this.skillCastList)
        {
            // 记录真正使用技能的时间
            this.skillCastList.push({
                "type" : type,
                "timepoint" : timepoint,
                "unit_id" : unit_id,
            })
        }
    },

    /**
     * 开始战斗
     * @param modle 战斗数据模型
     * @param record 是否需要录像
     */
    beginWithModle: function(modle, record, seed, checkPara) {
        // 战斗服传值验证数据，说明该场战斗是为了验证，只需要回传结果就行
        this.checkPara = checkPara
        if (! this.isCheck()) {
            // 不是检验逻辑，初始化技能播放记录时间点
            this.skillCastList = []
            this.clientSkillCastList = []
        }

        // 初始化随机数节点
        // 战斗服和客户端需要验证的系统都需要传值（seed=0 为合法值，不能用 if(seed) 判断）
        if (seed != null && seed !== undefined) {
            this.randomNode = new SCRandom();
            this.randomNode.reset(seed);

            this._randActtack = this.randomNode.random(0, 1)
        } else
        {
            this.randomNode = null;
            this._randActtack = Math.floor(Math.random() * 2);
        }

        // 是否需要录像
        if (record == undefined)
        {
            record = false;
        }
        this._runningprocess = 1;
        this.battleTimeup = false;
        this.ai.reset();

        //        if(this.battleModle!=null){
        //            this.init();
        //        }
        this.battleModle = modle;
        this.orgMode = {}
        this.orgMode.attackGroup = [];
        this.orgMode.defenceGroup = [];
        this.orgMode.checkStr = modle.checkStr
        for (var i in modle.attackGroup)
        {
            this.orgMode.attackGroup.push(modle.attackGroup[i].clone());
        }

        for (var i in modle.defenceGroup)
        {
            this.orgMode.defenceGroup.push(modle.defenceGroup[i].clone());
        }

        this.isBattleInRunning = true;
        if (record)
        {
            this.replaydata = new ReplayData(this.battleModle);
        }

        //备份进攻方单位
        if (this.battleModle.attackGroupBackup == null)
        {
            this.battleModle.attackGroupBackup = this.battleModle.attackGroup.slice(0);
        }

        this.battleModle.attackGroupStr = JSON.stringify(this.battleModle.attackGroupBackup)

        // 备份防守方单位
        if (this.battleModle.defenceGroupBackup == null)
        {
            this.battleModle.defenceGroupBackup = this.battleModle.defenceGroup.slice(0);
        }

        //清空大招列表
        this.castingBigSkill.length = 0;
        this.castingBigSkillIds.length = 0;
        this.castingBigSkillRemoveOnPoint.length = 0;
        this.lostTargetCache = false;
        this.lostTargetLastCheckTime = 0;

        var ischeat = false;
        //删除已死亡的单位或者召唤单位
        for (var i = 0; i < this.battleModle.attackGroup.length; i++)
        {
            var unit = this.battleModle.attackGroup[i];
            ischeat = ischeat || unit.checkCheat();
            if (unit.getHp() <= 0 || unit.calledUnit)
            {
                this.battleModle.attackGroup.splice(i, 1);
                i--;
            }
        }
        for (var i = 0; i < this.battleModle.defenceGroup.length; i++)
        {
            var unit = this.battleModle.defenceGroup[i];
            ischeat = ischeat || unit.checkCheat();
            if (unit.getHp() <= 0 || unit.calledUnit)
            {
                this.battleModle.defenceGroup.splice(i, 1);
                i--;
            }
        }
        this.cheat = ischeat;

        // J247(b): Thuật Thuấn Thân+ (30484) của Hanzo — Jiraiya/Orochimaru/Tsunade (mọi phiên bản, theo TÊN hero) PHÍA ĐỐI THỦ vào trận chỉ còn 75% máu hiện tại
        var groups = [this.battleModle.attackGroup, this.battleModle.defenceGroup];
        for (var g = 0; g < groups.length; g++)
        {
            var allies = groups[g], enemies = groups[1 - g], hasHanzo = false;
            for (var i = 0; i < allies.length; i++)
            {
                var skills = allies[i].hero.getSkills();
                for (var j = 0; j < skills.length; j++)
                {
                    if (skills[j].config.id == 30484) { hasHanzo = true; break; }
                }
                if (hasHanzo) break;
            }
            if (hasHanzo)
            {
                for (var i = 0; i < enemies.length; i++)
                {
                    var name = String(enemies[i].hero.config.name || "");
                    if (/Jiraiya|Orochimaru|Tsunade/i.test(name)) enemies[i].setHp(Math.min(enemies[i].getHp(), enemies[i].getMaxHp() * 0.75));
                }
            }
        }

        // J261: duyên ra trận — dựng + áp hiệu ứng đầu trận (đủ nhóm cùng phía)
        this._duyen = DuyenBattle.begin(this.battleModle);

        this.placeUnit();

        //        if(this.checkBattleEnd()){
        //            this.battleEnd();
        //            return;
        //        }

        this.addPassiveAction();
        //        if(this._parent==null){
        //            cc.director.getRunningScene().addChild(this);
        //        }
        this.onEnter();

        this.runtime = Cache.getServerTime();

    },

    /**
     * 是否是进攻方单位
     * @param unit
     * @returns {boolean}
     */
    isAgUnit: function(unit) {
        var rtn = false;
        if (unit != null)
        {
            for (var i = 0; i < this.battleModle.attackGroup.length; i++)
            {
                if (this.battleModle.attackGroup[i] == unit)
                {
                    rtn = true;
                    break;
                }
            }
        }
        return rtn;
    },

    pauseProcess: function() {
        if (this._battlePausing)
        {
            return;
        }
        this._pausePoint = Cache.getServerTime();
        this.unscheduleUpdate();
        this._battlePausing = true;
        if (this.openlog)
        {
            cc.log("\n >>>>>>>>>>>>> 战斗暂停中... <<<<<<<<<<<<<<");
        }
    },

    resumeProcess: function() {
        if (!this._battlePausing)
        {
            return;
        }
        this._resumePoint = Cache.getServerTime();
        this._battlePause += (this._resumePoint - this._pausePoint);
        this._battlePausing = false;
        this.scheduleUpdate();
        //        this.onProcess();
        if (this.openlog)
        {
            cc.log("\n >>>>>>>>>>>>> 战斗已恢复 <<<<<<<<<<<<<<");
        }
    },


    /**
     * 添加被动技能给所有单位
     */
    addPassiveAction: function() {
        var allunit = this.battleModle.attackGroup.concat(this.battleModle.defenceGroup);

        // 先添加秘籍属性
        for (var i = 0; i < allunit.length; i++)
        {
            var unit = allunit[i];
            unit.addTacticValue();
        }

        // 添加被动动作
        for (var i = 0; i < allunit.length; i++)
        {
            var unit = allunit[i];
            unit.addPassiveAction();
        }
    },


    /**
     * 战斗单位位置初始化
     */
    placeUnit: function() {
        //攻击方位置
        var aplace = [
            cc.p(430, 150),
            cc.p(335, 75),
            cc.p(240, 150),
            cc.p(145, 75),
            cc.p(50, 150)
        ];
        var dplace = [
            cc.p(1490, 151),
            cc.p(1585, 76),
            cc.p(1675, 151),
            cc.p(1770, 76),
            cc.p(1865, 151)
        ];

        //计算进攻方与防御方的等级差
        var aperlv = 0;
        var aalllv = 0;
        for (var i = 0; i < this.battleModle.attackGroup.length; i++)
        {
            aalllv += this.battleModle.attackGroup[i].hero.level;
        }
        aperlv = Math.floor(aalllv / this.battleModle.attackGroup.length);
        var dperlv = 0;
        var dalllv = 0;
        for (var i = 0; i < this.battleModle.defenceGroup.length; i++)
        {
            dalllv += this.battleModle.defenceGroup[i].hero.level;
        }
        dperlv = Math.floor(dalllv / this.battleModle.defenceGroup.length);
        var lvDis = aperlv - dperlv;
        if (lvDis > 15)
        {
            lvDis = 15;
        }
        if (lvDis < -15)
        {
            lvDis = -15;
        }

        // 八门等级
        var attackBamenLevel = 0;
        var apreBalv = 0
        for (var i = 0; i < this.battleModle.attackGroup.length; i++)
        {
            var unit = this.battleModle.attackGroup[i];
            attackBamenLevel += unit.hero.bagate_level || 0
        }
        apreBalv = Math.floor(attackBamenLevel / this.battleModle.attackGroup.length);

        var defBamenLevel = 0;
        var dpreBalv = 0
        for (var i = 0; i < this.battleModle.defenceGroup.length; i++)
        {
            var unit = this.battleModle.defenceGroup[i];
            defBamenLevel += unit.hero.bagate_level || 0
        }

        dpreBalv = Math.floor(defBamenLevel / this.battleModle.defenceGroup.length);

        var balvDis = Math.abs(apreBalv - dpreBalv)
        if(balvDis > 20) balvDis = 20

        //进攻方位置
        this.battleModle.attackGroup.sort(function(a, b) {
            if (Config.skill[a.hero.config.id].getValByKey("target_point") > Config.skill[b.hero.config.id].getValByKey("target_point"))
            {
                return 1;
            } else if (Config.skill[a.hero.config.id].getValByKey("target_point") < Config.skill[b.hero.config.id].getValByKey("target_point"))
            {
                return -1;
            } else
            {
                return a.hero.config.id - b.hero.config.id;
            }
        });
        for (var i = 0; i < this.battleModle.attackGroup.length; i++)
        {
            //this.battleModle.attackGroup[i].setPower(100);
            this.battleModle.attackGroup[i].setCurPosition(aplace[i]);
            //            this.battleModle.attackGroup[i].roundCoolDown = this.battleModle.attackGroup[i].getRdn(1200) + 1000;
            if (lvDis < 0)
            {
                this.battleModle.attackGroup[i].roundCoolDown = this.battleModle.attackGroup[i].getRdn(1000) + Math.abs(lvDis) * 40 + 1000;
            } else
            {
                this.battleModle.attackGroup[i].roundCoolDown = this.battleModle.attackGroup[i].getRdn(1000) + 1000;
            }

            // 八门等级低加长冷却时间
            if(attackBamenLevel < defBamenLevel) this.battleModle.attackGroup[i].roundCoolDown += 50*balvDis;

            this.battleModle.attackGroup[i].dmgTotal = 0;

            if (this.battleModle.attackGroup[i].hero.config.id == 10260)
            {
                //手鞠开局不做随机冷却
                this.battleModle.attackGroup[i].roundCoolDown = 0;
                if (i >= 2)
                {
                    this.battleModle.attackGroup[i].setCurPosition(cc.p(aplace[i - 2].x - 50, aplace[i - 2].y));
                }
            }
        }

        //防守方位置
        this.battleModle.defenceGroup.sort(function(a, b) {
            if (Config.skill[a.hero.config.id].getValByKey("target_point") > Config.skill[b.hero.config.id].getValByKey("target_point"))
            {
                return 1;
            } else if (Config.skill[a.hero.config.id].getValByKey("target_point") < Config.skill[b.hero.config.id].getValByKey("target_point"))
            {
                return -1;
            } else
            {
                return a.hero.config.id - b.hero.config.id;
            }
        });
        for (var i = 0; i < this.battleModle.defenceGroup.length; i++)
        {
            //            this.battleModle.defenceGroup[i].setPower(80);
            this.battleModle.defenceGroup[i].setCurPosition(dplace[i]);
            //            this.battleModle.defenceGroup[i].roundCoolDown = this.battleModle.defenceGroup[i].getRdn(1200) + 1000;
            if (lvDis > 0)
            {
                this.battleModle.defenceGroup[i].roundCoolDown = this.battleModle.defenceGroup[i].getRdn(1000) + Math.abs(lvDis) * 40 + 1000;
            } else
            {
                this.battleModle.defenceGroup[i].roundCoolDown = this.battleModle.defenceGroup[i].getRdn(1000) + 1000;
            }

            // 八门等级低加长冷却时间
            if(attackBamenLevel > defBamenLevel) this.battleModle.defenceGroup[i].roundCoolDown += 50*balvDis;

            this.battleModle.defenceGroup[i].dmgTotal = 0;

            if (this.battleModle.defenceGroup[i].hero.config.id == 10260)
            {
                //手鞠开局不做随机冷却
                this.battleModle.defenceGroup[i].roundCoolDown = 0;
                if (i >= 2)
                {
                    this.battleModle.defenceGroup[i].setCurPosition(cc.p(dplace[i - 2].x + 50, dplace[i - 2].y));
                }
            }
        }
    },

    /**
     * 战斗结束
     * @returns {null}
     */
    battleEnd: function() {
        var allunit = this.battleModle.attackGroup.concat(this.battleModle.defenceGroup);

        if (this.cheat)
        {
            this.battleModle.result = false;
            NumUnit.prompts("Illegal data");
        } else
        {
            //检查是否作弊
            for (var i = 0; i < allunit.length; i++)
            {
                this.cheat = this.cheat || allunit[i].checkCheat();
            }

            if (this.cheat)
            {
                this.battleModle.result = false;
                NumUnit.prompts("Illegal data");
            }

            // if (!this.checkBattleValue())
            // {
            //     this.battleModle.result = false;
            // }
        }

        //移除召唤或者复活的单位,重置单位属性（除了血量能量）

        for (var i = 0; i < allunit.length; i++)
        {
            if (allunit[i].calledUnit)
            {
                EventDispatcher.shared().dispatchEvent(BattleEvent.killCalledUnit, allunit[i]);
                if (this.replaydata)
                {
                    this.replaydata.pushAction(this.battleTime(), BattleEvent.killCalledUnit, [allunit[i]]);
                }
            } else
            {
                allunit[i].reset(true);
            }
        }

        this.unscheduleUpdate();

        this.battleModle.skillCastList = this.skillCastList

        if(!this._isSendBattleEndEvent) EventDispatcher.shared().dispatchEvent(BattleEvent.BATTLELOGENDEVENT, [this.battleModle]);

        this._isSendBattleEndEvent = true

        //战斗已结束，初始化战斗系统备用
        //        this.removeFromParent(false);
        this.isBattleInRunning = false;
        this.clearIdea(this.battleModle.attackGroup);
        this.clearIdea(this.battleModle.defenceGroup);

        //广播待机动作给所有单位
        //        var allunit = this.battleModle.attackGroup.concat(this.battleModle.defenceGroup);
        //        for(var i=0;i<allunit.length;i++){
        //            if(allunit[i].getHp() > 0){
        //                EventDispatcher.shared().dispatchEvent(BattleEvent.onStop,this.battleTime(),allunit[i]);
        //            }
        //        }

        this.runtime = Cache.getServerTime() - this.runtime;
        cc.log("本次战斗共用时：" + this.runtime + "毫秒 ==");
        this.runtime = 0;

        BattleAI.shared().reset();
        clearSkillCacheList();

        if (this.replaydata)
        {
            this.battleModle.replaydata = this.replaydata;
            this.battleModle.replaydata.data.maxframetime = this._runningout * _battle_runningout_split;
            this.battleModle.replaydata.recDmgTotal();
        }

        return this.battleModle;
    },

    clearIdea: function(group) {
        for (var i = 0; i < group.length; i++)
        {
            var unit = group[i];
            //通知表现buff消失
            var acts = unit.actions;
            for (var j = 0; j < acts.length; j++)
            {
                var act = acts[j];
                for (var k = 0; k < 3; k++)
                {
                    var ske = act.skill.effects[k];
                    if (ske.doEffStarted && ske.isactive)
                    {
                        EventDispatcher.shared().dispatchEvent(BattleEvent.onBuffEnd, 0, unit, act.skill);
                        if (this.replaydata)
                        {
                            this.replaydata.pushAction(this.battleTime(), BattleEvent.onBuffEnd, [0, unit, act.skill]);
                        }
                        if (this.openlog)
                        {
                            cc.log("[BattleEnd] >>【" + unit.hero.config.name + "】受到的BUFF技能 == " + act.skill.config.name + " == 已过期");
                        }
                        break;
                    }
                }
            }


            if (unit)
            {
                unit.reset(true);
            }
        }
    },

    /**
     * 删除一个地板单位
     * @param unit
     */
    removeGroundUnit: function(unit) {
        for (var i = 0; i < this.groundGrounp.length; i++)
        {
            if (this.groundGrounp[i] == unit)
            {
                this.groundGrounp.splice(i, 1);
                break;
            }
        }
    },

    unscheduleUpdate: function() {
        this._isRunning = false;
    },

    scheduleUpdate: function() {
        this._isRunning = true;
    },


    /**
     * 立即计算战斗结果
     */
    runOutBattle: function() {
        this.unscheduleUpdate();
        // #119: chạy nốt phải TIẾP TỤC đúng mốc thời gian đang chạy, không đặt lại về 0. `battleTime()`
        // ở chế độ chạy nốt trả `_battle_runningout_split * _runningout`; đặt `_runningout = 1` (bản cũ)
        // làm đồng hồ quay về 16 ms ⇒ hai lỗi: (a) thời gian hiệu lực buff/kỹ năng (đều tính theo mốc
        // tuyệt đối) bị dịch ⇒ kết quả chạy nốt KHÁC kết quả lúc xem hết; (b) biên bản replay ghi tiếp
        // từ frame 16 nên ĐÈ LÊN các frame đã ghi, cuối trận `maxframetime` lại nhỏ hơn frame cuối ⇒
        // "xem lại" phát một trận khác. Bước 16 ms của hai chế độ bằng nhau
        // (`_battle_check_time` == `_battle_runningout_split`) nên `_runningout = _runningprocess` nối
        // liền mạch đúng frame kế tiếp.
        this._runningout = Math.max(1, Math.round((this._runningprocess * _battle_check_time) / _battle_runningout_split));
        this.ai.autoFight(true);
        var isbattleended = false;
        do
        {
            isbattleended = this.onProcess();
        } while (!isbattleended);

        if (this.battleTimeup)
        {
            this.battleEnd();

            if (this.openlog)
            {
                cc.log("\n********************* 战斗已结束（进攻方" + (this.battleModle.result ? "胜利" : "失败") + "） *********************");
            }
        }
    },

    /**
     * 战斗进程
     */
    onProcess: function() {
        var processSplit = 0;
        if (this._runningout == 0)
        {
            //心跳间隔
            if (this.replaydata)
            {
                /**
                 * 轮询时间制
                 */
                processSplit = _battle_check_time;
            } else
            {
                /**
                 * 真实时间制
                 */
                // if (Cache.getServerTime() - this._lastBeat < (_battle_check_time))
                // {
                //     return;
                // }

                processSplit = _battle_check_time;
            }
        } else
        {
            processSplit = _battle_runningout_split;
        }

        if (!this._isInitMsgSended)
        {
            EventDispatcher.shared().dispatchEvent(BattleEvent.BATTLELOGINITEVENT, [this.battleModle]);
            this._isInitMsgSended = true;
        }

        var timepoint = this.battleTime();
        var bm = this.battleModle;
        var ag = bm.attackGroup;
        var dg = bm.defenceGroup;
        var allunit = [];

        // 随机 防守和攻击方 先计算
        if(this._randActtack  == 1)
        {
            allunit = dg.concat(ag);
        }
        else
        {
            allunit = ag.concat(dg);
        }

        allunit = this.groundGrounp.concat(allunit);


        //排序以使地板目标最先计算
        //        allunit.sort(function(a,b){
        //            return a.id - b.id;
        //        });


        //检查发大招长度，如果有人发大招需要检查是否需要删除此人（已发完）
        var outnum = 0;
        while (this.castingBigSkill.length > outnum)
        {
            if (this.castingBigSkillRemoveOnPoint[outnum] <= timepoint)
            {
                this.castingBigSkill.splice(outnum, 1);
                this.castingBigSkillIds.splice(outnum, 1);
                this.castingBigSkillRemoveOnPoint.splice(outnum, 1);
            } else
            {
                outnum++;
            }
        }


        DuyenBattle.tick(this, timepoint);   // J261: timer/chết của duyên ra trận

        for (var i = 0; i < allunit.length; i++)
        {
            var unit = allunit[i];

            unit.onProcess(this, timepoint, processSplit);

            if(!this.replaydata && ! this.isCheck() && this._checkTime > this._checkcd)
            {
                unit.checkCheat2()
            }
        }

        var isbattleend = this.checkBattleEnd();
        if (isbattleend)
        {
            this.battleEnd();
            if (this._endCallBack != null && this._endDelgate != null)
            {
                this._endCallBack.apply(this._endDelgate, this.battleModle);
            }
            if (this.openlog)
            {
                cc.log("\n********************* 战斗已结束（进攻方" + (this.battleModle.result ? "胜利" : "失败") + "） *********************");
            }
        }

        if (this._runningout > 0)
        {
            this._runningout++;
        }
        this._runningprocess++;



        //如果需要录像，则录下该帧的数据
        if (this.replaydata)
        {
            this.replaydata.pushFrame(timepoint);
        }


        return isbattleend;
    },

    /**
     *
     */
    stopAllMovingUnit: function() {
        var allu = this.battleModle.attackGroup.concat(this.battleModle.defenceGroup);
        for (var i = 0; i < allu.length; i++)
        {
            var u = allu[i];
            if (u.movingToTarget)
            {
                u.stopMove();
                //                EventDispatcher.shared().dispatchEvent(BattleEvent.onStop,this.battleTime(),u);
            }
        }
    },

    /**
     * 获取一个想法
     * @param unit
     * @param mature   是否主动施法
     */
    getIdea: function(unit, mature) {
        return this.ai.getIdea(this.battleModle, unit, mature);
    },


    /**
     * 检查战斗是否已经结束
     */
    checkBattleEnd: function() {
        var agAllDie = true;
        var dgAllDie = true;
        var timeup = false;

        var ag = this.battleModle.attackGroupBackup;
        var dg = this.battleModle.defenceGroupBackup;

        for (var i = 0; i < ag.length; i++)
        {
            if (ag[i].getHp() > 0|| (ag[i].hero.config.id == 10320 && ag[i].hasRevie()))
            {
                agAllDie = false;
                break;
            }
        }

        for (var i = 0; i < dg.length; i++)
        {
            if (dg[i].getHp() > 0|| (dg[i].hero.config.id == 10320 && dg[i].hasRevie()))
            {
                dgAllDie = false;
                break;
            }
        }

        if (agAllDie)
        {
            this.battleModle.result = false;
        }

        if (dgAllDie)
        {
            this.battleModle.result = true;
        }

        //战斗时间已到，结束
        var battleTime = this.lastTime()
        if(this.checkPara != null && this.checkPara.battleTime != null)
            battleTime = this.checkPara.battleTime;
        if (this.battleTime() >= battleTime)
        {
            timeup = true;
            this.battleTimeup = true;
        }

        // 战斗校验情况 超过60秒直接胜利 不检验
        if(this.checkPara != null && this.battleTime() >= 60000)
        {
            this.battleModle.result = true;
            dgAllDie = true
        }

        return agAllDie || dgAllDie || timeup;
    },

    // 对比数值
    checkValue: function(a, b, k) {
        if (a[k] && b[k])
        {
            if (a[k] - get_stat(a, k) - b[k] > b[k])
            {
                return false;
            }
        }

        return true;
    },

    /*
    * 检查数值是否正常
    */
    checkBattleValue: function() {
        if (!this.battleModle ||
            !this.battleModle.attackGroupStr ||
            !this.battleModle.attackGroupBackup)
            // 还没有初始化暂不处理
            return true;

        var attackGroup = JSON.parse(this.battleModle.attackGroupStr)
        var attackGroupBack = this.battleModle.attackGroupBackup

        if (attackGroup.length != attackGroupBack.length)
        {
            // 返回严衡失败
            return false;
        }

        for (var i = 0; i < attackGroupBack.length; ++i)
        {
            if (!this.checkValue(attackGroupBack[i], attackGroup[i], "physicDmg"))
            {
                // 数值超出最大限制，返回验证失败
                return false
            }

            if (!this.checkValue(attackGroupBack[i], attackGroup[i], "physicDef"))
            {
                // 数值超出最大限制，返回验证失败
                return false
            }

            if (!this.checkValue(attackGroupBack[i], attackGroup[i], "magicDmg"))
            {
                // 数值超出最大限制，返回验证失败
                return false
            }

            if (!this.checkValue(attackGroupBack[i], attackGroup[i], "magicDef"))
            {
                // 数值超出最大限制，返回验证失败
                return false
            }
        }

        return true;
    },

    /**
     * 战斗结束回调
     * @param cb
     * @param delgate
     */
    onEndBattle: function(cb, delgate) {
        this._endCallBack = cb;
        this._endDelgate = delgate;
    },

    isPausing: function() {
        return this._battlePausing;
    },

    getYzTime: function(skill) {
        var yz = skill.config.getValByKey("dam_time");
        if (yz >= 10000 && yz < 20000)
        {
            yz -= 10000;
        }
        if (yz >= 20000)
        {
            yz -= 20000;
        }
        return yz;
    },

    /**
     * 放弃这场战斗
     */
    quit: function() {
        this.unscheduleUpdate();
        EventDispatcher.shared().dispatchEvent(BattleEvent.BATTLELOGQUIT);
        //战斗已结束，初始化战斗系统备用
        //        this.removeFromParent(false);
        this.isBattleInRunning = false;
        this.clearIdea(this.battleModle.attackGroup);
        this.clearIdea(this.battleModle.defenceGroup);
    },


    /**
     * 是否有一方队伍全部失去目标（没有目标可以选中且有人存活）
     */
    lossTarget: function(timepoint) {
        if (timepoint - this.lostTargetLastCheckTime < 200)
        {
            return this.lostTargetCache;
        }

        var dg = this.battleModle.defenceGroup;
        var agisloss = true;
        for (var i = 0; i < dg.length; i++)
        {
            if (dg[i].getHp() > 0 && dg[i].hasDissapear() == null)
            {
                agisloss = false;
                break;
            }
        }

        var dgisloss = true;
        var ag = this.battleModle.attackGroup;
        for (var i = 0; i < ag.length; i++)
        {
            if (ag[i].getHp() > 0 && ag[i].hasDissapear() == null)
            {
                dgisloss = false;
                break;
            }
        }

        this.lostTargetCache = agisloss || dgisloss;
        return this.lostTargetCache;
    }


    /**
     * 产生战斗记录时的回调
     * @param cb
     * @param delgate
     */
    //    onLog:function(cb,delgate){
    //        this._onLogCallBack = cb;
    //        this._onLogDelgate = delgate;
    //    },

    /**
     * 输出一条战斗记录
     * @param log
     */
    //    outputlog:function(log){
    //        var unit = log.actor;
    //        var logstr = "["+log.timepoint+"] >> ";
    //        if(log.moving){
    //            if(unit==null || (unit.idea && unit.idea.target==null)){
    //                logstr += ("【"+unit.hero.config.name+"】失去了目标");
    //            }else{
    //                logstr += ("【"+unit.hero.config.name+"】正在朝【"+unit.idea.target.hero.config.name+"】移动，" +
    //                "从：【x:"+unit.getCurPosition().x+",y:"+unit.getCurPosition().y+"】，" +
    //                "目标位置【x:"+unit.idea.target.getCurPosition().x+",y:"+unit.idea.target.getCurPosition().y+"】");
    //            }
    //        }
    //
    //        if(log.stopMoving){
    //            logstr += ("【"+unit.hero.config.name+"】停止移动，" +
    //                "当前位置：【x:"+unit.getCurPosition().x+",y:"+unit.getCurPosition().y+"】，");
    //        }
    //
    //        if(log.actions.length>0){
    //            if(log.casterlog){
    //                logstr += (
    //                    "【"+unit.hero.config.name+"(x:"+unit.getCurPosition().x+",y:"+unit.getCurPosition().y+")】对【"+
    //                        log.actions[0].target.hero.config.name+"(x:"+log.actions[0].target.getCurPosition().x
    //                        +",y:"+log.actions[0].target.getCurPosition().y+")】使用了技能："+log.actions[0].skill.config.name
    //                    );
    //            }else{
    //                logstr += (
    //                    "【"+unit.hero.config.name+"】被技能【"+log.actions[0].skill.config.name+"】"+(log.actions[0].skill.effects[0].isCritHit?"暴击":"")+"影响：" +
    //                        "物伤="+log.actions[0].skill.effects[0].physicDmg + "," +
    //                        "法伤="+log.actions[0].skill.effects[0].magicDmg + "," +
    //                        "能量="+log.actions[0].skill.effects[0].powerGain + "," +
    //                        "当前血量="+unit.getHp() + "/" + unit.getMaxHp() + ",当前能量="+unit.getPower()
    //                    );
    //            }
    //        }
    //
    //        if(this._onLogCallBack!=null && this._onLogDelgate!=null){
    //            this._onLogCallBack.apply(this._onLogDelgate,[log,logstr]);
    //        }
    //    }
})

BattleManager.shared = function() {
    if (_battle_manager_shared == null)
    {
        _battle_manager_shared = new BattleManager();
        //        _battle_manager_shared.retain();
        _battle_manager_shared.init();

        Cache.battlemng = _battle_manager_shared
    }
    return _battle_manager_shared;
};

BattleManager.destroyInstance = function() {
    if (_battle_manager_shared)
    {
        EventDispatcher.shared().removeListenerByDelgate(_battle_manager_shared);
        _battle_manager_shared.onExit();
    }
    delete _battle_manager_shared;
    _battle_manager_shared = null;
    delete Cache.battlemng;
    Cache.battlemng = null;
};
