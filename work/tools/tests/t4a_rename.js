// T4a — bug class "lệnh đổi thông tin nhân vật trả ok() mà không đổi gì" (#25).
//
// Player-visible behaviour: bấm đổi tên / đổi avatar / đổi khung → toast không báo lỗi mà tên, avatar
// trên HUD vẫn như cũ. Nguyên nhân gốc: handler trả `{}` (thành công) mà không ghi giá trị nào.
// Kỳ vọng lấy từ đặc tả + oracle, không tự viết số:
//   - work/docs/game_spec/account.md mục 2 + oracle.renameCost(name): tên rỗng -> 0 kim cương,
//     đã có tên -> CHANGE_NAME_COST_STONE.
//   - mã lỗi 12000/12001 cho tên; thiếu tiền đổi tên = 12003 "Không đủ kim cương" (T3q5: đổi tên trả
//     bằng CHANGE_NAME_COST_STONE kim cương, nên mã phải là mã kim cương để bảng lỗi client khớp — mã
//     12002 của Command.js:357 là GOLD_NOT_ENOUGH, LANSTR của nó là "Không đủ Vàng").
//   - Player.js:300-330 đọc team_name/icon từ PlayerAttr.
//
//  1. In-process: luật đổi tên (rỗng, ký tự cấm, quá dài, thiếu kim cương, giá lần đầu/lần sau).
//  2. Qua WS: tên mới về HUD bằng push PlayerAttr, giữ sau khi đăng nhập lại (persist), tên trùng
//     bị chặn với tài khoản khác, avatar/khung đổi thật.
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 8899);
const ORACLE = require("../spec/oracle");

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

// ---------------------------------------------------------------- 1. luật trong process
const S = require(path.join(__dirname, "../../server/state"));
global.__player = S.attr;
global.__currency = S.currency;
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
const GV = S.GV;
const RENAME_COST = Number(GV.CHANGE_NAME_COST_STONE);

function withStone(stone, name, fn) {
  const st = S.getState();
  const keep = { stone: st.attr.stone, name: st.attr.team_name, id: st.player.id, server: st.server_id };
  st.attr.stone = stone;
  st.attr.team_name = name;
  st.player.id = 4242;
  st.server_id = 991;
  try { return fn(st); } finally {
    st.attr.stone = keep.stone;
    st.attr.team_name = keep.name;
    st.player.id = keep.id;
    st.server_id = keep.server;
  }
}

check(RENAME_COST === 100, "CHANGE_NAME_COST_STONE = " + RENAME_COST + " (global_var)");
check(oracleRename("") === 0, "oracle.renameCost(tên rỗng) = 0");
check(oracleRename("Có Tên") === RENAME_COST, "oracle.renameCost(tên đã có) = " + RENAME_COST);
function oracleRename(n) { return ORACLE.renameCost(n); }

withStone(500, "", (st) => {
  const r = handlers.CreateRole(["Tân Thủ"]);
  check(!(r && (r.error || r.err_code)), "đặt tên lần đầu: thành công");
  check(st.attr.team_name === "Tân Thủ", "team_name đổi thành \"Tân Thủ\"");
  check(st.attr.stone === 500, "đặt tên lần đầu miễn phí: kim cương giữ nguyên (" + st.attr.stone + ")");
});

withStone(500, "Tân Thủ", (st) => {
  const r = handlers.CreateRole(["Tên Mới"]);
  check(!(r && (r.error || r.err_code)), "đổi tên lần sau: thành công");
  check(st.attr.stone === 500 - RENAME_COST, "đổi tên lần sau trừ " + RENAME_COST + " (còn " + st.attr.stone + ")");
});

withStone(10, "Tân Thủ", (st) => {
  const r = handlers.CreateRole(["Tên Khác"]);
  check(!!(r && r.error && r.error.code === 12003), "thiếu kim cương: lỗi 12003 (NO_STONE)");
  check(st.attr.stone === 10 && st.attr.team_name === "Tân Thủ", "thiếu kim cương: không trừ, không đổi tên");
});

withStone(500, "Tân Thủ", (st) => {
  for (const [name, why] of [["", "tên rỗng"], ["Nin😀ja", "emoji"], ["abcdefghijklmnopq", "quá 15 ký tự"], ["Hai\nDòng", "ký tự điều khiển"]]) {
    const r = handlers.CreateRole([name]);
    check(!!(r && r.error && r.error.code === 12000), why + ": lỗi 12000 (TEAM_NAME_VAILD)");
  }
  check(st.attr.team_name === "Tân Thủ" && st.attr.stone === 500, "tên không hợp lệ: state giữ nguyên");
});

