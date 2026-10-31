// T3q2 #16 regression: a brand-new account must start with its own player id, like the real game.
// The client keys the saved battle lineup ("<id>common_army", baseModel/Army.js:28-33) and the
// tutorial step ("game_guide_step_<id>") by gamePlayer.id. A fixed id 1 for every account made a new
// account inherit the previous account's lineup, so the "Chọn Ninja xuất chiến" guide pointed at an
// already-chosen card. Checks:
//  1. /auth signin gives one stable id per account name, different names -> different ids.
//  2. Login with that id -> PlayerInfo.player.id is that id (what fills gamePlayer.id).
//  3. A new account starts at guide step 0 even after another account advanced its own step.
//  4. Every reply that carries "my" id (chat row, arena self row, treasure, event progress, Raid room)
//     uses the logged-in id, since the client finds "me" by comparing with gamePlayer.id.
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const PORT = Number(process.env.MOCK_PORT || 8899);
const URL = "ws://127.0.0.1:" + PORT;

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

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
  const ws = new WebSocket(URL);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul"].indexOf(pkg.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const api = {
    ws,
    ask: (fn, params) => new Promise((res) => {
      const timer = setTimeout(() => { pending = null; res({ timeout: true }); }, 2500);
      pending = (pkg) => { clearTimeout(timer); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}

(async () => {
  const stamp = Date.now();
  const nameA = "t3q2_a_" + stamp, nameB = "t3q2_b_" + stamp;
  const a = await auth("signin", [nameA, "pw"]);
  const a2 = await auth("signin", [nameA, "pw"]);
  const b = await auth("signup", [nameB, "pw"]);
  const idA = a && a[0], idB = b && b[0];
  check(idA > 1 && idB > 1 && idA !== idB, "hai tài khoản khác tên có player id khác nhau (" + idA + ", " + idB + ")");
  check(a2 && a2[0] === idA, "cùng tài khoản đăng nhập lại giữ nguyên id");

  const A = await connect();
  let r = await A.ask("Login", [idA, a[1], 0]);
  check(r.data && r.data.player_id === idA, "Login trả player_id của tài khoản");
  r = await A.ask("PlayerInfo", []);
  check(r.data && r.data.player && r.data.player.id === idA, "PlayerInfo.player.id = id tài khoản (gamePlayer.id)");
  await A.ask("SetLastGuide", [8]);

  const B = await connect();
  await B.ask("Login", [idB, b[1], 0]);
  r = await B.ask("GetLastGuide", []);
  check(r.data && r.data.lastGuideId === 0, "tài khoản mới bắt đầu hướng dẫn từ bước 0 (không thừa hưởng bước 8 của A)");
  r = await A.ask("GetLastGuide", []);
  check(r.data && r.data.lastGuideId === 8, "tài khoản A giữ bước hướng dẫn của nó");

  // 4. Replies that name "me" carry the logged-in id.
  r = await B.ask("Chat", [0, "", 0, "xin chao"]);
  check(r.data && r.data.chat && r.data.chat.player_id === idB, "Chat: dòng chat của mình mang id người gửi");
  r = await B.ask("ArenaRank", []);
  const self = r.data && (r.data.ranks || []).find((x) => x.player_id < 900000);
  check(self && self.player_id === idB && self.fighter_id === idB, "ArenaRank: dòng của mình mang id người chơi");
  r = await B.ask("GetAllEventsProcess", []);
  const pl = (r.data && r.data.process_list) || [];
  check(pl.every((x) => x.player_id === idB), "GetAllEventsProcess: tiến độ sự kiện mang id người chơi (" + pl.length + " dòng)");
  r = await B.ask("RaidCreate", [1]);
  const room = r.data && r.data.room;
  check(room && room.hostId === idB && room.members.some((m) => m.playerId === idB), "RaidCreate: chủ phòng / thành viên là người chơi hiện tại");
  await B.ask("RaidLeave", []);

  A.ws.close();
  B.ws.close();
  console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL " + ((e && e.stack) || e)); process.exit(1); });
