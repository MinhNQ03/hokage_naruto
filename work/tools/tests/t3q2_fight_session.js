// T3q2 regression: a fight can be settled once, and only by the session its own Before* opened.
// Bug class: "kẹt / đứng im" — the battle is over but the result is rejected ("Phiên chiến đấu
// không hợp lệ"), the screen stays, and the next fight inherits stale state.
// Root cause covered here: server/fight_session.js (one session table for every Before*/After* pair).
//  1. BeforeSpecialFight (Thí Luyện 55001 / Chinh Phục 55051) + AfterFight — what FightScene really
//     sends for those views (FightScene.js:761-811) — must settle, not be rejected by kind.
//  2. Every Before*Fight -> the matching After*Fight settles once; a second After* with the same sign
//     must be refused (no double reward).
//  3. An After* with no Before* must be refused (AfterTowerFight used to climb the tower for free).
//  4. A dropped socket (battle scene gone) must clear the session: a new fight still settles.
//  5. Sessions belong to the player that opened them: two logged-in players interleaving fights
//     never drop or settle each other's sessions.
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 8899);
const URL = process.env.MOCK_URL || "ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc";

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

// /auth gives the session Login needs; the character (and its id) is loaded from Postgres by Login.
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

// One request -> exactly one reply (the client hangs when a command never answers).
function connect() {
  const ws = new WebSocket(URL);
  let pending = null, seen = 0;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (pkg.func_name === "PlayerAttr" || pkg.func_name === "Item" || pkg.func_name === "Equip" || pkg.func_name === "Hero") return;
    seen++;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const ready = new Promise((res) => ws.on("open", () => res(api)));
  const api = {
    ws, seen: () => seen,
    ask: (fn, params, ms) => new Promise((res) => {
      const timer = setTimeout(() => { pending = null; res({ timeout: true, func_name: fn }); }, ms || 2500);
      pending = (pkg) => { clearTimeout(timer); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
  };
  return ready;
}
const err = (pkg) => !!(pkg && (pkg.error || pkg.err_code));
const sign = (pkg) => pkg && pkg.data && pkg.data.sign;

(async () => {
  const c = await connect();

  // 1. Special chapter (trial/beast) settles through AfterFight.
  let r = await c.ask("BeforeSpecialFight", [55001, 1, ""]);
  check(!!sign(r), "BeforeSpecialFight 55001 trả sign");
  const s1 = sign(r) || "none";
  r = await c.ask("AfterFight", [s1, 1, 3]);
  check(!err(r) && r.data && typeof r.data.exp === "number", "AfterFight nhận sign của BeforeSpecialFight (Thí Luyện/Chinh Phục)");
  r = await c.ask("AfterFight", [s1, 1, 3]);
  check(err(r), "AfterFight gọi lại cùng sign bị từ chối (không thưởng 2 lần)");

  // 2. Every Before*/After* pair the client uses.
  const pairs = [
    ["BeforeFight", [50011, 1, "10070"], "AfterFight", (s) => [s, 1, 3]],
    ["BeforeSpecialFight", [55051, 1, ""], "AfterSpecialFight", (s) => [s, 1, 3]],
    ["BeforeTaskFight", ["10070"], "AfterTaskFight", (s) => [s, 1]],
    ["BeforeSchoolFight", [1], "AfterSchoolFight", (s) => [s, 1]],
    ["BeforeTowerFight", [""], "AfterTowerFight", (s) => [s, {}]],
    ["BeforeNoEndTowerFight", ["10070", 10], "AfterNoEndTowerFight", (s) => [s, 1, ""]],
    ["BeforeNinjaFight", ["10070", ""], "AfterNinjaFight", (s) => [s, 1, {}, {}, {}]],
    // Cứ Điểm (#60): BeforePlunderTreasure chỉ nhận cứ điểm vừa SearchTreasure (phí 200 vàng).
    ["BeforePlunderTreasure", "SEARCH", "AfterPlunderTreasure", (s) => [s, 1, ""]],
  ];
  for (const [before, bParams, after, aParams] of pairs) {
    let b;
    if (bParams === "SEARCH") {
      const found = (await c.ask("SearchTreasure", [])).data || {};
      const t = found.treasure || {};
      b = await c.ask(before, [t.player_id, t.id, "10070"]);
    } else b = await c.ask(before, bParams);
    const s = sign(b);
    check(!!s, before + " trả sign");
    if (!s) continue;
    const a1 = await c.ask(after, aParams(s));
    check(!err(a1), after + " kết thúc được phiên do " + before + " ký");
    const a2 = await c.ask(after, aParams(s));
    check(err(a2), after + " gọi lại cùng sign bị từ chối");
  }

  // 3. After* without Before* must not move progress (tower layer used to climb for free).
  const before3 = await c.ask("PlayerTowerInfo", []);
  const layerBefore = Number((before3.data && (before3.data.cur_layer !== undefined ? before3.data.cur_layer : (before3.data.tower || {}).cur_layer)) || 0);
  r = await c.ask("AfterTowerFight", ["khong-phien-nao", {}]);
  check(err(r), "AfterTowerFight không có Before bị từ chối");
  const after3 = await c.ask("PlayerTowerInfo", []);
  const layerAfter = Number((after3.data && (after3.data.cur_layer !== undefined ? after3.data.cur_layer : (after3.data.tower || {}).cur_layer)) || 0);
  check(layerAfter === layerBefore, "tầng tháp không tăng khi không có trận (" + layerBefore + " -> " + layerAfter + ")");

  // 4. Dropped socket clears the open session (the battle scene died with the client).
  const d = await connect();
  r = await d.ask("BeforeTaskFight", ["10070"]);
  const s4 = sign(r);
  d.ws.close();
  await new Promise((res) => setTimeout(res, 300));
  const c2 = await connect();
  r = await c2.ask("AfterTaskFight", [s4 || "none", 1]);
  check(err(r), "sign của phiên đã mất kết nối không dùng lại được");
  r = await c2.ask("BeforeTaskFight", ["10070"]);
  check(!!sign(r), "trận mới sau khi rớt mạng vẫn mở được phiên");
  c2.ws.close();
  c.ws.close();

  // 5. Phiên trận khoá theo người chơi (review T3q2 điểm 2): hai người chơi THẬT (hai tài khoản, hai
  // nhân vật trong Postgres) đăng nhập trên hai socket, xen kẽ Before/After cùng loại trận. Người B mở
  // trận không được xoá phiên của A, không ai kết thúc được phiên của người kia, và B rớt mạng không
  // xoá phiên của A.
  const stamp = Date.now(), pw = "pw" + stamp;
  const nameA2 = "fs_a_" + stamp, nameB2 = "fs_b_" + stamp;
  const accA = await auth("signup", [nameA2, pw]);
  const accB = await auth("signup", [nameB2, pw]);
  const A = await connect(), B = await connect();
  const lA = await A.ask("Login", [accA[0], accA[1], 1]);
  const lB = await B.ask("Login", [accB[0], accB[1], 1]);
  check(lA.data && lA.data.player_id > 0 && lB.data && lB.data.player_id > 0 &&
    lA.data.player_id !== lB.data.player_id,
    "hai người chơi thật có id nhân vật khác nhau (" + (lA.data || {}).player_id + ", " + (lB.data || {}).player_id + ")");
  const aSign = sign(await A.ask("BeforeTaskFight", ["10070"]));
  const bSign = sign(await B.ask("BeforeTaskFight", ["10070"]));
  check(!!aSign && !!bSign, "A và B đều mở được trận nhiệm vụ");
  check(err(await B.ask("AfterTaskFight", [aSign, 1])), "B không kết thúc được phiên của A");
  check(!err(await A.ask("AfterTaskFight", [aSign, 1])), "phiên của A còn sau khi B mở trận cùng loại; A kết thúc được");
  check(err(await A.ask("AfterTaskFight", [bSign, 1])), "A không kết thúc được phiên của B");
  check(!err(await B.ask("AfterTaskFight", [bSign, 1])), "B kết thúc được phiên của B");
  const a2 = sign(await A.ask("BeforeTowerFight", [""]));
  const b2 = sign(await B.ask("BeforeTowerFight", [""]));
  B.ws.close();
  await new Promise((res) => setTimeout(res, 300));
  check(!err(await A.ask("AfterTowerFight", [a2, {}])), "B rớt kết nối không xoá phiên của A");
  const B2 = await connect();
  const again = await auth("signin", [nameB2, pw]);
  await B2.ask("Login", [again[0], again[1], 1]);
  check(err(await B2.ask("AfterTowerFight", [b2 || "none", {}])), "phiên của B bị xoá khi B rớt kết nối");
  A.ws.close();
  B2.ws.close();

  console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL " + ((e && e.stack) || e)); process.exit(1); });
