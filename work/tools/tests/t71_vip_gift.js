// T71 / J123 — QUÀ VIP phải theo CẤP VIP HIỆN TẠI (bug người dùng 2026-11-10: mở mục quà nạp lần
// đầu đã hiện quà VIP 5).
//
// Luật người dùng chốt: bậc quà = bậc LỚN NHẤT trong [5,9,11,13] ≤ vip hiện tại mà CHƯA nhận; chưa
// nhận ⇒ nút Nhận, nhận đúng nội dung rương box_drop của bậc; đã nhận hết bậc ≤ vip ⇒ hiện bậc hiện
// tại trạng thái "Đã nhận"; lên VIP ⇒ hiện bậc tiếp theo. Chưa nhận quà nạp đầu ⇒ vẫn hiện quà nạp
// đầu (global_var.FIRST_RECHARGE_ID). Bậc + trạng thái do SERVER trả (lệnh `VipGiftInfo`,
// work/server/recharge_gifts.js vipGiftState) — client không tự suy. Mọi số đọc từ ConfigData.
//
// Chạy tay (cổng/schema riêng của job):
//   MOCK_PORT=53723 PGDATABASE=ninja_test T71_SCHEMA=j123 node work/tools/tests/t71_vip_gift.js
const path = require("path");
const PORTS = require("../ports");
const { Harness, sql } = require("../t7b_harness");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const H = new Harness({
  schema: process.env.T71_SCHEMA || PORTS.schema("t71"),
  mockPort: PORTS.mockPort(71, "T71_MOCK_PORT"),
});

const GV = {};
for (const r of CONF.global_var) GV[r.k] = r.v_string;
const BOX_ROWS = {};
for (const r of CONF.box_drop) (BOX_ROWS[Number(r.box_id)] = BOX_ROWS[Number(r.box_id)] || []).push(r);
const BOX = { 5: Number(GV.VIP_5_BOX), 9: Number(GV.VIP_9_BOX), 11: Number(GV.VIP_11_BOX), 13: Number(GV.VIP_13_BOX) };
const FIRST = Number(GV.FIRST_RECHARGE_ID);
const TYPE_FIELD = { 4: "gold", 5: "stone", 10: "sp" }; // BOXDROPTYPE: 4 vàng, 5 kim cương, 10 thể lực

const check = (ok, msg) => H.check(msg, !!ok);
const infoOf = async (ws) => ((await H.rpc("VipGiftInfo", [], ws)).data) || {};
const attrOf = async (ws) => ((await H.rpc("PlayerInfo", [], ws)).data.player_attr) || {};
const dailyOf = async (ws, k) => Number((await H.rpc("DailyGet", [k], ws)).data.value);
const snap = async (ws) => ({ attr: await attrOf(ws), items: await itemsOf(ws) });
async function itemsOf(ws) {
  const b = ((await H.rpc("BagInfo", [], ws)).data) || {};
  const out = {};
  for (const it of Object.values(b.items || {})) out[Number(it.item_id)] = Number(it.amount);
  return out;
}

// Ghi fixture vào characters.data (nhân vật phải OFFLINE): {"attr,vip_lv": "9::int"} ...
async function patchData(id, patches) {
  // vip_lv/gold/... là CỘT của characters (db/characters.js:29); attr extras + misc ở data jsonb.
  const p = patches || {};
  const vals = [id];
  const sets = [];
  for (const k of Object.keys(p.cols || {})) { vals.push(p.cols[k]); sets.push(k + " = $" + vals.length); }
  const json = p.json || {};
  if (Object.keys(json).length) {
    let e = "COALESCE(data,'{}'::jsonb)";
    for (const k of Object.keys(json)) {
      const parts = k.split(",");
      // jsonb_set(..., true) không tạo được object cha còn thiếu ⇒ tạo trước.
      if (parts.length > 1) {
        e = "jsonb_set(" + e + ", '{" + parts[0] + "}', COALESCE(data->'" + parts[0] + "', '{}'::jsonb), true)";
      }
      e = "jsonb_set(" + e + ", '{" + k + "}', " + json[k] + ", true)";
    }
    sets.push("data = " + e);
  }
  const text = "UPDATE characters SET " + sets.join(", ") + " WHERE id = $1";
  try { await sql(text, vals, H.schema); } catch (e) { throw new Error("patchData lỗi: " + text + " ⇒ " + e.message); }
}

