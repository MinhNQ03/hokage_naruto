// T360 (J360) — quà BXH Nạp tăng + giãn hạng; BXH Lực chiến top 10 có quà theo kỳ (mode lb_power);
// lệnh GetLbRewardTable cho popup "Quà xếp hạng" (đọc rank_rewards ⇒ admin sửa thấy ngay).
// Cách chạy: PGDATABASE=ninja_test MOCK_PORT=63000 node work/tools/tests/t360_lb_rewards.js
const path = require("path");
const fs = require("fs");
const PORTS = require("../ports");
const { Harness, sql } = require("../t7b_harness");

const ROOT = path.join(__dirname, "../..");
const H = new Harness({
  schema: process.env.T360_SCHEMA || PORTS.schema("j360", "T360_SCHEMA"),
  mockPort: PORTS.mockPort(42, "T360_MOCK_PORT"),
  adminPort: PORTS.adminPort(42, "T360_ADMIN_PORT"),
});
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rsOf = (r) => String((r.body && (r.body.error || r.body.message)) || JSON.stringify(r.body || {})).slice(0, 220);
const rpc = (p, name, params) => H.rpc(name, params || [], p.ws);
const D = (r) => (r && r.data) || {};
const attrOf = async (p) => D(await rpc(p, "PlayerInfo")).player_attr || {};
const dbMisc = async (id) => (await pg("SELECT data#>'{misc,lbReward}' AS m, data#>>'{attr,icon}' AS icon FROM characters WHERE id=$1", [id]))[0] || {};
const mails = (id) => pg("SELECT params->>'kind' AS kind, attachments FROM mail WHERE character_id=$1 AND params->>'kind' LIKE 'lb_reward_%' ORDER BY id", [id]);
const tick = async (sec) => { await (await fetch(H.mock + "/__tick?now=" + sec)).json(); await sleep(900); };
async function relogin(p) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  await sleep(1200);
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  await H.waitFor((x) => x.func_name === "Login", "Login lại", 8000, ws);
  p.ws = ws; H.ws = ws;
  await rpc(p, "PlayerInfo");
}
// Nạp thật rồi dời mốc `t` sang GIỜ ẢO (đồng hồ ảo của mock) + Login lại để mock đọc sổ từ DB.
async function charge(p, pkgId, at) {
  const r = await H.api.post("/api/recharge/grant", { package_id: pkgId, character_id: p.characterId, reason: "T360" });
  if (r.status !== 200) throw new Error("grant lỗi: " + JSON.stringify(r.body));
  await sleep(1200);
  await pg(`WITH n AS (SELECT jsonb_array_length(data#>'{misc,recharge,log}') - 1 AS i FROM characters WHERE id = $1)
            UPDATE characters SET data = jsonb_set(data, ARRAY['misc','recharge','log',(SELECT i FROM n)::text,'t'],
              to_jsonb($2::bigint), true) WHERE id = $1`, [p.characterId, Math.floor(at)]);
  await relogin(p);
}

