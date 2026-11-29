// J110 — VÒNG QUAY 3 vòng (Vật phẩm/Medal · Vàng · Kim cương) đúng 3 ảnh game gốc
// (work/tools/reports/T32/goc_1_medal.png, goc_2_vang.png, goc_3_kc.png).
//   · LuckyInfo: mỗi tab đúng 12 ô + số lượng + giá riêng (nguồn: server/data/lucky_wheels.json);
//   · quay 1 lượt và x10: trừ ĐÚNG tiền của tab (Huân Chương 10050 ×99 / 999999 vàng / 999 KC;
//     x10 = 9 lượt vì client in "10%off"), túi tăng ĐÚNG món của ô trúng (promised = received, có push),
//     LuckyLogs có dòng của lượt đó, PlayerLuckyInfo đếm đúng số lượt của tab;
//   · thiếu tiền: bị chặn bằng lỗi tiếng Việt và KHÔNG trừ gì.
// Cách chạy: MOCK_PORT=54800 PGDATABASE=ninja_test node work/tools/tests/t32_lucky.js
const path = require("path");
const { spawn } = require("child_process");
const WSC = require(path.join(__dirname, "../ws_client"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const PORTS = require(path.join(__dirname, "../ports"));
const WHEEL = require(path.join(__dirname, "../../server/data/lucky_wheels.json"));

const MOCK_PORT = PORTS.mockPort(12, "T32_MOCK_PORT");
const SCHEMA = PORTS.schema("t32", process.env.T32_SCHEMA);
const SERVER = path.join(__dirname, "../../server");
const PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MEDAL = 10050;          // Huân Chương — tiền của tab "Vật phẩm rút thưởng"
const RING = (tab) => WHEEL.rings.find((r) => Number(r.tab) === Number(tab));

let pass = 0, fail = 0;
// check(điều_kiện, tên, chi_tiết) — sai thứ tự tham số từng làm mọi phép kiểm PASS vô nghĩa.
function check(cond, name, detail) {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
}

function pg() {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
    options: PGOPTIONS,
  };
  return new PgClient(cfg);
}
async function sql(text, params) {
  const c = pg();
  await c.connect();
  try { return (await c.query(text, params || [])).rows; } finally { await c.end(); }
}
const ENV = () => Object.assign({}, process.env, { PGDATABASE: PORTS.testDatabase(), PGOPTIONS });

async function startMock() {
  const logs = [];
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
    env: Object.assign({}, ENV(), { MOCK_PORT: String(MOCK_PORT), MOCK_TEST: "1" }), stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 300; i += 1) {
    await sleep(100);
    try {
      const r = await fetch("http://127.0.0.1:" + MOCK_PORT + "/auth?api=get_server_list", { method: "POST", body: "[]" });
      if (r.ok) return { child, logs };
    } catch (e) { /* chưa lên */ }
  }
  throw new Error("mock không lên ở " + MOCK_PORT + ":\n" + logs.join("").slice(-800));
}

async function auth(api, args) {
  const r = await fetch("http://127.0.0.1:" + MOCK_PORT + "/auth?api=" + api, { method: "POST", body: JSON.stringify(args) });
  const j = await r.json();
  return j;
}

// Tài khoản: signup → Login (tạo nhân vật) → sửa tiền/túi bằng SQL → Login lại (state đọc từ DB).
async function account(tag, gold, stone, medals) {
  const stamp = Date.now() + "_" + tag;
  const user = "t32_" + stamp, pw = "pw" + stamp;
  // /auth?api=signup trả [accountId, sessionKey]; Login nhận ĐÚNG cặp đó (index.js:465-472).
  const reg = await auth("signup", [user, pw]);
  if (!Array.isArray(reg)) throw new Error("signup hỏng: " + JSON.stringify(reg).slice(0, 200));
  let s = await WSC.connect(MOCK_PORT);
  const first = await s.ask("Login", [reg[0], reg[1], 1], 20000);
  const pid = Number(first.data && first.data.player_id);
  if (!pid) throw new Error("Login lần 1 hỏng: " + JSON.stringify(first).slice(0, 400));
  s.close();
  await sleep(500);
  await sql("UPDATE characters SET gold=$1, stone=$2 WHERE id=$3", [gold, stone, pid]);
  await sql("DELETE FROM character_items WHERE character_id=$1 AND item_id=$2", [pid, MEDAL]);
  if (medals > 0) await sql("INSERT INTO character_items (character_id,item_id,amount) VALUES ($1,$2,$3)", [pid, MEDAL, medals]);
  const relog = await auth("signin", [user, pw]);
  if (!Array.isArray(relog)) throw new Error("signin hỏng: " + JSON.stringify(relog).slice(0, 200));
  s = await WSC.connect(MOCK_PORT);
  const again = await s.ask("Login", [relog[0], relog[1], 1], 20000);
  if (!again.data || !again.data.player_id) throw new Error("Login lần 2 hỏng: " + JSON.stringify(again).slice(0, 300));
  return { sock: s, pid };
}

