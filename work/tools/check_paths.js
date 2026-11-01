// For every command the client reads nested fields from, call the local mock over WebSocket
// and report which data paths are missing (undefined/null) or empty ([] / {} / "").
// usage: node check_paths.js  (mock must be running on 8899)
const WebSocket = require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const paths = require("./paths_report.json");
const cmds = Object.keys(paths);
const ws = new WebSocket("ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc");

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

// #46/#47: đấu trường cần fighter_id THẬT trong bảng xếp hạng (NPC 900001) và phải hết thời gian chờ
// 600 s giữa hai trận — xoá chờ trước như người chơi bấm nút (50 KC), nếu không sẽ kiểm câu lỗi 20005
// thay vì bản tin client thật sự đọc.
const PROBE = {
  // Trạng thái /rpc là MỘT nhân vật dùng chung cho mọi lệnh của bộ kiểm, nên mua thêm lượt trước
  // (goods2 3001: +5 lượt, 50 KC) để phép kiểm không phải kiểm câu lỗi 20006 "hết lượt".
  ArenaFight: { pre: [["ClearArenaFightCD", []], ["BuyGoods2", [3001]]], params: [900001, 1, "", "", 1] },
  PlayerArenaInfo: { params: [900001] },
  // #76: chuỗi nhiệm vụ của nhân vật /rpc đã xong bởi các phép kiểm Before/AfterTaskFight ở trên, nên phải
  // LÀM MỚI trước khi "Hoàn thành nhanh" (đúng đường người chơi đi, 50.000 vàng).
  TaskSweep: { pre: [["RefreshTask", [1]]], params: [] },
};
const probeAsk = async (cmd) => {
  const p = PROBE[cmd];
  if (!p) return null;
  for (const [pre, args] of p.pre || []) await askOne(pre, args);
  return askOne(cmd, p.params);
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
const PARAMS = {
  // Nhắn riêng tra tên người nhận (chat_store.js): đặt tên cho chính nhân vật kiểm rồi tra tên đó.
  GetPlayerId: async () => {
    const info = await askOne("PlayerInfo", []);
    let name = (((info && info.data) || {}).player_attr || {}).team_name || "";
    if (!name) { name = "Paths" + Date.now().toString(36).slice(-6); await askOne("CreateRole", [name]); }
    return [name];
  },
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