// Đóng socket, chờ nhân vật offline, ghi fixture, Login lại (state đọc từ DB).
async function relogin(p, patches) {
  p.ws.close();
  for (let i = 0; i < 100; i += 1) {
    const r = await sql("SELECT online_at FROM characters WHERE id = $1", [p.characterId], H.schema);
    if (r[0] && !r[0].online_at) break;
    await H.sleep(100);
  }
  if (patches) await patchData(p.characterId, patches);
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  const login = await H.waitFor((x) => x.func_name === "Login", "reply Login", 8000, ws);
  if (!login.data || !login.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(login.error || login));
  await H.rpc("PlayerInfo", [], ws);
  p.ws = ws;
  return ws;
}

// Túi/vàng/kim cương/thể lực phải tăng ĐÚNG từng dòng box_drop của rương, không thiếu không thừa.
function grantIssues(before, after, boxId) {
  const rows = BOX_ROWS[Number(boxId)] || [];
  const issues = [];
  for (const r of rows) {
    const f = TYPE_FIELD[Number(r.type)];
    if (f) {
      const d = Number(after.attr[f] || 0) - Number(before.attr[f] || 0);
      if (d !== Number(r.amount)) issues.push(f + " " + d + " ≠ " + r.amount);
      continue;
    }
    const id = Number(r.item_id);
    const d = Number(after.items[id] || 0) - Number(before.items[id] || 0);
    if (d !== Number(r.amount)) issues.push("item " + id + " " + d + " ≠ " + r.amount);
  }
  if (!rows.length) issues.push("box_drop[" + boxId + "] rỗng");
  return issues;
}

// Rương KHÔNG được trao: mọi dòng box_drop phải giữ nguyên.
function unchanged(before, after, boxId) {
  return (BOX_ROWS[Number(boxId)] || []).every((r) => {
    const f = TYPE_FIELD[Number(r.type)];
    if (f) return Number(after.attr[f] || 0) === Number(before.attr[f] || 0);
    const id = Number(r.item_id);
    return Number(after.items[id] || 0) === Number(before.items[id] || 0);
  });
}

const stateText = (s) => "tier " + s.tier + " state " + s.state + " (vip " + s.vip_lv + ")";