async function state(sock) {
  const info = await sock.ask("PlayerInfo", [], 15000);
  const bag = await sock.ask("BagInfo", [], 15000);
  const items = {}, equips = {};
  // BagInfo trả MAP {0:{item_id,amount},1:...} (z_seed_heroes.js:8-13), không phải mảng.
  for (const r of Object.values((bag.data && bag.data.items) || {})) items[Number(r.item_id)] = Number(r.amount);
  for (const r of Object.values((bag.data && bag.data.equip) || {})) equips[Number(r.equip_id)] = Number(r.amount);
  // Trang bị cfg type 2/3 (vd Bí Kíp Ninja 30105) được cấp bằng addSecret — mỗi bản là 1 bí kíp riêng,
  // KHÔNG nằm trong BagInfo.equip ⇒ đếm thêm từ GetSecrets theo equip_id (trước đây trúng ô này là đỏ oan).
  const sec = await sock.ask("GetSecrets", [], 15000);
  for (const r of ((sec.data && sec.data.secrets) || [])) equips[Number(r.equip_id)] = (equips[Number(r.equip_id)] || 0) + 1;
  const a = (info.data && info.data.player_attr) || {};
  return { gold: Number(a.gold) || 0, stone: Number(a.stone) || 0, items, equips };
}
const amountOf = (st, type, id) => (Number(type) === 2 ? (st.equips[id] || 0) : (st.items[id] || 0));

