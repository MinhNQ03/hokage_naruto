// T4b #107 — "Thử lại" (nối lại socket) phải nhận lại ĐỦ state như lần đăng nhập đầu.
//
// Loại lỗi: nối lại socket xong thì model/HUD client đứng ở số cũ. Nguyên nhân: LoginLogic.reLogin chỉ
// gửi lại `Login` (không lặp chuỗi PlayerInfo → BagInfo → ...), mà mock lại chỉ đẩy `PlayerAttr` khi
// socket đã gửi `PlayerInfo` (ws._ready) — socket nối lại không bao giờ đặt cờ đó.
//
// Test: đăng nhập → đổi tiền/túi → ĐÓNG socket → mở socket mới → Login (đúng như client "Thử lại") và
// kiểm các gói nhận được: PlayerAttr (đúng số hiện tại) + Item/Equip/Hero, rồi một lệnh đổi tiền nữa
// phải đẩy PlayerAttr mới.
//   MOCK_PORT=8908 node work/tools/tests/t4b_reconnect.js
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 8899);

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}

// Socket ghi lại MỌI gói (kể cả push) để kiểm đúng thứ tự/khoá.
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  const packets = [];
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    packets.push(pkg);
    if (pkg.func_name === "Login") { if (pending) { const f = pending; pending = null; f(pkg); } return; }
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const api = {
    ws,
    packets,
    ask: (fn, params) => new Promise((res) => {
      const timer = setTimeout(() => { pending = null; res({ timeout: true }); }, 4000);
      pending = (pkg) => { clearTimeout(timer); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => new Promise((r) => { ws.on("close", r); ws.close(); }),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const stamp = Date.now();
  const up = await auth("signup", ["t4b_rc_" + stamp, "pw" + stamp]);
  const s1 = await connect();
  const l1 = await s1.ask("Login", [up[0], up[1], 1]);
  check(!l1.error && l1.data && l1.data.player_id > 0, "Login lần đầu: nhân vật " + (l1.data || {}).player_id);
  const info = (await s1.ask("PlayerInfo", [])).data;
  const gold0 = Number(info.player_attr.gold);
  const stone0 = Number(info.player_attr.stone);
  await sleep(200);
  const firstPushBatch = s1.packets.filter((p) => p.func_name !== "Login" && p.func_name !== "PlayerInfo").length;
  check(firstPushBatch === 0, "lần đăng nhập ĐẦU không đẩy state (client tự lấy bằng PlayerInfo): " + firstPushBatch + " gói");

  // Đổi state thật: mua vàng bằng kim cương (goods2 2001) — đúng đường người chơi bấm ở shop KC→vàng.
  const buy = await s1.ask("BuyGoods2", [2001]);
  await sleep(200);      // push PlayerAttr đi ngay sau reply (index.js: gửi reply rồi mới so attr)
  check(!buy.error, "BuyGoods2 (vàng bằng KC) thành công");
  const attrPush = s1.packets.filter((p) => p.func_name === "PlayerAttr").pop();
  check(!!attrPush && Number(attrPush.data.gold) > gold0, "đang chơi: có push PlayerAttr, vàng tăng " + gold0 + " → " + (attrPush && attrPush.data.gold));
  const goldNow = Number(attrPush.data.gold);
  const stoneNow = Number(attrPush.data.stone);
  check(stoneNow < stone0, "kim cương giảm " + stone0 + " → " + stoneNow);

  // ĐÓNG socket = mất mạng; client bấm "Thử lại" → socket mới + Login (không có PlayerInfo).
  await s1.close();
  await sleep(300);
  const s2 = await connect();
  const l2 = await s2.ask("Login", [up[0], up[1], 1]);
  check(!l2.error, "Login lần hai (nối lại) thành công");
  await sleep(500);

  const names = s2.packets.map((p) => p.func_name);
  const attr2 = s2.packets.filter((p) => p.func_name === "PlayerAttr").pop();
  check(!!attr2, "nối lại: có push PlayerAttr (" + names.slice(0, 6).join(",") + "…)");
  check(!!attr2 && Number(attr2.data.gold) === goldNow, "nối lại: PlayerAttr mang ĐÚNG vàng hiện tại " + (attr2 && attr2.data.gold) + " (kỳ vọng " + goldNow + ")");
  check(!!attr2 && Number(attr2.data.stone) === stoneNow, "nối lại: PlayerAttr mang ĐÚNG kim cương " + (attr2 && attr2.data.stone));
  check(!!attr2 && Number(attr2.data.team_lv) === Number(info.player_attr.team_lv), "nối lại: PlayerAttr mang ĐÚNG cấp đội");
  const itemPushes = s2.packets.filter((p) => p.func_name === "Item").length;
  const equipPushes = s2.packets.filter((p) => p.func_name === "Equip").length;
  const heroPushes = s2.packets.filter((p) => p.func_name === "Hero").length;
  check(itemPushes > 0, "nối lại: đẩy lại túi (Item ×" + itemPushes + ")");
  check(equipPushes > 0, "nối lại: đẩy lại trang bị (Equip ×" + equipPushes + ")");
  check(heroPushes > 0, "nối lại: đẩy lại ninja (Hero ×" + heroPushes + ")");

  // Sau khi nối lại, lệnh đổi tiền tiếp theo phải đẩy PlayerAttr (trước đây bị "ws._ready" nuốt).
  const buy2 = await s2.ask("BuyGoods2", [2001]);
  await sleep(200);
  const attr3 = s2.packets.filter((p) => p.func_name === "PlayerAttr").pop();
  check(!buy2.error, "sau nối lại: BuyGoods2 thành công");
  check(!!attr3 && Number(attr3.data.gold) > goldNow, "sau nối lại: có push PlayerAttr, vàng " + (attr3 && attr3.data.gold) + " > " + goldNow);

  await s2.close();
  console.log(fails ? `# ${fails} FAIL` : "# PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
