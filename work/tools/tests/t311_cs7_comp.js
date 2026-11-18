// T311 — Bù xu LSV 7v7 (work/deploy/comp_cs7_coin.js, 18/11). Trước J304 mỗi ngày chỉ nhận 1 giờ xu thay
// vì 11 giờ (khung 12h–23h) ⇒ bù 10 giờ × tốc độ hạng × số ngày vào Ô XU TÍCH LUỸ (points.bank), người chơi
// bấm Nhận (claimPoint) như thường. Kiểm:
//   t1 chỉ người THẬT (NPC lấp bảng bỏ qua), hạng > 200 bỏ qua; t2 số bù = ngày × 10 × hourRate;
//   t3 chạy thử KHÔNG ghi gì (bank + thư); t4 --apply cộng bank + 1 thư chữ mỗi người, lưu DB;
//   t5 chạy LẦN 2 không bù thêm; t6 trần cs_max_point; t7 claimPoint ⇒ +đúng số vào attr.cs_dark_arena_point
//   (xu LSV, KHÔNG phải dark_arena_point Lôi Đài); t8 --from sau --to bị từ chối.
// Chạy: PGDATABASE=ninja_test node work/tools/tests/t311_cs7_comp.js
"use strict";
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");
const SCHEMA = process.env.T311_SCHEMA || PORTS.schema("t311");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const ROOT = path.join(__dirname, "../..");
const SERVER = path.join(ROOT, "server");
const { sql } = require("../t7b_harness");

let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? passes++ : fails++; };

(async () => {
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: process.env, stdio: "pipe" });
  const S = require(path.join(SERVER, "state"));
  const CA = require(path.join(SERVER, "cross_arena"));
  const DL = require(path.join(SERVER, "dark_arena"));
  const COMP = require(path.join(ROOT, "deploy/comp_cs7_coin"));
  const { pool } = require(path.join(SERVER, "db/config"));

  const tag = String(Date.now()).slice(-6);
  const A1 = 9311001, A2 = 9311002, A3 = 9311003, NPC = 9311999;
  await sql("DELETE FROM mail WHERE character_id = ANY($1::bigint[])", [[A1, A2, A3]], SCHEMA);
  await sql("DELETE FROM characters WHERE id = ANY($1::bigint[])", [[A1, A2, A3]], SCHEMA);
  await sql("DELETE FROM accounts WHERE id = ANY($1::bigint[])", [[A1, A2, A3]], SCHEMA);
  await sql("INSERT INTO accounts (id, username, pass_hash) VALUES ($1,$2,'x:y'),($3,$4,'x:y'),($5,$6,'x:y')",
    [A1, "t311a" + tag, A2, "t311b" + tag, A3, "t311c" + tag], SCHEMA);
  await sql("INSERT INTO characters (id, account_id, server_id, name, level) VALUES ($1,$1,1,'Top1',70),($2,$2,1,'Hang150',70),($3,$3,1,'Hang250',70)",
    [A1, A2, A3], SCHEMA);

  await CA.ensureLoaded();
  const d = CA.data();
  d.boards["7v7"] = { "70": { byRank: { 1: A1, 2: NPC, 150: A2, 250: A3 }, cards: {} } };
  d.points = {};
  await CA.save();

  const days = 7, rate1 = CA.hourRate("7v7", 1), rate150 = CA.hourRate("7v7", 150);
  // t8
  let bad = null; try { await COMP.run({ from: "2026-11-18", to: "2026-11-12" }); } catch (e) { bad = e.message; }
  check(!!bad, "t8 --from sau --to bị từ chối (" + bad + ")");

  const dry = await COMP.run({ from: "2026-11-12", to: "2026-11-18", tag: "t311_" + tag });
  const pids = dry.rows.map((r) => r.pid).sort();
  check(JSON.stringify(pids) === JSON.stringify([A1, A2].sort()), "t1 chỉ người thật hạng ≤ 200 (bỏ NPC + hạng 250): " + JSON.stringify(pids));
  const r1 = dry.rows.find((r) => r.pid === A1), r2 = dry.rows.find((r) => r.pid === A2);
  check(dry.days === days && r1.give === days * 10 * rate1 && r2.give === days * 10 * rate150,
    "t2 bù = 7 ngày × 10 giờ × tốc độ (top1 " + rate1 + "/giờ ⇒ " + r1.give + ", hạng 150 " + rate150 + "/giờ ⇒ " + r2.give + ")");
  const mails0 = await sql("SELECT count(*)::int AS n FROM mail WHERE character_id = ANY($1::bigint[])", [[A1, A2]], SCHEMA);
  check(!(Number((d.points[A1] || {}).bank) > 0) && mails0[0].n === 0, "t3 chạy thử: bank vẫn 0, không thư");

  const ap = await COMP.run({ from: "2026-11-12", to: "2026-11-18", tag: "t311_" + tag, apply: true });
  await CA.idle();
  const db1 = await sql("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [CA.CROSS_SERVER, CA.NAME], SCHEMA);
  const saved = ((db1[0] && db1[0].data && db1[0].data.points) || {})[String(A1)] || {};
  const mails1 = await sql("SELECT character_id, body FROM mail WHERE character_id = ANY($1::bigint[]) ORDER BY character_id", [[A1, A2]], SCHEMA);
  check(ap.applied === 2 && Number(saved.bank) === r1.give && mails1.length === 2,
    "t4 --apply: 2 người, bank top1 lưu DB = " + saved.bank + ", 2 thư chữ");
  check(mails1.length && /Nhận/.test(mails1[0].body) && mails1[0].body.indexOf(r1.give.toLocaleString("vi-VN")) >= 0,
    "t4b thư ghi đúng số bù + cách nhận: " + (mails1[0] && mails1[0].body));

  const again = await COMP.run({ from: "2026-11-12", to: "2026-11-18", tag: "t311_" + tag, apply: true });
  check(again.applied === 0 && Number(d.points[A1].bank) === r1.give, "t5 chạy lần 2 KHÔNG bù thêm (bank " + d.points[A1].bank + ")");

  // t6 trần
  d.points[A2].bank = DL.maxPoint() - 100;
  const cap = await COMP.run({ from: "2026-11-12", to: "2026-11-18", tag: "t311cap_" + tag });
  check(cap.rows.find((r) => r.pid === A2).give === 100, "t6 trần cs_max_point: chỉ bù phần còn trống (100)");
  d.points[A2].bank = r2.give;

  // t7 claimPoint đúng xu LSV
  const st = S.makeState();
  st.attr.team_lv = 70; st.attr.cs_dark_arena_point = 0; st.attr.dark_arena_point = 0;
  S.setState(st); S.setPlayerId(A1);
  const before = Date.now;
  const c = CA.claimPoint(st);
  check(c.point === r1.give && st.attr.cs_dark_arena_point === r1.give && st.attr.dark_arena_point === 0,
    "t7 bấm Nhận ⇒ +" + c.point + " xu LSV (cs_dark_arena_point " + st.attr.cs_dark_arena_point + "), Lôi Đài không đổi");
  Date.now = before;

  await sql("DELETE FROM mail WHERE character_id = ANY($1::bigint[])", [[A1, A2, A3]], SCHEMA);
  await CA.idle();
  console.log("T311 " + passes + " PASS / " + fails + " FAIL");
  await pool.end().catch(() => null);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  LỖI TEST: " + (e && e.stack || e)); process.exit(1); });
