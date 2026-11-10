// T82 — SỰ KIỆN types 1 "Tổng nạp đạt mốc": tiến độ = TỔNG $ ĐÃ NẠP TRONG [from,to] của sự kiện.
//
// Gốc: trước T82 processOf() chỉ đọc bộ đếm `S.misc.evProgress` (không có đường cộng ⇒ mọi sự kiện
// types 1 đứng 0 vĩnh viễn, nhận thưởng luôn bị từ chối dù người chơi đã nạp). Nay:
//   · sổ nạp theo THỜI ĐIỂM ĐƠN `misc.recharge.log` = [{t, usd}] — recharge_gifts.rechargeUsdOf đọc
//     đúng khung [from,to] của sự kiện (activity_store.processOf, types 1);
//   · mốc khi conditions có 2 phần: "1,20" = nạp đủ $20 (handlers/zz_events.js ReceivedEventAward);
//   · MỘT chủ ghi sổ là chỗ ghi nhận đơn nạp THANH TOÁN (admin/api/recharge.js): offline ghi thẳng
//     characters.data, online đi qua delta kind 'recharge' của admin_notify.applyDeltas.
//
// Kiểm (mỗi phép có đối chứng âm):
//   (1) tài khoản mới CHƯA nạp: 2 sự kiện thử ("1,20" và "1,60") tiến độ 0;
//   (2) admin cấp gói $20 (nhân vật online): GetAllEventsProcess tiến độ 20 cho CẢ HAI;
//   (3) nhận mốc 20: THÀNH CÔNG, ví tăng ĐÚNG quà của sự kiện;
//   (4) nhận lại mốc 20: BỊ TỪ CHỐI, không trao thêm (đối chứng âm — không nhân đôi quà);
//   (5) mốc 60 khi mới nạp $20: BỊ TỪ CHỐI (đối chứng âm — không nhận sớm);
//   (6) nhân vật OFFLINE lúc cấp gói: đơn vẫn vào sổ, đăng nhập lại tiến độ = 20;
//   (7) đơn có `t` NGOÀI [from,to]: KHÔNG tính (tiến độ 0, nhận bị từ chối) — chỉ đơn trong khung.
//
// Cách chạy tay (cổng/schema riêng của job):
//   PGDATABASE=ninja_test T82_SCHEMA=j134_t82 T82_MOCK_PORT=13481 T82_ADMIN_PORT=13482 \
//     node work/tools/tests/t82_recharge_total.js
const path = require("path");
const fs = require("fs");
const os = require("os");
const PORTS = require("../ports");
const { Harness, sql } = require("../t7b_harness");