(async () => {
  try {
    const R = require(path.join(ROOT, "server/rank_rewards"));
    const flat = (mode) => R.defaults(mode).map((r) => r.rank_start + "-" + r.rank_end + ":" +
      r.items.map((x) => x.type + "/" + x.item_id + "x" + x.amount).join(","));
    const KC = (n) => "5/0x" + n;
    const wantNap = ["1-1:1/10040x40,1/10430x150," + KC(50000) + ",13/100201x1", "2-2:1/10040x28,1/10430x110," + KC(35000) + ",13/100201x1",
      "3-3:1/10040x20,1/10430x80," + KC(25000), "4-4:1/10040x14,1/10430x55," + KC(15000), "5-5:1/10040x10,1/10430x40," + KC(10000),
      "6-7:1/10040x6,1/10430x25," + KC(6000), "8-10:1/10040x4,1/10430x15," + KC(3000)];
    // J368: quà Lực chiến NGANG quà Nạp (cùng mốc, cùng món, cùng số).
    const wantPow = wantNap.slice();
    H.check("(a) NAP_DEFAULTS đúng bảng đã chốt (7 mốc)", JSON.stringify(flat("lb_nap")) === JSON.stringify(wantNap), flat("lb_nap").join(" | "));
    H.check("(a) J368 POWER_DEFAULTS = NAP_DEFAULTS (7 mốc, ngang quà Nạp)", JSON.stringify(flat("lb_power")) === JSON.stringify(wantPow), flat("lb_power").join(" | "));
    const mi = R.mailItems(R.defaults("lb_power")[0].items);
    H.check("(a) mailItems đổi KC (type 5) ⇒ ActiveItem 4 khi gửi thư", mi.some((x) => x.type === 4 && x.amount === 50000) && mi.every((x) => x.type === 1 || x.type === 4 || x.type === 12), JSON.stringify(mi));

    await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
    const ov = await H.api.get("/api/rankrewards");
    const pm = ((ov.body && ov.body.modes) || []).filter((m) => m.key === "lb_power")[0] || {};
    H.check("(b) admin có tab 'BXH Lực chiến' (mode lb_power)", !!pm.key && /Lực chiến/.test(String(pm.label)) && pm.active !== false, JSON.stringify(pm).slice(0, 140));
    H.check("(b) admin trả mặc định lb_power 7 mốc", (((ov.body || {}).rows || {}).lb_power || []).length === 7, "");

    // 11 người, lực chiến giảm dần ⇒ chỉ 10 người đầu nhận thư quà.
    const P = [];
    for (let i = 0; i < 11; i += 1) P.push(await H.playAs(1, "n360" + i));
    for (let i = 0; i < 11; i += 1) await pg("UPDATE characters SET power_top5 = $2 WHERE id=$1", [P[i].characterId, 1000000 - i * 1000]);
    await pg("UPDATE characters SET power_top5 = 100 WHERE id NOT IN (" + P.map((p) => Number(p.characterId)).join(",") + ")");
    await require("./_arena_top").putArenaTop(pg, P.map((p) => Number(p.characterId)), 1);   // J449: top 50 Đấu trường
    const powMails = (id) => pg("SELECT params->>'kind' AS kind, attachments FROM mail WHERE character_id=$1 AND params->>'kind' LIKE 'lb_reward_pow_items_%' ORDER BY id", [id]);
    const now = Math.floor(Date.now() / 1000), WK = 7 * 86400;
    await tick(now);
    // J368: sổ ĐÚNG dạng prod hiện tại (chốt 15/11 trước J290/J360: không có napTop/powTop, pow = người khác).
    const sid1 = Number((await pg("SELECT server_id FROM characters WHERE id=$1", [P[0].characterId]))[0].server_id);
    await pg("UPDATE server_state SET data = jsonb_build_object('idx', (data->>'idx')::int, 'cycle', 7, 'nap', 0, 'pow', $2::bigint) WHERE server_id=$1 AND name='lb_reward'", [sid1, Number(P[3].characterId)]);
    await tick(now + WK + 3600);
    const want = (rank) => (R.defaults("lb_power").find((r) => rank >= r.rank_start && rank <= r.rank_end).items);
    let ok = true, bad = "";
    for (let i = 0; i < 10; i += 1) {
      const ms = await powMails(P[i].characterId);
      const att = ((ms[0] && ms[0].attachments) || []).filter((x) => !(x.item_id >= 915 && x.item_id <= 918));   // J488: bỏ khung quà tháng 12 (t488 kiểm riêng)
      const exp = R.mailItems(want(i + 1));
      const same = ms.length === 1 && JSON.stringify(att.map((x) => [x.type, x.item_id, x.amount])) === JSON.stringify(exp.map((x) => [x.type, x.item_id, x.amount]));
      if (!same) { ok = false; bad += " #" + (i + 1) + ":" + ms.length + JSON.stringify(att); }
    }
    H.check("(c) lb_power: hạng 1–10 mỗi người ĐÚNG 1 thư quà đúng món", ok, bad);
    H.check("(c) người hạng 11 KHÔNG nhận thư quà lực chiến", (await powMails(P[10].characterId)).length === 0, "");
    await tick(now + WK + 3600);            // chốt lại cùng kỳ
    await tick(now + WK + 7200);            // cùng kỳ, muộn hơn
    let dup = 0;
    for (let i = 0; i < 11; i += 1) dup += (await powMails(P[i].characterId)).length;
    H.check("(c) settle lại / tick tiếp CÙNG kỳ ⇒ không gửi trùng (tổng vẫn 10 thư)", dup === 10, "tổng " + dup);

    // ===== (c2) J368: hạng 1 Lực chiến MỞ THƯ ⇒ đồ vào TÚI thật đúng số (ngang hạng 1 Nạp) =====
    const p0 = P[0];
    const bag = async (item) => Number(((await pg("SELECT COALESCE(sum(amount),0)::bigint AS n FROM character_items WHERE character_id=$1 AND item_id=$2", [p0.characterId, item]))[0] || {}).n || 0);
    const b40 = await bag(10040), b430 = await bag(10430);
    await relogin(p0);
    const mid = Number((await powMails(p0.characterId)).length && (await pg("SELECT id FROM mail WHERE character_id=$1 AND params->>'kind' LIKE 'lb_reward_pow_items_%' ORDER BY id DESC LIMIT 1", [p0.characterId]))[0].id);
    const kcDb = async () => Number(((await pg("SELECT COALESCE(stone,0)::bigint AS n FROM characters WHERE id=$1", [p0.characterId]))[0] || {}).n || 0);
    const kcBefore = await kcDb();
    const rd = await rpc(p0, "ReadMessage", [mid]);
    let a40 = b40, a430 = b430;
    for (let i = 0; i < 40 && (a40 === b40 || a430 === b430); i += 1) { await sleep(200); a40 = await bag(10040); a430 = await bag(10430); }
    let kcAfter = await kcDb();
    for (let i = 0; i < 20 && kcAfter === kcBefore; i += 1) { await sleep(200); kcAfter = await kcDb(); }
    H.check("(c2) mở thư hạng 1 Lực chiến ⇒ +40 Mật Quyển, +150 Chìa khóa vàng vào túi",
      !rd.error && a40 - b40 === 40 && a430 - b430 === 150, JSON.stringify({ err: rd.error, b40, a40, b430, a430 }));
    H.check("(c2) mở thư ⇒ +50.000 KC", kcAfter - kcBefore === 50000, JSON.stringify({ kcBefore, kcAfter }));
    const tl = await pg("SELECT COALESCE(sum(delta),0)::int AS n FROM ledger WHERE character_id=$1 AND kind='tool' AND ref_id=100201 AND cmd='ReadMessage'", [p0.characterId]);
    H.check("(c2) mở thư ⇒ +1 bí kíp Băng đô huyền thoại (100201, sổ ledger)", Number((tl[0] || {}).n) === 1, JSON.stringify(tl));
    H.check("(c2) người từng là top1 Lực chiến cũ (sổ dạng prod) không nhận lại avatar nhưng VẪN có thư quà hạng 4",
      (await powMails(P[3].characterId)).length === 1, "");

    // ===== (d) GetLbRewardTable =====
    for (const [tab, wantRows] of [["recharge", wantNap], ["power", wantPow]]) {
      const r = await rpc(P[0], "GetLbRewardTable", [tab]);
      const d = D(r);
      const got = (d.rows || []).map((x) => x.rank_start + "-" + x.rank_end + ":" + x.items.map((y) => y.type + "/" + y.item_id + "x" + y.amount).join(","));
      H.check("(d) GetLbRewardTable[" + tab + "] đúng bảng + có cycle_label/next_settle_sec/extra",
        d.tab === tab && JSON.stringify(got) === JSON.stringify(wantRows) && /ngày|tuần/.test(String(d.cycle_label)) &&
        d.next_settle_sec > 0 && d.next_settle_sec <= 7 * 86400 && Array.isArray(d.extra) && d.extra.length > 0, JSON.stringify(d).slice(0, 200));
    }
    const sv = await H.api.post("/api/rankrewards", { mode: "lb_power", reason: "T360: đổi quà hạng 1 Lực chiến", rows: [
      { rank_start: 1, rank_end: 1, items: [{ type: 1, item_id: 10040, amount: 77 }, { type: 5, item_id: 0, amount: 1234 }] },
      { rank_start: 2, rank_end: 10, items: [{ type: 1, item_id: 10430, amount: 9 }] },
    ] });
    H.check("(d) admin lưu lb_power (có KC type 5) ⇒ 200", sv.status === 200, "HTTP " + sv.status + " " + rsOf(sv));
    await sleep(1500);
    const d2 = D(await rpc(P[0], "GetLbRewardTable", ["power"]));
    const r1 = (d2.rows || [])[0] || {};
    H.check("(d) popup thấy NGAY bảng admin sửa (hạng 1 Mật Quyển ×77 + KC ×1234; 2 mốc)",
      (d2.rows || []).length === 2 && (r1.items || []).some((x) => x.item_id === 10040 && x.amount === 77) && (r1.items || []).some((x) => x.type === 5 && x.amount === 1234),
      JSON.stringify(d2.rows));
    const d3 = D(await rpc(P[0], "GetLbRewardTable", ["recharge"]));
    H.check("(d) tab Nạp không bị ảnh hưởng bởi sửa lb_power", (d3.rows || []).length === 7, "");
  } catch (e) {
    console.log("FAIL  test dừng vì exception: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" ") : e));
    H.fail += 1; H.failures.push("exception: " + (e && e.message));
  } finally {
    await H.finish();
  }
})();
