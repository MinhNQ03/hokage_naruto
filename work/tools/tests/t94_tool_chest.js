// T94/J129 — Rương Nhẫn cụ (item_type 12) bốc sai bể:
//  (a) 200 lần dùng 1 rương 11020 (bể chính 52002) ⇒ có cả q3 + q4, tỉ lệ q4 5%–25% (~12%).
//  (b) dùng 10 rương 11020 ⇒ đúng 10 món, mỗi lượt 10 rương có ≥1 món q4 (bể bảo đảm 52005 ở lượt thứ 10).
//  (c) 10 rương 11030 ⇒ 10 món, không lỗi boxMissing, toàn q4; 300 lượt 11030 ⇒ có 130201 + 160201
//      (2 dòng người dùng xác nhận 11/11, ConfigData thiếu — hằng số ở state.js).
//  (d) 11020 KHÔNG bao giờ ra 130201/160201. Delta túi == items trả về.
// Cách chạy: MOCK_PORT=53729 PGDATABASE=ninja_test node work/tools/tests/t94_tool_chest.js
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));
const WSC = require(path.join(__dirname, "../ws_client"));

const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const H = new Harness({ schema: PORTS.schema("t94", process.env.T94_SCHEMA), mockPort: PORTS.mockPort(94, "T94_MOCK_PORT"), adminPort: PORTS.adminPort(94, "T94_ADMIN_PORT") });
const pg = (text, params) => sql(text, params, H.schema);
const D = (r) => (r && r.data) || {};
const RUNG4 = 11020;  // Rương Nhẫn cụ cao cấp: merge_id 52002 (bể chính), add_exp 52005 (bể bảo đảm)
const RUNG5 = 11030;  // Rương Nhẫn cụ huyền thoại: merge_id 52003, add_exp 0 ⇒ chỉ có bể chính
const EXTRA = [130201, 160201]; // Giày/Dây chuyền truyền thuyết — chỉ bể 52003
const check = (name, cond, detail) => H.check(name, cond, detail);
const QUAL = {};
for (const r of CONF.ninja_tool) QUAL[Number(r.id)] = Number(r.quality);

async function newPlayer(tag) {
  const u = "t94" + tag + Date.now() % 1e7, pw = "pw" + u;
  const reg = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, pw]) })).json();
  const c = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
  const r = await c.ask("Login", [reg[0], reg[1], 1]);
  if (r && r.error) throw new Error("Login lỗi: " + JSON.stringify(r.error));
  c.pid = Number(D(r).player_id); c.reg = reg;
  await c.ask("PlayerInfo", []);
  return c;
}
async function relogin(c) {
  c.close();
  const n = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
  const r = await n.ask("Login", [c.reg[0], c.reg[1], 1]);
  if (r && r.error) throw new Error("Login lại lỗi: " + JSON.stringify(r.error));
  n.reg = c.reg; n.pid = c.pid;
  await n.ask("PlayerInfo", []);
  return n;
}
function addMail(cid, m) {
  return pg("INSERT INTO mail (character_id, title, body, attachments, message_type, send_name, box_id, params, source) " +
    "VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8::jsonb,$9) RETURNING id",
    [cid, m.title || "", m.body || "", JSON.stringify(m.attachments || []), m.message_type || 3,
      m.send_name || "Hệ thống", m.box_id || 0, JSON.stringify(m.params || {}), m.source || "t94"]);
}
async function mails(c) { return (D(await c.ask("MessageInfo", [])).messages) || []; }
const bag = async (c) => D(await c.ask("BagInfo", []));
// BagInfo: `items` (item_id), `equip` (equip_id), `ninja_tools` (ninja_tool_id) — box_drop type 13
// grant vào S.tools nên phải gộp cả 3 danh sách mới so được delta túi.
function bagMap(b) {
  const m = {};
  for (const [src, key] of [[b.items, "item_id"], [b.equip, "equip_id"], [b.ninja_tools, "ninja_tool_id"]]) {
    const rows = Array.isArray(src) ? src : Object.keys(src || {}).map((k) => src[k]);
    for (const row of rows) { const id = Number(row[key]); m[id] = (m[id] || 0) + (Number(row.amount) || 0); }
  }
  return m;
}
function addOut(map, r) { const id = Number(r.item_id); map[id] = (map[id] || 0) + (Number(r.amount) || 1); }
function mapDiff(after, before) {
  const d = {};
  for (const id of new Set([...Object.keys(after), ...Object.keys(before)])) {
    const n = (after[id] || 0) - (before[id] || 0);
    if (n) d[id] = n;
  }
  return d;
}
// Một lượt UseItem [id,0,count]: trả items + so delta túi với items (delta túi PHẢI == items).
async function use(c, id, count, tag) {
  const before = bagMap(await bag(c));
  const r = await c.ask("UseItem", [id, 0, count]);
  const items = D(r).items || [];
  const after = bagMap(await bag(c));
  const delta = mapDiff(after, before), want = {};
  items.forEach((x) => addOut(want, x));
  want[id] = (want[id] || 0) - count;   // rương bị tiêu: túi giảm đúng count
  if (!want[id]) delete want[id];
  const same = JSON.stringify(sortObj(delta)) === JSON.stringify(sortObj(want));
  check(tag + ": delta túi == items trả về", !r.error && same, r.error ? JSON.stringify(r.error) + " items=" + items.length : "delta=" + JSON.stringify(sortObj(delta)).slice(0, 120));
  return { error: r.error, items };
}
function sortObj(o) { const r = {}; for (const k of Object.keys(o).sort((a, b) => Number(a) - Number(b))) r[k] = o[k]; return r; }