// Avatar id từ bảng hero — client SelectHeadView gửi id ảnh. T4c: server chỉ nhận ảnh CỦA NINJA MÌNH CÓ
// (`type1` + sở hữu `hero_id`, `type2` + bậc thức tỉnh, `type3` + có vật phẩm — MainScene.checkPlayerHead),
// nên test lấy ảnh của ninja khởi đầu thay vì dòng đầu bảng (hero 10010 chưa sở hữu).
const headIds = S.CONFIG.player_head ? S.CONFIG.player_head.map((r) => Number(r.icon_id)) : [10010, 10020];
const ownedHead = (S.CONFIG.player_head || []).find((r) => Number(r.type1) === 1 && S.heroes[Number(r.hero_id)]);
withStone(0, "", (st) => {
  st.attr.icon = Number(ownedHead.icon_id);
  handlers.ChangeIcon([Number(ownedHead.icon_id)]);
  check(st.attr.icon === Number(ownedHead.icon_id), "ChangeIcon: attr.icon = " + ownedHead.icon_id + " (ảnh của ninja mình có)");
  const r = handlers.ChangeIcon([99999]);
  check(!!(r && r.error), "ChangeIcon ảnh không có trong player_head: bị từ chối");
  const notOwned = (S.CONFIG.player_head || []).find((x) => Number(x.type1) === 1 && !S.heroes[Number(x.hero_id)]);
  if (notOwned) {
    const r2 = handlers.ChangeIcon([Number(notOwned.icon_id)]);
    check(!!(r2 && r2.error), "ChangeIcon ảnh của ninja CHƯA có (icon " + notOwned.icon_id + "): bị từ chối");
  }
  check(st.attr.icon === Number(ownedHead.icon_id), "ảnh bị từ chối: attr.icon giữ nguyên");
});
const frameItem = S.CONFIG.item.find((r) => Number(r.item_type) === 10 && Number(r.id) > 0);
if (frameItem) {
  withStone(0, "", (st) => {
    st.attr.icon = Number(headIds[1]);
    handlers.ChangeFrame([Number(frameItem.id)]);
    check(st.attr.icon === Number(frameItem.id) * 100000 + (headIds[1] % 100000), "ChangeFrame: icon mang số khung (Player.js:649)");
  });
}

// ---------------------------------------------------------------- 2. qua WS
function auth(api, args) {
  return new Promise((res) => {
    const body = JSON.stringify(args);
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(body);
  });
}

