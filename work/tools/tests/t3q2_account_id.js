// T3q2 #16 regression, merged with T5a/T5b: ONE player id for everything — the DB character id.
// The client keys the saved battle lineup ("<id>common_army", baseModel/Army.js:28-33) and the
// tutorial step ("game_guide_step_<id>") by gamePlayer.id. A fixed id for every account made a new
// account inherit the previous account's lineup (#16); an id derived from the account name (the old
// FNV accountId) made the character id disagree with the account id, so every per-player key had to
// guess which one to use. Since T5a the id is characters.id from Postgres: Login hands it to the
// socket, and state.currentPlayerId() (fight sessions, social store, every reply naming "me") reads
// it back. Checks:
//  1. two accounts get different account ids; signing in again keeps the same account id.
//  2. Login returns that character id and PlayerInfo.player.id (gamePlayer.id) is the same value.
//  3. a new account starts at guide step 0 even after another account advanced its own step.
//  4. every reply that carries "my" id (chat row, arena self row, event progress, treasure, Raid
//     room) uses the logged-in character id, because the client finds "me" by gamePlayer.id.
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
  const pw = "pw" + stamp;   // accounts.js: >= 4 characters
  const a = await auth("signup", [nameA, pw]);
  const a2 = await auth("signin", [nameA, pw]);
  const b = await auth("signup", [nameB, pw]);
  const accA = a && a[0], accB = b && b[0];
  check(accA >= 1 && accB >= 1 && accA !== accB, "hai tài khoản có account id khác nhau (" + accA + ", " + accB + ")");
  check(a2 && a2[0] === accA, "cùng tài khoản đăng nhập lại giữ nguyên account id");

  const A = await connect();
  let r = await A.ask("Login", [accA, a[1], 1]);
  const charA = r.data && r.data.player_id;
  check(charA > 0, "Login trả id nhân vật lấy từ DB (" + charA + ")");
  r = await A.ask("PlayerInfo", []);
  check(r.data && r.data.player && r.data.player.id === charA, "PlayerInfo.player.id = id nhân vật (gamePlayer.id)");
  await A.ask("SetLastGuide", [8]);

  const B = await connect();
  r = await B.ask("Login", [accB, b[1], 1]);
  const charB = r.data && r.data.player_id;
  check(charB > 0 && charB !== charA, "tài khoản thứ hai trên cùng server có id nhân vật riêng (" + charB + ")");
  r = await B.ask("PlayerInfo", []);
  check(r.data && r.data.player && r.data.player.id === charB, "PlayerInfo của B mang id nhân vật của B");
  r = await B.ask("GetLastGuide", []);
  check(r.data && r.data.lastGuideId === 0, "tài khoản mới bắt đầu hướng dẫn từ bước 0 (không thừa hưởng bước 8 của A)");
  r = await A.ask("GetLastGuide", []);
  check(r.data && r.data.lastGuideId === 8, "tài khoản A giữ bước hướng dẫn của nó");

  // 4. Replies that name "me" carry the logged-in character id.
  r = await B.ask("Chat", [0, "", 0, "xin chao"]);
  check(r.data && r.data.chat && r.data.chat.player_id === charB, "Chat: dòng chat của mình mang id người gửi");
  r = await B.ask("ArenaRank", []);
  // Bảng hạng là state CHUNG của server (T12, arena_ladder.js): top 50 có thể chứa dòng của NHÂN VẬT
  // KHÁC trên cùng server, nên phải tìm đúng dòng của B, không phải "dòng nhân vật thật đầu tiên".
  const self = r.data && (r.data.ranks || []).find((x) => Number(x.player_id) === charB);
  check(self && self.fighter_id === charB, "ArenaRank: dòng của mình (id " + charB + ") mang id người chơi");
  r = await B.ask("GetAllEventsProcess", []);
  const pl = (r.data && r.data.process_list) || [];
  check(pl.every((x) => x.player_id === charB), "GetAllEventsProcess: tiến độ sự kiện mang id người chơi (" + pl.length + " dòng)");
  r = await B.ask("DugTreasure", [1, "10070"]);
  const dug = r.data && r.data.treasure;
  check(dug && dug.player_id === charB, "kho báu: dòng của mình mang id người chơi");
  r = await B.ask("PlayerTreasure", []);
  const mine = ((r.data && r.data.treasures) || []).filter((t) => t.player_id < 800000);
  check(mine.length > 0 && mine.every((t) => t.player_id === charB), "PlayerTreasure: kho báu của mình mang id người chơi (" + mine.length + " dòng)");
  r = await B.ask("RaidCreate", [1]);
  const room = r.data && r.data.room;
  check(room && room.hostId === charB && room.members.some((m) => m.playerId === charB), "RaidCreate: chủ phòng / thành viên là người chơi hiện tại");
  await B.ask("RaidLeave", []);

  A.ws.close();
  B.ws.close();
  console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL " + ((e && e.stack) || e)); process.exit(1); });
