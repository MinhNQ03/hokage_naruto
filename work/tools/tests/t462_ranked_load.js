// J462 — TẢI Đấu Hạng: 2.000 người (mặc định, --n N) trên Postgres THẬT (schema test t462).
// Đo: ghi lần đầu cả bảng, ghi MỖI TRẬN (2 dòng), nạp lại lúc khởi động, sắp BXH, Tâm Điểm, RAM;
// so với cách cũ (cả bảng 1 khối JSON mỗi trận). Chạy: node tools/tests/t462_ranked_load.js [--n 2000]
"use strict";
const path = require("path");
const PORTS = require("../ports");
const N = Number((process.argv.find((a, i) => process.argv[i - 1] === "--n")) || 2000);
const SCHEMA = PORTS.schema("t462load");   // schema riêng, tự dựng + tự xoá
process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = "-c search_path=" + SCHEMA;
const SRV = path.join(__dirname, "../../server");
const dbcfg = require(SRV + "/db/config");
const R = require(SRV + "/ranked");
let pass = 0, fail = 0;
const ck = (ok, msg, d) => { if (ok) pass++; else fail++; console.log((ok ? "PASS  " : "FAIL  ") + msg + (d !== undefined ? " — " + d : "")); };
const ms = (t0) => Number(process.hrtime.bigint() - t0) / 1e6;
const BASE = 880000000;   // pid giả, không đụng người thật của test
(async () => {
  const q = (s, a) => dbcfg.pool.query(s, a);
  await q("CREATE SCHEMA IF NOT EXISTS " + SCHEMA);
  await q("CREATE TABLE IF NOT EXISTS " + SCHEMA + ".server_state (server_id integer NOT NULL, name text NOT NULL, data jsonb, updated_at timestamptz, PRIMARY KEY (server_id, name))");
  await q("CREATE TABLE IF NOT EXISTS ranked_entries (pid bigint PRIMARY KEY, sid integer, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())");
  await q("DELETE FROM ranked_entries WHERE pid >= $1", [BASE]);
  // mẫu đội thủ: lấy đội thật do t462_ranked.js để lại; không có thì mẫu 600 B/ninja như prod
  const real = (await q("SELECT data FROM ranked_entries WHERE pid < $1 AND jsonb_array_length(data->'def') > 0 LIMIT 1", [BASE])).rows[0];
  const rec = real ? real.data.def[0] : { hero_id: 10010, quality: 15, lv: 120, hp: 1e6, atk: 1e5, def: 5e4, mp: 100, mp_def: 100, skills: [1, 2, 3, 4], pad: "x".repeat(420) };
  await R.ensureLoaded();
  const b = R.board();
  const heap0 = process.memoryUsage().heapUsed;
  for (let i = 0; i < N; i++) {
    const pid = BASE + i;
    b.entries[pid] = { pid, sid: 1 + (i % 3), name: "Tải" + i, lv: 60, icon: 10010, rp: (i * 37) % 2400, peak: 2400, streak: i % 9, w: i % 50, l: i % 30, rw: i % 20,
      def: Array.from({ length: 7 }, (_, k) => Object.assign({}, rec, { hero_id: 10010 + ((i + k * 13) % 60) * 10 })), fv: 100000 + i, claimed: [1], dd: "", dl: 0, dg: 0 };
  }
  const heapMb = (process.memoryUsage().heapUsed - heap0) / 1048576;
  const one = JSON.stringify(b.entries[BASE]).length;
  // cách CŨ: cả bảng một khối mỗi trận
  let t0 = process.hrtime.bigint();
  const blob = JSON.stringify({ season: b.season, entries: b.entries });
  const oldMs = ms(t0);
  console.log("bảng " + N + " người · " + (one / 1024).toFixed(1) + " KB/người · cách cũ: " + (blob.length / 1048576).toFixed(1) + " MB/lần ghi, stringify " + oldMs.toFixed(0) + " ms (CHƯA tính ghi DB)");
  // ghi lần đầu cả bảng (chỉ xảy ra lúc chốt mùa / chuyển dữ liệu)
  t0 = process.hrtime.bigint();
  R.rollover(Date.now());   // không sang mùa ⇒ không đánh dấu; ép ghi cả bảng qua touch từng dòng
  for (let i = 0; i < N; i++) R._touch(BASE + i);
  await R.flush();
  const fullMs = ms(t0);
  const cnt = Number((await q("SELECT count(*) n FROM ranked_entries WHERE pid >= $1", [BASE])).rows[0].n);
  ck(cnt === N, "ghi cả bảng (chốt mùa): " + N + " dòng trong " + fullMs.toFixed(0) + " ms", cnt);
  ck(fullMs < 15000, "chốt mùa ghi xong < 15 s", fullMs.toFixed(0) + " ms");
  // ghi MỖI TRẬN: 2 dòng (người đánh + người thủ)
  const per = [];
  for (let k = 0; k < 50; k++) {
    const a = BASE + ((k * 7) % N), d = BASE + ((k * 11 + 3) % N);
    b.entries[a].rp += 10; b.entries[d].rp -= 5;
    t0 = process.hrtime.bigint(); R._touch(a); R._touch(d); await R.flush(); per.push(ms(t0));
  }
  per.sort((x, y) => x - y);
  const p50 = per[25], p95 = per[47];
  ck(p95 < 50, "ghi mỗi trận (2 dòng): p50 " + p50.toFixed(1) + " ms · p95 " + p95.toFixed(1) + " ms (< 50 ms)", "dữ liệu " + (2 * one / 1024).toFixed(1) + " KB thay vì " + (blob.length / 1048576).toFixed(1) + " MB");
  const chk = (await q("SELECT data->>'rp' rp FROM ranked_entries WHERE pid = $1", [BASE])).rows[0];
  ck(Number(chk.rp) === b.entries[BASE].rp, "dòng trong DB khớp bộ nhớ", chk.rp + " vs " + b.entries[BASE].rp);
  // sắp BXH liên server + Tâm Điểm (mỗi lần mở màn)
  t0 = process.hrtime.bigint();
  for (let k = 0; k < 10; k++) Object.values(b.entries).sort((x, y) => y.rp - x.rp || y.w - x.w || x.pid - y.pid).slice(0, 50);
  const sortMs = ms(t0) / 10;
  ck(sortMs < 30, "sắp BXH " + N + " người: " + sortMs.toFixed(1) + " ms/lần (< 30 ms)");
  // nạp lại lúc khởi động
  R._reset();
  t0 = process.hrtime.bigint();
  await R.ensureLoaded();
  const loadMs = ms(t0);
  ck(Object.keys(R.board().entries).filter((p) => Number(p) >= BASE).length === N && loadMs < 10000, "khởi động nạp " + N + " dòng: " + loadMs.toFixed(0) + " ms", Object.keys(R.board().entries).length);
  console.log("RAM bảng trong bộ nhớ ≈ " + heapMb.toFixed(1) + " MB");
  ck(heapMb < 120, "RAM bảng " + N + " người < 120 MB", heapMb.toFixed(1) + " MB");
  await q("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  await dbcfg.pool.end().catch(() => {});
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL ngoại lệ " + e.stack); process.exit(1); });
