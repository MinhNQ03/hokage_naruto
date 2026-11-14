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

console.log("TỔNG: " + pass + " PASS / " + fail + " FAIL");
process.exit(fail ? 1 : 0);
