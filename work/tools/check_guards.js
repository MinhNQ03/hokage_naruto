// Call each command with guarded fields and report guards the mock reply would fail (silent no-op).
const WebSocket = require("/home/minhnq03/Downloads/game ninja tự làm/work/server/node_modules/ws");
const ARENA = require("./arena_foe");
const spec = require("./guard_fields.json");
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

// #46/#47: đấu trường cần fighter_id THẬT trong bảng xếp hạng và phải hết thời gian chờ 600 s giữa
// hai trận — xoá chờ trước như người chơi bấm nút (50 KC), nếu không sẽ kiểm câu lỗi 20005 thay vì bản
// tin client thật sự đọc. Đối thủ lấy từ MatchFighters (PkView.js:97-100): T12 dùng NPC = 900000+hạng
// nên 900001 chỉ tồn tại khi hạng 1 trống — không viết cứng id.
const firstFoe = async () => ARENA.foeId((cmd, params) => askOne(cmd, params));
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
  const params = typeof p.params === "function" ? await p.params() : p.params;
  return askOne(cmd, params);
};

const pending = new Map();
ws.on("message", (m) => { const p = JSON.parse(m.toString()); const cb = pending.get(p.func_name); if (cb) { pending.delete(p.func_name); cb(p); } });
const askOne = (cmd, params) => new Promise((r) => { pending.set(cmd, r); ws.send(JSON.stringify({ func_name: cmd, params })); setTimeout(() => { if (pending.has(cmd)) { pending.delete(cmd); r({ timeout: true }); } }, 1500); });
const ask = async (cmd) => {
  if (PROBE[cmd]) return probeAsk(cmd);
  const setup = FIGHT_SETUP[cmd];
  if (!setup) return askOne(cmd, []);
  const before = await askOne(setup[0], setup[1]);
  const sign = before && before.data && before.data.sign;
  if (!sign) return before;
  return askOne(cmd, setup[2](sign));
};
ws.on("open", async () => {
  let bad = 0;
  const results = [];
  for (const [cmd, fields] of Object.entries(spec)) {
    if (cmd.startsWith("?")) { console.log(cmd, "(dynamic cmd) guards:", fields.join(",")); continue; }
    const r = await ask(cmd);
    if (r.timeout) { console.log(cmd, "NO REPLY"); bad++; results.push({ cmd, issue: "no_reply" }); continue; }
    const miss = fields.filter((f) => !r.data || r.data[f] === undefined || r.data[f] === null || r.data[f] === 0 || r.data[f] === "");
    if (miss.length) { bad++; console.log(cmd, "guard fields missing/falsy:", miss.join(","), r.error ? "(error: " + r.error.msg + ")" : ""); results.push({ cmd, fields: miss }); }
  }
  require("fs").writeFileSync("missing_guards.json", JSON.stringify(results, null, 1));
  console.log("commands with failing guards:", bad);
  ws.close();
});
