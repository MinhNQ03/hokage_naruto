// J471: 1 tài khoản chỉ online ở 1 thiết bị — Login máy mới ⇒ socket cũ cùng tài khoản nhận Kickout rồi đóng 4001.
//   node work/tools/tests/t471_kick_dup.js
const path = require("path"), SV = path.join(__dirname, "../../server");
const AN = require(SV + "/admin_notify");
let fail = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fail++; };
const mk = (pid, uid) => ({ _ready: true, _state: { player: { id: pid, user_id: uid } }, sent: [], closed: null,
  send(r) { this.sent.push(JSON.parse(r)); }, close(c) { this.closed = c; } });
(async () => {
  const oldA = mk(1001, 77), otherSv = mk(2001, 77), stranger = mk(1002, 88), newA = mk(1001, 77);
  for (const w of [oldA, otherSv, stranger, newA]) AN.track(w);
  const k = AN.kickDup(newA);
  ok(k === 2, "ngắt đúng 2 socket cũ cùng tài khoản (cùng + khác server): " + k);
  ok(oldA.sent[0] && oldA.sent[0].func_name === "Kickout" && !oldA.sent[0].error, "máy cũ nhận Kickout không lỗi");
  ok(otherSv.sent.length === 1, "nhân vật server khác của cùng tài khoản cũng bị đá");
  ok(!stranger.sent.length && !newA.sent.length, "tài khoản khác + chính máy mới không bị động");
  await new Promise((r) => setTimeout(r, 650));
  ok(oldA.closed === 4001 && otherSv.closed === 4001 && stranger.closed === null && newA.closed === null, "đóng 4001 sau 0,5 s chỉ socket cũ");
  ok(AN.kickDup({ _state: null }) === 0, "socket chưa đăng nhập ⇒ không làm gì");
  ok(require(SV + "/tunables").get("login.kick_dup") === 1, "công tắc login.kick_dup mặc định bật");
  console.log(fail ? "FAIL " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);
})();
