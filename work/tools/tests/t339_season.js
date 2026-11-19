"use strict";
// J339 — công tắc hiệu ứng mùa: tunables nhóm season.* ⇒ RuleVars season_theme / season_density / season_overlay.
// Kiểm: theme 0 mặc định; theme 1 trong khung ngày ⇒ 1; ngoài khung ngày ⇒ 0; theme 2 ⇒ 2; density kẹp [0,120];
// overlay 0/1. Chạy: PGDATABASE=ninja_test node work/tools/tests/t339_season.js
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("j339", process.env.T339_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness } = require("../t7b_harness");
const TUNE = require("../../server/tunables");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT) || 54190, adminPort: PORTS.adminPort(0, "T339_ADMIN_PORT") });
let pass = 0, fail = 0;
const ck = (ok, m, d) => { console.log((ok ? "PASS  " : "FAIL  ") + m + (d === undefined ? "" : " — " + d)); ok ? pass++ : fail++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Ngày VN (UTC+7) dạng số YYYYMMDD — cùng công thức server dùng để so khung.
const ymdVn = (offsetDays) => {
  const d = new Date(Date.now() + 7 * 3600 * 1000 + (offsetDays || 0) * 86400000);
  return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
};
(async () => {
  await H.prepare(); await H.startMock({}); await H.startAdmin({}); await H.loginAdmin();
  const p = await H.playAs(1, "j339s" + Date.now().toString(36).slice(-5));
  const vars = async () => { const r = await H.rpc("RuleVars", [], p.ws); return (r && r.data && r.data.vars) || r.data || {}; };
  // NOTIFY là bất đồng bộ ⇒ chờ cache mock nạp lại (tối đa 6 s) thay vì ngủ cố định.
  const set = async (key, value, rvKey) => { const s = await H.api.post("/api/tunables", { key, value, reason: "J339 test" }); for (let i = 0; i < 12 && rvKey; i++) { await sleep(500); const w = await vars(); if (String(w[rvKey]) === String(value)) break; } return s.status; };
  const reset = async (key) => { const s = await H.api.post("/api/tunables/reset", { key, reason: "J339 test" }); await sleep(600); return s.status; };

  let v = await vars();
  ck(Number(v.season_theme) === 0, "mặc định theme=0 ⇒ rv season_theme=0", JSON.stringify({ theme: v.season_theme, density: v.season_density, overlay: v.season_overlay }));
  ck(Number(v.season_density) === 60, "mặc định density=60 ⇒ rv season_density=60", String(v.season_density));
  ck(Number(v.season_overlay) === 0, "mặc định overlay=0 ⇒ rv season_overlay=0", String(v.season_overlay));

  // theme 1, KHÔNG giới hạn ngày ⇒ 1
  ck((await set("season.theme", 1, "season_theme")) === 200, "admin đặt season.theme=1");
  v = await vars(); ck(Number(v.season_theme) === 1, "theme=1 (from=to=0) ⇒ rv=1", String(v.season_theme));

  // trong khung ngày (hôm nay VN ± 3 ngày) ⇒ vẫn 1
  const today = ymdVn(0);
  await set("season.from", ymdVn(-3)); await set("season.to", ymdVn(3));
  v = await vars(); ck(Number(v.season_theme) === 1, "theme=1 trong khung ngày (" + ymdVn(-3) + "–" + ymdVn(3) + ") ⇒ 1", String(v.season_theme));
  await set("season.from", today); await set("season.to", today);
  v = await vars(); ck(Number(v.season_theme) === 1, "biên đúng hôm nay (" + today + " = from = to) vẫn tính là TRONG khung", String(v.season_theme));

  // ngoài khung: quá khứ ⇒ 0
  await set("season.from", 20000101); await set("season.to", 20000102);
  v = await vars(); ck(Number(v.season_theme) === 0, "khung ngày đã qua (2000) ⇒ rv=0", String(v.season_theme));
  // ngoài khung: tương lai ⇒ 0
  await set("season.from", 20990101); await set("season.to", 0);
  v = await vars(); ck(Number(v.season_theme) === 0, "khung ngày tương lai (2099) ⇒ rv=0", String(v.season_theme));
  // chỉ có `to` ở quá khứ ⇒ 0
  await set("season.from", 0); await set("season.to", 20000101);
  v = await vars(); ck(Number(v.season_theme) === 0, "chỉ đặt to=20000101 (quá khứ) ⇒ rv=0", String(v.season_theme));
  // về "không giới hạn" ⇒ 1 lại
  await set("season.to", 0);
  v = await vars(); ck(Number(v.season_theme) === 1, "from=to=0 ⇒ không giới hạn ⇒ rv=1", String(v.season_theme));

  // theme 2 (Tết) đi cùng cơ chế
  await set("season.theme", 2, "season_theme");
  v = await vars(); ck(Number(v.season_theme) === 2, "theme=2 (Tết) ⇒ rv=2", String(v.season_theme));
  await set("season.from", 20990101);
  v = await vars(); ck(Number(v.season_theme) === 0, "theme=2 ngoài khung ngày ⇒ rv=0", String(v.season_theme));
  await set("season.from", 0);

  // density kẹp [0,120]
  ck(TUNE.clamp("season.density", 500) === 120, "clamp tính: density 500 ⇒ 120", String(TUNE.clamp("season.density", 500)));
  ck(TUNE.clamp("season.density", -5) === 0, "clamp tính: density -5 ⇒ 0", String(TUNE.clamp("season.density", -5)));
  ck((await set("season.density", 500)) === 400, "admin từ chối density 500 (ngoài max)");
  await set("season.density", 120, "season_density");
  v = await vars(); ck(Number(v.season_density) === 120, "density=120 ⇒ rv=120", String(v.season_density));
  await set("season.density", 0, "season_density");
  v = await vars(); ck(Number(v.season_density) === 0, "density=0 ⇒ rv=0 (không vẽ hạt)", String(v.season_density));
  await reset("season.density");
  v = await vars(); ck(Number(v.season_density) === 60, "reset ⇒ density về mặc định 60", String(v.season_density));

  // overlay
  ck((await set("season.overlay", 1, "season_overlay")) === 200 && Number((await vars()).season_overlay) === 1, "overlay=1 ⇒ rv season_overlay=1");
  ck((await set("season.overlay", 0, "season_overlay")) === 200 && Number((await vars()).season_overlay) === 0, "overlay=0 ⇒ rv season_overlay=0");

  // tắt hẳn ⇒ 0, không phụ thuộc khung ngày
  const sFrom = await set("season.from", ymdVn(-3)), sTo = await set("season.to", ymdVn(3)), sTheme = await set("season.theme", 0, "season_theme");
  v = await vars(); ck(Number(v.season_theme) === 0, "theme=0 dù đang trong khung ngày ⇒ rv=0", String(v.season_theme) + " (status " + sFrom + "/" + sTo + "/" + sTheme + ")");

  console.log("TỔNG: " + pass + " PASS / " + fail + " FAIL");
  H.pass = pass; H.fail = fail; await H.finish();
})().catch((e) => { console.error(e); process.exit(2); });
