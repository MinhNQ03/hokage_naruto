// T22 / J81 — GIỜ THƯ THƯỞNG HẠNG THEO CHỦ GAME (2/11, giờ Việt Nam):
//   · Đấu trường THƯỜNG: chốt hạng + phát thư loại 2 (`Mail.TYPE_PK`) lúc **20:00**, rương = cột
//     `box_id` của dải hạng trong `arena_rank_box`.
//   · LÔI ĐÀI (Shadow Arena): **21:00**, thư loại 15 (`Mail.TYPE_SHADOW`), rương = cột `box_id2` của
//     ĐÚNG dải hạng đó. Chưa từng vào Lôi Đài (chưa có `misc.darkArena.rank`) ⇒ KHÔNG phát.
//   · Đấu trường giới hạn: 20:00 nhưng chế độ CHƯA model — không kiểm ở đây.
//   · Chống trùng hai tầng: cờ `misc.sideArena/sideDark.mailDay` + `params.kind` =
//     `arena_daily_<YYYY-MM-DD>` / `dark_daily_<YYYY-MM-DD>` qua unique index `mail_kind_uniq` (007).
//
// Cách kiểm: mock riêng của test (schema riêng, tự migrate) + móc đồng hồ CHỈ CÓ Ở BẢN TEST
// `/__tick?now=<epoch>` (index.js "Test-only clock hook", MOCK_TEST=1, chỉ nhận loopback). Mọi mốc giờ
// tính theo giờ Việt Nam (UTC+7) nên test không phụ thuộc TZ của máy chạy.
//
// Cách chạy tay: PGDATABASE=ninja_test node work/tools/tests/t22_mail_hours.js
const path = require("path");
const PORTS = require("../ports");

const SCHEMA = process.env.T22_SCHEMA || PORTS.schema("t22");
const MOCK_PORT = PORTS.mockPort(72, "T22_MOCK_PORT");
process.env.PGDATABASE = PORTS.testDatabase();

const { Harness, sql } = require("../t7b_harness");
const WSC = require("../ws_client");
const O = require("../spec/oracle_modes");

const H = new Harness({ schema: SCHEMA, mockPort: MOCK_PORT });
const VN = 7 * 3600; // giờ Việt Nam = UTC+7 (server pin TZ qua server/vn_time.js)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };

// epoch (giây) của giờ:phút NGÀY VIỆT NAM cách hôm nay `dayOffset` ngày.
function vnAt(dayOffset, h, m) {
  const vnNow = new Date(Date.now() + VN * 1000);
  const base = Date.UTC(vnNow.getUTCFullYear(), vnNow.getUTCMonth(), vnNow.getUTCDate()) / 1000 - VN;
  return base + Number(dayOffset) * 86400 + h * 3600 + (m || 0) * 60;
}
const vnDay = (dayOffset) => {
  const d = new Date((vnAt(dayOffset, 0, 0) + VN) * 1000);
  const p = (n) => (n < 10 ? "0" + n : "" + n);
  return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate());
};

const tick = (epoch) => fetch(H.mock + "/__tick?now=" + Math.floor(epoch)).then((r) => r.json());
const auth = (api, args) => fetch(H.mock + "/auth?api=" + api, { method: "POST", body: JSON.stringify(args) })
  .then((r) => r.json()).catch(() => null);

const mails = async (s) => ((await s.ask("MessageInfo", [])).data || {}).messages || [];
const byType = (list, t) => list.filter((m) => Number(m.message_type) === Number(t));
const paramsOf = (m) => { try { return JSON.parse(m.params || "{}"); } catch (e) { return {}; } };

