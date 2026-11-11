// J128 — khung avatar 801..811 phải nằm trong `player_attr.avatar_frame_ids` (client
// SelectFrameView.js:26 bỏ qua khung trong dải này khi id không có trong gamePlayer.avatar_frame_ids;
// client chép mọi trường của PlayerAttr vào gamePlayer — Player.js:80-85).
// Lỗi người dùng: top 1 Đấu Trường Giới Hạn nhận thư có khung 808 ("Khung Discord 8",
// limited_arena.js:659/681): món vào túi nhưng màn đổi khung KHÔNG hiện.
// Chạy: MOCK_PORT=53728 PGDATABASE=ninja_test node work/tools/tests/t93_frame_ids.js
const path = require("path");
const WSC = require("../ws_client");
const { Harness, sql } = require("../t7b_harness");
const PORTS = require("../ports");
const H = new Harness({ schema: PORTS.schema("t93", process.env.T93_SCHEMA), mockPort: PORTS.mockPort(93, "T93_MOCK_PORT") });
const check = (name, cond, d) => H.check(name, !!cond, d);
const D = (r) => (r && r.data) || {};
const FRAME = 808;
const pg = (t, p) => sql(t, p, H.schema);
const frames = (attr) => (attr && Array.isArray(attr.avatar_frame_ids) ? attr.avatar_frame_ids.map(Number) : []);
const pAttr = (r) => D(r).player_attr || {};

async function newPlayer(tag) {
  const u = "t93" + tag + Date.now() % 1e7, pw = "pw" + u;
  const reg = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, pw]) })).json();
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
  const r = await s.ask("Login", [reg[0], reg[1], 1]);
  s.pid = Number(D(r).player_id); s.reg = reg;
  await s.ask("PlayerInfo", []);
  return s;
}
async function relogin(c) {
  c.close();
  const n = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
  const r = await n.ask("Login", [c.reg[0], c.reg[1], 1]);
  if (r && r.error) throw new Error("Login lại lỗi: " + JSON.stringify(r.error));
  n.reg = c.reg; n.pid = c.pid;
  await n.ask("PlayerInfo", []);
  return n;
}
// Gửi một thư HỆ THỐNG: cùng INSERT/ON CONFLICT như server/mail_store.js `sendSystem` (141-160) —
// thư này do tiến trình test ghi, nên đi qua SQL chứ không gọi được hàm trong tiến trình mock.
function sendSystemMail(cid, msg) {
  return pg("INSERT INTO mail (character_id, title, body, attachments, message_type, send_name, box_id, params, source) " +
    "VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8::jsonb,$9) ON CONFLICT (character_id, (params->>'kind')) DO NOTHING RETURNING id",
    [cid, msg.title || "", msg.body || "", JSON.stringify(msg.attachments || []), msg.message_type || 3,
      msg.send_name || "Hệ thống", msg.box_id || 0, JSON.stringify(msg.params || {}), msg.source || "system"]);
}
const mails = async (c) => (D(await c.ask("MessageInfo", [])).messages) || [];
function itemN(b, id) {
  const it = (b && b.items) || {};
  for (const k of Object.keys(it)) if (Number(it[k].item_id) === Number(id)) return Number(it[k].amount) || 0;
  return 0;
}

let A_close = () => {};

(async () => {
  console.log("== t93_frame_ids: mock " + H.mockPort + " · schema " + H.schema);
  await H.prepare();
  await H.startMock();
  try {
    let A = await newPlayer("a");
    A_close = () => { try { A.close(); } catch (e) { /* đã đóng */ } };
    // ---------- (a) đăng nhập chưa có 808 ----------
    const a0 = pAttr(await A.ask("PlayerInfo", []));
    check("(a) PlayerInfo.player_attr có avatar_frame_ids (mảng)", Array.isArray(a0.avatar_frame_ids),
      "=" + JSON.stringify(a0.avatar_frame_ids));
    check("(a) chưa có khung 808 ⇒ avatar_frame_ids không chứa 808", !frames(a0).includes(FRAME),
      "=" + JSON.stringify(frames(a0)));

    // ---------- (b) nhận thư hệ thống có khung 808 ⇒ push PlayerAttr có 808 ----------
    await sendSystemMail(A.pid, { attachments: [{ type: 1, item_id: FRAME, amount: 1 }],
      params: { kind: "t93_frame", intro: "Khung Discord 8" } });
    // Thư ghi từ tiến trình test ⇒ state.mails chỉ nạp lại lúc Login (mail_store.refresh).
    A = await relogin(A);
    const got = [];
    A.onPush("PlayerAttr", (pkg) => got.push(pkg));
    const list = await mails(A);
    const m = list.find((x) => { try { return JSON.parse(x.params || "{}").kind === "t93_frame"; } catch (e) { return false; } });
    check("(b) có thư hệ thống đính kèm khung 808", !!m, String(m && m.id));
    const r1 = m ? await A.ask("ReadMessage", [Number(m.id)]) : { error: { msg: "không có thư" } };
    check("(b) ReadMessage không lỗi", !r1.error, JSON.stringify(r1.error || {}));
    check("(b) túi có khung 808 sau khi nhận thư", itemN(D(await A.ask("BagInfo", [])), FRAME) === 1,
      "=" + itemN(D(await A.ask("BagInfo", [])), FRAME));
    const pushed = got.map((p) => frames(D(p))).filter((f) => f.includes(FRAME));
    check("(b) server push PlayerAttr với avatar_frame_ids chứa 808", pushed.length >= 1,
      "push=" + JSON.stringify(got.map((p) => frames(D(p)))));
    const a1 = pAttr(await A.ask("PlayerInfo", []));
    check("(b) player_attr sau khi nhận có 808", frames(a1).includes(FRAME), "=" + JSON.stringify(frames(a1)));

    // ---------- (c) đăng nhập lại ⇒ vẫn còn 808 ----------
    A = await relogin(A);
    const a2 = pAttr(await A.ask("PlayerInfo", []));
    check("(c) đăng nhập lại: avatar_frame_ids vẫn chứa 808 (tính từ túi)", frames(a2).includes(FRAME),
      "=" + JSON.stringify(frames(a2)));

    // ---------- (d) ChangeFrame [808] thành công ----------
    const cf = await A.ask("ChangeFrame", [FRAME]);
    const icon = Number(pAttr(await A.ask("PlayerInfo", [])).icon) || 0;
    check("(d) ChangeFrame [808] không lỗi", !cf.error, JSON.stringify(cf.error || {}));
    check("(d) icon đổi sang khung 808 (808*100000 + id)", Math.floor(icon / 100000) === FRAME, "icon=" + icon);
  } catch (e) {
    check("test chạy không ném lỗi", false, e && e.message);
  } finally {
    A_close();
    await H.finish();
  }
})();
