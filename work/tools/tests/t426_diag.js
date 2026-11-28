// J426: log lỗi client đầy đủ (câu lỗi + File.js:dòng không bị cắt) + xoá node đã chết không ném lỗi.
const vm = require("vm"), fs = require("fs"), path = require("path"), Module = require("module");
const W = path.resolve(__dirname, "../..");
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("PASS " + m); } else { fail++; console.log("FAIL " + m); } };
const IOS = "/var/mobile/Containers/Data/Application/435D27D5-FF64-4521-AD93-32D46DE4B889/Documents/hf_vn/";

// 1) Server: client CŨ gửi stack có đường dẫn iOS dài ⇒ log vẫn giữ "PartnerMain.js:705:38".
const stPath = require.resolve(W + "/server/state");
require.cache[stPath] = { id: stPath, filename: stPath, loaded: true, exports: { getState: () => ({ player: { id: 152 } }) } };
const H = require(W + "/server/handlers/zzz_client_diag.js");
let out = []; const ol = console.log; console.log = (s) => out.push(String(s));
H.ClientDiag({ k: "lerr", errs: ["key=updateHero", "PartnerMain<.initProperty/<@" + IOS + "src/modules/ninjas/PartnerMain.js:705:38", "x@" + IOS + "src/utils/EventDispatcher.js:184:21"], ver: "iOS" });
H.ClientDiag({ k: "lerr", msg: "Error: Invalid Native Object", errs: ["key=a", "f@/data/user/0/vn.hokagenaruto.game/files/hf_vn/src/A.js:1:2"] });
console.log = ol;
ok(/PartnerMain\.js:705:38/.test(out[0]) && /EventDispatcher\.js:184:21/.test(out[0]), "server giữ File.js:dòng:cột (client cũ, iOS)");
ok(!/var\/mobile/.test(out[0]), "server bỏ tiền tố đường dẫn iOS");
ok(/Invalid Native Object/.test(out[1]) && /src\/A\.js:1:2/.test(out[1]) && !/data\/user/.test(out[1]), "server giữ msg + bỏ đường dẫn Android");

// 2) Client: diagPack có msg, stack đã bỏ đường dẫn, hf, sc.
const mkCtx = (native, valid) => {
  const removed = [];
  const ctx = { console, Date, String, Math, JSON,
    cc: { log() {}, Class: { extend: (o) => { const F = function () {}; F.prototype = o; return F; } },
      sys: { os: "iOS", osVersion: "17", isNative: native, isObjectValid: (n) => valid(n) },
      director: { getRunningScene: () => ({ _className: "MainScene" }) } },
    HotfixFS: { readJson: () => ({ version: "1.0.7.122" }) }, hotfixWritableRoot: () => "/w/", Cache: { currentPlayerId: 21 },
    removed };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(W + "/client/src/utils/EventDispatcher.js", "utf8"), ctx);
  const nu = fs.readFileSync(W + "/client/src/utils/NumUnit.js", "utf8");
  const a = nu.indexOf("NumUnit.nodeAlive"), b = nu.indexOf("NumUnit.getBamenSprite");
  vm.runInContext("var NumUnit = {};\n" + nu.slice(nu.lastIndexOf("\n", a), b), ctx);
  return ctx;
};
const c = mkCtx(true, () => true);
const e = new Error("Invalid Native Object"); e.stack = "PartnerMain<.initProperty/<@" + IOS + "src/modules/ninjas/PartnerMain.js:705:38\nEventDispatcher<.dispatchEvent@" + IOS + "src/utils/EventDispatcher.js:184:21\n";
const pk = c.EventDispatcher.diagPack("updateHero", e);
ok(pk.msg === "Error: Invalid Native Object", "client gửi câu lỗi (msg)");
ok(pk.errs[0] === "key=updateHero" && pk.errs[1] === "PartnerMain<.initProperty/<@hf_vn/src/modules/ninjas/PartnerMain.js:705:38", "client stack bỏ đường dẫn, giữ dòng:cột");
ok(pk.hf === "1.0.7.122" && pk.sc === "MainScene" && pk.uid === 21, "client gửi phiên bản gói + màn + uid");

