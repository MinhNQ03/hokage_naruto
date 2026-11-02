// J86 — #161 + #162: MỘT loại ID hiển thị (ID NHÂN VẬT = characters.id = gamePlayer.id) + nhãn múi giờ
// lấy từ Cache.timezoneOffset.
//
// Loại lỗi #161: "HAI LOẠI ID" — admin hiện accounts.id (cột ID, "#id" đầu trang chi tiết, ô tìm của
// api/accounts.js so `a.id::text`) trong khi game hiện characters.id; người dùng chốt chỉ để MỘT loại.
// Loại lỗi #162: nhãn múi giờ GHI CỨNG "(GMT+8)" trong khi giờ bên cạnh tính bằng Cache.timezoneOffset
// (server trả 25200 = GMT+7 ở lệnh Time).
//
// Test này dựng HAI tài khoản mà accounts.id của tài khoản B TRÙNG số id nhân vật của tài khoản A
// (đối chứng âm): gõ số đó phải ra ĐÚNG chủ nhân vật, KHÔNG ra tài khoản trùng số. Cộng một tài khoản
// chơi THẬT qua WS: ID nhân vật admin thấy phải bằng player_id mà Login trả.
//
// Chạy tay:
//   PGDATABASE=ninja_test MOCK_PORT=51000 T26_SCHEMA=j105 node work/tools/tests/t26_one_id.js
const fs = require("fs");
const path = require("path");
const PORTS = require("../ports");
const { Harness, sql } = require("../t7b_harness");

const DB = PORTS.testDatabase(process.env.PGDATABASE);
const H = new Harness({
  schema: process.env.T26_SCHEMA || PORTS.schema("t26"),
  mockPort: PORTS.mockPort(61, "T26_MOCK_PORT"),
  adminPort: PORTS.adminPort(61, "T26_ADMIN_PORT"),
});
const ROOT = path.join(__dirname, "../..");            // work/
const ADMIN_PUB = path.join(ROOT, "admin/public");
const read = (p) => fs.readFileSync(p, "utf8");
const pg = (text, params) => sql(text, params, H.schema);

// Số id CỐ ĐỊNH để hai bảng chạm nhau: accounts.id của B == characters.id của A.
const ACC_A = 900001, CHAR_A = 900002, ACC_B = 900002, CHAR_B = 900003;