(async () => {
  console.log("== mock=" + H.mockPort + " schema=" + H.schema + " ==");
  await H.prepare();
  await H.startMock();

  // ================= A: tài khoản mới → VIP 9, đã nhận quà nạp đầu =================
  const A = await H.playAs(1, "t71a");
  let ws = A.ws;
  const s0 = await infoOf(ws);
  check(s0.first && Number(s0.first.claimed) === 0 && Number(s0.first.box) === FIRST,
    "(1) tài khoản mới: first.claimed=0 box=" + Number((s0.first || {}).box) + " ⇒ client vẫn mở quà nạp đầu " + FIRST);
  check(Array.isArray(s0.tiers) && s0.tiers.map((t) => Number(t.tier)).join(",") === "5,9,11,13" &&
    s0.tiers.every((t) => !t.claimed), "(1) server trả trạng thái TỪNG bậc: " + JSON.stringify(s0.tiers));

  ws = await relogin(A, { json: { "misc,recharge": "jsonb_build_object('count', 1)" }, cols: { vip_lv: 9 } });
  const f1 = await H.rpc("ReceiveFirstRecharge", [], ws);
  check(!f1.error && Number((await attrOf(ws)).had_recharge_gift) === 1,
    "(2) vip 9 + đã nạp: nhận quà nạp đầu OK, had_recharge_gift=1");
  const s9 = await infoOf(ws);
  check(Number(s9.tier) === 9 && Number(s9.state) === 1 && Number(s9.box) === BOX[9],
    "(2) vip 9, chưa nhận bậc nào ⇒ " + stateText(s9) + " box=" + Number(s9.box) + " (rương 9 = " + BOX[9] + ")");
  const b9 = await snap(ws);
  const r9 = await H.rpc("ReceiveVipGiftBag", [9], ws);
  const a9 = await snap(ws);
  check(!r9.error, "(2) nhận bậc 9 thành công: " + JSON.stringify(r9.error || {}));
  const i9 = grantIssues(b9, a9, BOX[9]);
  check(i9.length === 0, "(2) túi tăng ĐÚNG nội dung rương " + BOX[9] + " (" +
    (BOX_ROWS[BOX[9]] || []).map((r) => (TYPE_FIELD[Number(r.type)] || "item " + r.item_id) + "×" + r.amount).join(", ") +
    "): " + (i9.join("; ") || "khớp"));
  check((await dailyOf(ws, "VIP_GIFTBAG_9")) === 1, "(2) DailyGet VIP_GIFTBAG_9 = 1 (icon cập nhật)");
  const again = await H.rpc("ReceiveVipGiftBag", [9], ws);
  check(!!again.error, "(2) nhận lại bậc 9 = BỊ TỪ CHỐI: " + (((again.error || {}).msg) || ""));
  const s9b = await infoOf(ws);
  check(Number(s9b.tier) === 5 && Number(s9b.state) === 1 && s9b.tiers.find((t) => Number(t.tier) === 9).claimed === true,
    "(2) nhận 9 xong ⇒ bậc 5 (chưa nhận, ≤ vip) là bậc hiển thị: " + stateText(s9b));

  // ================= B: vip 11, bậc 9 CHƯA nhận =================
  const B = await H.playAs(1, "t71b");
  let wb = await relogin(B, { json: { "misc,recharge": "jsonb_build_object('count', 1)" } });
  wb = await relogin(B, { cols: { vip_lv: 11 } });
  await H.rpc("ReceiveFirstRecharge", [], wb);
  const s11 = await infoOf(wb);
  check(Number(s11.tier) === 11 && Number(s11.state) === 1,
    "(3) vip 11, bậc 9 CHƯA nhận ⇒ vẫn hiện bậc lớn nhất chưa nhận ≤ vip = 11: " + stateText(s11) + " (không phải 9)");
  const b11 = await snap(wb);
  const r11 = await H.rpc("ReceiveVipGiftBag", [11], wb);
  const a11 = await snap(wb);
  check(!r11.error, "(3) nhận bậc 11 dù bậc 9 chưa nhận = OK (bỏ luật 'phải nhận bậc thấp trước'): " +
    JSON.stringify(r11.error || {}));
  const i11 = grantIssues(b11, a11, BOX[11]);
  check(i11.length === 0, "(3) túi tăng đúng nội dung rương " + BOX[11] + ": " + (i11.join("; ") || "khớp"));
  const s11b = await infoOf(wb);
  check(Number(s11b.tier) === 9 && Number(s11b.state) === 1,
    "(3) nhận 11 xong ⇒ lùi về bậc 9 chưa nhận (vẫn ≤ vip): " + stateText(s11b));

  // ================= C: vip 4 (đối chứng âm) → vip 13 đã nhận hết =================
  const C = await H.playAs(1, "t71c");
  let wc = await relogin(C, { json: { "misc,recharge": "jsonb_build_object('count', 1)" } });
  wc = await relogin(C, { cols: { vip_lv: 4 } });
  await H.rpc("ReceiveFirstRecharge", [], wc);
  const s4 = await infoOf(wc);
  check(Number(s4.tier) === 5 && Number(s4.state) === 0 && Number(s4.box) === BOX[5],
    "(4) vip 4 ⇒ bậc 5 ở trạng thái KHOÁ (state 0), vẫn hiện rương " + BOX[5] + ": " + stateText(s4));
  const b4 = await snap(wc);
  const r4 = await H.rpc("ReceiveVipGiftBag", [5], wc);
  const a4 = await snap(wc);
  check((r4.error || {}).code === 16001, "(4) vip 4 nhận bậc 5 = BỊ TỪ CHỐI mã 16001: " + (((r4.error || {}).msg) || ""));
  check(unchanged(b4, a4, BOX[5]), "(4) bị từ chối ⇒ không trao gì (túi/vàng/ngọc/thể lực không đổi)");

  wc = await relogin(C, { cols: { vip_lv: 13 } });
  const s13 = await infoOf(wc);
  check(Number(s13.tier) === 13 && Number(s13.state) === 1,
    "(5) lên VIP 13 ⇒ hiện bậc tiếp theo 13 nhận được: " + stateText(s13));
  for (const n of [13, 11, 9, 5]) await H.rpc("ReceiveVipGiftBag", [n], wc);
  const sAll = await infoOf(wc);
  const allClaimed = sAll.tiers.filter((t) => Number(t.tier) <= 13).every((t) => t.claimed);
  check(allClaimed && Number(sAll.tier) === 13 && Number(sAll.state) === 2,
    "(5) đã nhận HẾT bậc ≤ vip ⇒ hiện bậc hiện tại 13 trạng thái 'Đã nhận' (state 2): " + stateText(sAll));

  // ================= D (J133): vip 10 CHƯA nhận quà nạp đầu ⇒ nhận được quà VIP bậc 9 =================
  const D = await H.playAs(1, "t71d");
  let wd = await relogin(D, { cols: { vip_lv: 10 } });
  const s10 = await infoOf(wd);
  check(Number(s10.first.claimed) === 0 && Number(s10.tier) === 9 && Number(s10.state) === 1,
    "(6) vip 10 + CHƯA nhận quà nạp đầu: bậc hiện 9 state 1 (nhận được), first.claimed=0: " + stateText(s10));
  const b10 = await snap(wd);
  const r10 = await H.rpc("ReceiveVipGiftBag", [9], wd);
  const a10 = await snap(wd);
  check(!r10.error, "(6) nhận bậc 9 dù CHƯA nhận quà nạp đầu = OK (bỏ điều kiện cũ): " +
    JSON.stringify(r10.error || {}));
  const i10 = grantIssues(b10, a10, BOX[9]);
  check(i10.length === 0 && Number(BOX[9]) === 50061,
    "(6) túi tăng đúng nội dung rương " + BOX[9] + " (mốc 9 = box 50061): " + (i10.join("; ") || "khớp"));
  const again10 = await H.rpc("ReceiveVipGiftBag", [9], wd);
  check(!!again10.error, "(6) nhận LẠI bậc 9 = BỊ TỪ CHỐI: " + (((again10.error || {}).msg) || ""));
  check(Number((await attrOf(wd)).had_recharge_gift) === 0,
    "(6) nhận quà VIP không đụng cờ quà nạp đầu (had_recharge_gift vẫn 0)");

  // ================= E (đối chứng âm J133): vip 4 + chưa nhận quà nạp đầu ⇒ vẫn TỪ CHỐI =================
  const Ev = await H.playAs(1, "t71e");
  const we = await relogin(Ev, { cols: { vip_lv: 4 } });
  const bE = await snap(we);
  const rE = await H.rpc("ReceiveVipGiftBag", [5], we);
  const aE = await snap(we);
  check((rE.error || {}).code === 16001 && unchanged(bE, aE, BOX[5]),
    "(7) vip 4 + chưa nhận quà nạp đầu: nhận bậc 5 vẫn BỊ TỪ CHỐI mã 16001, không trao gì: " +
    (((rE.error || {}).msg) || ""));

  await H.finish();
})().catch(async (e) => {
  console.log("CRASH " + (e && e.stack || e));
  try { await H.stopMock(); } catch (x) { /* không cần */ }
  process.exit(1);
});
