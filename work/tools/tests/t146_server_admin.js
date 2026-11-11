// T146 — admin: ĐỔI TÊN server + "RESET NHƯ MỚI MỞ" (chỉ owner), chạy THẬT đầu-cuối.
//
//  1. Đổi tên `servers.name` -> danh sách chọn server của game (HTTP /auth?api=get_server_list, đọc thẳng
//     bảng servers mỗi lần) trả TÊN MỚI, không phải khởi động lại tiến trình game.
//  2. Reset: server đang Mở -> TỪ CHỐI ("đóng server trước"); gõ sai tên -> 400; đóng rồi -> xoá sạch dữ
//     liệu của S1 (mọi bảng có cột server_id/character_id, trừ bảng cấu hình/tài khoản), S2 NGUYÊN VẸN,
//     kho chung server_id = 0 nguyên vẹn, tài khoản vẫn đăng nhập được và vào S1 thì tạo NHÂN VẬT MỚI.
//  3. Người đang ở S1 bị NGẮT khi reset (Login lỗi 5) và `servers.open_at` = lúc reset; nhật ký admin có
//     dòng server_reset kèm số dòng đã xoá theo bảng.
//
// Cách chạy: PGDATABASE=ninja_test MOCK_PORT=53746 node work/tools/tests/t146_server_admin.js
// Cô lập: schema riêng (mặc định t146), mock RIÊNG ở MOCK_PORT+100, console ở MOCK_PORT+200. Script tự DROP
// schema. J146b: mock PHẢI riêng — dùng chung mock của regress thì /__shutdown ở H.finish() tắt mock của cả
// nhóm (11 test sau đó ECONNREFUSED), và tên server vừa đổi ghi vào schema của test trong khi mock dùng chung
// đọc schema của regress nên danh sách vẫn trả tên cũ.
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({
  schema: PORTS.schema("t146", process.env.T146_SCHEMA),
  mockPort: PORTS.mockPort(0, "T146_MOCK_PORT"),
  adminPort: PORTS.adminPort(0, "T146_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Bảng GIỮ LẠI dù có cột server_id: tài khoản đăng nhập, tài khoản GM, cấu hình server, cấu hình GM.
const KEEP = new Set(["servers", "server_tunables", "gift_codes", "announcements", "accounts",
  "admin_users", "admin_sessions", "admin_audit_log"]);

async function dataTables() {
  const rows = await pg(
    `SELECT table_name, array_agg(column_name) AS cols
       FROM information_schema.columns
      WHERE table_schema = $1 AND table_name IN (
        SELECT table_name FROM information_schema.tables
         WHERE table_schema = $1 AND table_type = 'BASE TABLE')
        AND column_name IN ('server_id', 'character_id')
      GROUP BY table_name`,
    [H.schema]);
  return rows.map((r) => ({ table: r.table_name, cols: r.cols })).filter((r) => !KEEP.has(r.table));
}

async function countFor(t, sid) {
  const sqlText = t.cols.includes("server_id")
    ? `SELECT count(*)::int AS n FROM ${t.table} WHERE server_id = $1`
    : `SELECT count(*)::int AS n FROM ${t.table} WHERE character_id IN (SELECT id FROM characters WHERE server_id = $1)`;
  const r = await pg(sqlText, [sid]);
  return r[0].n;
}

async function serverList() {
  const r = await fetch(H.mock + "/auth?api=get_server_list", { method: "POST", body: "[]" });
  return (await r.json());
}

async function session(username, password) {
  const r = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([username, password]) })).json();
  return { accountId: Number(r[0]), key: r[1] };
}

