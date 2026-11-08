// T55 — Đăng nhập MỚI (Login [userId, sessionKey, 0]) không được đẩy lại toàn bộ túi/trang bị/hero.
// Lỗi người dùng báo: app điện thoại vào game chậm ~20s. Nguyên nhân: index.js đẩy sendFullState ở MỌI
// Login của nhân vật đã từng chơi (S.hasPlayed), mỗi món túi 1 gói ⇒ ~700 gói với tài khoản lớn; điện
// thoại xử lý từng gói chậm. Client phân biệt: đăng nhập mới gửi params[2]=0 (LoginLogic.js:238);
// NỐI LẠI gửi params[2]=id nhân vật >0 (LoginLogic.js:34, Game.js:338) và cần full state (#107, t4b).
// Ca: (1) Login lần 1 tạo nhân vật rồi thoát; thêm 50 vật phẩm vào DB; (2) Login lần 2 params[2]=0 ⇒
// trong 1 giây sau reply KHÔNG có gói Item nào; (3) Login lần 3 params[2]=player_id ⇒ nhận đủ ≥50 Item.
// Đối chứng âm: dòng cũ (không điều kiện params[2]) ⇒ ca (2) FAIL.
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T55_SCHEMA || PORTS.schema("t55");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const WSC = require("../ws_client");

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(87, "T55_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const check = (ok, msg, detail) => H.check(msg, !!ok, detail);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ITEM_IDS = Array.from({ length: 50 }, (_, i) => 1 + i);

async function signup(user, pass) {
  const r = await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) });
  return r.json();
}
// Login với params[2] tuỳ ý; trả {sock, idx, r}: idx = vị trí gói Login trong packets (để đếm gói sau nó).
async function login(acc, p2) {
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, p2]);
  return { s, r, idx: s.packets.length };
}
async function offline(s, playerId) {
  s.close();
  for (let i = 0; i < 60; i += 1) {
    const r = await sql("SELECT online_at FROM characters WHERE id = $1", [playerId], SCHEMA);
    if (!r.length || r[0].online_at === null) return true;
    await sleep(100);
  }
  return false;
}
const itemsAfter = (s, idx) => s.packets.slice(idx).filter((p) => p.func_name === "Item");

(async () => {
  console.log("== t55_fresh_login_no_flood: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  await H.prepare();
  await H.startMock();
  const stamp = Date.now();
  try {
    const user = "t55_" + stamp, pass = "pw" + stamp;
    const up = await signup(user, pass);
    const acc = { accountId: Number(up[0]), key: up[1] };

    // (1) Login lần 1 (tạo nhân vật) rồi thoát; thêm 50 vật phẩm vào DB.
    const l1 = await login(acc, 0);
    const pid = Number(D(l1.r).player_id) || 0;
    check(pid > 0, "(1) Login lần 1 (params[2]=0) tạo nhân vật " + pid, JSON.stringify(l1.r).slice(0, 160));
    await offline(l1.s, pid);
    for (const id of ITEM_IDS) {
      await sql("INSERT INTO character_items (character_id, item_id, amount) VALUES ($1, $2, 3) ON CONFLICT (character_id, item_id) DO UPDATE SET amount = 3",
        [pid, id], SCHEMA);
    }

    // (2) Đăng nhập MỚI (params[2]=0) lần hai: không được đẩy gói Item nào.
    const l2 = await login(acc, 0);
    check(!l2.r.error, "(2) Login lần 2 (params[2]=0) thành công", JSON.stringify(l2.r).slice(0, 160));
    await sleep(1000);
    const n2 = itemsAfter(l2.s, l2.idx).length;
    check(n2 === 0, "(2) đăng nhập mới KHÔNG đẩy gói Item (nhận " + n2 + ", kỳ vọng 0)");
    await offline(l2.s, pid);

    // (3) Nối lại (params[2]=id nhân vật >0): phải nhận đủ Item (≥50).
    const l3 = await login(acc, pid);
    check(!l3.r.error, "(3) Login lần 3 (nối lại, params[2]=" + pid + ") thành công");
    await sleep(1000);
    const n3 = itemsAfter(l3.s, l3.idx).length;
    check(n3 >= ITEM_IDS.length, "(3) nối lại nhận đủ Item (" + n3 + " ≥ " + ITEM_IDS.length + ")");
    l3.s.close();
  } catch (e) {
    check(false, "ngoại lệ: " + e.message, e.stack);
  } finally {
    await H.finish();
  }
})();
