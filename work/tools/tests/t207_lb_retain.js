#!/usr/bin/env node
// T207 — JSB autorelease cc.Animation: c.anim / c.miniAnim của LbReward phải retain() khi cc.sys.isNative,
// và không retain trên web. Nạp đoạn `var LbReward = {...}` của Player.js bằng vm với cc giả.
//   node work/tools/tests/t207_lb_retain.js | tail -6
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const SRC = fs.readFileSync(path.join(__dirname, "../../client/src/baseModel/Player.js"), "utf8");
const start = SRC.indexOf("var LbReward = {");
const end = SRC.indexOf("\n};", start) + 3;
if (start < 0 || end < 3) { console.log("FAIL không tìm thấy object LbReward trong Player.js"); console.log("TỔNG: 0 PASS / 1 FAIL"); process.exit(1); }
const LB_SRC = SRC.slice(start, end);

let pass = 0, fail = 0;
function check(name, ok, extra) {
    if (ok) pass++; else fail++;
    console.log((ok ? "PASS " : "FAIL ") + name + (extra ? " — " + extra : ""));
}

// Nạp LbReward trong ngữ cảnh mới; isNative quyết định nhánh retain.
function load(isNative) {
    const anims = [];
    const frame = (name) => ({ name: name, getTexture() { return {}; }, getRect() { return {}; } });
    const cc = {
        sys: { isNative: isNative },
        spriteFrameCache: {
            getSpriteFrame(name) { return frame(name); },
            addSpriteFrame() {}
        },
        SpriteFrame: function (tex, rect) { this.tex = tex; this.rect = rect; },
        Animation: function (frames, dt) {
            this.frames = frames; this.dt = dt; this.retains = 0;
            this.retain = function () { this.retains++; };
            anims.push(this);
        },
        Sprite: function () {},
        log() {}
    };
    cc.Sprite.prototype.setSpriteFrame = function () {};
    const ctx = { cc: cc, console: console };
    vm.createContext(ctx);
    vm.runInContext(LB_SRC + "\nthis.LbReward = LbReward;", ctx);
    const LB = ctx.LbReward;
    LB._hooked = true;   // bỏ qua _hook (không liên quan T207)
    return { LB: LB, anims: anims };
}

function pick(anims, prefix) {
    return anims.filter((a) => a.frames && a.frames[0] && a.frames[0].name.indexOf(prefix) === 0);
}

// Ngữ cảnh native
const N = load(true);
const okF902 = N.LB.ensure("frame", 902);
const okH9001 = N.LB.ensure("head", 9001);
check("native ensure(frame,902) trả true", okF902 === true);
check("native ensure(head,9001) trả true", okH9001 === true);

const f902Anim = pick(N.anims, "lbf_srv_");
const f902Mini = pick(N.anims, "lbm_srv_");
const h9001 = pick(N.anims, "lba_naruto_");
check("native f902 có đúng 1 anim khung", f902Anim.length === 1, "có " + f902Anim.length);
check("native f902 có đúng 1 miniAnim", f902Mini.length === 1, "có " + f902Mini.length);
check("native f902.anim retain đúng 1 lần", f902Anim.length === 1 && f902Anim[0].retains === 1, f902Anim.length ? "retain=" + f902Anim[0].retains : "");
check("native f902.miniAnim retain đúng 1 lần", f902Mini.length === 1 && f902Mini[0].retains === 1, f902Mini.length ? "retain=" + f902Mini[0].retains : "");
check("native head 9001 anim retain đúng 1 lần", h9001.length === 1 && h9001[0].retains === 1, h9001.length ? "retain=" + h9001[0].retains : "");

// Ngữ cảnh web: không retain
const W = load(false);
W.LB.ensure("frame", 902);
W.LB.ensure("head", 9001);
const totalWeb = W.anims.reduce((s, a) => s + a.retains, 0);
check("web (isNative=false) không retain lần nào", totalWeb === 0, "tổng retain=" + totalWeb);
check("web vẫn tạo anim", W.anims.length >= 3, "số anim=" + W.anims.length);