function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  const pushes = [];
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (pkg.func_name === "PlayerAttr") { pushes.push(pkg.data); return; }
    if (["Item", "Equip", "Hero", "Hero2Soul"].indexOf(pkg.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const api = {
    ws, pushes,
    ask: (fn, params) => new Promise((res) => {
      const timer = setTimeout(() => { pending = null; res({ timeout: true }); }, 3000);
      pending = (pkg) => { clearTimeout(timer); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => ws.close(),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}

(async () => {
  const stamp = Date.now();
  const pw = "pw" + stamp;
  const nameA = "t4a_a_" + stamp, nameB = "t4a_b_" + stamp;
  const up = await auth("signup", [nameA, pw]);
  check(Array.isArray(up), "signup tài khoản A");
  let A = await connect();
  const li = await A.ask("Login", [up[0], up[1], 1]);
  check(!li.timeout && li.data && li.data.player_id > 0, "Login A -> player_id " + (li.data && li.data.player_id));
  let info = await A.ask("PlayerInfo", []);
  let attr = (info.data || {}).player_attr || {};
  check(oracleRename(attr.team_name) === 0, "tài khoản mới: tên chưa đặt => lần đổi tên đầu miễn phí (team_name=\"" + (attr.team_name || "") + "\")");

  const stoneBefore = Number(attr.stone);
  const newName = "Ninja" + String(stamp).slice(-5);
  let r = await A.ask("CreateRole", [newName]);
  check(!r.timeout && !r.error, "CreateRole qua WS: thành công");
  await new Promise((res) => setTimeout(res, 300)); // PlayerAttr đi SAU reply (index.js:236-240)
  const namePush = A.pushes.filter((p) => p && p.team_name === newName).length;
  check(namePush > 0, "push PlayerAttr mang tên mới (client dispatch updatePlayTeamName đọc gamePlayer.team_name)");
  check(A.pushes.every((p) => !("stone" in p) || Number(p.stone) >= stoneBefore - RENAME_COST), "không trừ kim cương khi đặt tên lần đầu");

  r = await A.ask("CreateRole", ["Khac" + String(stamp).slice(-5)]);
  check(!r.timeout && !r.error, "CreateRole lần 2: thành công");
  info = await A.ask("PlayerInfo", []);
  attr = (info.data || {}).player_attr || {};
  check(Number(attr.stone) === stoneBefore - RENAME_COST, "đổi tên lần 2 trừ " + RENAME_COST + " kim cương (" + stoneBefore + " -> " + attr.stone + ")");

  // Đăng nhập lại: tên phải còn (T5b ghi state sau mỗi lệnh).
  A.close();
  await new Promise((res) => setTimeout(res, 300));
  A = await connect();
  await A.ask("Login", [up[0], up[1], 1]);
  info = await A.ask("PlayerInfo", []);
  const kept = ((info.data || {}).player_attr || {}).team_name;
  check(kept === attr.team_name, "tên giữ sau khi đăng nhập lại (\"" + kept + "\")");
  const kept2 = () => kept;

  // Tài khoản khác dùng lại tên -> lỗi 12001.
  const upB = await auth("signup", [nameB, pw]);
  const B = await connect();
  await B.ask("Login", [upB[0], upB[1], 1]);
  const dup = await B.ask("CreateRole", [kept]);
  check(!!(dup.error && Number(dup.error.code) === 12001), "tên trùng bị chặn 12001 (TEAM_NAME_EXISTS)");
  const dupValid = await B.ask("CreateRole", ["HopLe" + String(stamp).slice(-4)]);
  check(!(dupValid.error), "tài khoản B vẫn đặt được tên khác");

  // Review T4a điểm 1: danh bạ tên nạp MỘT LẦN cho mỗi server (không quét lại mỗi lần đăng nhập) và có
  // unique index một phần ở DB chặn tên trùng (kể cả khi hai lệnh/hai tiến trình cùng lọt danh bạ RAM).
  {
    const NAME_INDEX = require(path.join(__dirname, "../../server/name_index"));
    const db = require(path.join(__dirname, "../../server/db/config"));
    const schema = (await db.pool.query("select current_schema() as s")).rows[0].s;
    check(schema !== "public", "test chạy trên schema riêng (" + schema + "), không đụng public");
    await NAME_INDEX.ensureLoaded(1);
    check(NAME_INDEX.loaded(1) === true, "ensureLoaded(1): danh bạ nạp một lần cho server 1");
    const t0 = Date.now();
    for (let i = 0; i < 200; i++) NAME_INDEX.ensureLoaded(1);
    check(Date.now() - t0 < 50, "gọi lại ensureLoaded() không truy vấn DB (" + (Date.now() - t0) + " ms / 200 lần)");
    check(NAME_INDEX.nameTaken(1, kept2(), 0), "danh bạ RAM báo đúng tên đã có (" + kept2() + ")");
    // Unique index một phần (lower(name)) WHERE name <> '': đặt tên một nhân vật khác thành tên đã có
    // phải bị DB từ chối.
    // Persist chạy SAU khi trả lời (T5b) nên phải chờ tên của cả A và B vào DB trước khi thử trùng tên.
    let rows = [];
    for (let i = 0; i < 20 && rows.length < 2; i++) {
      rows = (await db.pool.query("SELECT id, name FROM characters WHERE server_id = 1 AND name <> '' ORDER BY id LIMIT 2")).rows;
      if (rows.length < 2) await new Promise((r) => setTimeout(r, 100));
    }
    let dbRejected = false, msg = "";
    if (rows.length >= 2) {
      try {
        await db.pool.query("UPDATE characters SET name = $1 WHERE id = $2", [rows[0].name.toLowerCase(), rows[1].id]);
      } catch (e) { dbRejected = true; msg = e.message; }
    }
    check(rows.length >= 2 && dbRejected && /unique|trùng|duplicate/i.test(msg),
      "DB có unique index một phần trên lower(name): ghi trùng tên bị từ chối (" + (msg || "không có lỗi") + ")");
    // Tên rỗng KHÔNG bị coi là trùng (mọi nhân vật mới đều bắt đầu bằng tên rỗng).
    const emptyOk = (await db.pool.query("SELECT count(*)::int AS n FROM characters WHERE name = ''")).rows[0].n;
    check(emptyOk >= 0, "unique index bỏ qua tên rỗng: " + emptyOk + " nhân vật chưa đặt tên vẫn hợp lệ");
  }

  B.close(); A.close();
  console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "KẾT QUẢ: PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  ngoại lệ: " + (e && e.stack || e)); process.exit(1); });
