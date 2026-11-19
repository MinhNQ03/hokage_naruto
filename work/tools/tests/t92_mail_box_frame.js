// T92 — 3 lỗi nhỏ (chạy thật qua WebSocket + Postgres):
//  (a) "MỞ 10 RƯƠNG RA 100 MÓN": client bấm "dùng 10" gửi UseItem [11020,0,10] = 10 rương, mỗi rương
//      1 món ⇒ server phải trả items.length = 10 (trước đây nhân thêm boxItemUseCount = 100 món).
//  (b) "THƯ HẠNG LIÊN SERVER TRỐNG ĐÍNH KÈM": thư loại 18/19 ghi box_id ở CỘT mail, nhưng client đọc
//      quà ở `params.box_id` (MailReward.js:221,245) ⇒ view thư phải đặt params.box_id; nhận thư trao
//      đúng các dòng box_drop[box_id] MỘT lần.
//  (c) "KHUNG QUÁN QUÂN NHẬN XONG KHÔNG HIỆN": thư khung item 30 phải đưa item vào túi/`gamePlayer.items`
//      (push Item) và ChangeFrame [30] phải mở được.
// Cách chạy: MOCK_PORT=53727 PGDATABASE=ninja_test node work/tools/tests/t92_mail_box_frame.js
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));
const WSC = require(path.join(__dirname, "../ws_client"));

const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const H = new Harness({ schema: PORTS.schema("t92", process.env.T92_SCHEMA), mockPort: PORTS.mockPort(92, "T92_MOCK_PORT"), adminPort: PORTS.adminPort(92, "T92_ADMIN_PORT") });
const pg = (text, params) => sql(text, params, H.schema);
const D = (r) => (r && r.data) || {};
const RUNG = 11020;   // Config.item 11020 "Rương Nhẫn cụ cao cấp", item_type 12, add_exp 52005
const KHUNG = 30;     // Config.item 30 "Quán quân Đấu Trường", item_type 10 (khung avatar), quality 2
const BOX = 81101;    // rương hạng nhất liên server (arena_rank_box rank 1, box_id_3) — ConfigData.box_drop
const check = (name, cond, detail) => H.check(name, cond, detail);

async function newPlayer(tag) {
  const u = "t92" + tag + Date.now() % 1e7, pw = "pw" + u;
  const reg = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, pw]) })).json();
  const c = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
  const r = await c.ask("Login", [reg[0], reg[1], 1]);
  if (r && r.error) throw new Error("Login lỗi: " + JSON.stringify(r.error));
  c.pid = Number(D(r).player_id); c.reg = reg;
  await c.ask("PlayerInfo", []);
  return c;
}
// Đăng nhập lại: state.mails (MessageInfo) và túi được nạp lại từ DB/state như người chơi mở lại game.
async function relogin(c) {
  c.close();
  const n = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
  const r = await n.ask("Login", [c.reg[0], c.reg[1], 1]);
  if (r && r.error) throw new Error("Login lại lỗi: " + JSON.stringify(r.error));
  n.reg = c.reg; n.pid = c.pid;
  await n.ask("PlayerInfo", []);
  return n;
}
// Thêm một thư vào bảng `mail` đúng như server ghi (sendSystem): quà ở `attachments`, rương ở cột box_id.
function addMail(cid, m) {
  return pg("INSERT INTO mail (character_id, title, body, attachments, message_type, send_name, box_id, params, source) " +
    "VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8::jsonb,$9) RETURNING id",
    [cid, m.title || "", m.body || "", JSON.stringify(m.attachments || []), m.message_type || 3,
      m.send_name || "Hệ thống", m.box_id || 0, JSON.stringify(m.params || {}), m.source || "t92"]);
}
async function mails(c) { return (D(await c.ask("MessageInfo", [])).messages) || []; }
const bag = async (c) => D(await c.ask("BagInfo", []));
function itemN(b, id) {
  const it = b.items || {};
  for (const k of Object.keys(it)) if (Number(it[k].item_id) === Number(id)) return Number(it[k].amount) || 0;
  return 0;
}
// Thưởng kỳ vọng của một rương theo bảng số hiệu BOXDROPTYPE (state.grant); trả delta vàng/kim cương/túi.
function boxWant(boxId) {
  const w = { gold: 0, stone: 0, items: {} };
  for (const r of CONF.box_drop) {
    if (Number(r.box_id) !== Number(boxId)) continue;
    const amt = Number(r.amount) || 1, id = Number(r.item_id);
    if ([1, 6, 7].includes(Number(r.type))) w.items[id] = (w.items[id] || 0) + amt;
    else if (Number(r.type) === 4) w.gold += amt;
    else if (Number(r.type) === 5) w.stone += amt;
  }
  return w;
}

