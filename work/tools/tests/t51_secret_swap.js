// T51 — khảm bí kíp/ngọc vào ô đã có ⇒ THAY THẲNG (game gốc); SwapSecrets đổi bí kíp (không ngọc) giữa 2 ninja.
// Chạy: node work/tools/tests/t51_secret_swap.js (không cần mock/DB). Đối chứng âm: 25b5f02a ⇒ FAIL.
const path = require("path");
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const S = require(path.join(__dirname, "../../server/state"));
const store = require(path.join(__dirname, "../../server/secrets_store"));
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
global.__player = S.attr;
const ids = Object.keys(S.heroes).map(Number);
const A = ids[0], B = 99000001;
if (!S.heroes[B]) S.heroes[B] = Object.assign({}, S.heroes[A], { id: B });
// Chọn equip bí kíp / ngọc khảm được ô 1 (ngọc: ô 1 ⇒ pos 101).
const eqs = Object.keys(store.equipCfg).map(Number);
const secEq = eqs.filter((e) => !store.isGem(e) && !store.EXP_SCROLL_IDS.includes(e) && store.canWear(e, 1));
const gemEq = eqs.filter((e) => store.isGem(e) && store.canWear(e, 1));
const add = (e) => S.addSecret(e, 1)[0];
const get = (r) => S.secretById(r.id);
const st = (r) => { const x = get(r); return x.status + "/" + x.hero_id + "/" + x.pos; };
const ok = (r) => !(r && r.error);

// (a) bí kíp ô 1
const X = add(secEq[0]), Y = add(secEq[1] || secEq[0]);
check(ok(handlers.WearSecret([A, 1, X.id])), "(a) khảm X ô 1");
const ra = handlers.WearSecret([A, 1, Y.id]);
check(ok(ra) && st(Y) === "1/" + A + "/1" && st(X) === "0/0/0", "(a) khảm Y vào ô có X ⇒ thay thẳng: Y " + st(Y) + ", X " + st(X) + " " + JSON.stringify(ra).slice(0, 60));
// (b) ngọc ô 101
const g1 = add(gemEq[0]), g2 = add(gemEq[0]);
handlers.WearSecret([A, 101, g1.id]);
const rb = handlers.WearSecret([A, 101, g2.id]);
check(ok(rb) && st(g2) === "1/" + A + "/101" && st(g1) === "0/0/0", "(b) ngọc ô 101 thay thẳng: g2 " + st(g2) + ", g1 " + st(g1));
// (c) hoán đổi
const P = add(secEq[0]), Q = add(secEq[0]), R = add(secEq[0]);
handlers.UnWearSecret([Y.id]); handlers.UnWearSecret([g2.id]);
const slot2 = secEq.find((e) => store.canWear(e, 2));
const slot3 = secEq.find((e) => store.canWear(e, 3));
const P2 = add(slot2), Q3 = add(slot3);
handlers.WearSecret([A, 1, P.id]); handlers.WearSecret([A, 2, P2.id]);
handlers.WearSecret([B, 3, Q3.id]);
const gB = add(gemEq[0]); handlers.WearSecret([B, 101, gB.id]);
const rc = handlers.SwapSecrets([A, B]);
check(ok(rc) && st(P) === "1/" + B + "/1" && st(P2) === "1/" + B + "/2" && st(Q3) === "1/" + A + "/3", "(c) bí kíp đổi chủ giữ pos: " + [st(P), st(P2), st(Q3)]);
check(st(gB) === "1/" + B + "/101", "(c) ngọc của B đứng yên: " + st(gB));
// (d) lỗi
check(!ok(handlers.SwapSecrets([A, A])), "(d) A A ⇒ lỗi");
check(!ok(handlers.SwapSecrets([A, 99999999])), "(d) hero không có ⇒ lỗi");
console.log(fails ? "FAIL " + fails : "ALL PASS");
process.exit(fails ? 1 : 0);
