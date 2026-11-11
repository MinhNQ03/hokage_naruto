// J142 — HỘP THƯ: thư KHÔNG quà đọc xong phải XOÁ, dọn tồn đọng lúc Login, gộp thư "Kho dự trữ"
// chưa đọc trùng nhau. Nguồn hành vi client (không sửa client):
//   · mailStore.view chỉ trả thư CHƯA NHẬN (server/mail_store.js fetchMails) — thư đã đọc không quà nằm
//     lại DB nên mỗi lần đăng nhập lại thấy nó trong danh sách.
//   · MailView.js:59-60 lọc bỏ "đã đọc + thư hệ thống + không items"; MailView.js updateMail splice dòng
//     khi ReadMessage trả Mail.READ_NONE ⇒ client đã tự bỏ dòng, server xoá DB là khớp.
// Chạy: MOCK_PORT=53742 PGDATABASE=ninja_test node work/tools/tests/t142_mail_cleanup.js
// Tự dựng schema riêng (PORTS.schema) + migrate, tự DROP khi xong; mock do harness dựng/tắt.
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const H = new Harness({
  schema: PORTS.schema("t142mail", process.env.T142_SCHEMA),
  mockPort: PORTS.mockPort(2, "T142_MOCK_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);

const username = "t142_" + Date.now();
const password = "pw_t142";
let acct = null;
let conn = null;
let cid = 0;

const doAuth = async () => {
  const r = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([username, password]) })).json();
  if (!Array.isArray(r) || !r[0]) throw new Error("signin lỗi: " + JSON.stringify(r));
  acct = { accountId: Number(r[0]), sessionKey: r[1] };
};
const doLogin = async () => {
  conn = await WSC.connect(H.mockPort);
  const r = await conn.ask("Login", [acct.accountId, acct.sessionKey, 1], 15000);
  if (!r.data || !r.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(r.error || r));
  if (!cid) cid = Number(r.data.player_id);
};
const drop = async () => {
  if (conn) { try { conn.close(); } catch (e) { /* đã đóng */ } conn = null; }
  await sleep(1200);
};
// Chèn một dòng thư như GM/game ghi vào bảng `mail`; trả id.
const addMail = async (o) => {
  const r = await pg(
    `INSERT INTO mail (character_id, title, body, attachments, message_type, send_name, box_id, params, source, read_at, claimed_at)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8::jsonb, $9, $10, $11) RETURNING id`,
    [cid, o.title || "", o.body || "", JSON.stringify(o.attachments || []), o.message_type || 3,
      o.send_name || "Hệ thống", o.box_id || 0, JSON.stringify(o.params || {}), o.source || "admin",
      o.read ? new Date() : null, o.claimed ? new Date() : null]
  );
  return Number(r[0].id);
};
const mailRow = async (id) => {
  const r = await pg("SELECT id, read_at, claimed_at, params FROM mail WHERE id = $1", [id]);
  return r.length ? r[0] : null;
};
const mailCount = async () => Number((await pg("SELECT count(*)::int AS n FROM mail WHERE character_id = $1", [cid]))[0].n);
// J142: thư không quà đã đọc bị ẨN (expires_at đã qua) chứ không xoá dòng — dòng còn để chặn gửi lại.
const mailHidden = async (id) => (await pg("SELECT 1 FROM mail WHERE id = $1 AND expires_at IS NOT NULL AND expires_at <= now()", [id])).length === 1;
const bankRows = async () => pg("SELECT id, params FROM mail WHERE character_id = $1 AND params->>'kind' LIKE 'sp_bank%' AND (expires_at IS NULL OR expires_at > now()) ORDER BY id", [cid]);
// Danh sách thư server TRẢ CHO CLIENT (MessageInfo) — dạng mà màn thư vẽ.
const clientMails = async () => {
  const r = await conn.ask("MessageInfo", [], 8000);
  return (r.data && r.data.messages) || [];
};

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    const reg = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([username, password]) })).json();
    if (!reg || !reg[0]) throw new Error("đăng ký thất bại: " + JSON.stringify(reg));
    acct = { accountId: Number(reg[0]), sessionKey: reg[1] };
    await doLogin();

    // ---------- 3. ReadMessage trên thư KHÔNG quà (chưa đọc) ⇒ xoá khỏi DB + khỏi danh sách ----------
    await drop();
    const noReward = await addMail({ title: "Thông báo", body: "Nội dung không có quà." });
    await doLogin();
    let list = await clientMails();
    check(list.some((m) => Number(m.id) === noReward), "thư không quà chưa đọc: có trong MessageInfo");
    const rRead = await conn.ask("ReadMessage", [noReward], 8000);
    check(!rRead.error, "ReadMessage thư không quà: không lỗi (" + JSON.stringify(rRead.error || {}) + ")");
    await sleep(600); // chờ UPDATE/DELETE ở DB xong
    check(await mailHidden(noReward), "ReadMessage thư không quà: dòng được ẨN (expires_at), không xoá");
    list = await clientMails();
    check(!list.some((m) => Number(m.id) === noReward), "ReadMessage thư không quà: không còn trong danh sách trả client");

    // Thư CÓ quà: giữ luật cũ — nhận một lần, lần hai bị từ chối, dòng ở lại.
    const rewardId = await addMail({ title: "Quà", attachments: [{ type: 3, item_id: 0, amount: 100 }] });
    await drop();
    await doLogin();
    const g0 = Number((await pg("SELECT gold FROM characters WHERE id = $1", [cid]))[0].gold || 0);
    const r1 = await conn.ask("ReadMessage", [rewardId], 8000);
    check(!r1.error, "ReadMessage thư có quà: nhận được");
    const r2 = await conn.ask("ReadMessage", [rewardId], 8000);
    check(!!r2.error, "ReadMessage thư có quà lần 2: vẫn TỪ CHỐI (luật cũ giữ nguyên)");
    const row2 = await mailRow(rewardId);
    check(!!row2 && !!row2.claimed_at, "thư có quà: dòng còn trong DB, claimed_at đã đặt");
    await sleep(800);
    const g1 = Number((await pg("SELECT gold FROM characters WHERE id = $1", [cid]))[0].gold || 0);
    check(g1 === g0 + 100, "thư có quà: vàng vào túi đúng 100 (không nhân đôi, " + g0 + "→" + g1 + ")");

    // ---------- 4. Dọn tồn đọng lúc Login ----------
    await drop();
    const readNoReward = await addMail({ title: "Đã đọc", body: "Thư cũ không quà.", read: true });
    const unreadNoReward = await addMail({ title: "Chưa đọc", body: "Thư không quà chưa đọc." });
    const rewardUnread = await addMail({ title: "Quà chưa nhận", attachments: [{ type: 3, item_id: 0, amount: 50 }] });
    const rewardClaimed = await addMail({ title: "Quà đã nhận", attachments: [{ type: 3, item_id: 0, amount: 50 }], claimed: true });
    const bankOld = await addMail({ params: { kind: "sp_bank_1700000000000", intro: "Kho dự trữ: +90 thể lực, +30 điểm kỹ năng" } });
    const bankNew = await addMail({ params: { kind: "sp_bank_1700000009999", intro: "Kho dự trữ: +45 thể lực, +15 điểm kỹ năng" } });
    const bankRead = await addMail({ params: { kind: "sp_bank_1700000001111", intro: "Kho dự trữ: +9 thể lực, +3 điểm kỹ năng" }, read: true });
    await doLogin();

    check(await mailHidden(readNoReward), "Login: thư KHÔNG quà ĐÃ đọc bị ẩn (dòng còn, không gửi lại)");
    check((await mailRow(unreadNoReward)) !== null, "Login: thư không quà CHƯA đọc được giữ");
    check((await mailRow(rewardUnread)) !== null, "Login: thư CÓ quà chưa nhận KHÔNG bị đụng");
    check((await mailRow(rewardClaimed)) !== null, "Login: thư có quà đã nhận KHÔNG bị đụng");
    const banks = await bankRows();
    check(banks.length === 1, "Login: các thư 'Kho dự trữ' chưa đọc trùng nhau gộp thành 1 (còn " + banks.length + ")");
    const keep = banks.length ? (banks[0].params || {}) : {};
    check(Number(keep.bankSp) === 135 && Number(keep.bankSkill) === 45,
      "Login: gộp cộng dồn số (+135 thể lực, +45 điểm kỹ năng) ⇒ " + keep.bankSp + "/" + keep.bankSkill);
    check(keep.intro === "Kho dự trữ: +135 thể lực, +45 điểm kỹ năng", "Login: câu intro của thư gộp: " + keep.intro);
    check(Number(keep.id || banks[0].id) === Math.min(bankOld, bankNew),
      "Login: giữ thư CŨ NHẤT (id " + (banks[0] && banks[0].id) + ")");
    check(await mailHidden(bankRead), "Login: thư kho đã đọc (không quà) bị ẩn");
    // Popup client đọc `params.intro` — phải là câu có số, không phải chữ cố định.
    list = await clientMails();
    const clientBank = list.find((m) => { try { return String(JSON.parse(m.params || "{}").kind || "").startsWith("sp_bank"); } catch (e) { return false; } });
    const clientIntro = clientBank ? String(JSON.parse(clientBank.params).intro || "") : "";
    check(clientIntro === "Kho dự trữ: +135 thể lực, +45 điểm kỹ năng",
      "Login: intro client nhận được có SỐ ⇒ " + clientIntro);

    await drop();
  } catch (e) {
    console.log("FAIL  ngoại lệ: " + (e && e.stack || e));
    fails += 1;
  } finally {
    try {
      if (conn) { try { conn.close(); } catch (e) { /* đã đóng */ } }
      await H.stopMock();
      await H.stopAdmin();
      await sql("DROP SCHEMA IF EXISTS " + H.schema + " CASCADE");
    } catch (e) { console.log("dọn dẹp lỗi: " + e.message); }
  }
  console.log((fails ? "FAIL" : "OK") + " t142_mail_cleanup: " + fails + " phép kiểm đỏ");
  process.exit(fails ? 1 : 0);
})();
