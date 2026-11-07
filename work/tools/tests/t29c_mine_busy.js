// T29c / #174 — Cứ Điểm: ninja VỪA ĐẶT THỦ MỎ phải hiện "bận" NGAY (không cần thoát ra vào lại màn).
//
// Người chơi thấy: chiếm mỏ với X, không thoát màn, bấm "Chiếm" tiếp ⇒ khung chọn ninja coi X là RẢNH
// (chọn được), bấm xác nhận thì server từ chối bằng câu lỗi kèm ID ("Ninja 10020 (đang trấn giữ cứ
// điểm)"). Thoát ra vào lại thì đúng ⇒ client không được làm mới `hero.idle`.
// Client đọc cờ bận ở ĐÚNG hai chỗ: mở màn (GetAllHeroStatus — MineralView.js:99-119) và push Hero
// (Player.js:182-200 `this.getHeros[i].idle = data.data.hero.status`; nhãn vẽ ở MineralTeamItem.js:79-105,
// chặn chọn ở :104-121). Vì vậy server phải PUSH `Hero {hero:{...,status}}` khi đặt / thu hoạch mỏ —
// test kiểm đúng gói push đó chứ không chỉ kiểm reply.
//
// Chạy: MOCK_PORT=54100 PGDATABASE=ninja_test T29C_SCHEMA=j118 node work/tools/tests/t29c_mine_busy.js
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));
const ROOT = path.join(__dirname, "../..");
const CONF = require(path.join(ROOT, "decoded/res_vn/res/ConfigData.json"));

