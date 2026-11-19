"use strict";
// J324 — cổng phát hành Huyết Nguyệt: coboss.enabled mặc định 0 ⇒ mọi lệnh CoBoss* bị từ chối, Info báo closed, RuleVars cb_enabled=0.
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase();
const SCHEMA = PORTS.schema("j324", process.env.T324_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness } = require("../t7b_harness");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT) || 54180, adminPort: PORTS.adminPort(0, "T324_ADMIN_PORT") });
let pass = 0, fail = 0;
const ck = (ok, m, d) => { console.log((ok ? "PASS  " : "FAIL  ") + m + (d === undefined ? "" : " — " + d)); ok ? pass++ : fail++; };
(async () => {
  await H.prepare(); await H.startMock({ COBOSS_GATE_TEST: "1" }); await H.startAdmin({ COBOSS_GATE_TEST: "1" }); await H.loginAdmin();
  const p = await H.playAs(1, "j324g" + Date.now().toString(36).slice(-5));
  const info = await H.rpc("CoBossInfo", [], p.ws);
  ck(info && info.data && info.data.closed === 1, "CoBossInfo báo closed khi tắt", JSON.stringify(info && info.data));
  for (const c of ["CoBossCreate", "CoBossList", "CoBossJoin", "CoBossQuick", "CoBossRank"]) {
    const r = await H.rpc(c, [1], p.ws);
    ck(!!(r && r.error), c + " bị từ chối khi tắt", JSON.stringify((r && r.error) || r).slice(0, 80));
  }
  const rv = await H.rpc("RuleVars", [], p.ws);
  ck(rv && rv.data && Number((rv.data.vars || rv.data).cb_enabled) === 0, "RuleVars cb_enabled = 0");
  const s = await H.api.post("/api/tunables", { key: "coboss.enabled", value: 1, reason: "J324 mở" });
  await new Promise((r) => setTimeout(r, 500));
  const i2 = await H.rpc("CoBossInfo", [], p.ws);
  ck(s.status === 200 && !(i2 && i2.data && i2.data.closed) && /cấp/.test(JSON.stringify(i2 && i2.error)), "bật tunable ⇒ hết closed (còn luật cấp 40)", JSON.stringify(i2).slice(0, 90));
  console.log("TỔNG: " + pass + " PASS / " + fail + " FAIL");
  H.pass = pass; H.fail = fail; await H.finish();
})().catch((e) => { console.error(e); process.exit(2); });