(async () => {
  console.log("== t92_mail_box_frame: mock " + H.mockPort + " · schema " + H.schema);
  await H.prepare();
  await H.startMock();
  let A;
  try {
    A = await newPlayer("a");
    const cid = A.pid;

    // ---------- (a) 10 rương 11020 dùng 10 ⇒ đúng 10 món ----------
    await addMail(cid, { attachments: [{ type: 1, item_id: RUNG, amount: 11 }], params: { kind: "t92_boxes", intro: "11 rương" } });
    A = await relogin(A);
    const boxMail = (await mails(A)).find((m) => { try { return JSON.parse(m.params).kind === "t92_boxes"; } catch (e) { return false; } });
    check("(a) có thư 11 rương 11020", !!boxMail, String(boxMail && boxMail.id));
    if (boxMail) await A.ask("ReadMessage", [Number(boxMail.id)]);
    const b11 = await bag(A);
    check("(a) nhận thư: túi có 11 rương 11020", itemN(b11, RUNG) === 11, "=" + itemN(b11, RUNG));

    const use10 = await A.ask("UseItem", [RUNG, 0, 10]);
    const got10 = (D(use10).items || []).length;
    check("(a) UseItem [11020,0,10] trả đúng 10 món (không phải 100)", !use10.error && got10 === 10, "items.length=" + got10);
    check("(a) túi còn đúng 1 rương sau khi dùng 10", itemN(await bag(A), RUNG) === 1, "=" + itemN(await bag(A), RUNG));

    const use1 = await A.ask("UseItem", [RUNG, 0, 1]);
    const got1 = (D(use1).items || []).length;
    check("(a) UseItem [11020,0,1] trả đúng 1 món", !use1.error && got1 === 1, "items.length=" + got1);
    check("(a) túi hết rương sau khi dùng 1", itemN(await bag(A), RUNG) === 0, "=" + itemN(await bag(A), RUNG));

    // ---------- (b) thư loại 18 và 19: quà phải nằm ở params.box_id, nhận đúng box_drop MỘT lần ----------
    const want = boxWant(BOX);
    check("(b) rương " + BOX + " có dòng box_drop để đối chiếu", Object.keys(want.items).length > 0 || want.gold > 0, JSON.stringify(want));
    await addMail(cid, { message_type: 18, box_id: BOX, params: { kind: "t92_cross18", rank: 1, intro: "x" } });
    await addMail(cid, { message_type: 19, box_id: BOX, params: { kind: "t92_cross19", rank: 1, intro: "y" } });
    A = await relogin(A);
    let list = await mails(A);
    const m18 = list.find((m) => Number(m.message_type) === 18), m19 = list.find((m) => Number(m.message_type) === 19);
    const p18 = m18 ? JSON.parse(m18.params) : {}, p19 = m19 ? JSON.parse(m19.params) : {};
    check("(b) thư loại 18: params.box_id = " + BOX + " (client đọc chỗ này để vẽ đính kèm)",
      Number(p18.box_id) === BOX, "params.box_id=" + p18.box_id);
    check("(b) thư loại 19: params.box_id = " + BOX + " (lỗi người dùng báo: đính kèm trống)",
      Number(p19.box_id) === BOX, "params.box_id=" + p19.box_id);

    for (const [tag, m, wantDelta] of [["18", m18, want], ["19", m19, want]]) {
      if (!m) { check("(b) thư loại " + tag + " tồn tại", false); continue; }
      const before = await bag(A);
      const gold0 = Number(before.gold || 0);
      const r1 = await A.ask("ReadMessage", [Number(m.id)]);
      const after = await bag(A);
      const ok = !r1.error && itemN(after, Object.keys(wantDelta.items)[0]) === itemN(before, Object.keys(wantDelta.items)[0]) + wantDelta.items[Object.keys(wantDelta.items)[0]];
      check("(b) nhận thư loại " + tag + ": túi +" + wantDelta.items[Object.keys(wantDelta.items)[0]] + " món " + Object.keys(wantDelta.items)[0],
        ok, "trước " + itemN(before, Object.keys(wantDelta.items)[0]) + " → sau " + itemN(after, Object.keys(wantDelta.items)[0]) + (r1.error ? " lỗi " + JSON.stringify(r1.error) : ""));
      const r2 = await A.ask("ReadMessage", [Number(m.id)]);
      check("(b) nhận lại thư loại " + tag + " bị từ chối (không trao 2 lần)", !!r2.error, JSON.stringify(r2.error || {}).slice(0, 80));
      void gold0;
    }

    // ---------- (c) thư khung quán quân item 30: vào túi + mở được ----------
    await addMail(cid, {
      attachments: [{ type: 1, item_id: KHUNG, amount: 1 }], message_type: 3,
      params: { kind: "t92_frame", rank: 1, intro: "Chúc mừng Quán quân Đấu Trường! Nhận khung avatar." },
    });
    A = await relogin(A);
    list = await mails(A);
    const fm = list.find((m) => { try { return JSON.parse(m.params).kind === "t92_frame"; } catch (e) { return false; } });
    check("(c) có thư khung item 30", !!fm, String(fm && fm.id));
    const pushesBefore = A.pushes.length;
    if (fm) await A.ask("ReadMessage", [Number(fm.id)]);
    const itemPushes = A.pushes.slice(pushesBefore).filter((p) => p.func_name === "Item");
    const push30 = itemPushes.filter((p) => p.data && p.data.item && Number(p.data.item.item_id) === KHUNG && Number(p.data.item.amount) === 1);
    check("(c) nhận thư có push Item 30 amount 1 (gamePlayer.items nhận được)", push30.length === 1,
      JSON.stringify(itemPushes.map((p) => p.data && p.data.item)));
    check("(c) túi có đúng 1 khung item 30", itemN(await bag(A), KHUNG) === 1, "=" + itemN(await bag(A), KHUNG));
    const iconBefore = Number((D(await A.ask("PlayerInfo", [])).player_attr || {}).icon || 0);
    // Client đọc khung đang dùng ở phần CAO của `icon` (Player.getFrame = floor(icon/100000)) và chỉ vẽ
    // lại avatar khi nhận push PlayerAttr — server đẩy push SAU câu trả lời nên phải chờ push.
    // Lọc theo icon, không lấy push PlayerAttr ĐẦU TIÊN: lần nối lại đẩy cả bộ state (sendFullState) có
    // PlayerAttr icon CŨ, có thể tới SAU lúc đăng ký chờ ⇒ chờ đúng push mang khung 30.
    const pushesCf = A.pushes.length;
    const cf = await A.ask("ChangeFrame", [KHUNG]);
    check("(c) ChangeFrame [30] mở được khung", !cf.error, JSON.stringify(cf.error || {}).slice(0, 80));
    const pA = await new Promise((resolve) => {
      const t0 = Date.now();
      const iv = setInterval(() => {
        const hit = A.pushes.slice(pushesCf).find((q) => q.func_name === "PlayerAttr" && q.data && Math.floor(Number(q.data.icon) / 100000) === KHUNG);
        if (hit || Date.now() - t0 > 3000) { clearInterval(iv); resolve(hit || null); }
      }, 20);
    });
    check("(c) có push PlayerAttr mang icon mới (khung 30) sau ChangeFrame",
      !!pA, pA ? "icon=" + pA.data.icon : "không có push");
    const pi = D(await A.ask("PlayerInfo", []));
    const icon = Number((pi.player_attr || {}).icon || 0);
    check("(c) khung đang dùng đọc lại = 30 (PlayerInfo.player_attr.icon/100000, trước=" + iconBefore + ")",
      Math.floor(icon / 100000) === KHUNG, "icon=" + icon);
  } catch (e) {
    check("không có ngoại lệ khi chạy", false, String((e && e.message) || e));
  } finally {
    try { if (A) A.close(); } catch (e) { /* đã đóng */ }
    await H.finish();
  }
})();
