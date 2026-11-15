// T262 — deploy/ops/revoke_dupes.js trên nhân vật giả (DB test): dry-run không ghi, apply chỉ trừ phần chứng minh được,
// từ chối khi không chứng minh / online / trừ quá, không xoá nhân vật, đồ khác nguyên vẹn.
// Chạy: MOCK_PORT=53729 PGDATABASE=ninja_test node work/tools/tests/t262_revoke.js
const path = require("path");
const fs = require("fs");
const os = require("os");
const { spawnSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));
const WSC = require(path.join(__dirname, "../ws_client"));
const H = new Harness({ schema: PORTS.schema("t262r", process.env.T262R_SCHEMA), mockPort: PORTS.mockPort(63, "T262R_MOCK_PORT"), adminPort: PORTS.adminPort(63, "T262R_ADMIN_PORT") });
const pg = (t, p) => sql(t, p, H.schema);
const check = (n, c, d) => H.check(n, c, d);
const SCRIPT = path.join(__dirname, "../../deploy/ops/revoke_dupes.js");
const run = (extra) => spawnSync("node", [SCRIPT, "--schema", H.schema, "--backup-dir", BK].concat(extra), { env: Object.assign({}, process.env, { PGDATABASE: PORTS.testDatabase() }), encoding: "utf8" });
let BK;
(async () => {
  console.log("== t262_revoke: schema " + H.schema);
  await H.prepare(); await H.startMock();
  BK = fs.mkdtempSync(path.join(os.tmpdir(), "t262bk-"));
  try {
    const u = "t262r" + Date.now() % 1e7;
    const reg = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, "pw" + u]) })).json();
    const A = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
    await A.ask("Login", [reg[0], reg[1], 1]); await A.ask("PlayerInfo", []); A.close();
    await new Promise((r) => setTimeout(r, 500));
    const cid = Number((await pg("SELECT id FROM characters ORDER BY id DESC LIMIT 1"))[0].id);
    // dựng: tool 150007 giữ 18 (ledger: 15 từ MailGet hợp lệ + 3 từ FiveStar lỗi... giả lập thêm giữ-vượt-ledger 0), tool 150008 giữ 1 (ledger 1), item 10020 giữ 50 (ledger 20 ⇒ dư 30)
    await pg("UPDATE characters SET data = jsonb_set(data,'{tools}', $2::jsonb), online_at = NULL, last_seen_at = now() - interval '1 day' WHERE id=$1", [cid, JSON.stringify({ 150007: 18, 150008: 1 })]);
    await pg("DELETE FROM ledger WHERE character_id=$1 AND kind IN ('tool','item')", [cid]);
    await pg("DELETE FROM character_items WHERE character_id=$1 AND item_id=10020", [cid]);
    await pg("INSERT INTO character_items (character_id,item_id,amount) VALUES ($1,10020,50)", [cid]);
    const L = (cmd, kind, ref, d) => pg("INSERT INTO ledger (character_id,cmd,kind,ref_id,delta,before,after) VALUES ($1,$2,$3,$4,$5,0,$5)", [cid, cmd, kind, ref, d]);
    await L("MailGet", "tool", 150007, 10); await L("FiveStar", "tool", 150007, 3); await L("FiveStar", "tool", 150007, 5);
    await L("MailGet", "tool", 150008, 1); await L("MailGet", "item", 10020, 20);
    const state = async () => ({ tools: (await pg("SELECT data->'tools' t, name FROM characters WHERE id=$1", [cid]))[0], it: (await pg("SELECT amount FROM character_items WHERE character_id=$1 AND item_id=10020", [cid]))[0].amount });
    const s0 = JSON.stringify(await state());
    let r = run(["--char", String(cid), "--cmd", "FiveStar", "tool:150007:8"]);
    check("dry-run in kế hoạch, mặc định không ghi", r.status === 0 && /DRY-RUN/.test(r.stdout) && JSON.stringify(await state()) === s0, r.stdout + r.stderr);
    r = run(["--char", String(cid), "tool:150007:1"]);
    check("không --cmd + giữ=ledger ⇒ từ chối (không chứng minh được)", r.status === 2 && JSON.stringify(await state()) === s0, r.stderr);
    r = run(["--char", String(cid), "--cmd", "FiveStar", "tool:150007:9"]);
    check("trừ 9 > chứng minh 8 ⇒ từ chối", r.status === 2 && JSON.stringify(await state()) === s0, r.stderr);
    r = run(["--char", String(cid), "--cmd", "FiveStar", "tool:150007:8", "tool:150008:1"]);
    check("một mục sai ⇒ từ chối CẢ lô (150008 không chứng minh)", r.status === 2 && JSON.stringify(await state()) === s0, r.stderr);
    await pg("UPDATE characters SET online_at = now() WHERE id=$1", [cid]);
    r = run(["--char", String(cid), "--cmd", "FiveStar", "tool:150007:8", "--apply"]);
    check("online ⇒ từ chối --apply", r.status === 2 && /online/.test(r.stderr) && JSON.stringify(await state()) === s0, r.stderr);
    await pg("UPDATE characters SET online_at = NULL WHERE id=$1", [cid]);
    r = run(["--char", String(cid), "--cmd", "FiveStar", "tool:150007:8", "item:10020:30", "--apply"]);
    const s1 = await state();
    check("apply: 150007 18→10, item 10020 50→20; 150008 nguyên; nhân vật còn", r.status === 0 && s1.tools.t["150007"] === 10 && s1.tools.t["150008"] === 1 && s1.it === 20 && !!s1.tools, r.stdout + r.stderr + JSON.stringify(s1));
    check("có file sao lưu JSON", fs.readdirSync(BK).some((f) => /^backup_char\d+_\d+\.json$/.test(f)), fs.readdirSync(BK).join());
    check("ghi ledger revoke_dupes (admin)", Number((await pg("SELECT COUNT(*) n FROM ledger WHERE character_id=$1 AND cmd='revoke_dupes' AND source='admin'", [cid]))[0].n) === 2, "");
    r = run(["--char", String(cid), "--cmd", "FiveStar", "tool:150007:8", "--apply"]);
    check("chạy lại: ledger đã tính phần trừ ⇒ từ chối (không trừ 2 lần)", r.status === 2, r.stderr + r.stdout);
  } catch (e) { check("không ngoại lệ", false, String((e && e.stack) || e)); }
  finally { await H.finish(); }
})();