const H = new Harness({
  schema: PORTS.schema("t29cbusy", process.env.T29C_SCHEMA),
  mockPort: PORTS.mockPort(5, "T29C_MOCK_PORT"),
  adminPort: PORTS.adminPort(5, "T29C_ADMIN_PORT"),
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0; let fail = 0;
const check = (ok, msg) => { if (ok) { pass += 1; console.log("PASS  " + msg); } else { fail += 1; console.log("FAIL  " + msg); } };
const D = (r) => (r && r.data) || {};

let acct = null;
let cid = 0;
async function signup() {
  const u = "t29c_" + Date.now() + "_" + Math.floor(Math.random() * 1e4);
  const reg = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, "pw" + u]) })).json();
  acct = { id: Number(reg[0]), key: reg[1] };
  return login();
}
async function login() {
  const c = await WSC.connect(H.mockPort);
  const l = await c.ask("Login", [acct.id, acct.key, 1], 10000);
  if (!D(l).player_id) throw new Error("Login lỗi " + JSON.stringify(l.error || l));
  cid = Number(D(l).player_id);
  await c.ask("PlayerInfo", []);
  return c;
}
// Đặt thẳng danh sách mỏ vào DB (mỏ đã khai thác xong) — chỉ dùng cho ca "thu hoạch": server đọc mỏ từ
// `misc.treasures` lúc Login nên phải offline rồi login lại (cùng cách t27_mine_primary.js).
// Đóng socket rồi CHỜ server ghi xong (online_at = NULL + persist sau reply) trước khi UPDATE DB, nếu
// không bản ghi cũ ghi đè mất fixture (t27_mine_primary.js cùng cách).
async function offline() {
  for (let i = 0; i < 100; i += 1) {
    const r = await sql("SELECT online_at FROM characters WHERE id = $1", [cid], H.schema);
    if (r.length && !r[0].online_at) break;
    await sleep(100);
  }
  await sleep(400);
}
async function seedMines(mines) {
  await sql("UPDATE characters SET data = jsonb_set(data, '{misc,treasures}', $2::jsonb, true) WHERE id = $1", [cid, JSON.stringify(mines)], H.schema);
}
// Push `Hero` nhận được sau mốc `from` (gói KHÔNG khớp ai trong ws_client là push).
function heroPushes(c, from) {
  return c.packets.slice(from).filter((p) => p && p.func_name === "Hero" && p.data && p.data.hero);
}
const nameOf = (id) => {
  const r = CONF.hero.find((h) => Number(h.id) === Number(id));
  return r ? String(r.name) : String(id);
};

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    let c = await signup();
    // Hai rương hướng dẫn (như t11a) để có ≥ 2 ninja: X đặt mỏ 1, Y đặt mỏ 2.
    const open = async (i) => D(await c.ask("BuyBox", [i, 1]));
    await open(1); await open(2);
    const st = D(await c.ask("GetAllHeroStatus", []));
    const heroes = (st.heros || []).map((h) => Number(h.hero_id));
    check(heroes.length >= 2, "có ≥ 2 ninja để kiểm (X, Y): " + heroes.join(","));
    const X = heroes[0]; const Y = heroes[1];

    // ---- 1. Chiếm mỏ bằng X: reply + PUSH đủ dữ liệu để client đánh dấu X bận ----
    const base = c.packets.length;
    const dug = await c.ask("DugTreasure", [1, String(X)]);
    check(!dug.error, "1 chiếm mỏ Làng với X=" + X + " thành công");
    const t = D(dug).treasure || {};
    check(String(t.hero_ids) === String(X), "1 reply treasure.hero_ids = " + t.hero_ids + " (client dựng MineralData.heros từ đây — PlunderVo.js:46-54)");
    await sleep(200);
    const pushes = heroPushes(c, base);
    const px = pushes.find((p) => Number(p.data.hero.hero_id) === X);
    check(!!px, "1 server PUSH gói Hero cho X ngay sau khi chiếm (client đọc push — Player.js:182-200): " + pushes.map((p) => p.data.hero.hero_id).join(","));
    check(!!px && Number(px.data.hero.status) === 2,
      "1 push Hero.status = " + (px && px.data.hero.status) + " = 2 MINING_STATUS (Hero.js:1099) ⇒ X hiện 'đang trấn giữ', không phải id");
    check(!!px && String(px.data.hero.name || "") === "" && Number(px.data.hero.quality) > 0,
      "1 push là BẢN GHI ĐẦY ĐỦ ninja (có quality/lv như `Hero` — client gọi hero.update(rec), Hero.js:125-133)");
    const heroX = D(await c.ask("Hero", [X])).hero || {};
    check(!!px && Number(px.data.hero.lv) === Number(heroX.lv) && Number(px.data.hero.quality) === Number(heroX.quality),
      "1 push giữ nguyên dữ liệu ninja (lv " + (px && px.data.hero.lv) + "/quality " + (px && px.data.hero.quality) + "), chỉ thêm status");

    // ---- 2. Chiếm tiếp ngay với X bị TỪ CHỐI, câu lỗi tiếng Việt có TÊN (không phải id thô) ----
    const again = await c.ask("DugTreasure", [2, String(X)]);
    const msg = String((again.error && (again.error.msg || again.error.message)) || "");
    check(!!again.error, "2 chiếm mỏ với X đang thủ mỏ bị từ chối: " + msg);
    check(/\(đang trấn giữ cứ điểm\)/.test(msg), "2 câu lỗi nêu đúng trạng thái '(đang trấn giữ cứ điểm)': " + msg);
    check(msg.indexOf(nameOf(X)) >= 0 && msg.indexOf(String(X)) < 0,
      "2 câu lỗi dùng TÊN ninja '" + nameOf(X) + "' thay cho id thô " + X + ": " + msg);

    // ---- 3. Ninja khác vẫn chọn được (đối chứng dương) ----
    const other = await c.ask("DugTreasure", [2, String(Y)]);
    check(!other.error, "3 ninja khác Y=" + Y + " vẫn chiếm được mỏ thứ 2: " + JSON.stringify(other.error || "ok"));

    // ---- 4. Đối chứng âm: thu hoạch mỏ ⇒ push X về RẢNH (0), hết nhãn "trấn giữ" ----
    // Mỏ vừa chiếm còn 4 giờ nên dựng thẳng một mỏ ĐÃ chín của X trong DB rồi login lại.
    const now = Math.floor(Date.now() / 1000);
    c.close(); await offline();
    await seedMines([{ id: 9501, player_id: cid, player_name: "", player_lv: 30, player_icon: 10010, fight_value: 0, types: 1,
      status: 1, has_pick: 0, create_time: now - 4 * 3600 - 30, plunder_time: now - 30, hero_ids: String(X), heros: "[]" }]);
    c = await login();
    const base2 = c.packets.length;
    const harv = await c.ask("ReviceTreasure", [9501]);
    check(!harv.error, "4 thu hoạch mỏ đã chín thành công: " + JSON.stringify(harv.error || "ok"));
    await sleep(200);
    const idle = heroPushes(c, base2).find((p) => Number(p.data.hero.hero_id) === X);
    check(!!idle && Number(idle.data.hero.status) === 0,
      "4 thu hoạch xong server push X status = " + (idle && idle.data.hero.status) + " (0 = IDLE) ⇒ màn đang mở hết nhãn bận");
    const free = await c.ask("DugTreasure", [3, String(X)]);
    check(!free.error, "4 X hết bận nên đặt lại được mỏ 3: " + JSON.stringify(free.error || "ok"));

    // ---- 5. Mở màn (GetAllHeroStatus) phải khớp push: đây là đường client làm mới khi vào lại ----
    const st2 = D(await c.ask("GetAllHeroStatus", []));
    const xNow = (st2.heros || []).find((h) => Number(h.hero_id) === X);
    check(Number(xNow && xNow.status) === 2, "5 GetAllHeroStatus cũng báo X = 2 (push và lần mở màn cùng một luật): " + (xNow && xNow.status));

    c.close();
    check(true, "T29c: " + pass + " PASS / " + fail + " FAIL");
  } catch (e) {
    fail += 1; console.log("FAIL  ngoại lệ: " + (e && e.stack || e));
  } finally {
    // Harness.finish() in tổng + thoát theo H.fail nên phải chuyển kết quả sang, nếu không test luôn xanh.
    H.pass = pass; H.fail = fail; H.failures = [];
    await H.finish();
  }
})();