(async () => {
  await H.prepare();
  await H.startMock();
  const stamp = Date.now();
  const up = await auth("signup", ["t22_mail_" + stamp, "pw" + stamp]);
  if (!up || !up[0]) { console.log("FAIL  không đăng ký được tài khoản"); process.exit(1); }
  const s = await WSC.connect(MOCK_PORT, { defaultTimeoutMs: 8000 });
  const login = await s.ask("Login", [up[0], up[1], 1]);
  check(!!(login.data && login.data.player_id), "đăng nhập + tạo nhân vật (mock riêng cổng " + MOCK_PORT + ", schema " + SCHEMA + ")");
  await s.ask("PlayerInfo", []);

  // ---------- 0. Hạng Đấu trường ≤ 200 (mới có dòng `arena_rank_box`) + vào Lôi Đài lấy hạng --------
  // Tài khoản mới: hạng Đấu trường ngẫu nhiên 2000–4000 (arena_ladder.js) ⇒ phải leo vào top 200 bằng
  // một trận THẮNG THẬT (ArenaFight + ArenaFightReport như client báo kết quả).
  const ownRank = async () => Number((((await s.ask("ArenaInfo", [])).data || {}).rank || {}).rank) || 0;
  let arenaRankVal = await ownRank();
  if (!(arenaRankVal > 0 && arenaRankVal <= 200)) {
    const rows = ((await s.ask("ArenaRank", [])).data || {}).ranks || [];
    const row = rows.slice().sort((a, b) => Number(a.rank) - Number(b.rank))
      .find((x) => Number(x.rank) > 0 && Number(x.rank) < arenaRankVal);
    if (!row) throw new Error("bảng xếp hạng không có hàng nào để khiêu chiến");
    const foe = Number(row.fighter_id);
    const f = await s.ask("ArenaFight", [foe, 1, "", "", 1]);
    if (f.error) throw new Error("ArenaFight: " + JSON.stringify(f.error));
    const rep = await s.ask("ArenaFightReport", [foe, 1, 0]);
    if (rep.error) throw new Error("ArenaFightReport: " + JSON.stringify(rep.error));
    arenaRankVal = await ownRank();
  }
  check(arenaRankVal > 0 && arenaRankVal <= 200, "hạng Đấu trường " + arenaRankVal + " (trong bảng arena_rank_box)");
  const arenaRow = O.arenaRankBox(arenaRankVal);
  check(!!arenaRow && !!Number(arenaRow.box_id), "arena_rank_box có dòng hạng " + arenaRankVal + " (box_id " + (arenaRow && arenaRow.box_id) + ")");

  // Lôi Đài: mở màn (DarkArenaInfo) ⇒ dark_arena.js đặt hạng khởi đầu; KHÔNG đánh trận nào.
  const dark = (await s.ask("DarkArenaInfo", [])).data || {};
  const darkRank = Number((dark.rank || {}).rank) || 0;
  check(darkRank > 0, "vào Lôi Đài: có hạng " + darkRank + " (misc.darkArena.rank)");
  const darkRow = O.arenaRankBox(darkRank);
  check(!!darkRow && Number(darkRow.box_id2) > 0,
    "arena_rank_box hạng " + darkRank + " có cột box_id2 = " + (darkRow && darkRow.box_id2) + " (rương Lôi Đài)");

  const D0 = 0, D1 = 1, D2 = 2;

  // ---------- 1. Chốt mốc: kỳ Đấu trường = D0, kỳ Lôi Đài = D0 (không phát trùng) -------------------
  await tick(vnAt(D0, 20, 0));                 // kỳ Đấu trường D0
  const arenaAfterSettle = byType(await mails(s), 2).length;
  check(arenaAfterSettle <= 1, "mốc 20:00 D0: tối đa 1 thư Đấu trường (thực tế " + arenaAfterSettle + ")");
  await tick(vnAt(D0, 21, 0));                 // kỳ Lôi Đài D0 — ghi mốc, chưa phát (hòm chưa có kỳ cũ)
  check(byType(await mails(s), 15).length === 0, "Lôi Đài: kỳ đầu chỉ ghi mốc, CHƯA phát thư (0 thư)");

  let list = await mails(s);
  let arenaCount = byType(list, 2).length;
  let darkCount = byType(list, 15).length;

  // ---------- 2. ĐỐI CHỨNG ÂM: 19:59 (D1) chưa có thư Đấu trường; 20:00 mới có --------------------
  await tick(vnAt(D1, 19, 59));
  list = await mails(s);
  check(byType(list, 2).length === arenaCount,
    "D1 19:59: CHƯA có thư Đấu trường mới (vẫn " + arenaCount + ")");
  check(byType(list, 15).length === darkCount, "D1 19:59: CHƯA có thư Lôi Đài mới (vẫn " + darkCount + ")");

  await tick(vnAt(D1, 20, 0));
  list = await mails(s);
  const arenaList = byType(list, 2);
  check(arenaList.length === arenaCount + 1, "D1 20:00: phát ĐÚNG 1 thư Đấu trường (" + arenaCount + "→" + arenaList.length + ")");
  const aMail = arenaList.find((m) => paramsOf(m).rank === arenaRankVal) || arenaList[arenaList.length - 1] || {};
  check(Number(aMail.box_id) === Number(arenaRow.box_id),
    "thư Đấu trường mang box_id " + arenaRow.box_id + " (cột box_id — thực tế " + aMail.box_id + ")");
  check(Number(paramsOf(aMail).rank) === arenaRankVal, "thư Đấu trường mang params.rank = " + arenaRankVal);
  check(paramsOf(aMail).kind === "arena_daily_" + vnDay(D1),
    "params.kind = arena_daily_" + vnDay(D1) + " (thực tế " + paramsOf(aMail).kind + ")");

  await tick(vnAt(D1, 20, 2));
  check(byType(await mails(s), 2).length === arenaList.length, "tick lại ngay sau 20:00: KHÔNG phát trùng thư Đấu trường");
  arenaCount = arenaList.length;

  // ---------- 3. ĐỐI CHỨNG ÂM: 20:59 (D1) chưa có thư Lôi Đài; 21:00 mới có ----------------------
  await tick(vnAt(D1, 20, 59));
  list = await mails(s);
  check(byType(list, 15).length === darkCount, "D1 20:59: CHƯA có thư Lôi Đài (vẫn " + darkCount + ")");

  await tick(vnAt(D1, 21, 0));
  list = await mails(s);
  const darkList = byType(list, 15);
  check(darkList.length === darkCount + 1, "D1 21:00: phát ĐÚNG 1 thư Lôi Đài (" + darkCount + "→" + darkList.length + ")");
  const dMail = darkList[darkList.length - 1] || {};
  check(Number(dMail.box_id) === Number(darkRow.box_id2),
    "thư Lôi Đài mang box_id " + darkRow.box_id2 + " (cột box_id2 — thực tế " + dMail.box_id + ")");
  check(Number(paramsOf(dMail).rank) === darkRank, "thư Lôi Đài mang params.rank = " + darkRank + " (client in 'Xếp hạng … Bóng tối')");
  check(paramsOf(dMail).kind === "dark_daily_" + vnDay(D1),
    "params.kind = dark_daily_" + vnDay(D1) + " (thực tế " + paramsOf(dMail).kind + ")");

  await tick(vnAt(D1, 21, 2));
  check(byType(await mails(s), 15).length === darkList.length, "tick lại ngay sau 21:00: KHÔNG phát trùng thư Lôi Đài");
  darkCount = darkList.length;

  // ---------- 4. Ngày sau: thư MỚI cho cả hai loại ------------------------------------------------
  await tick(vnAt(D2, 20, 0));
  const arenaD2 = byType(await mails(s), 2);
  check(arenaD2.length === arenaCount + 1, "D2 20:00: thư Đấu trường của NGÀY MỚI (" + arenaCount + "→" + arenaD2.length + ")");
  const aD2 = arenaD2[0] || {}; // MessageInfo trả thư MỚI NHẤT trước (ORDER BY id DESC)
  check(paramsOf(aD2).kind === "arena_daily_" + vnDay(D2), "thư Đấu trường D2 có kind arena_daily_" + vnDay(D2));
  await tick(vnAt(D2, 21, 0));
  const darkD2 = byType(await mails(s), 15);
  check(darkD2.length === darkCount + 1, "D2 21:00: thư Lôi Đài của NGÀY MỚI (" + darkCount + "→" + darkD2.length + ")");
  check(paramsOf(darkD2[0] || {}).kind === "dark_daily_" + vnDay(D2),
    "thư Lôi Đài D2 có kind dark_daily_" + vnDay(D2));

  // ---------- 5. Tầng DB: unique index `mail_kind_uniq` chặn trùng `params.kind` ------------------
  const charId = Number(login.data.player_id);
  const rows = await sql(
    "SELECT params->>'kind' AS kind, count(*)::int AS n FROM mail WHERE character_id = $1 AND params->>'kind' IS NOT NULL GROUP BY 1 ORDER BY 1",
    [charId], SCHEMA);
  check(rows.length >= 4 && rows.every((r) => r.n === 1),
    "mỗi params.kind chỉ có ĐÚNG 1 dòng trong bảng mail (" + rows.map((r) => r.kind + "×" + r.n).join(", ") + ")");
  let dupBlocked = false;
  try {
    await sql("INSERT INTO mail (character_id, title, message_type, params) VALUES ($1, '', 2, $2::jsonb)",
      [charId, JSON.stringify({ kind: "arena_daily_" + vnDay(D1) })], SCHEMA);
  } catch (e) { dupBlocked = /mail_kind_uniq|duplicate key/i.test(e.message); }
  check(dupBlocked, "chèn lại ĐÚNG kind của thư đã phát bị unique index mail_kind_uniq chặn (tầng DB, ngoài cờ state)");

  // ---------- 6. ĐỐI CHỨNG ÂM: chưa từng vào Lôi Đài thì không có thư loại 15 -----------------------
  // Tài khoản 2 KHÔNG gọi DarkArenaInfo ⇒ không có `misc.darkArena.rank` ⇒ không có gì để thưởng.
  const up2 = await auth("signup", ["t22_mail2_" + stamp, "pw" + stamp]);
  const s2 = await WSC.connect(MOCK_PORT, { defaultTimeoutMs: 8000 });
  const login2 = await s2.ask("Login", [up2[0], up2[1], 1]);
  check(!!(login2.data && login2.data.player_id), "tài khoản thứ hai đăng nhập được");
  await s2.ask("PlayerInfo", []);
  await tick(vnAt(D2, 21, 0));
  const list2 = await mails(s2);
  check(byType(list2, 15).length === 0, "tài khoản CHƯA TỪNG vào Lôi Đài: KHÔNG có thư loại 15 (" + byType(list2, 15).length + ")");
  const myRank2 = Number((((await s2.ask("ArenaInfo", [])).data || {}).rank || {}).rank) || 0;
  check(myRank2 > 200 && byType(list2, 2).length === 0,
    "tài khoản mới hạng " + myRank2 + " (> 200): không có thư Đấu trường (hạng ngoài bảng)");
  s2.close();

  s.close();
  await H.stopMock();
  console.log("\nTỔNG: " + passes + " PASS / " + fails + " FAIL");
  console.log(fails ? "KẾT QUẢ: FAIL" : "KẾT QUẢ: PASS");
  process.exit(fails ? 1 : 0);
})().catch(async (e) => {
  console.log("FAIL  test chạy hết (không throw) — " + e.message);
  console.log(e.stack);
  try { await H.stopMock(); } catch (x) { /* bỏ */ }
  process.exit(1);
});