(async () => {
  console.log("== t94_tool_chest: mock " + H.mockPort + " · schema " + H.schema);
  await H.prepare();
  await H.startMock();
  let A;
  const out4 = [], out5 = [];
  try {
    A = await newPlayer("a");
    const cid = A.pid;
    await addMail(cid, { attachments: [{ type: 1, item_id: RUNG4, amount: 420 }, { type: 1, item_id: RUNG5, amount: 520 }], params: { kind: "t94_boxes" } });
    A = await relogin(A);
    const boxMail = (await mails(A)).find((m) => { try { return JSON.parse(m.params).kind === "t94_boxes"; } catch (e) { return false; } });
    if (boxMail) await A.ask("ReadMessage", [Number(boxMail.id)]);

    // ---------- (a) 200 lần dùng 1 rương 11020 ----------
    for (let i = 0; i < 200; i++) {
      const r = await A.ask("UseItem", [RUNG4, 0, 1]);
      if (r.error) { check("(a) lượt " + i + " không lỗi", false, JSON.stringify(r.error)); break; }
      out4.push(...(D(r).items || []));
    }
    const qa = out4.map((x) => QUAL[Number(x.item_id)] || 0);
    const q3 = qa.filter((q) => q === 3).length, q4 = qa.filter((q) => q === 4).length;
    const rate = out4.length ? q4 / out4.length : 0;
    check("(a) 200 lượt 11020 ra " + out4.length + " món", out4.length === 200, "=" + out4.length);
    check("(a) có đồ quality 3 (bể chính 52002)", q3 > 0, "q3=" + q3);
    check("(a) có đồ quality 4 (bể bảo đảm 52005)", q4 > 0, "q4=" + q4);
    check("(a) tỉ lệ q4 trong 5%–25%", rate >= 0.05 && rate <= 0.25, (rate * 100).toFixed(1) + "% q4=" + q4 + "/" + out4.length);
    check("(d) 11020 không ra 130201/160201", !out4.some((x) => EXTRA.includes(Number(x.item_id))),
      JSON.stringify(out4.filter((x) => EXTRA.includes(Number(x.item_id))).slice(0, 3)));

    // ---------- (b) 20 lần dùng 10 rương 11020 ----------
    let bOk = true, bBad = [];
    for (let i = 0; i < 20; i++) {
      const r = await A.ask("UseItem", [RUNG4, 0, 10]);
      const items = D(r).items || [];
      const qs = items.map((x) => QUAL[Number(x.item_id)] || 0);
      if (r.error || items.length !== 10 || qs.filter((q) => q === 4).length < 1) {
        bOk = false; bBad.push("lần " + i + ": " + (r.error ? JSON.stringify(r.error) : items.length + " món/" + qs.filter((q) => q === 4).length + " q4"));
      }
      if (i === 0) await use(A, RUNG4, 10, "(b) lần 0");
    }
    check("(b) 20 lần dùng 10 rương 11020: đều 10 món + ≥1 q4", bOk, bBad.slice(0, 3).join("; "));

    // ---------- (c) 11030: 10 rương 1 lượt, rồi 300 lượt ----------
    const c10 = await use(A, RUNG5, 10, "(c) 10 rương 11030");
    const qc = c10.items.map((x) => QUAL[Number(x.item_id)] || 0);
    check("(c) 10 rương 11030: 10 món, không lỗi", !c10.error && c10.items.length === 10, c10.error ? JSON.stringify(c10.error) : "=" + c10.items.length);
    check("(c) 10 rương 11030: chỉ q3/q4 (15/11: có xanh dương)", qc.length > 0 && qc.every((q) => q === 3 || q === 4), JSON.stringify(qc));
    // 16/11: bảo hiểm như rương cao cấp (add_exp 52005) — lượt thứ 10 của "Mở 10" rút bể chỉ tím (g52003).
    check("(c) 10 rương 11030: lượt thứ 10 là TÍM (bảo hiểm như rương cao cấp)", qc.length === 10 && qc[9] === 4, JSON.stringify(qc));
    let noPurple = 0;
    for (let i = 0; i < 20; i++) {
      const r = await use(A, RUNG5, 10, "(c) Mở 10 lần " + i);
      if (!r.error && !(r.items || []).some((x) => QUAL[Number(x.item_id)] === 4)) noPurple++;
    }
    check("(c) 20 lần Mở 10 rương 11030: lần nào cũng có ≥1 tím", noPurple === 0, "không tím=" + noPurple);
    out5.push(...c10.items);
    for (let i = 0; i < 30; i++) {
      const r = await A.ask("UseItem", [RUNG5, 0, 10]);
      if (r.error) { check("(c) lượt 11030 thứ " + i + " không lỗi", false, JSON.stringify(r.error)); break; }
      out5.push(...(D(r).items || []));
    }
    const seen = new Set(out5.map((x) => Number(x.item_id)));
    check("(c) 300 lượt 11030 ra 130201", seen.has(130201), "seen=" + seen.size + " ids");
    check("(c) 300 lượt 11030 ra 160201", seen.has(160201), "seen=" + seen.size + " ids");
    check("(c) 11030 trên 310 món: có cả q3 lẫn q4, không q khác", out5.some((x) => QUAL[Number(x.item_id)] === 3) && out5.some((x) => QUAL[Number(x.item_id)] === 4) && out5.every((x) => [3, 4].includes(QUAL[Number(x.item_id)])), "q=" + JSON.stringify([...new Set(out5.map((x) => QUAL[Number(x.item_id)] || 0))]));
  } catch (e) {
    check("không có ngoại lệ khi chạy", false, String((e && e.message) || e));
  } finally {
    try { if (A) A.close(); } catch (e) { /* đã đóng */ }
    await H.finish();
  }
})();