async function main() {
  console.log("== t26_one_id — DB " + DB + ", schema " + H.schema + " ==");
  await H.prepare();
  await H.startMock();
  await H.startAdmin();
  await H.loginAdmin();

  // ---------- A. fixture chạm số: accounts.id của B trùng characters.id của A ----------
  const tag = String(Date.now()).slice(-7);
  await pg(
    "INSERT INTO accounts (id, username, pass_hash) VALUES ($1, $2, 'x:y'), ($3, $4, 'x:y')",
    [ACC_A, "t26a_" + tag, ACC_B, "t26b_" + tag]);
  await pg(
    "INSERT INTO characters (id, account_id, server_id, name, level) VALUES ($1, $2, 1, $3, 5), ($4, $5, 2, $6, 7)",
    [CHAR_A, ACC_A, "T26 Nhân Vật A " + tag, CHAR_B, ACC_B, "T26 Nhân Vật B " + tag]);

  let r = await H.api.get("/api/accounts?q=" + CHAR_A + "&limit=100");
  const rowsA = (r.body && r.body.accounts) || [];
  const owner = rowsA.find((a) => a.id === ACC_A);
  H.check("gõ id nhân vật " + CHAR_A + " ra tài khoản chủ nhân vật", r.status === 200 && !!owner,
    "q=" + CHAR_A + " → accounts " + JSON.stringify(rowsA.map((a) => a.id)));
  H.check("kết quả có ID nhân vật (characters[].id)", !!owner && owner.characters.some((c) => c.id === CHAR_A),
    owner ? JSON.stringify(owner.characters.map((c) => c.id)) : "không có tài khoản");
  H.check("KHÔNG ra tài khoản có accounts.id trùng số (" + ACC_B + ")",
    !rowsA.some((a) => a.id === ACC_B), "accounts trả về " + JSON.stringify(rowsA.map((a) => a.id)));

  // Đối chứng âm: LUẬT CŨ `a.id::text = $3` trả đúng tài khoản trùng số ⇒ phép kiểm trên bắt được lỗi cũ.
  const oldRule = await pg("SELECT a.id FROM accounts a WHERE a.id::text = $1", [String(CHAR_A)]);
  H.check("ĐỐI CHỨNG ÂM: luật cũ (so accounts.id) trả tài khoản " + ACC_B + " — luật mới thì không",
    oldRule.some((x) => Number(x.id) === ACC_B) && !rowsA.some((a) => a.id === ACC_B),
    "luật cũ " + JSON.stringify(oldRule.map((x) => Number(x.id))));

  // Số không tồn tại → rỗng.
  r = await H.api.get("/api/accounts?q=909999&limit=100");
  H.check("số không tồn tại ra danh sách rỗng", r.status === 200 && (r.body.accounts || []).length === 0,
    JSON.stringify((r.body.accounts || []).map((a) => a.id)));

  // Lọc server vẫn đúng: nhân vật A ở server 1.
  r = await H.api.get("/api/accounts?q=" + CHAR_A + "&server_id=1");
  H.check("lọc server=1 vẫn thấy tài khoản A", (r.body.accounts || []).some((a) => a.id === ACC_A));
  r = await H.api.get("/api/accounts?q=" + CHAR_A + "&server_id=2");
  H.check("lọc server=2 không thấy tài khoản A (nhân vật ở S1)", !(r.body.accounts || []).some((a) => a.id === ACC_A),
    JSON.stringify((r.body.accounts || []).map((a) => a.id)));

  // ---------- B. tài khoản chơi THẬT qua WS: ID admin == player_id của Login ----------
  const who = await H.playAs(1, "t26");
  const playerId = who.characterId;
  r = await H.api.get("/api/accounts?q=" + playerId + "&limit=100");
  const mine = (r.body.accounts || []).find((a) => a.id === who.accountId);
  H.check("Login trả player_id=" + playerId + " và admin tìm bằng chính số đó ra tài khoản của mình", !!mine,
    "accounts " + JSON.stringify((r.body.accounts || []).map((a) => a.id)));
  H.check("chip nhân vật trong admin mang ID = player_id của Login",
    !!mine && mine.characters.some((c) => c.id === playerId),
    mine ? JSON.stringify(mine.characters.map((c) => c.id)) : "không có");
  const dbId = await pg("SELECT id FROM characters WHERE account_id = $1", [who.accountId]);
  H.check("characters.id trong DB = player_id", dbId.length === 1 && Number(dbId[0].id) === playerId,
    JSON.stringify(dbId.map((x) => Number(x.id))));
  r = await H.api.get("/api/accounts/" + who.accountId);
  H.check("trang chi tiết trả đúng ID nhân vật (characterView.id = player_id)",
    ((r.body || {}).account || {}).characters && r.body.account.characters.some((c) => c.id === playerId),
    JSON.stringify((((r.body || {}).account || {}).characters || []).map((c) => c.id)));

  // ---------- C. kiểm TĨNH: không còn 2 loại ID hiện ra chữ, nhãn múi giờ không ghi cứng ----------
  const app = read(path.join(ADMIN_PUB, "app.js"));
  H.check("danh sách tài khoản KHÔNG còn cột ID tài khoản", !/<th>ID<\/th><th>Tên đăng nhập/.test(app));
  H.check("danh sách không in a.id ra ô chữ", !/<td class="num">'\s*\+\s*a\.id/.test(app) && !/a\.id \+ "<\/td>"/.test(app));
  H.check("đầu trang chi tiết không in '#' + acc.id", !/"#" \+ acc\.id/.test(app) && !/'#' \+ acc\.id/.test(app));
  H.check('chip nhân vật có " · ID " + c.id', /" · ID " \+ c\.id/.test(app));
  H.check('thẻ chi tiết mỗi nhân vật có " · ID " + c.id', /" · ID " \+ c\.id/.test(app));
  H.check('ô tìm tài khoản dùng placeholder "tên đăng nhập, tên nhân vật hoặc ID"',
    app.indexOf('placeholder="tên đăng nhập, tên nhân vật hoặc ID"') >= 0);
  H.check("nhãn ô lọc Lịch sử/Báo lỗi thống nhất là ID", /<label for="fChar">ID<\/label>/.test(app) && /<label for="eChar">ID<\/label>/.test(app));
  const t12m = read(path.join(ADMIN_PUB, "t12m.js"));
  H.check("toast xoá vĩnh viễn không in accounts.id", !/" \(id " \+ acc\.id/.test(t12m));

  const api = read(path.join(ROOT, "admin/api/accounts.js"));
  H.check("api/accounts.js search BỎ `a.id::text = $3`", !/a\.id::text\s*=\s*\$3/.test(api));
  H.check("api/accounts.js search so characters.id (`c.id::text = $3`)", /c\.id::text\s*=\s*\$3/.test(api));
  const adj = read(path.join(ROOT, "admin/api/adjust.js"));
  H.check("api/adjust.js search (Tiền & Thể lực) so characters.id, không so a.id",
    /c\.id::text\s*=\s*\$1/.test(adj) && !/a\.id::text/.test(adj));

  const aboard = read(path.join(ROOT, "client/src/modules/aboard/AboardView.js"));
  H.check('AboardView không còn "(GMT+8)"', aboard.indexOf("GMT+8") < 0);
  H.check("nhãn giờ lấy từ Cache.timezoneOffset (chia 3600), không ghi cứng số",
    /Cache\.timezoneOffset/.test(aboard) && /tzOffset\s*\/\s*3600/.test(aboard));
  const expr = (aboard.match(/NumUnit\.initLabel\(243, 48, bg, 18, (.+?), gameColor\.color11\)/) || [])[1];
  let labelOf = null;
  try { labelOf = new Function("tzHours", "return " + expr); } catch (e) { labelOf = null; }
  H.check("nhãn tính đúng: offset 25200 → (GMT+7), offset 28800 → (GMT+8), offset 19800 → (GMT+5.5)",
    !!labelOf && labelOf(25200 / 3600) === "(GMT+7)" && labelOf(28800 / 3600) === "(GMT+8)" && labelOf(19800 / 3600) === "(GMT+5.5)",
    labelOf ? labelOf(7) + " / " + labelOf(8) : "không đọc được biểu thức");
  H.check('AboardView dùng ĐÚNG chuỗi "ID: " (dấu hai chấm + khoảng trắng, như câu gốc "ID Tài khoản: ")',
    aboard.indexOf("LANSTR.AboardView_player_id") < 0 && /, "ID: ", gameColor\.team_gold/.test(aboard));
  H.check('nhãn ID cùng DẠNG DẤU CÂU với dòng trên ("Cấp đội: ") — không phải "ID" trần',
    /LANSTR\.AboardView_team_max_level/.test(aboard) && !/, "ID", gameColor\.team_gold/.test(aboard));
  // Quét cùng loại: không chỗ nào khác trong client ghi cứng múi giờ sai (GMT+8 / 北京时间).
  const hits = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== "frameworks") walk(p); }
      else if (/\.js$/.test(e.name) && /GMT\+8|北京时间/.test(read(p))) hits.push(path.relative(ROOT, p));
    }
  };
  walk(path.join(ROOT, "client/src"));
  H.check("không còn file client/src nào ghi cứng GMT+8 / 北京时间", hits.length === 0, hits.join(", ") || "đã quét toàn bộ client/src");

  await H.finish();
}

main().catch(async (e) => {
  console.error("LỖI TEST:", e && e.stack || e);
  try { await H.finish(); } catch (x) { /* đã chết */ }
  process.exit(1);
});