async function main() {
  const { child, logs } = await startMock();
  const push = { item: 0, equip: 0 };
  let sock = null;
  try {
    const acc = await account("rich", 12000000, 20000, 5000);
    sock = acc.sock;
    sock.onPush("Item", () => { push.item += 1; });
    sock.onPush("Equip", () => { push.equip += 1; });
    // 13/11: Bí Kíp Ninja 30105 đi qua addSecret ⇒ gói "Secret" (không phải "Equip"), tính vào push.equip.
    sock.onPush("Secret", () => { push.equip += 1; });

    const events = await sock.ask("GetAllEvents", [], 15000);
    const list = [];
    for (const card of Object.values((events.data && events.data.events) || {})) {
      if (Array.isArray(card)) for (const ev of card) if (Number(ev.types) === 101) list.push(Number(ev.id));
    }
    const wheelId = list[0] || 9101;
    check(list.length >= 1, "có sự kiện vòng quay (types 101) để mở màn", "id=" + list.join(","));

    const info = await sock.ask("LuckyInfo", [], 15000);
    const basic = (info.data && info.data.luckys && info.data.luckys[wheelId]) || {};
    const pool = (info.data && info.data.items && info.data.items[wheelId]) || [];
    check(Number(basic.gold_cost) === Number(RING(1).cost.amount) && Number(basic.stone_cost) === Number(RING(2).cost.amount),
      "LuckyInfo: giá theo tab = cấu hình (vàng 999999 / KC 999)",
      "gold_cost=" + basic.gold_cost + " stone_cost=" + basic.stone_cost);
    check(Number(basic.item_id) === MEDAL && Number(basic.item_amount) === 99 && Number(basic.item_enable) === 1,
      "LuckyInfo: tab Vật phẩm (Medal) = Huân Chương " + MEDAL + " ×99, đã mở",
      "item_id=" + basic.item_id + " item_amount=" + basic.item_amount);

    // J113 — khung "Quy tắc": server phải gửi descble có dấu "$" + đúng 3 dòng của `rule` trong
    // lucky_wheels.json; thiếu "$" thì LotteryView.js:928-940 trả "" và client KHÔNG vẽ khung (lỗi J113).
    const desc = String(basic.descble || "");
    const ruleTxt = (desc.split("$")[1] || "").replace(/;/g, "\n");
    const ruleLines = ruleTxt.split("\n").filter((l) => l.trim());
    check(desc.includes("$") && ruleLines.length === 3, "LuckyInfo: descble có '$' + 3 dòng Quy tắc",
      "lines=" + ruleLines.length + " [" + ruleLines.join(" | ") + "]");
    check(ruleTxt.trim() === String(WHEEL.rule || "").replace(/;/g, "\n").trim(),
      "Quy tắc: chữ client vẽ = nguyên văn `rule` trong lucky_wheels.json", ruleTxt.replace(/\n/g, " / "));
    const kcCells = RING(2).cells;
    check([1, 3, 6, 8, 10].every((i) => Number(kcCells[i].item_id) === 21070 && Number(kcCells[i].item_type) === 1)
      && Number(kcCells[4].item_id) === 31605 && Number(kcCells[4].item_type) === 1,
      "ô tab KC: 5 ô Hồn = Hồn Kinshiki 21070 (J248), ô mắt đỏ = mảnh 31605 (luật 15/11)",
      kcCells.map((c) => c.item_id).join(","));

    const RING_NAMES = { 1: "Vàng", 2: "KC", 3: "Vật phẩm/Medal" };
    for (const tab of [1, 2, 3]) {
      const cfg = RING(tab).cells;
      const cells = pool.filter((c) => Number(c.lucky_type) === tab);
      const same = cells.length === 12 && cfg.every((c, i) =>
        Number(cells[i].item_id) === Number(c.item_id) && Number(cells[i].item_amount) === Number(c.amount)
        && Number(cells[i].seq) === tab * 100 + i);
      check(same, "LuckyInfo vòng " + RING_NAMES[tab] + ": đúng 12 ô, đúng thứ tự + số lượng",
        cells.map((c) => c.item_id + "x" + c.item_amount).join(" "));
    }

    // ---- quay 1 lượt từng vòng ----
    for (const tab of [1, 2, 3]) {
      const cfg = RING(tab);
      const price = Math.floor(Number(cfg.cost.amount));
      const before = await state(sock);
      const logsBefore = ((await sock.ask("LuckyLogs", [wheelId], 15000)).data || {}).logs || [];
      push.item = 0; push.equip = 0;
      const r = await sock.ask("Lucky", [wheelId, tab, 1], 20000);
      const log = (r.data && r.data.logs && r.data.logs[0]) || null;
      const cell = log ? RING(tab).cells[Number(log.seq) - tab * 100] : null;
      const after = await state(sock);
      check(!!log && !!cell, "quay 1 lượt vòng " + RING_NAMES[tab] + ": trả log có seq tra được ô",
        log ? "seq=" + log.seq + " (" + (cell && cell.name) + ")" : JSON.stringify(r).slice(0, 160));
      if (!log || !cell) continue;
      if (tab === 1) check(after.gold === before.gold - price, "trừ đúng 999999 vàng", before.gold + " → " + after.gold);
      if (tab === 2) check(after.stone === before.stone - price, "trừ đúng 999 KC", before.stone + " → " + after.stone);
      if (tab === 3) check(after.items[MEDAL] === before.items[MEDAL] - price, "trừ đúng 99 Huân Chương",
        before.items[MEDAL] + " → " + after.items[MEDAL]);
      const got = amountOf(after, cell.item_type, Number(cell.item_id));
      const want = amountOf(before, cell.item_type, Number(cell.item_id)) + Number(cell.amount);
      check(got === want, "túi nhận ĐÚNG món ô trúng (" + cell.name + " ×" + cell.amount + ")",
        "item " + cell.item_id + " " + amountOf(before, cell.item_type, Number(cell.item_id)) + " → " + got);
      const pushed = Number(cell.item_type) === 2 ? push.equip : push.item;
      check(pushed >= 1, "quà về túi bằng PUSH (" + (Number(cell.item_type) === 2 ? "Equip" : "Item") + ")", "push=" + pushed);
      const used = (await sock.ask("PlayerLuckyInfo", [wheelId], 15000)).data || {};
      const field = { 1: "gold", 2: "stone", 3: "item" }[tab];
      check(Number(used[field]) >= 1, "Số rút thưởng vòng " + RING_NAMES[tab] + " tăng theo tab", field + "=" + used[field]);
      const logsAfter = ((await sock.ask("LuckyLogs", [wheelId], 15000)).data || {}).logs || [];
      check(logsAfter.length === logsBefore.length + 1, "Lịch sử nhận thưởng có thêm dòng",
        logsBefore.length + " → " + logsAfter.length);
    }

    // ---- x10 (10 lượt = 9 lượt vì "10%off") ----
    for (const tab of [1, 2, 3]) {
      const cfg = RING(tab);
      const price = Math.floor(Number(cfg.cost.amount) * 10 * Number(WHEEL.discount_x10) / 100);
      const before = await state(sock);
      push.item = 0; push.equip = 0;
      const r = await sock.ask("Lucky", [wheelId, tab, 10], 25000);
      const logs = (r.data && r.data.logs) || [];
      const after = await state(sock);
      check(logs.length === 10, "x10 vòng " + RING_NAMES[tab] + ": trả 10 dòng log", "n=" + logs.length);
      if (tab === 1) check(after.gold === before.gold - price, "x10 trừ " + price + " vàng (10 lượt −10%)", before.gold + " → " + after.gold);
      if (tab === 2) check(after.stone === before.stone - price, "x10 trừ " + price + " KC (10 lượt −10%)", before.stone + " → " + after.stone);
      if (tab === 3) check(after.items[MEDAL] === before.items[MEDAL] - price, "x10 trừ " + price + " Huân Chương (10 lượt −10%)",
        before.items[MEDAL] + " → " + after.items[MEDAL]);
      let ok = logs.length === 10;
      for (const lg of logs) {
        const c = RING(tab).cells[Number(lg.seq) - tab * 100];
        if (!c) { ok = false; break; }
      }
      check(ok && (push.item + push.equip) >= 10, "x10: 10 món về túi bằng push", "push=" + (push.item + push.equip));
    }

    // ---- thiếu tiền: chặn + không trừ ----
    const poor = await account("poor", 0, 0, 0);
    const ps = poor.sock;
    for (const tab of [1, 2, 3]) {
      const before = await state(ps);
      const r = await ps.ask("Lucky", [wheelId, tab, 1], 20000);
      const after = await state(ps);
      const msg = (r.error && r.error.msg) || "";
      check(!!r.error && /Không đủ/.test(msg), "thiếu tiền vòng " + RING_NAMES[tab] + ": bị chặn, lỗi tiếng Việt", msg);
      check(after.gold === before.gold && after.stone === before.stone && after.items[MEDAL] === before.items[MEDAL],
        "thiếu tiền vòng " + RING_NAMES[tab] + ": KHÔNG trừ gì",
        "vàng " + before.gold + "→" + after.gold + " KC " + before.stone + "→" + after.stone);
      const used = (await ps.ask("PlayerLuckyInfo", [wheelId], 15000)).data || {};
      check(!Number(used.gold) && !Number(used.stone) && !Number(used.item),
        "thiếu tiền: bộ đếm lượt vẫn 0", JSON.stringify(used));
    }
    ps.close();
  } finally {
    if (sock) sock.close();
    try {
      await fetch("http://127.0.0.1:" + MOCK_PORT + "/__shutdown");
    } catch (e) {
      try { child.kill(); } catch (e2) { /* đã chết */ }
    }
    await sleep(300);
  }
  console.log("\n" + (fail ? "ĐỎ" : "XANH") + ": " + pass + " pass, " + fail + " fail (" + SCHEMA + ", mock " + MOCK_PORT + ")");
  if (fail) console.log(logs.join("").slice(-500));
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
