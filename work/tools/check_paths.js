// For every command the client reads nested fields from, call the local mock over WebSocket
// and report which data paths are missing (undefined/null) or empty ([] / {} / "").
// usage: node check_paths.js  (mock must be running on 8899)
const WebSocket = require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const ARENA = require("./arena_foe");
const paths = require("./paths_report.json");
const cmds = Object.keys(paths);
const PORT = Number(process.env.MOCK_PORT || 8899);
const ws = new WebSocket("ws://127.0.0.1:" + PORT + "/rpc");

// After*Fight only answers with data for the session its own Before* opened
// (server/fight_session.js): open one first, otherwise the field guard would be testing the
// "Phiên chiến đấu không hợp lệ" reply instead of the reply the client really reads.
const FIGHT_SETUP = {
  AfterFight: ["BeforeFight", [50011, 1, "10070"], (s) => [s, 1, 3]],
  AfterSpecialFight: ["BeforeSpecialFight", [55001, 1, ""], (s) => [s, 1, 3]],
  AfterTaskFight: ["BeforeTaskFight", ["10070"], (s) => [s, 1]],
  AfterSchoolFight: ["BeforeSchoolFight", [1], (s) => [s, 1]],
  AfterTowerFight: ["BeforeTowerFight", [""], (s) => [s, {}]],
  AfterNoEndTowerFight: ["BeforeNoEndTowerFight", ["10070", 10], (s) => [s, 1, ""]],
  AfterNinjaFight: ["BeforeNinjaFight", ["10070", ""], (s) => [s, 1, {}, {}, {}]],
  AfterPlunderTreasure: ["BeforePlunderTreasure", [1, 1, "10070"], (s) => [s, 1, ""]],
};

// #46/#47: đấu trường cần fighter_id THẬT trong bảng xếp hạng và phải hết thời gian chờ 600 s giữa hai
// trận — xoá chờ trước như người chơi bấm nút (50 KC), nếu không sẽ kiểm câu lỗi 20005 thay vì bản tin
// client thật sự đọc. fighter_id KHÔNG được viết cứng 900001: từ T12 (arena_ladder.js) NPC là
// 900000+hạng và hạng 1 có thể đã do một nhân vật thật giữ, nên lấy đối thủ từ MatchFighters như client.
// Luật "đối thủ đấu trường" nằm MỘT chỗ: work/tools/arena_foe.js (MatchFighters, PkView.js:97-100).
const firstFoe = () => ARENA.foeId((cmd, params) => askOne(cmd, params));
const PROBE = {
  // Trạng thái /rpc là MỘT nhân vật dùng chung cho mọi lệnh của bộ kiểm, nên mua thêm lượt trước
  // (goods2 3001: +5 lượt, 50 KC) để phép kiểm không phải kiểm câu lỗi 20006 "hết lượt".
  ArenaFight: { pre: [["ClearArenaFightCD", []], ["BuyGoods2", [3001]]], params: async () => [await firstFoe(), 1, "", "", 1] },
  PlayerArenaInfo: { params: async () => [await firstFoe()] },
  // #76: chuỗi nhiệm vụ của nhân vật /rpc đã xong bởi các phép kiểm Before/AfterTaskFight ở trên, nên phải
  // LÀM MỚI trước khi "Hoàn thành nhanh" (đúng đường người chơi đi, 50.000 vàng).
  TaskSweep: { pre: [["RefreshTask", [1]]], params: [] },
};
const probeAsk = async (cmd) => {
  const p = PROBE[cmd];
  if (!p) return null;
  for (const [pre, args] of p.pre || []) await askOne(pre, args);
  const args = typeof p.params === "function" ? await p.params() : p.params;
  return askOne(cmd, args);
};

const pending = new Map();
const results = [];
ws.on("message", (m) => {
  const pkg = JSON.parse(m.toString());
  const cb = pending.get(pkg.func_name);
  if (cb) { pending.delete(pkg.func_name); cb(pkg); }
});
const askOne = (cmd, params) => new Promise((resolve) => {
  pending.set(cmd, resolve);
  ws.send(JSON.stringify({ func_name: cmd, params }));
  setTimeout(() => { if (pending.has(cmd)) { pending.delete(cmd); resolve({ timeout: true }); } }, 1500);
});
// TreasureInfo chỉ trả cứ điểm CÓ THẬT (#57): chiếm một mỏ rồi hỏi bằng chính id đó.
// GetPlayerId tra tên trong danh bạ tên của server (server/name_index.js + chat_store.js): danh bạ chỉ
// nạp khi có người ĐĂNG NHẬP, còn kết nối /rpc của bộ kiểm không đăng nhập (nhân vật id 0, chưa đặt tên)
// nên tên nào cũng "không tìm thấy" — không phải lỗi của server. Phép kiểm phải hỏi bằng một phiên
// THẬT: đăng ký + Login + đặt tên (CreateRole) rồi tra chính tên đó, như người chơi nhắn riêng.
// Một phiên ĐĂNG NHẬP THẬT (đăng ký + Login + đặt tên) — cần cho các lệnh mà kết nối /rpc của bộ kiểm
// (chưa đăng nhập, nhân vật id 0, chưa có tên) không thể kiểm đúng: danh bạ tên chỉ nạp lúc Login, và
// chat cần NGƯỜI GỬI/NGƯỜI NHẬN có thật.
let sessions = 0;
async function freshSession() {
  const name = "Paths" + Date.now().toString(36).slice(-6) + sessions++;
  const reg = await fetch("http://127.0.0.1:" + PORT + "/auth?api=signup", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify([name.toLowerCase(), "123456"]),
  }).then((r) => r.json()).catch(() => null);
  if (!reg) return null;
  const s = new WebSocket("ws://127.0.0.1:" + PORT + "/rpc");
  const wait = new Map();
  s.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    const cb = wait.get(pkg.func_name);
    if (cb && !pkg.push) { wait.delete(pkg.func_name); cb(pkg); }
  });
  await new Promise((res, rej) => { s.on("open", res); s.on("error", rej); });
  const send = (cmd, params) => new Promise((res) => {
    wait.set(cmd, res);
    s.send(JSON.stringify({ func_name: cmd, params }));
    setTimeout(() => { if (wait.has(cmd)) { wait.delete(cmd); res({ timeout: true }); } }, 2500);
  });
  const login = await send("Login", [reg[0], reg[1], 0]);
  await send("CreateRole", [name]);
  return { s, send, name, id: Number((login.data || {}).player_id) || 0 };
}