// 3) safeRemove: node đã chết (native) ⇒ không gọi removeFromParent, không ném.
const dead = { removeFromParent() { throw new Error("Invalid Native Object"); } };
const cd = mkCtx(true, (n) => n !== dead);
let threw = false, r;
try { r = cd.NumUnit.safeRemove(dead); } catch (x) { threw = true; }
ok(!threw && r === false, "safeRemove node chết: không ném");
ok(cd.NumUnit.safeRemove(null) === false && cd.NumUnit.nodeAlive(null) === false, "safeRemove/nodeAlive null");
let called = 0; const live = { removeFromParent(cl) { called = cl ? 1 : -1; } };
ok(cd.NumUnit.safeRemove(live) === true && called === 1, "safeRemove node sống: xoá (cleanup=true như cũ)");
const cw = mkCtx(false, () => false); // web: không dựa isObjectValid
ok(cw.NumUnit.nodeAlive(live) === true, "web: node khác null coi là sống");

// 4) Listener PartnerMain dùng bản an toàn (không còn removeFromParent trần trên bamenImage/quality_name).
const pm = fs.readFileSync(W + "/client/src/modules/ninjas/PartnerMain.js", "utf8");
ok(!/bamenImage\.removeFromParent/.test(pm) && /NumUnit\.safeRemove\(_this\.bamenImage\); _this\.bamenImage = null;/.test(pm), "PartnerMain bamen xoá an toàn + gán null");
ok(/if \(!NumUnit\.nodeAlive\(_this\.bg\)\) return;/.test(pm), "PartnerMain bỏ qua màn cũ đã chết");
// 5) J427: lỗi lúc đăng nhập (LoginHeal.fail có err) ⇒ gói gửi lên có key=login-pre + câu lỗi + File.js:dòng.
{
  const am = fs.readFileSync(W + "/client/src/AssetsManager.js", "utf8");
  const a = am.indexOf("var LoginHeal = {"), b = am.indexOf("\n};\n", a) + 3;
  const ctx = mkCtx(true, () => true); const store = {}; const sent = [];
  ctx.cc.sys.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  ctx.Netty = { shared: () => ({ isConnected: () => true, sendPackage: (c, p) => sent.push([c, p]) }) };
  vm.runInContext(am.slice(a, b), ctx);
  const err = new TypeError("Cannot read properties of undefined (reading 'quality')");
  err.stack = "LoginLogic/<@" + IOS + "src/modules/login/LoginLogic.js:470:21\nEventDispatcher<.dispatchEvent@" + IOS + "src/utils/EventDispatcher.js:184:21";
  vm.runInContext("LoginHeal.fail('GetHeros-rest x', false, ERR)", Object.assign(ctx, { ERR: err }));
  const pk = sent.length && sent[0][1];
  ok(sent.length === 1 && sent[0][0] === "ClientDiag", "LoginHeal gửi ClientDiag ngay khi đang nối");
  ok(pk && pk.errs[0] === "key=login-pre" && /GetHeros-rest/.test(pk.errs[1]), "gói có key=login-pre + tên bước");
  ok(pk && /reading 'quality'/.test(pk.msg) && pk.errs.some((l) => /LoginLogic\.js:470:21/.test(l)) && !pk.errs.some((l) => /var\/mobile/.test(l)), "gói có câu lỗi + LoginLogic.js:dòng:cột, bỏ đường dẫn máy");
  ok(pk && pk.hf === "1.0.7.122", "gói có phiên bản gói nóng");
  const ll = fs.readFileSync(W + "/client/src/modules/login/LoginLogic.js", "utf8");
  ok((ll.match(/LoginHeal\.fail\("GetHeros-[a-z]+ [^;]*, false, (eh|eu|et|eb|badHerosErr)\)/g) || []).length === 4, "4 chỗ bắt lỗi GetHeros đều truyền đối tượng lỗi (có stack)");
}
console.log(`t426: ${pass} PASS / ${fail} FAIL`); process.exit(fail ? 1 : 0);
