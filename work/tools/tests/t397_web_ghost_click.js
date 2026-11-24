// J397 — web: chạm rồi Safari phát chuột "giả" cùng chỗ ⇒ engine KHÔNG được xử lý lần bấm thứ hai;
// trang cuộn (pageYOffset) không làm lệch toạ độ chạm. Chạy: node work/tools/tests/t397_web_ghost_click.js
const fs = require("fs"), vm = require("vm"), path = require("path");
const SRC = path.join(__dirname, "../../client/frameworks/cocos2d-html5/cocos2d/core/platform/CCInputManager.js");
let now = 1000;
const L = {}; const add = (o) => (t, f) => { (L[o + t] = L[o + t] || []).push(f); };
const element = { width: 1136, height: 640, focus() {}, addEventListener: add("el:"),
  getBoundingClientRect: () => ({ left: 0, top: 0 - window.pageYOffset, width: 1136, height: 640 }) };
const window = { pageXOffset: 0, pageYOffset: 0, addEventListener: add("win:"), navigator: {} };
const calls = [];
const cc = { sys: { capabilities: { mouse: 1, touches: 1 }, isMobile: false, browserType: "safari" },
  view: { _devicePixelRatio: 1, _isRotated: false, _viewPortRect: { x: 0, y: 0, width: 1136, height: 640 }, _scaleX: 1, _scaleY: 1 },
  rectContainsPoint: () => true, Rect: function () {}, EventMouse: { DOWN: 0, UP: 1, MOVE: 2 },
  eventManager: { dispatchEvent() {} }, isFunction: (f) => typeof f === "function", Touch: function (x, y, id) { this._point = { x, y }; this._prevPoint = { x, y }; this._startPoint = { x, y }; this.id = id; this._setPrevPoint = function () {}; this.getLocation = () => this._point; this.getID = () => this.id; } };
cc.p = (x, y) => ({ x, y }); cc.view.convertToLocationInView = function (tx, ty, p) { return { x: tx - p.left, y: p.top + p.height - ty }; };
cc.view._convertMouseToLocationInView = function (pt, p) { pt.x = pt.x - p.left; pt.y = p.top + p.height - pt.y; };
const ctx = { cc, window, document: { documentElement: { clientLeft: 0, clientTop: 0 }, body: { scrollLeft: 0, scrollTop: 0 } },
  Date: { now: () => now }, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(SRC, "utf8").replace(/^/, ""), ctx);
const im = ctx.cc.inputManager;
["Begin", "Move", "End", "Cancel"].forEach((k) => { im["handleTouches" + k] = (t) => calls.push(k + ":" + Math.round(t[0]._point.x) + "," + Math.round(t[0]._point.y)); });
im.getMouseEvent = () => ({ setButton() {}, setScrollData() {} });
im.registerSystemEvent(element);
const fire = (k, e) => (L[k] || []).forEach((f) => f(Object.assign({ stopPropagation() {}, preventDefault() {}, button: 0 }, e)));
const T = (x, y) => ({ changedTouches: [{ clientX: x, clientY: y, pageX: x + window.pageXOffset, pageY: y + window.pageYOffset, identifier: 7 }] });
let fail = 0; const ok = (n, c, d) => { console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + d)); if (!c) fail++; };

// 1) chạm X tại (1100,40) → touchend; 300 ms sau chuột giả cùng chỗ
fire("el:touchstart", T(1100, 40)); fire("el:touchend", T(1100, 40));
const nTouch = calls.length; now += 300;
fire("win:mousedown", { pageX: 1100, pageY: 40 }); fire("el:mousedown", { pageX: 1100, pageY: 40 });
fire("el:mouseup", { pageX: 1100, pageY: 40 }); fire("win:mouseup", { pageX: 1100, pageY: 40 });
ok("chuột giả sau chạm bị bỏ", calls.length === nTouch, calls.join(" "));
// 2) máy tính thật: chuột sau 1 s không chạm vẫn bấm được
now += 1000; const n2 = calls.length;
fire("el:mousedown", { pageX: 500, pageY: 300 }); fire("el:mouseup", { pageX: 500, pageY: 300 });
ok("chuột thường vẫn chạy", calls.length === n2 + 2, calls.slice(n2).join(" "));
// 3) trang cuộn 120 px: chạm tại khung nhìn (1100,40) phải ra canvas đã cuộn lên 120 ⇒ y = 640-(40+120) = 480
window.pageYOffset = 120; calls.length = 0;
fire("el:touchstart", T(1100, 40));
ok("toạ độ chạm đúng khi trang cuộn", calls[0] === "Begin:1100,480", calls[0]);
// 4) CSS co canvas còn 568 px rộng (canvas 1136): chạm giữa (284,160) ⇒ (568,480) theo pixel canvas
window.pageYOffset = 0; element.getBoundingClientRect = () => ({ left: 0, top: 0, width: 568, height: 320 }); calls.length = 0;
fire("el:touchstart", T(284, 160));
ok("bù co giãn CSS", calls[0] === "Begin:568,320", calls[0]);
process.exit(fail ? 1 : 0);
