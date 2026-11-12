// T154 — CẤU HÌNH GIAO DIỆN màn chính (ẩn 7 icon) + QUÀ NẠP ĐẦU sửa được từ web admin.
//
// Người dùng 12/11: icon màn chính (nạp / điểm danh / hoạt động / quà nạp đầu / vòng quay / battle pass /
// RAID BOSS) phải bật/tắt được từ console, và quà nạp đầu phải sửa được thay vì bám rương
// `box_drop[ConfigGlobalVar.FIRST_RECHARGE_ID]`.
//
// Một nguồn dữ liệu: `server_state` (server_id 0, name 'uiConfig'), hình dạng do
// server/handlers/zzz_ui_config.js giữ; console ghi qua admin/api/uiconfig.js rồi NOTIFY `ui_config` để
// tiến trình game nạp lại và đẩy lệnh `UiConfig` cho người đang online (server/admin_notify.js).
//
// Kiểm:
//   (1) mặc định: hidden = [], first_gift = null, chưa có dòng server_state; lệnh UiConfig trả cả hai.
//   (2) admin ẩn RAID ⇒ UiConfig trả ["raid"], có dòng DB, VÀ đẩy ngay cho người đang online;
//       lý do < 3 ký tự / khoá lạ bị từ chối.
//   (3) admin đặt quà nạp đầu [KC 999] ⇒ ReceiveFirstRecharge trao ĐÚNG 999 KC, KHÔNG trao rương
//       box_drop cũ; mở lại không nhận được lần 2.
//   (4) "Về mặc định config" ⇒ về null và nhận lại đúng rương box_drop của config.
//   (5) tài khoản chỉ xem (viewer) đọc được nhưng ghi bị 403; mọi lần ghi có nhật ký admin.
//   (6) client/admin tĩnh: MainScene.js có bảng icon + UiConfigView, GiftView.js đọc first_gift, trang
//       admin + route + script tag có mặt (không cần bấm chuột — chỉ kiểm dây nối).
//
// Cách chạy tay (cổng/schema riêng của job): PGDATABASE=ninja_test MOCK_PORT=9154 node work/tools/tests/t154_ui_config.js
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");
const { Harness, Api, sql, ADMIN_DIR } = require("../t7b_harness");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const H = new Harness({
  schema: PORTS.schema("t154", process.env.T154_SCHEMA),
  mockPort: PORTS.mockPort(0, "T154_MOCK_PORT"),
  adminPort: PORTS.adminPort(0, "T154_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const GV = {};
for (const r of CONF.global_var) GV[r.k] = r.v_string;
const FIRST_BOX = Number(GV.FIRST_RECHARGE_ID);
const BOX_ROWS = CONF.box_drop.filter((d) => Number(d.box_id) === FIRST_BOX);
const boxGold = BOX_ROWS.filter((r) => Number(r.type) === 4).reduce((a, r) => a + (Number(r.amount) || 1), 0);
const boxStone = BOX_ROWS.filter((r) => Number(r.type) === 5).reduce((a, r) => a + (Number(r.amount) || 1), 0);
const boxItemIds = BOX_ROWS.map((r) => Number(r.item_id)).filter(Boolean);

const attrOf = async (ws) => (await H.rpc("PlayerInfo", [], ws)).data.player_attr || {};
const bagOf = async (ws) => {
  const b = (await H.rpc("BagInfo", [], ws)).data || {};
  const out = {};
  for (const it of Object.values(b.items || {})) out[Number(it.item_id)] = Number(it.amount);
  return out;
};
const stateRow = async () => (await pg(
  "SELECT data FROM server_state WHERE server_id = 0 AND name = 'uiConfig'"))[0] || null;
// Nạp một gói THẬT qua console (đường duy nhất cấp được "đã nạp" cho tài khoản), chờ game áp xong.
async function rechargeOnce(p) {
  const list = await H.api.get("/api/recharge");
  const pkg = (list.body.packages || []).find((x) => x.grantable);
  if (!pkg) throw new Error("không có gói nạp cấp tay được: " + JSON.stringify(list.body && list.body.error));
  const g = await H.api.post("/api/recharge/grant", {
    package_id: pkg.id, character_id: p.characterId, reason: "T154: cho nhân vật đủ điều kiện quà nạp đầu",
  });
  if (g.status !== 200) throw new Error("cấp gói nạp lỗi: " + JSON.stringify(g.body));
  if (g.body.recharge.mode !== "queued") return g;
  for (let i = 0; i < 100; i += 1) {
    const r = (await pg("SELECT status FROM admin_pending_changes WHERE id = $1", [Number(g.body.recharge.pending_id)]))[0];
    if (r && r.status !== "pending") {
      if (r.status !== "applied") throw new Error("game từ chối áp bộ đếm nạp: " + r.status);
      return g;
    }
    await sleep(100);
  }
  throw new Error("hết giờ chờ game áp bộ đếm nạp");
}
const ROOT = path.join(__dirname, "../../..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();
    const player = await H.playAs(1, "t154");

    // ============ (1) MẶC ĐỊNH ============
    const c0 = await H.rpc("UiConfig", [], player.ws);
    H.check("(1) tài khoản mới: lệnh UiConfig trả về (server có handler, không lỗi)",
      !c0.error && !!c0.data, JSON.stringify(c0.error || c0.data));
    H.check("(1) mặc định: hidden = [] và first_gift = null (client giữ nguyên giao diện cũ)",
      c0.data && Array.isArray(c0.data.hidden) && c0.data.hidden.length === 0 && c0.data.first_gift === null,
      JSON.stringify(c0.data));
    H.check("(1) UiConfig kèm candy_per_period = 5 mặc định (client tính Kẹo theo số server)",
      c0.data && c0.data.candy_per_period === 5, JSON.stringify(c0.data));
    H.check("(1) mặc định: CHƯA có dòng server_state 'uiConfig' (không ghi gì khi chưa ai cấu hình)",
      !(await stateRow()), "row=" + JSON.stringify(await stateRow()));
    const ov0 = await H.api.get("/api/uiconfig");
    H.check("(1) trang admin đọc được cấu hình mặc định + đủ 7 khoá icon",
      ov0.status === 200 && Array.isArray(ov0.body.keys) && ov0.body.keys.length === 7 &&
      ov0.body.cfg.hidden.length === 0 && ov0.body.cfg.first_gift === null,
      JSON.stringify(ov0.body && (ov0.body.error || ov0.body.keys)));

    // ============ (2) ẨN RAID TỪ ADMIN ============
    const hide = await H.api.post("/api/uiconfig", {
      hidden: ["raid"], first_gift: null, reason: "T154: ẩn RAID BOSS đợt bảo trì",
    });
    H.check("(2) admin ẩn RAID: lưu 200, cấu hình trả về hidden=['raid']",
      hide.status === 200 && JSON.stringify(hide.body.cfg.hidden) === '["raid"]' &&
      hide.body.cfg.first_gift === null, JSON.stringify(hide.body.error || hide.body.cfg));
    const row2 = await stateRow();
    H.check("(2) ghi đúng bảng server_state (server_id 0, name 'uiConfig')",
      !!row2 && JSON.stringify(row2.data.hidden) === '["raid"]', JSON.stringify(row2 && row2.data));
    const c1 = await H.rpc("UiConfig", [], player.ws);
    H.check("(2) lệnh UiConfig đọc lại cấu hình mới: hidden = ['raid']",
      !c1.error && JSON.stringify(c1.data.hidden) === '["raid"]', JSON.stringify(c1.error || c1.data));
    let pushed = null;
    try {
      pushed = await H.waitFor((m) => m.func_name === "UiConfig" && m.data && JSON.stringify(m.data.hidden) === '["raid"]',
        "push UiConfig sau khi admin đổi", 8000, player.ws);
    } catch (e) { pushed = null; }
    H.check("(2) NOTIFY ui_config ⇒ đẩy UiConfig cho người đang ONLINE (không phải vào lại game)",
      !!pushed, pushed ? JSON.stringify(pushed.data) : "không nhận được push");
    const noReason = await H.api.post("/api/uiconfig", { hidden: [], first_gift: null, reason: "ab" });
    H.check("(2) lý do < 3 ký tự bị TỪ CHỐI (400), không ghi DB",
      noReason.status === 400 && JSON.stringify((await stateRow()).data.hidden) === '["raid"]',
      "status=" + noReason.status + " " + JSON.stringify(noReason.body && noReason.body.error));
    const badKey = await H.api.post("/api/uiconfig", { hidden: ["khong_co"], first_gift: null, reason: "T154 thử khoá lạ" });
    H.check("(2) khoá icon lạ bị TỪ CHỐI (400) — không lọt khoá rác vào DB",
      badKey.status === 400, "status=" + badKey.status + " " + JSON.stringify(badKey.body && badKey.body.error));

    // ============ (3) QUÀ NẠP ĐẦU TỰ ĐẶT ============
    const setGift = await H.api.post("/api/uiconfig", {
      hidden: ["raid"], first_gift: [{ type: 5, item_id: 0, amount: 999 }], reason: "T154: quà nạp đầu thử 999 KC",
    });
    const giftRow = (setGift.body.cfg && setGift.body.cfg.first_gift) || [];
    H.check("(3) admin đặt quà nạp đầu [KC 999]: lưu 200, đọc lại đúng dòng",
      setGift.status === 200 && giftRow.length === 1 && Number(giftRow[0].type) === 5 && Number(giftRow[0].amount) === 999,
      JSON.stringify(setGift.body.error || giftRow));
    H.check("(3) trang admin hiện tên món quà đọc được (không phải id trần)",
      Array.isArray(setGift.body.cfg.texts) && /Kim cương/.test(String(setGift.body.cfg.texts[0])),
      JSON.stringify(setGift.body.cfg && setGift.body.cfg.texts));
    await rechargeOnce(player);
    const a0 = await attrOf(player.ws);
    const b0 = await bagOf(player.ws);
    const claim1 = await H.rpc("ReceiveFirstRecharge", [], player.ws);
    const a1 = await attrOf(player.ws);
    const b1 = await bagOf(player.ws);
    H.check("(3) nhận quà nạp đầu: trao ĐÚNG 999 KC của bảng tự đặt",
      !claim1.error && Number(a1.stone) - Number(a0.stone) === 999,
      JSON.stringify(claim1.error || ("KC " + a0.stone + "→" + a1.stone)));
    H.check("(3) KHÔNG trao rương box_drop cũ nữa (vàng " + boxGold + " và vật phẩm rương không đổi)",
      Number(a1.gold) === Number(a0.gold) && boxItemIds.every((id) => Number(b1[id] || 0) === Number(b0[id] || 0)),
      "vàng " + a0.gold + "→" + a1.gold + " · " + boxItemIds.map((id) => id + " " + (b0[id] || 0) + "→" + (b1[id] || 0)).join(" "));
    H.check("(3) đã nhận rồi thì vẫn bị từ chối (mỗi nhân vật một lần)",
      !!(await H.rpc("ReceiveFirstRecharge", [], player.ws)).error, "");

    // ============ (4) VỀ MẶC ĐỊNH CONFIG ============
    const reset = await H.api.post("/api/uiconfig/reset", { reason: "T154: trả quà nạp đầu về config" });
    H.check("(4) 'Về mặc định config': first_gift = null, GIỮ NGUYÊN danh sách icon đang ẩn",
      reset.status === 200 && reset.body.cfg.first_gift === null &&
      JSON.stringify(reset.body.cfg.hidden) === '["raid"]', JSON.stringify(reset.body.error || reset.body.cfg));
    const p2 = await H.playAs(1, "t154_reset");
    await rechargeOnce(p2);
    const d0 = await attrOf(p2.ws);
    const e0 = await bagOf(p2.ws);
    const claim2 = await H.rpc("ReceiveFirstRecharge", [], p2.ws);
    const d1 = await attrOf(p2.ws);
    const e1 = await bagOf(p2.ws);
    const boxOk = Number(d1.gold) - Number(d0.gold) === boxGold && Number(d1.stone) - Number(d0.stone) === boxStone &&
      boxItemIds.every((id) => Number(e1[id] || 0) - Number(e0[id] || 0) === (Number((BOX_ROWS.find((r) => Number(r.item_id) === id) || {}).amount) || 1));
    H.check("(4) nhân vật mới nhận lại ĐÚNG rương box_drop[" + FIRST_BOX + "] của config (vàng +" + boxGold + ")",
      !claim2.error && boxOk,
      JSON.stringify(claim2.error || ("vàng " + d0.gold + "→" + d1.gold + ", KC " + d0.stone + "→" + d1.stone)));

    // ============ (5) QUYỀN + NHẬT KÝ ============
    const audits = await pg(
      "SELECT action, target_type, target_id, reason FROM admin_audit_log WHERE action = 'ui_config' ORDER BY id");
    H.check("(5) mọi lần ghi đều có nhật ký admin (action 'ui_config', target server_state 0, kèm lý do)",
      audits.length >= 3 && audits.every((r) => r.target_type === "server_state" && Number(r.target_id) === 0) &&
      String(audits[0].reason || "").length >= 3,
      "rows=" + audits.length + " " + JSON.stringify(audits.map((r) => r.reason)));
    H.check("(5) lưu icon ẩn cũng vào nhật ký (không chỉ quà nạp đầu)",
      audits.length >= 3 && audits.some((r) => /RAID/.test(String(r.reason))), JSON.stringify(audits.map((r) => r.reason)));
    const vUser = "t154_viewer";
    const vPass = "t154-viewer-pw";
    execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), vUser, "viewer"],
      { env: H.env({ ADMIN_PASSWORD: vPass }), encoding: "utf8", timeout: 60000 });
    const vApi = new Api(H.adminBase);
    const vLogin = await vApi.post("/api/login", { username: vUser, password: vPass });
    const vRead = await vApi.get("/api/uiconfig");
    const vWrite = await vApi.post("/api/uiconfig", { hidden: [], first_gift: null, reason: "viewer thử ghi" });
    H.check("(5) tài khoản chỉ xem (viewer): đọc được (200) nhưng GHI bị 403",
      vLogin.status === 200 && vRead.status === 200 && vWrite.status === 403,
      "login=" + vLogin.status + " get=" + vRead.status + " post=" + vWrite.status);

    // ============ (6) DÂY NỐI TĨNH (không bấm chuột) ============
    const ms = read("work/client/src/MainScene.js");
    const gv = read("work/client/src/modules/gift/GiftView.js");
    const api = read("work/admin/api/uiconfig.js");
    const page = read("work/admin/public/uiconfig.js");
    const html = read("work/admin/public/index.html");
    const app = read("work/admin/public/app.js");
    H.check("(6) MainScene có bảng 7 icon + UiConfigView + gọi lệnh chuỗi 'UiConfig'",
      /this\._uiBar = \{recharge: btn_shop, sign: btn_sign_in, activity: btn_active/.test(ms) &&
      /var UiConfigView = \(function \(\) \{/.test(ms) && /var CMD = "UiConfig"/.test(ms) &&
      /sendPackage\(CMD, \[\]\)/.test(ms),
      "thiếu mảnh nào: _uiBar/UiConfigView/CMD/sendPackage");
    H.check("(6) 7 khoá có chỗ gắn thật: medal = nút vòng quay, battlepass = huy hiệu, raid = nút RAID",
      /btn\._uiKey = "medal"/.test(ms) && /_battlePassBadge \? "battlepass"/.test(ms) &&
      /_raidEventEntry \? "raid"/.test(ms), "");
    H.check("(6) xếp lại icon sát nhau cách 105 và chừa chỗ nút lên cấp",
      /x = 230, keys = \["recharge", "sign", "activity", "first_recharge"\]/.test(ms) &&
      /x \+= 105/.test(ms) && /bar\.lvup\.setPosition\(x, y \+ 1\)/.test(ms), "");
    H.check("(6) GiftView vẽ first_gift thay cho Config.box_drop[FIRST_RECHARGE_ID]",
      /Cache\.uiConfig && Cache\.uiConfig\.first_gift/.test(gv) && /Config\.box_drop\[ids\]/.test(gv) &&
      /ids == ConfigGlobalVar\.FIRST_RECHARGE_ID/.test(gv), "");
    H.check("(6) admin: trang + route + script tag + menu đều có (bấm là chạy, không thiếu dây)",
      /window\.T7B_PAGES\.uiconfig = pageUiConfig/.test(page) && /\/api\/uiconfig/.test(api) &&
      /<script src="uiconfig\.js"><\/script>/.test(html) && /id: "uiconfig"/.test(app) &&
      /uiconfig: \["Giao diện & quà nạp đầu"/.test(app), "");
    H.check("(6) server có handler riêng và admin đẩy push qua NOTIFY 'ui_config'",
      fs.existsSync(path.join(ROOT, "work/server/handlers/zzz_ui_config.js")) &&
      /ev\.type === "ui_config"/.test(read("work/server/admin_notify.js")) &&
      /func_name: "UiConfig"/.test(read("work/server/admin_notify.js")), "");

    await H.finish();
  } catch (e) {
    console.log("FAIL  test không chạy hết: " + (e && e.message));
    try { await H.finish(); } catch (e2) { process.exit(1); }
  }
})();