const H = new Harness({
  schema: process.env.T82_SCHEMA || PORTS.schema("t82"),
  mockPort: PORTS.mockPort(82, "T82_MOCK_PORT"),
  adminPort: PORTS.adminPort(82, "T82_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Sự kiện thử dựng từ lịch thật (giữ nguyên mọi sự kiện khác, chỉ THÊM 2 mục types 1).
const DOC = JSON.parse(fs.readFileSync(path.join(__dirname, "../../server/data/events.json"), "utf8"));
const NOW = Math.floor(Date.now() / 1000);
const W = { from: NOW - 3600, to: NOW + 3600 };                 // khung đang chạy
const KIND = Number(DOC.events[0].kind);                        // kind có thật trong file ⇒ card hợp lệ
const EV20 = { id: 9901, types: 1, kind: KIND, title: "T82 tổng nạp $20", content: "sự kiện thử T82",
  conditions: "1,20", cycle: "forever", from: W.from, to: W.to, sort: 1,
  rewards: [{ type: 4, item_id: 0, amount: 500 }], why: "T82: đo tiến độ bằng $ trong khung" };
const EV60 = { id: 9902, types: 1, kind: KIND, title: "T82 tổng nạp $60", content: "sự kiện thử T82",
  conditions: "1,60", cycle: "forever", from: W.from, to: W.to, sort: 2,
  rewards: [{ type: 4, item_id: 0, amount: 900 }], why: "T82: mốc chưa đạt phải bị từ chối" };
DOC.events.push(EV20, EV60);
const EVENTS_FILE = path.join(os.tmpdir(), "t82_events_" + process.pid + ".json");
fs.writeFileSync(EVENTS_FILE, JSON.stringify(DOC));

// Gói nạp $20 THẬT trong bảng của test (schema riêng): price_cents = 2000 ⇒ usd = 20.
const PKG20 = 9501;
async function seedPackage() {
  await pg(`INSERT INTO recharge_packages (id, name, price_cents, rewards, enabled)
            VALUES ($1, '$20.00 (T82 thử)', 2000, $2::jsonb, true) ON CONFLICT (id) DO UPDATE SET price_cents = 2000`,
    [PKG20, JSON.stringify({ category: 114, drops: [{ type: 5, target_id: 0, amount: 2000, first_buy_extra_stone: 0 }] })]);
}

const attrOf = async (ws) => (await H.rpc("PlayerInfo", [], ws)).data.player_attr || {};
const stoneOf = async (ws) => Number((await attrOf(ws)).stone) || 0;
async function progOf(id, ws) {
  const r = await H.rpc("GetAllEventsProcess", [], ws);
  const row = ((r.data || {}).process_list || []).find((x) => Number(x.event_id) === id);
  return Number(row && row.process) || 0;
}
async function goOffline(p) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  for (let i = 0; i < 100; i += 1) {
    const r = await pg("SELECT online_at FROM characters WHERE id = $1", [p.characterId]);
    if (r[0] && !r[0].online_at) return true;
    await sleep(100);
  }
  return false;
}
async function relogin(p) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  const login = await H.waitFor((x) => x.func_name === "Login", "reply Login", 8000, ws);
  if (!login.data || !login.data.player_id) throw new Error("Login lỗi: " + JSON.stringify(login.error || login));
  await H.rpc("PlayerInfo", [], ws);
  p.ws = ws;
  return login;
}
// Cấp gói $20 qua console (đúng đường hệ thống dùng); chờ hàng đợi 'applied' khi nhân vật online.
async function grant20(characterId, note) {
  const r = await H.api.post("/api/recharge/grant", { package_id: PKG20, character_id: characterId, reason: "T82: " + note });
  if (r.status !== 200) throw new Error("cấp gói lỗi: " + JSON.stringify(r.body));
  const re = r.body.recharge || {};
  if (re.pending_id) {
    for (let i = 0; i < 100; i += 1) {
      const row = (await pg("SELECT status FROM admin_pending_changes WHERE id = $1", [Number(re.pending_id)]))[0];
      if (row && row.status !== "pending") break;
      await sleep(100);
    }
  }
  return r.body;
}

(async () => {
  try {
    await H.prepare();
    await seedPackage();
    await H.startMock({ GAME_EVENTS_FILE: EVENTS_FILE });
    await H.startAdmin();
    await H.loginAdmin();
    const player = await H.playAs(1, "t82");

    // ============ (1) CHƯA NẠP ============
    H.check("(1) tài khoản mới chưa nạp: sự kiện types 1 '1,20' tiến độ 0",
      (await progOf(EV20.id, player.ws)) === 0, "");
    H.check("(1) tài khoản mới chưa nạp: sự kiện types 1 '1,60' tiến độ 0",
      (await progOf(EV60.id, player.ws)) === 0, "");

    // ============ (2) CẤP GÓI $20 (ONLINE) ============
    const grant = await grant20(player.characterId, "cấp gói $20 lúc online");
    H.check("(2) admin cấp gói $20: đơn 'paid', bộ đếm nạp xếp hàng cho game (nhân vật online)",
      grant.order && grant.order.status === "paid" && grant.recharge.mode === "queued" &&
      Number(grant.recharge.pending_id) > 0,
      JSON.stringify(grant.error || grant.recharge));
    const logRow = (await pg("SELECT data#>'{{misc,recharge,log}}' AS log FROM characters WHERE id = $1", [player.characterId]))[0] || {};
    const logged = Array.isArray(logRow.log) ? logRow.log : [];
    H.check("(2) sổ nạp ghi đúng MỘT đơn $20 trong khung sự kiện",
      logged.length === 1 && Number(logged[0].usd) === 20 && Number(logged[0].t) >= W.from && Number(logged[0].t) <= W.to,
      JSON.stringify(logged));
    H.check("(2) GetAllEventsProcess: mốc '1,20' tiến độ = 20 ($ đã nạp trong khung)",
      (await progOf(EV20.id, player.ws)) === 20, "process=" + (await progOf(EV20.id, player.ws)));
    H.check("(2) GetAllEventsProcess: mốc '1,60' cũng = 20 (cùng một nguồn sổ nạp, không phải bộ đếm riêng)",
      (await progOf(EV60.id, player.ws)) === 20, "");

    // ============ (3) NHẬN MỐC 20 ============
    const s0 = await stoneOf(player.ws);
    const got20 = await H.rpc("ReceivedEventAward", [0, EV20.id], player.ws);
    const s1 = await stoneOf(player.ws);
    H.check("(3) nhận mốc 20 THÀNH CÔNG (tiến độ 20 >= mốc 20)",
      !got20.error, JSON.stringify(got20.error || "ok"));
    H.check("(3) quà trao ĐÚNG phần thưởng của sự kiện (kim cương +" + EV20.rewards[0].amount + ")",
      s1 - s0 === EV20.rewards[0].amount, "KC " + s0 + "→" + s1);

    // ============ (4) NHẬN LẠI MỐC 20 ============
    const s2 = await stoneOf(player.ws);
    const again = await H.rpc("ReceivedEventAward", [0, EV20.id], player.ws);
    const s3 = await stoneOf(player.ws);
    H.check("(4) nhận LẠI mốc 20 = BỊ TỪ CHỐI, không trao thêm (đối chứng âm)",
      !!again.error && s3 === s2, JSON.stringify(again.error || "không có lỗi!"));

    // ============ (5) MỐC 60 KHI MỚI NẠP $20 ============
    const s4 = await stoneOf(player.ws);
    const early = await H.rpc("ReceivedEventAward", [0, EV60.id], player.ws);
    const s5 = await stoneOf(player.ws);
    H.check("(5) mốc 60 khi mới nạp $20 = BỊ TỪ CHỐI (20 < 60), không trao quà (đối chứng âm)",
      !!early.error && s5 === s4, JSON.stringify(early.error || "không có lỗi!"));
    H.check("(5) mốc '1,60' vẫn giữ tiến độ 20 (không bị từ chối vì đọc sai mốc/mất tiến độ)",
      (await progOf(EV60.id, player.ws)) === 20, "");

    // ============ (6) NHÂN VẬT OFFLINE LÚC CẤP GÓI ============
    const off = await H.playAs(1, "t82_off");
    await goOffline(off);
    const grantOff = await grant20(off.characterId, "cấp gói $20 lúc offline");
    H.check("(6) offline: admin ghi thẳng DB (mode 'direct'), không xếp hàng",
      grantOff.recharge.mode === "direct" && !grantOff.recharge.pending_id, JSON.stringify(grantOff.recharge));
    await relogin(off);
    H.check("(6) Login lại: đơn nạp lúc offline VẪN được tính — mốc '1,20' tiến độ 20",
      (await progOf(EV20.id, off.ws)) === 20, "process=" + (await progOf(EV20.id, off.ws)));
    const off0 = await stoneOf(off.ws);
    const offClaim = await H.rpc("ReceivedEventAward", [0, EV20.id], off.ws);
    H.check("(6) Login lại: nhận mốc 20 được, KC +" + EV20.rewards[0].amount,
      !offClaim.error && (await stoneOf(off.ws)) - off0 === EV20.rewards[0].amount,
      JSON.stringify(offClaim.error || ("KC " + off0 + "→" + (await stoneOf(off.ws)))));

    // ============ (7) ĐƠN NGOÀI [from,to] ============
    const out = await H.playAs(1, "t82_out");
    await goOffline(out);
    // Đơn cũ $50 ở thời điểm TRƯỚC khung sự kiện: phải nằm ngoài tiến độ.
    await pg(`UPDATE characters SET data = jsonb_set(COALESCE(data, '{}'::jsonb), '{misc,recharge,log}', $2::jsonb, true)
              WHERE id = $1`, [out.characterId, JSON.stringify([{ t: W.from - 2 * 86400, usd: 50 }])]);
    await relogin(out);
    H.check("(7) đơn $50 có t NGOÀI [from,to] KHÔNG được tính: mốc '1,20' tiến độ 0",
      (await progOf(EV20.id, out.ws)) === 0, "process=" + (await progOf(EV20.id, out.ws)));
    const over = await H.rpc("ReceivedEventAward", [0, EV20.id], out.ws);
    H.check("(7) đơn ngoài khung: nhận mốc 20 BỊ TỪ CHỐI (đối chứng âm)",
      !!over.error, JSON.stringify(over.error || "không có lỗi!"));

    await H.finish();
  } catch (e) {
    console.log("FAIL  test không chạy hết: " + (e && e.message));
    try { await H.finish(); } catch (e2) { process.exit(1); }
  } finally {
    try { fs.unlinkSync(EVENTS_FILE); } catch (e) { /* đã xoá */ }
  }
})();
