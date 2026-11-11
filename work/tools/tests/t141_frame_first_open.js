// T141 — khung 801..811 phải hiện ở lần mở ĐẦU sau đăng nhập (J139: Player.rander bản client cũ bỏ
// avatar_frame_ids của PlayerInfo ⇒ SelectFrameView lọc hết). Sửa phía server: sau PlayerInfo đầu của
// mỗi lần đăng nhập, server đẩy PlayerAttr đủ trường có avatar_frame_ids.
// Kiểm: đăng nhập MỚI (Login param[2]=0 như LoginLogic.js:238) ⇒ chuỗi gói có PlayerAttr chứa 808 SAU
// reply PlayerInfo, đúng 1 lần; PlayerInfo payload không đổi (vẫn có avatar_frame_ids trong player_attr).
// Chạy: MOCK_PORT=53980 PGDATABASE=ninja_test node work/tools/tests/t141_frame_first_open.js
const WSC = require("../ws_client");
const { Harness, sql } = require("../t7b_harness");
const PORTS = require("../ports");
const H = new Harness({ schema: PORTS.schema("t141", process.env.T141_SCHEMA), mockPort: PORTS.mockPort(141, "T141_MOCK_PORT") });
const check = (name, cond, d) => H.check(name, !!cond, d);
const D = (r) => (r && r.data) || {};
const FRAME = 808;
const pg = (t, p) => sql(t, p, H.schema);
const frames = (attr) => (attr && Array.isArray(attr.avatar_frame_ids) ? attr.avatar_frame_ids.map(Number) : []);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sendSystemMail(cid, msg) {
  return pg("INSERT INTO mail (character_id, title, body, attachments, message_type, send_name, box_id, params, source) " +
    "VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8::jsonb,$9) ON CONFLICT (character_id, (params->>'kind')) DO NOTHING RETURNING id",
    [cid, msg.title || "", msg.body || "", JSON.stringify(msg.attachments || []), msg.message_type || 3,
      msg.send_name || "Hệ thống", msg.box_id || 0, JSON.stringify(msg.params || {}), msg.source || "system"]);
}

(async () => {
  console.log("== t141_frame_first_open: mock " + H.mockPort + " · schema " + H.schema);
  await H.prepare();
  await H.startMock();
  let c = null;
  try {
    // Tạo tài khoản, đăng nhập lần đầu, nhận thư có khung 808 (đưa 808 vào túi).
    const u = "t141" + Date.now() % 1e7, pw = "pw" + u;
    const reg = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, pw]) })).json();
    let s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
    const r0 = await s.ask("Login", [reg[0], reg[1], 0]);
    const pid = Number(D(r0).player_id);
    await s.ask("PlayerInfo", []);
    await sendSystemMail(pid, { attachments: [{ type: 1, item_id: FRAME, amount: 1 }],
      params: { kind: "t141_frame", intro: "Khung Discord 8" } });
    s.close();
    s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
    await s.ask("Login", [reg[0], reg[1], pid]);
    const list = (D(await s.ask("MessageInfo", [])).messages) || [];
    const m = list.find((x) => { try { return JSON.parse(x.params || "{}").kind === "t141_frame"; } catch (e) { return false; } });
    const r1 = m ? await s.ask("ReadMessage", [Number(m.id)]) : { error: { msg: "không có thư" } };
    check("dựng: nhận thư có khung 808", !!m && !r1.error, JSON.stringify(r1.error || {}));
    s.close();
    await sleep(300);

    // ĐĂNG NHẬP MỚI như client lần đầu (param[2]=0): chụp TOÀN BỘ gói từ lúc Login.
    c = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
    const rl = await c.ask("Login", [reg[0], reg[1], 0]);
    check("Login mới không lỗi", !rl.error, JSON.stringify(rl.error || {}));
    const rinfo = await c.ask("PlayerInfo", []);
    await sleep(400);
    const seq = c.packets.map((p) => p && p.func_name);
    const iInfo = c.packets.findIndex((p) => p && p.func_name === "PlayerInfo");
    const attrPkts = c.packets.map((p, i) => ({ i, p })).filter((x) => x.p && x.p.func_name === "PlayerAttr");
    const after = attrPkts.filter((x) => x.i > iInfo && frames(D(x.p).player_attr || D(x.p)).includes(FRAME));
    check("PlayerInfo.player_attr vẫn có avatar_frame_ids (payload không đổi)",
      Array.isArray(D(rinfo).player_attr && D(rinfo).player_attr.avatar_frame_ids), JSON.stringify(seq.slice(0, 12)));
    check("sau PlayerInfo đầu có PlayerAttr chứa 808 (không cần lệnh nào khác)", after.length >= 1,
      "seq=" + JSON.stringify(seq.slice(0, 14)) + " attrs=" + JSON.stringify(attrPkts.map((x) => frames(D(x.p)).length)));
    check("PlayerAttr kèm khung đẩy đúng 1 lần cho đăng nhập này", after.length === 1, "n=" + after.length);
    const dAttr = after[0] ? D(after[0].p) : {};
    check("gói PlayerAttr chỉ có avatar_frame_ids (không ghi đè vàng/sp bằng số cũ)", !!after[0] && Array.isArray(dAttr.avatar_frame_ids) && dAttr.gold === undefined && dAttr.sp === undefined,
      "keys=" + JSON.stringify(Object.keys(dAttr).slice(0, 8)));
  } catch (e) {
    check("test chạy không ném lỗi", false, e && e.message);
  } finally {
    if (c) try { c.close(); } catch (e) { /* đã đóng */ }
    await H.finish();
  }
})();
