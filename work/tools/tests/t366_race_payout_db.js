// T366 — Đua Tuyết: chốt quà tuần trên Postgres THẬT (schema riêng, bỏ ở cuối). Không stub DB/thư/khung.
// Chạy: node work/tools/tests/t366_race_payout_db.js   (PGDATABASE mặc định ninja_test)
const SCHEMA = "t366p_" + process.pid;
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const path = require("path");
const root = path.join(__dirname, "..", "..");
const sv = (f) => path.join(root, "server", f);
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };

(async () => {
  const CFG = require(sv("db/config"));
  const admin = CFG.pool;
  await admin.query('CREATE SCHEMA "' + SCHEMA + '"');
  try {
    await require(sv("db/migrate")).migrate();
    const { pool } = CFG;
    const T = require(sv("tunables"));
    const realGet = T.get;
    T.get = (k) => (k === "xmas.enabled" ? 1 : realGet(k));   // chỉ bật cờ lễ hội
    const X = require(sv("xmas"));
    const wk = X.raceWeeks()[0], other = X.raceWeeks()[1];
    const NOW = wk.end + 3600;
    // 5 nhân vật: spins 120, 120 (at sau), 80, 45, 10
    const spec = [[120, 1000], [120, 2000], [80, 500], [45, 500], [10, 100]];
    const ids = [];
    for (let i = 0; i < spec.length; i++) {
      const a = await pool.query("INSERT INTO accounts (username, pass_hash) VALUES ($1, 'x') RETURNING id", ["t366p" + i + "_" + process.pid]);
      const race = { [wk.idx]: { n: spec[i][0], at: wk.start + spec[i][1] } };
      const c = await pool.query(
        "INSERT INTO characters (account_id, server_id, name, level, vip_lv, gold, stone, sp, data) VALUES ($1, 1, $2, 1, 0, 0, 0, 0, $3) RETURNING id",
        [a.rows[0].id, "R" + i, JSON.stringify({ misc: { xmas: { season: X.DATA ? X.DATA.season : undefined, race } } })]);
      ids.push(Number(c.rows[0].id));
    }
    const mails = async () => (await pool.query("SELECT character_id, attachments, params FROM mail WHERE source = 'xmas_race' ORDER BY character_id")).rows;
    const frames = async () => {
      const r = await pool.query("SELECT id, data#>'{misc,framesOwned}' AS f FROM characters WHERE id = ANY($1) ORDER BY id", [ids]);
      return r.rows.map((x) => (x.f || []).map(Number));
    };
    const amounts = (m) => JSON.parse(typeof m.attachments === "string" ? m.attachments : JSON.stringify(m.attachments)).map((a) => a.amount).sort((a, b) => a - b).join(",");
    const exp = { 1: [10, 40, 8000], 2: [7, 30, 5000], 3: [5, 20, 3000], 4: [3, 12, 2000] };
    const sortS = (a) => a.slice().sort((x, y) => x - y).join(",");

    let R = require(sv("xmas_race"));
    const board = await R.boardOf(1, wk.idx, true);
    check(board.map((r) => r.id).join() === ids.slice(0, 4).join(), "xếp hạng 1..4 = 120(at sớm),120(at muộn),80,45; 10 lượt bị loại");
    check(board.map((r) => r.rank).join() === "1,2,3,4", "rank 1..4");

    const d1 = await R.settleServer(1, NOW);
    check(d1.length === 1 && d1[0].idx === wk.idx && d1[0].top.join() === ids.slice(0, 4).join(), "settleServer trả đúng tuần + top 4");
    let m = await mails();
    check(m.length === 4, "đúng 4 thư (" + m.length + ")");
    check(!m.some((x) => Number(x.character_id) === ids[4]), "10 lượt không nhận gì");
    for (let r = 1; r <= 4; r++) {
      const row = m.find((x) => Number(x.character_id) === ids[r - 1]);
      check(row && amounts(row) === sortS(exp[r]), "thư hạng " + r + " đúng quà " + exp[r].join("/"));
    }
    let f = await frames();
    check(f.slice(0, 3).every((a) => a.indexOf(904) >= 0 && a.filter((v) => v === 904).length === 1), "khung 904 cho hạng 1-3");
    check(f[3].indexOf(904) < 0 && f[4].indexOf(904) < 0, "hạng 4 + 10 lượt không có khung");
    const ledger = async () => (await pool.query("SELECT data FROM server_state WHERE server_id = 1 AND name = 'xmas_race'")).rows[0].data.paid;
    check(Object.keys(await ledger()).join() === String(wk.idx), "sổ paid ghi tuần " + wk.idx);

    const d2 = await R.settleServer(1, NOW);
    m = await mails(); f = await frames();
    check(d2.length === 0 && m.length === 4 && f.slice(0, 3).every((a) => a.filter((v) => v === 904).length === 1), "chạy lại: không thêm thư/khung");

    // khởi động lại: xoá cache module (RAM), giữ DB
    for (const k of Object.keys(require.cache)) if (/server[\\/](xmas_race|xmas)\.js$/.test(k)) delete require.cache[k];
    R = require(sv("xmas_race"));
    check(R.knownPaid.size === 0, "restart: bộ nhớ RAM trống");
    const d3 = await R.settleServer(1, NOW);
    m = await mails(); f = await frames();
    check(d3.length === 0 && m.length === 4 && f.slice(0, 3).every((a) => a.filter((v) => v === 904).length === 1), "sau restart: vẫn đúng một lần");

    // xoá sổ paid (mất sổ) → lớp chặn thư (character, kind) vẫn không trùng thư
    await pool.query("DELETE FROM server_state WHERE server_id = 1 AND name = 'xmas_race'");
    for (const k of Object.keys(require.cache)) if (/server[\\/](xmas_race|xmas)\.js$/.test(k)) delete require.cache[k];
    R = require(sv("xmas_race"));
    await R.settleServer(1, NOW);
    m = await mails(); f = await frames();
    check(m.length === 4 && f.slice(0, 3).every((a) => a.filter((v) => v === 904).length === 1), "mất sổ paid: thư vẫn không trùng (khoá kind), khung không trùng");
    T.get = realGet;
  } catch (e) {
    check(false, "ngoại lệ: " + (e && e.stack || e));
  } finally {
    await admin.query('DROP SCHEMA "' + SCHEMA + '" CASCADE').catch((e) => console.log("drop fail", e.message));
    await admin.end().catch(() => {});   // pool chung: đóng ở cuối
    console.log("\n" + passes + " PASS, " + fails + " FAIL");
    process.exit(fails ? 1 : 0);
  }
})();