// J208 — đường chạy trên JSB: onEnter có thể KHÔNG bao giờ được gọi, sprite có thể bị C++ giải phóng.
// Bộ quét _scan (scheduler) phải tự bắt đầu khung, phải bỏ sprite chết mà KHÔNG ném, và gửi ClientDiag đúng trường.
function loadScan(isNative) {
    const sent = [];
    const sched = { reg: null, schedule(cb, target, interval, repeat, delay, paused) { this.reg = { cb: cb, target: target, interval: interval }; } };
    const cc = {
        sys: { isNative: isNative, isObjectValid: (o) => !o.__dead },
        director: { getScheduler() { return sched; } },
        REPEAT_FOREVER: -1,
        Sprite: function () {},
        Node: function () { this.retain = function () {}; },
        repeatForever: (a) => ({ setTag(t) { this.tag = t; }, tag: 0 }),
        animate: (a) => ({ anim: a }),
        spriteFrameCache: { getSpriteFrame: () => null, addSpriteFrame() {} },
        SpriteFrame: function () {},
        Animation: function () { this.retain = function () {}; },
        log() {}
    };
    cc.Sprite.prototype.setSpriteFrame = function () {};
    const ctx = {
        cc: cc, console: console,
        Netty: { shared: () => ({ sendPackage: (cmd, p) => sent.push({ cmd: cmd, p: p }) }) }
    };
    vm.createContext(ctx);
    vm.runInContext(LB_SRC + "\nthis.LbReward = LbReward;", ctx);
    const LB = ctx.LbReward;
    LB._hooked = true;              // bỏ qua _hook (đã kiểm ở T207); ở đây kiểm bộ quét
    LB.CFG.f902.ready = true;
    LB.CFG.f902.anim = { fake: 1 };
    return { LB: LB, sched: sched, sent: sent };
}

function mkSprite(running) {
    return {
        __dead: false, _lbRun: false, _lbCfg: null, acts: 0, running: !!running, onEnterCalls: 0,
        isRunning() { if (this.__dead) throw new Error("Invalid Native Object"); return this.running; },
        runAction() { if (this.__dead) throw new Error("Invalid Native Object"); this.acts++; },
        stopActionByTag() { if (this.__dead) throw new Error("Invalid Native Object"); this.acts = 0; },
        scheduleOnce() {},
        getActionByTag() { return this.acts ? { tag: 1 } : null; },
        onEnter() { this.onEnterCalls++; },
        onExit() {}
    };
}

const S = loadScan(true);
check("J208 _sched đăng ký được với director.getScheduler", (S.LB._sched(), !!S.sched.reg), S.sched.reg ? "interval=" + S.sched.reg.interval : "không đăng ký");
check("J208 _sched chỉ đăng ký MỘT lần", (() => { const r1 = S.sched.reg; S.LB._sched(); return r1 === S.sched.reg; })());

// (1) sprite tag khi CHƯA lên màn (chưa running) — onEnter không được gọi, chưa chạy
const spA = mkSprite(false);
S.LB._tag(spA, S.LB.CFG.f902);
check("J208 tag lúc chưa running ⇒ CHƯA chạy", spA._lbRun === false && spA.acts === 0);
check("J208 onEnter KHÔNG bị gọi (JSB không gọi lại)", spA.onEnterCalls === 0);

// (2) sau khi lên màn: _scan tự bắt đầu, không cần onEnter
spA.running = true;
S.sched.reg.cb();
check("J208 _scan bắt đầu khung sau khi running=true", spA._lbRun === true && spA.acts === 1);
check("J208 _scan vẫn không gọi onEnter", spA.onEnterCalls === 0);

// (3) ClientDiag: đúng trường, chỉ gửi 1 lần/30 s
check("J208 gửi ClientDiag đúng 1 lần", S.sent.length === 1 && S.sent[0].cmd === "ClientDiag", "số lần=" + S.sent.length);
const dp = S.sent.length ? S.sent[0].p : {};
check("J208 payload đủ trường",
    dp.k === "lb" && dp.native === true && dp.tagged === 1 && dp.active === 1 && dp.pending === 0 &&
    dp.running_frames === 1 && Array.isArray(dp.errs) && typeof dp.ver === "string",
    JSON.stringify(dp).slice(0, 120));
S.sched.reg.cb();
check("J208 trong 30 s không gửi lại", S.sent.length === 1, "số lần=" + S.sent.length);

// (4) sprite bị huỷ trong _active ⇒ _scan bỏ nó, KHÔNG ném; sprite khác vẫn _begin được
const spB = mkSprite(false);
S.LB._tag(spB, S.LB.CFG.f902);
spB.running = true;
spA.__dead = true;                       // C++ đã giải phóng: mọi method ném "Invalid Native Object"
let threw = null;
try { S.sched.reg.cb(); } catch (e) { threw = e; }
check("J208 sprite chết không làm _scan ném lỗi", threw === null, threw ? String(threw) : "");
check("J208 sprite chết bị bỏ khỏi _tagged/_active", S.LB._tagged.indexOf(spA) < 0 && S.LB._active.indexOf(spA) < 0,
    "tagged=" + S.LB._tagged.length + " active=" + S.LB._active.length);
check("J208 sprite khác vẫn _begin được sau sprite chết", spB._lbRun === true && spB.acts === 1);

// (5) web: không có isObjectValid/isNative vẫn chạy đúng đường quét
const W2 = loadScan(false);
W2.LB._sched();
const spW = mkSprite(false);
W2.LB._tag(spW, W2.LB.CFG.f902);
spW.running = true;
W2.sched.reg.cb();
check("J208 web: _scan vẫn bắt đầu khung", spW._lbRun === true && spW.acts === 1);

console.log("TỔNG: " + pass + " PASS / " + fail + " FAIL");
process.exit(fail ? 1 : 0);