// GetPlayerId tra tên trong danh bạ của server (name_index.idOf): hỏi bằng chính phiên thật của mình.
async function askPlayerId() {
  const a = await freshSession();
  if (!a) return { timeout: true };
  try { return await a.send("GetPlayerId", [a.name]); } finally { a.s.close(); }
}

// Chat cần NỘI DUNG và NGƯỜI NHẬN có thật; gửi tin RIÊNG (type -2) giữa 2 phiên thật để KHÔNG bỏ rác vào
// kênh Thế giới của mock dùng chung (trước đây gửi world ⇒ bước `seed_groups_audit` thấy lịch sử chat
// của tài khoản mới và đỏ oan). 4 đường dẫn client đọc vẫn đủ: chat / chat.player_id / chat.send_to / value.
async function askChat() {
  const a = await freshSession();
  const b = await freshSession();
  if (!a || !b) { if (a) a.s.close(); if (b) b.s.close(); return { timeout: true }; }
  try {
    const to = await a.send("GetPlayerId", [b.name]);
    const toId = Number((to.data || {}).playerId) || 0;
    if (!toId) return to;
    return await a.send("Chat", [-2, b.name, toId, "kiểm thử đường dẫn"]);
  } finally { a.s.close(); b.s.close(); }
}

const PARAMS = {
  TreasureInfo: async () => {
    // Đã có mỏ thì hỏi luôn mỏ đó; chưa có mới chiếm một mỏ (chạy lại nhiều lần vẫn ổn định).
    const mine = (((await askOne("PlayerTreasure", [])).data) || {}).treasures || [];
    if (mine.length) return [0, mine[0].id];
    const dug = await askOne("DugTreasure", [1, "10070"]);
    const t = (dug && dug.data && dug.data.treasure) || {};
    return [0, t.id];
  },
};
const ask = async (cmd) => {
  if (cmd === "GetPlayerId") return askPlayerId();
  if (cmd === "Chat") return askChat();
  if (PROBE[cmd]) return probeAsk(cmd);
  const setup = FIGHT_SETUP[cmd];
  if (!setup) return askOne(cmd, PARAMS[cmd] ? await PARAMS[cmd]() : []);
  // Cướp cứ điểm (#59/#60): BeforePlunderTreasure chỉ nhận mỏ vừa TÌM được.
  if (cmd === "BeforePlunderTreasure") {
    const found = await askOne("SearchTreasure", []);
    const t = (found && found.data && found.data.treasure) || {};
    return askOne(cmd, [t.player_id, t.id, "10070"]);
  }
  if (setup[0] === "BeforePlunderTreasure") {
    const found = await askOne("SearchTreasure", []);
    const t = (found && found.data && found.data.treasure) || {};
    const opened = await askOne(setup[0], [t.player_id, t.id, "10070"]);
    const s2 = opened && opened.data && opened.data.sign;
    return s2 ? askOne(cmd, setup[2](s2)) : opened;
  }
  const before = await askOne(setup[0], setup[1]);
  const sign = before && before.data && before.data.sign;
  if (!sign) return before;
  return askOne(cmd, setup[2](sign));
};
const get = (obj, parts) => parts.reduce((o, k) => (o == null ? undefined : o[k]), obj);
ws.on("open", async () => {
  for (const cmd of cmds) {
    const reply = await ask(cmd);
    if (reply.timeout) { results.push({ cmd, problem: "no reply" }); continue; }
    const problems = [];
    for (const p of paths[cmd]) {
      const v = get(reply.data, p);
      if (v === undefined || v === null) problems.push({ path: p.join("."), issue: "missing" });
      else if (v === "" || (Array.isArray(v) && v.length === 0) || (typeof v === "object" && Object.keys(v).length === 0)) problems.push({ path: p.join("."), issue: "empty" });
    }
    if (problems.length) results.push({ cmd, problems });
  }
  require("fs").writeFileSync("missing_data.json", JSON.stringify(results, null, 1));
  console.log("commands checked:", cmds.length, "with problems:", results.length);
  for (const r of results.slice(0, 80)) console.log(r.cmd, JSON.stringify(r.problems || r.problem));
  ws.close();
});
