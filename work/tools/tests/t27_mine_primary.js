// T27 / #163 — thu hoạch + cướp cứ điểm: túi nhận ĐÚNG số client hứa, cả 3 loại mỏ.
//
// Số hứa tính lại độc lập theo client (MineralItemRender.js:427-470, PlunderVo.js MineralData), KHÔNG
// gọi yieldOf của server. Ảnh client: Cảng "#item_1002.jpg" = icon_id 1002 = item 10020 Động Lực; Rừng
// "#item_6001.jpg" = icon_id 6001 = item 60010 Xương Thú Nhỏ (tra bằng item.icon_id trong config).
//
// Chạy: MOCK_PORT=<cổng> PGDATABASE=ninja_test node work/tools/tests/t27_mine_primary.js
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));
const ROOT = path.join(__dirname, "../..");
const CONF = require(path.join(ROOT, "decoded/res_vn/res/ConfigData.json"));

const H = new Harness({
  schema: PORTS.schema("t27mine", process.env.T27_SCHEMA),
  mockPort: PORTS.mockPort(4, "T27_MOCK_PORT"),
  adminPort: PORTS.adminPort(4, "T27_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0; let fail = 0;
const check = (ok, msg) => { if (ok) { pass += 1; console.log("PASS  " + msg); } else { fail += 1; console.log("FAIL  " + msg); } };
const D = (r) => (r && r.data) || {};

// --- Công thức client, chép độc lập ---
function clientPromise(types, lv0, secs, plundered) {
  const lv = lv0 > 40 ? 40 : lv0;
  let times = Math.floor(secs / 180);
  if (plundered) times /= 2;
  const res = types === 1 ? 3000 + lv * 100 : 1 + Math.floor(lv / 10);
  return { primary: 5 * Math.floor(times * res / 20), stone: 5 * Math.floor(times * (3 / 20)), cards: 5 * Math.floor(times * (1 / 20)) };
}
const byIcon = (icon) => CONF.item.find((r) => String(r.icon_id) === String(icon));
const ITEM = { 2: byIcon(1002).id, 3: byIcon(6001).id };
const CARD = 40010;

const bag = async (c) => {
  const out = {};
  for (const it of Object.values(D(await c.ask("BagInfo", [])).items || {})) out[Number(it.item_id)] = Number(it.amount) || 0;
  return out;
};
const attr = async (c) => D(await c.ask("PlayerInfo", [])).player_attr || {};
const snap = async (c) => { const a = await attr(c); return { gold: Number(a.gold), stone: Number(a.stone), lv: Number(a.team_lv), exp: Number(a.team_exp), bag: await bag(c) }; };
const n = (o, id) => Number(o[id]) || 0;

let acct = null; let cid = 0;
async function signup() {
  const u = "t27_" + Date.now() + "_" + Math.floor(Math.random() * 1e4);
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
async function offline(c) {
  c.close();
  for (let i = 0; i < 100; i += 1) {
    const r = await pg("SELECT online_at FROM characters WHERE id = $1", [cid]);
    if (r.length && !r[0].online_at) break;
    await sleep(100);
  }
  await sleep(300);
}
async function setMines(mines) {
  await pg("UPDATE characters SET data = jsonb_set(data, '{misc,treasures}', $2::jsonb, true) WHERE id = $1", [cid, JSON.stringify(mines)]);
}
function mine(id, types, status, lv, secs) {
  const now = Math.floor(Date.now() / 1000);
  return { id, player_id: cid, player_name: "", player_lv: lv, player_icon: 10010, fight_value: 0, types, status, has_pick: 0,
    create_time: now - secs - 5, plunder_time: now - 5, hero_ids: "", heros: "[]" };
}
const FULL = 4 * 3600;

async function harvestCase(c, id, types, status, lv) {
  const label = "loại " + types + " status " + status + " cấp " + lv;
  const want = clientPromise(types, lv, FULL, status === 2);
  const a = await snap(c);
  const r = await c.ask("ReviceTreasure", [id]);
  const b = await snap(c);
  check(!r.error, label + ": thu hoạch thành công");
  check(b.gold - a.gold === (types === 1 ? want.primary : 0), label + ": vàng +" + (b.gold - a.gold) + ", hứa " + (types === 1 ? want.primary : 0));
  check(b.lv === a.lv && b.exp === a.exp, label + ": không cộng exp đội thay cho vật phẩm");
  if (types !== 1) {
    check(n(b.bag, ITEM[types]) - n(a.bag, ITEM[types]) === want.primary,
      label + ": item " + ITEM[types] + " +" + (n(b.bag, ITEM[types]) - n(a.bag, ITEM[types])) + ", hứa " + want.primary);
  }
  check(b.stone - a.stone === want.stone, label + ": KC +" + (b.stone - a.stone) + ", hứa " + want.stone);
  check(n(b.bag, CARD) - n(a.bag, CARD) === want.cards, label + ": thẻ +" + (n(b.bag, CARD) - n(a.bag, CARD)) + ", hứa " + want.cards);
  const again = await c.ask("ReviceTreasure", [id]);
  check(!!again.error, label + ": thu lần 2 bị từ chối");
  return want;
}

(async () => {
  try {
    await H.prepare();
    await H.startMock();

    check(ITEM[2] === 10020 && ITEM[3] === 60010, "icon_id tra đúng: 1002 = 10020, 6001 = 60010");

    let c = await signup();
    const totals = { 10020: 0, 60010: 0 };
    const start = await snap(c);
    await offline(c);
    const cases = [[1, 1, 40], [2, 1, 40], [3, 1, 40], [2, 2, 40], [3, 2, 40], [2, 1, 15], [3, 1, 15], [3, 1, 83]];
    await setMines(cases.map(([t, st, lv], i) => mine(9100 + i, t, st, lv, FULL)));
    c = await login();
    for (let i = 0; i < cases.length; i += 1) {
      const [t, st, lv] = cases[i];
      const w = await harvestCase(c, 9100 + i, t, st, lv);
      if (t !== 1) totals[ITEM[t]] += w.primary;
    }
    check(clientPromise(3, 83, FULL, false).primary === 100 && clientPromise(3, 83, FULL, false).cards === 20,
      "mỏ Rừng cấp 40+ hứa 100 tài nguyên chính + 20 thẻ (khớp số thật trên màn)");

    // Đăng nhập lại: đồ đã vào DB, không phải chỉ trong RAM.
    await sleep(500);
    await offline(c);
    c = await login();
    const after = await bag(c);
    check(n(after, 10020) - n(start.bag, 10020) === totals[10020], "login lại: Động Lực đủ " + totals[10020]);
    check(n(after, 60010) - n(start.bag, 60010) === totals[60010], "login lại: Xương Thú Nhỏ đủ " + totals[60010]);
    const rows = await pg("SELECT ref_id, sum(delta)::int AS d FROM ledger WHERE character_id = $1 AND cmd = 'ReviceTreasure' AND kind = 'item' GROUP BY ref_id", [cid]);
    const led = {}; for (const r of rows) led[Number(r.ref_id)] = r.d;
    check(led[10020] === totals[10020] && led[60010] === totals[60010], "ledger khớp: " + JSON.stringify(led));

    // Cướp thắng: mỏ đích NPC loại 1 + seq % 3, đi qua loại 2 và 3.
    const heroes = Object.keys(D(await c.ask("GetHeros", [])).heros || {});
    let done = { 2: false, 3: false };
    for (let i = 0; i < 6 && !(done[2] && done[3]); i += 1) {
      const t = D(await c.ask("SearchTreasure", [])).treasure || {};
      const ty = Number(t.types);
      if (!(ty === 2 || ty === 3) || done[ty]) continue;
      const want = clientPromise(ty, Number(t.player_lv), Number(t.plunder_time) - Number(t.create_time), true);
      const a = await snap(c);
      const bf = await c.ask("BeforePlunderTreasure", [t.player_id, t.id, String(heroes[0]), ""]);
      const af = await c.ask("AfterPlunderTreasure", [D(bf).sign, 1]);
      const b = await snap(c);
      check(!af.error, "cướp thắng mỏ loại " + ty + " thành công " + JSON.stringify(af.error || ""));
      check(n(b.bag, ITEM[ty]) - n(a.bag, ITEM[ty]) === want.primary,
        "cướp loại " + ty + ": item " + ITEM[ty] + " +" + (n(b.bag, ITEM[ty]) - n(a.bag, ITEM[ty])) + ", hứa " + want.primary);
      check(b.lv === a.lv && b.exp === a.exp, "cướp loại " + ty + ": không cộng exp đội");
      done[ty] = true;
    }
    check(done[2] && done[3], "đã cướp đủ cả 2 loại mỏ");
    c.close();

    // Đối chứng âm: code cũ (ghim commit trước sửa) không trao item ở Cảng/Rừng.
    const old = execFileSync("git", ["show", "2a4831fb:work/server/mineral_state.js"], { cwd: ROOT, encoding: "utf8" });
    check(/return null;\s*\}\s*\n*\s*\/\/ Một lệnh của A/.test(old) && !/10020|60010/.test(old), "đối chứng âm: payPrimary cũ không có 10020/60010, Rừng trả null");
  } catch (e) {
    fail += 1; console.log("FAIL  ngoại lệ: " + (e && e.stack || e));
  } finally {
    // Harness.finish() in tổng + thoát theo H.fail nên phải chuyển kết quả sang, nếu không test luôn xanh.
    H.pass = pass; H.fail = fail; H.failures = [];
    await H.finish();
  }
})();
