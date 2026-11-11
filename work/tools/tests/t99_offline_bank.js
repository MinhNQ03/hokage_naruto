// J135 — KHO DỰ TRỮ (offline bank) thể lực + điểm kỹ năng. Nguồn luật: work/docs/design/
// meta_classic_premium.md §7.3 (người dùng chốt 11/11): mọi khoảng thời gian thể lực >= TRẦN (cả online
// lẫn offline) tích vào kho với tốc độ bank_rate × tốc độ hồi, trần kho = bank_hours giờ tích; lúc Login
// cộng TOÀN BỘ kho vào thể lực (được vượt trần) + MỘT thư hệ thống message_type 3 (không đính kèm); lúc
// online dưới trần thì chuyển kho vào thể lực. Điểm kỹ năng cùng luật (trần = maxPoints()).
// Tốc độ hồi (20 s/60 s) và trần init_sp KHÔNG đổi — client tự đếm theo INTERVAL_SP.
//
// Chạy: MOCK_PORT=53735 PGDATABASE=ninja_test node work/tools/tests/t99_offline_bank.js
// Tự dựng schema riêng (PORTS.schema) + migrate, tự DROP khi xong; mock do harness dựng/tắt.
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client"));
const ORACLE = require(path.join(__dirname, "../spec/oracle"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const S = require(path.join(__dirname, "../../server/state"));
const SKILL = require(path.join(__dirname, "../../server/skill_points"));
global.__player = S.attr;
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const now = () => Math.floor(Date.now() / 1000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SP_INTERVAL = 20; // global_var INTERVAL_SP (client MainScene.js:1538-1545)
const SK_INTERVAL = 60; // SkillView.MAX_TIME_REMAIN

// ---------- 1. ONLINE: ngồi đầy thể lực 1 h rồi tiêu dưới trần ⇒ kho chuyển vào thể lực ----------
{
  S.attr.team_lv = 81;
  const cap = ORACLE.staminaCap(81);
  check(cap === 220, "trần cấp 81 = " + cap + " (config, KHÔNG đổi)");
  S.attr.sp = cap;
  S.misc.spTime = now() - 3600;
  S.misc.spBank = { t: now() - 3600, sec: 0 };
  const r = handlers.SpInfo([]);
  check(Number(r.sp) === cap, "online đầy 1 h: thể lực vẫn ở trần " + r.sp + " (kho tích, không vượt trần)");
  S.attr.sp = cap - 8; // tiêu 8 thể lực (vào ải) — kho phải chuyển vào
  const r2 = handlers.SpInfo([]);
  check(Number(r2.sp) === cap - 8 + 90, "online tiêu dưới trần: chuyển kho +90 thể lực (sp " + r2.sp + ")");
  const r3 = handlers.SpInfo([]);
  check(Number(r3.sp) === Number(r2.sp), "gọi lại ngay: không cộng thêm (kho đã chuyển hết)");
}

// ---------- 2. Điểm kỹ năng ONLINE: đầy 1 h rồi tiêu dưới trần ⇒ +30 ----------
{
  const max = SKILL.maxPoints();
  S.misc.skillPts = { left: max, last: now() - 3600, bank: { t: now() - 3600, sec: 0 } };
  const r = handlers.SkillUpgradeInfo([]);
  check(Number(r.leftCount) === max, "điểm kỹ năng đầy 1 h: vẫn ở trần " + r.leftCount);
  S.misc.skillPts.left = max - 5;
  const r2 = handlers.SkillUpgradeInfo([]);
  check(Number(r2.leftCount) === max - 5 + 30, "điểm kỹ năng tiêu dưới trần: +30 (left " + r2.leftCount + ")");
}

// ---------- 3. Mock thật: offline 10 h / 3 ngày / đăng nhập lại / restart / tắt kho ----------
const H = new Harness({
  schema: PORTS.schema("t99bank", process.env.T99_SCHEMA),
  mockPort: PORTS.mockPort(1, "J135_MOCK_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const bankMails = async () => Number((await pg("SELECT count(*)::int AS n FROM mail WHERE character_id = $1 " +
  "AND params->>'intro' LIKE 'Kho dự trữ%'", [cid]))[0].n);
// J142: intro mà CLIENT thật nhận (MessageInfo → `params.intro` của thư kho) — đúng cái popup vẽ.
const clientBankIntro = async () => {
  const r = await conn.ask("MessageInfo", [], 8000);
  for (const m of ((r.data && r.data.messages) || [])) {
    try {
      const p = JSON.parse(m.params || "{}");
      if (String(p.kind || "").startsWith("sp_bank") && p.intro) return String(p.intro);
    } catch (e) { /* params hỏng: bỏ qua */ }
  }
  return "";
};
const mailIntro = async () => {
  const r = await pg("SELECT params->>'intro' AS intro FROM mail WHERE character_id = $1 " +
    "AND params->>'intro' LIKE 'Kho dự trữ%' ORDER BY id DESC LIMIT 1", [cid]);
  return r.length ? r[0].intro : "";
};
// Dựng state đầy thể lực (220 = trần cấp 81) lúc thoát, mốc lùi `seconds` giây; điểm kỹ năng đầy.
const seedFull = async (seconds, maxSkill) => {
  const t = now() - seconds;
  await pg(`UPDATE characters SET level = 81, sp = 220,
      data = jsonb_set(data, '{misc,spTime}', to_jsonb($2::bigint), true) WHERE id = $1`, [cid, t]);
  await pg(`UPDATE characters SET data = jsonb_set(jsonb_set(jsonb_set(data, '{misc,spBank}',
      jsonb_build_object('t', $2::bigint, 'sec', 0), true), '{misc,skillPts}',
      jsonb_build_object('left', $3::int, 'last', $2::bigint), true), '{misc,skillBank}',
      jsonb_build_object('t', $2::bigint, 'sec', 0), true) WHERE id = $1`, [cid, t, maxSkill]);
};
const rowOf = async () => {
  const r = await pg("SELECT sp, level AS lv, data->'misc'->'skillPts'->>'left' AS left " +
    "FROM characters WHERE id = $1", [cid]);
  return r.length ? { sp: Number(r[0].sp), lv: Number(r[0].lv), left: Number(r[0].left) } : null;
};
const waitRow = async (pred) => {
  let last = null;
  for (let i = 0; i < 50; i += 1) {
    last = await rowOf();
    if (last && pred(last)) return last;
    await sleep(100);
  }
  return last;
};
// Dựng state của nhân vật NHƯ LÚC THOÁT: mốc thời gian lùi về quá khứ (giờ server), thể lực/điểm = 0
// để phần hồi thường đầy trần trước rồi mới tích kho.
const seed = async (seconds) => {
  const t = now() - seconds;
  await pg(`UPDATE characters SET level = 81, sp = 0,
      data = jsonb_set(data, '{misc,spTime}', to_jsonb($2::bigint), true) WHERE id = $1`, [cid, t]);
  await pg(`UPDATE characters SET data = jsonb_set(jsonb_set(jsonb_set(data, '{misc,spBank}',
      jsonb_build_object('t', $2::bigint, 'sec', 0), true), '{misc,skillPts}',
      jsonb_build_object('left', 0, 'last', $2::bigint), true), '{misc,skillBank}',
      jsonb_build_object('t', $2::bigint, 'sec', 0), true) WHERE id = $1`, [cid, t]);
  // Đọc lại ngay: phải thấy đúng mốc vừa gieo (nếu không thì lần ghi DB của server đang đè lên).
  const back = await rowOf();
  if (!back || back.lv !== 81 || back.sp !== 0) throw new Error("gieo mốc DB không dính: " + JSON.stringify(back));
};

let cid = 0;
const username = "t99_" + Date.now();
const password = "pw_t99";
let acct = null;
let conn = null;

// Phiên đăng nhập (/auth) nằm trong RAM của mock ⇒ khởi động lại mock là mất phiên, phải signin lại.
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
  await sleep(1500); // chờ server chốt phiên + ghi DB xong mới được gieo mốc giả
};
// Thoát game (đóng socket) → gieo state "như lúc thoát" → vào lại.
const relogin = async (seconds) => {
  await drop();
  if (seconds) await seed(seconds);
  await doLogin();
};
const restart = async (seconds) => {
  await drop();
  await H.stopMock();
  await H.startMock();
  await doAuth();
  if (seconds) await seed(seconds);
  await doLogin();
};

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    const reg = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([username, password]) })).json();
    if (!reg || !reg[0]) throw new Error("đăng ký thất bại: " + JSON.stringify(reg));
    acct = { accountId: Number(reg[0]), sessionKey: reg[1] };
    await doLogin();
    check(await bankMails() === 0, "nhân vật mới: chưa có thư kho dự trữ");
    const maxSkill = SKILL.maxFor(Number((await pg("SELECT vip_lv AS vip FROM characters WHERE id = $1", [cid]))[0].vip || 0));

    // (a) offline 10 h, cấp 81, thể lực/điểm = 0 lúc thoát.
    await relogin(36000);
    // thể lực: hồi thường đầy 220 sau 220×20 s = 4400 s; phần còn lại 31600 s × 0,5 = 15800 s ⇒ 790 điểm
    const wantSpA = 220 + Math.floor((36000 - 220 * SP_INTERVAL) * 0.5 / SP_INTERVAL);
    const rowA = await waitRow((r) => r.sp === wantSpA);
    check(!!rowA && rowA.sp === wantSpA, "(a) thể lực = " + (rowA && rowA.sp) + " (mong " + wantSpA + ")");
    // điểm: hồi thường đầy maxSkill sau maxSkill×60 s, phần còn lại × 0,5 / 60
    const wantLeftA = maxSkill + Math.floor((36000 - maxSkill * SK_INTERVAL) * 0.5 / SK_INTERVAL);
    const rowA2 = await waitRow((r) => r.left === wantLeftA);
    check(!!rowA2 && rowA2.left === wantLeftA, "(a) điểm kỹ năng = " + (rowA2 && rowA2.left) + " (mong " + wantLeftA + ")");
    check(await bankMails() === 1, "(a) đúng 1 thư kho dự trữ");
    const introA = await mailIntro();
    check(introA === "Kho dự trữ: +" + (wantSpA - 220) + " thể lực, +" + (wantLeftA - maxSkill) + " điểm kỹ năng",
      "(a) nội dung thư: " + introA);
    // J142: popup thư KHÔNG có quà dùng đúng `params.intro` client nhận được (MailReward.js:47) — phải
    // là câu CÓ SỐ, không bị server ghi đè bằng title/body (ảnh người dùng 11/11: chữ cố định không số).
    const clientIntroA = await clientBankIntro();
    check(clientIntroA === introA, "(a) client nhận intro có số: " + clientIntroA);

    // (b) offline 3 ngày ⇒ kho thể lực kẹp 4320, điểm kỹ năng kẹp 1440.
    await relogin(259200);
    const rowB = await waitRow((r) => r.sp === 220 + 4320);
    check(!!rowB && rowB.sp === 220 + 4320, "(b) kho thể lực kẹp trần 4320 ⇒ sp " + (rowB && rowB.sp));
    const rowB2 = await waitRow((r) => r.left === maxSkill + 1440);
    check(!!rowB2 && rowB2.left === maxSkill + 1440, "(b) kho điểm kỹ năng kẹp trần 1440 ⇒ left " + (rowB2 && rowB2.left));
    // J142: thư kho cũ CHƯA đọc ⇒ cộng dồn số vào thư đó, KHÔNG tạo thư thứ 2.
    const introB = await mailIntro();
    const wantIntroB = "Kho dự trữ: +" + (wantSpA - 220 + 4320) + " thể lực, +" + (wantLeftA - maxSkill + 1440) + " điểm kỹ năng";
    check(introB === wantIntroB, "(b) thư kho cũ chưa đọc: cộng dồn số ⇒ " + introB);
    check(await bankMails() === 1, "(b) CHỈ 1 thư kho dự trữ (không thêm thư trùng)");
    check(await clientBankIntro() === wantIntroB, "(b) client nhận intro cộng dồn: " + (await clientBankIntro()));

    // (d) đăng nhập lại 2 lần liền: KHÔNG cộng lần 2, KHÔNG thư thứ 2.
    await relogin(0);
    await relogin(0);
    const rowD = await waitRow(() => true);
    check(rowD && rowD.sp === 220 + 4320 && rowD.left === maxSkill + 1440,
      "(d) đăng nhập lại: không cộng hai lần (sp " + (rowD && rowD.sp) + ")");
    check(await bankMails() === 1, "(d) đăng nhập lại: vẫn 1 thư kho");

    // (d) khởi động lại mock: mốc đã lưu trong DB nên vẫn không cộng lại.
    await restart(0);
    const rowD2 = await waitRow(() => true);
    check(rowD2 && rowD2.sp === 220 + 4320 && rowD2.left === maxSkill + 1440,
      "(d) restart mock: không cộng lại (sp " + (rowD2 && rowD2.sp) + ")");
    check(await bankMails() === 1, "(d) restart mock: vẫn 1 thư kho");

    // (d') đầy thể lực rồi offline 2 phút: vẫn cộng phần kho nhỏ (>0) nhưng KHÔNG tạo thư kho mới (chống spam).
    await drop();
    await seedFull(120, maxSkill);
    await doLogin();
    const rowF = await waitRow((r) => r.sp > 220);
    check(!!rowF && rowF.sp > 220, "(d') đầy thể lực offline 2 phút: vẫn cộng kho nhỏ ⇒ sp " + (rowF && rowF.sp));
    check(await bankMails() === 1, "(d') kho nhỏ (2 phút): KHÔNG thư kho dự trữ mới");

    // (e) bank_rate = 0 ⇒ hành vi y như cũ (không kho, không thư; hồi thường vẫn đúng như trước).
    await pg("INSERT INTO server_tunables (server_id, key, value) VALUES (0, 'stamina.bank_rate', 0), " +
      "(0, 'skill_points.bank_rate', 0) ON CONFLICT (server_id, key) DO UPDATE SET value = 0");
    await restart(36000);
    const spInfo = await conn.ask("SpInfo", [], 8000);
    const skInfo = await conn.ask("SkillUpgradeInfo", [], 8000);
    check(Number(spInfo.data && spInfo.data.sp) === 220, "(e) bank_rate 0: SpInfo như cũ ⇒ " + (spInfo.data && spInfo.data.sp) + " (trần 220)");
    check(Number(skInfo.data && skInfo.data.leftCount) === maxSkill, "(e) bank_rate 0: điểm kỹ năng như cũ ⇒ " + (skInfo.data && skInfo.data.leftCount));
    check(await bankMails() === 1, "(e) bank_rate 0: không thư kho dự trữ mới (thư cũ chưa đọc còn nguyên)");

    await drop();
  } catch (e) {
    console.log("FAIL  ngoại lệ: " + (e && e.stack || e));
    fails += 1;
  } finally {
    // Không dùng H.finish() (nó process.exit theo bộ đếm check của harness, không theo check ở đây).
    try {
      if (conn) { try { conn.close(); } catch (e) { /* đã đóng */ } }
      await H.stopMock();
      await H.stopAdmin();
      await sql("DROP SCHEMA IF EXISTS " + H.schema + " CASCADE");
    } catch (e) { console.log("dọn dẹp lỗi: " + e.message); }
  }
  console.log((fails ? "FAIL" : "OK") + " t99_offline_bank: " + fails + " phép kiểm đỏ");
  process.exit(fails ? 1 : 0);
})();