// Gieo dữ liệu "người chơi" cho một server: thư, mã quà đã dùng, bang hội (server_state), log lỗi, ảnh ví.
async function seed(characterId, sid, tag) {
  await pg("INSERT INTO mail (character_id, title, body, source) VALUES ($1, $2, '', 'system')", [characterId, "Thư " + tag]);
  // gift_code_uses: mã quà phải có trong gift_codes (khoá ngoại) — tạo mã dùng chung một lần.
  await pg("INSERT INTO gift_codes (code, rewards) VALUES ('T146GIFT', '[]'::jsonb) ON CONFLICT (code) DO NOTHING");
  await pg("INSERT INTO gift_code_uses (code, character_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    ["T146GIFT", characterId]);
  await pg(`INSERT INTO server_state (server_id, name, data) VALUES ($1, 'guild', $2)
            ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data`,
    [sid, JSON.stringify({ guilds: { 1: { id: 1, name: "Bang " + tag, members: [characterId] } } })]);
  await pg("INSERT INTO error_log (character_id, cmd, message) VALUES ($1, 'T146', 'lỗi thử')", [characterId]);
  await pg("INSERT INTO ledger (character_id, cmd, kind, delta, before, after) VALUES ($1, 'T146', 'gold', 1, 0, 1)", [characterId]);
  await pg("INSERT INTO admin_pending_changes (character_id, kind, delta, reason) VALUES ($1, 'gold', 1, 'test')", [characterId]);
  await pg(`INSERT INTO recharge_photos (account_id, character_id, server_id, content, amount_vnd, usd_cents, sha256, image_path)
            VALUES ((SELECT account_id FROM characters WHERE id = $1), $1, $2, $3, 20000, 80, $4, '/tmp/t146.jpg')`,
    [characterId, sid, "NR T146 " + tag, "sha-" + tag]).catch((e) => {
    throw new Error("gieo recharge_photos: " + e.message);
  });
}

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();

    const tables = await dataTables();
    H.check("thấy bảng dữ liệu người chơi theo server_id/character_id",
      tables.some((t) => t.table === "characters") && tables.some((t) => t.table === "mail") &&
      tables.some((t) => t.table === "server_state"), tables.map((t) => t.table).join(","));

    // ---------- 1. ĐỔI TÊN ----------
    const before = await H.api.get("/api/servers");
    const s1Name = before.body.rows.find((s) => s.id === 1).name;
    const s2Name = before.body.rows.find((s) => s.id === 2).name;

    const ren = await H.api.post("/api/servers/1/name", { name: "  S1  Mùa Mới  " });
    H.check("đổi tên server 1 -> 200, tên đã cắt khoảng trắng",
      ren.status === 200 && ren.body.server.name === "S1 Mùa Mới", JSON.stringify(ren.body));

    const list1 = await serverList();
    const row1 = (list1.servers || []).find((s) => Number(s.id) === 1) || null;
    H.check("danh sách server trong game trả TÊN MỚI (không cần khởi động lại)",
      !!row1 && row1.name === "S1 Mùa Mới", JSON.stringify(row1 || list1).slice(0, 200));

    const dup = await H.api.post("/api/servers/1/name", { name: s2Name });
    H.check("đổi tên trùng server khác -> 409", dup.status === 409, JSON.stringify(dup.body));
    const tooLong = await H.api.post("/api/servers/1/name", { name: "x".repeat(31) });
    H.check("tên > 30 ký tự -> 400", tooLong.status === 400, JSON.stringify(tooLong.body));

    // ---------- 1b. THÊM SERVER ----------
    const maxId = Math.max.apply(null, before.body.rows.map((r) => Number(r.id)));
    const add = await H.api.post("/api/servers", { name: "  S9  Thử Mới " });
    H.check("thêm server -> 200, id = id lớn nhất + 1, Đóng + Ẩn, tên đã cắt khoảng trắng",
      add.status === 200 && add.body.server.id === maxId + 1 && add.body.server.status === "closed" &&
      add.body.server.hidden === true && add.body.server.name === "S9 Thử Mới", JSON.stringify(add.body));
    const addDup = await H.api.post("/api/servers", { name: "s9 thử mới" });
    H.check("thêm server trùng tên (không phân biệt hoa thường) -> 409", addDup.status === 409, JSON.stringify(addDup.body));
    const addEmpty = await H.api.post("/api/servers", { name: "   " });
    H.check("thêm server tên rỗng -> 400", addEmpty.status === 400, JSON.stringify(addEmpty.body));
    const newId = add.body.server && add.body.server.id;
    const listHidden = await serverList();
    H.check("server mới (Ẩn) KHÔNG hiện trong danh sách game",
      !(listHidden.servers || []).some((s) => Number(s.id) === newId), JSON.stringify(listHidden).slice(0, 200));
    const show = await H.api.post("/api/servers/hidden", { ids: [newId], hidden: false, reason: "t146 thêm server" });
    const listShown = await serverList();
    H.check("bấm Hiện -> server mới có trong danh sách game với đúng tên",
      show.status === 200 && (listShown.servers || []).some((s) => Number(s.id) === newId && s.name === "S9 Thử Mới"),
      JSON.stringify(show.body).slice(0, 120) + " · " + JSON.stringify(listShown).slice(0, 200));

    const openNew = await H.api.post("/api/servers/" + newId + "/status", { status: "open", notice: "", reason: "t146 mở server mới" });
    let pn = null, pnErr = "";
    try { pn = await H.playAs(newId, "t146n"); } catch (e) { pnErr = String(e && e.message || e); }
    H.check("mở server mới -> người chơi vào tạo nhân vật được (không giới hạn server 1–3)",
      openNew.status === 200 && !!pn && !pnErr, JSON.stringify(openNew.body).slice(0, 100) + " " + pnErr.slice(0, 120));
    if (pn && pn.ws && pn.ws.close) { try { pn.ws.close(); } catch (e) {} }

    // ---------- 2. DỰNG DỮ LIỆU HAI SERVER ----------
    const p1 = await H.playAs(1, "t146a");
    const p2 = await H.playAs(2, "t146b");
    await seed(p1.characterId, 1, "S1");
    await seed(p2.characterId, 2, "S2");
    // Kho DÙNG CHUNG Liên server (server_id = 0) — reset S1 không được đụng.
    await pg(`INSERT INTO server_state (server_id, name, data) VALUES (0, 'chat', $1)
              ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data`,
      [JSON.stringify({ cross: "giữ nguyên" })]);
    await pg("UPDATE servers SET open_at = '2020-01-01' WHERE id = 1");
    const s1Before = {};
    for (const t of tables) s1Before[t.table] = await countFor(t, 1);
    H.check("S1 có dữ liệu để xoá (nhân vật + thư + bảng trạng thái)",
      s1Before.characters > 0 && s1Before.mail > 0 && s1Before.server_state > 0, JSON.stringify(s1Before));

    // ---------- 3. CHẶN KHI SERVER ĐANG MỞ ----------
    const refused = await H.api.post("/api/servers/1/reset", { confirm: "S1 Mùa Mới", reason: "thử khi đang mở" });
    H.check("reset khi server đang Mở -> 409 và bảo đóng trước",
      refused.status === 409 && String(refused.body.error || "").indexOf("đóng server trước") >= 0,
      JSON.stringify(refused.body));
    const afterRefuse = await pg("SELECT count(*)::int AS n FROM characters WHERE server_id = 1");
    H.check("bị từ chối thì chưa xoá gì", afterRefuse[0].n === s1Before.characters, String(afterRefuse[0].n));

    // ---------- 4. ĐÓNG S1 RỒI RESET ----------
    const closed = await H.api.post("/api/servers/1/status", {
      status: "closed", notice: "Đóng để reset dữ liệu", reason: "reset như mới mở",
    });
    H.check("đóng server 1 -> 200", closed.status === 200, JSON.stringify(closed.body));
    const wrong = await H.api.post("/api/servers/1/reset", { confirm: "sai tên", reason: "thử gõ sai tên" });
    H.check("gõ sai tên xác nhận -> 400", wrong.status === 400, JSON.stringify(wrong.body));

    // Người đang ở S1 sẽ bị ngắt: bắt gói Login lỗi trước khi reset.
    const kickedP = H.waitFor((p) => p.func_name === "Login" && !!p.error, "Login lỗi khi reset", 20000, p1.ws)
      .catch(() => null);
    const s1OldPid = p1.characterId;

    const res = await H.api.post("/api/servers/1/reset", { confirm: "S1 Mùa Mới", reason: "mở mùa mới" });
    H.check("reset server 1 -> 200, có số dòng đã xoá theo bảng",
      res.status === 200 && res.body.deleted && res.body.deleted.characters > 0 && res.body.deleted.mail > 0,
      JSON.stringify(res.body.deleted || res.body.error));
    const kicked = await kickedP;
    H.check("người đang ở S1 bị ngắt bằng Login lỗi 5",
      !!kicked && kicked.error.code === 5, JSON.stringify(kicked && kicked.error));
    H.check("báo không cần khởi động lại (đã ngắt hết kết nối)", res.body.restart_required === false,
      String(res.body.restart_required));

    // ---------- 5. S1 SẠCH, S2 NGUYÊN VẸN ----------
    for (const t of tables) {
      const n = await countFor(t, 1);
      H.check("S1 sạch: " + t.table, n === 0, n + " dòng còn lại");
    }
    for (const t of tables) {
      const n = await countFor(t, 2);
      H.check("S2 còn nguyên: " + t.table, n > 0, n + " dòng");
    }
    const cross = await pg("SELECT data FROM server_state WHERE server_id = 0 AND name = 'chat'");
    H.check("kho Liên server (server_id = 0) còn nguyên", cross.length === 1, JSON.stringify(cross));
    const acct = await pg("SELECT id FROM accounts WHERE username = $1", [p1.username]);
    H.check("tài khoản đăng nhập của S1 vẫn còn", acct.length === 1);
    const oa = await pg("SELECT open_at FROM servers WHERE id = 1");
    H.check("open_at = lúc reset (không còn mốc cũ 2020)", new Date(oa[0].open_at).getFullYear() >= 2024,
      String(oa[0].open_at));
    const audit = await pg("SELECT action, after FROM admin_audit_log WHERE action = 'server_reset' ORDER BY id DESC LIMIT 1");
    H.check("nhật ký admin có dòng server_reset kèm số dòng đã xoá",
      audit.length === 1 && audit[0].after && audit[0].after.deleted && audit[0].after.deleted.characters === s1Before.characters,
      JSON.stringify(audit[0] && audit[0].after));

    // ---------- 6. MỞ LẠI S1: VÀO LÀ NHÂN VẬT MỚI ----------
    const reopened = await H.api.post("/api/servers/1/status", {
      status: "open", notice: "", reason: "mở lại sau reset",
    });
    H.check("mở lại server 1 -> 200", reopened.status === 200, JSON.stringify(reopened.body));
    await sleep(300);
    const sess = await session(p1.username, p1.password);
    const ws = await H.connect();
    ws.send(JSON.stringify({ func_name: "Login", params: [sess.accountId, sess.key, 1] }));
    const login = await H.waitFor((p) => p.func_name === "Login", "reply Login sau reset", 15000, ws);
    const newPid = login.data ? Number(login.data.player_id) : 0;
    H.check("vào S1 sau reset -> Đi qua luồng tạo nhân vật mới (id mới)",
      !login.error && newPid > 0 && newPid !== s1OldPid, JSON.stringify(login.error || { pid: newPid, old: s1OldPid }));
    const rows = await pg("SELECT count(*)::int AS n FROM characters WHERE server_id = 1");
    H.check("S1 có đúng 1 nhân vật mới", rows[0].n === 1, String(rows[0].n));
    try { ws.close(); } catch (e) { /* đã đóng */ }

    // S2 vẫn chơi bình thường sau khi S1 bị reset
    const p2info = await H.rpc("PlayerInfo", [], p2.ws).catch((e) => ({ error: e }));
    H.check("S2 vẫn dùng được sau reset S1 (PlayerInfo trả lời)",
      !!p2info && !p2info.error, JSON.stringify(p2info && p2info.error ? p2info.error : "ok"));
  } catch (e) {
    console.log("LỖI TEST: " + (e && e.stack ? e.stack : e));
    process.exitCode = 1;
  } finally {
    await H.finish();
  }
})();
