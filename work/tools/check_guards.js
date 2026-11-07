// Call each command with guarded fields and report guards the mock reply would fail (silent no-op).
const WSC = require("./ws_client");
const ARENA = require("./arena_foe");
const spec = require("./guard_fields.json");
const PORT = Number(process.env.MOCK_PORT || 8899);
let conn = null; // client dùng chung (work/tools/ws_client.js), nối ở đầu khối chạy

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
// fighter_id của đối thủ đầu tiên trong reply `CrossMatchArenaFighters`/`CrossMatcDarkhFighters`
// (cùng dạng object khoá theo hạng như MatchFighters nên ARENA.rows đọc được), 0 khi không có.
const crossFoe = async (cmd) => {
  const row = ARENA.rows(await askOne(cmd, []))[0];
  return row ? Number(row.fighter_id) : 0;
};
const PROBE = {
  // Trạng thái /rpc là MỘT nhân vật dùng chung cho mọi lệnh của bộ kiểm, nên mua thêm lượt trước
  // (goods2 3001: +5 lượt, 50 KC) để phép kiểm không phải kiểm câu lỗi 20006 "hết lượt".
  ArenaFight: { pre: [["ClearArenaFightCD", []], ["BuyGoods2", [3001]]], params: async () => [await firstFoe(), 1, "", "", 1] },
  // J119: Liên server cũng là trận do CLIENT chạy (#117) ⇒ reply phải có `local_fight` + seed. Cùng lý
  // do/cùng cách với ArenaFight: gửi params rỗng (foe 0) thì server trả "Chưa tìm thấy đối thủ" chứ
  // không phải bản tin client đọc, nên lấy đối thủ từ đúng reply CrossMatchArenaFighters/
  // CrossMatcDarkhFighters (object khoá theo HẠNG — arena_foe.rows đọc được) và xoá chờ trước như người
  // chơi bấm nút. LƯU Ý: state /rpc dùng chung là tài khoản MỚI (cấp < 70) nên cross_arena.fightAllowed
  // vẫn chặn 43003 "Cần đạt cấp …" — câu trả lời ĐÚNG luật (client chỉ gọi sau CrossServerStatus), đã ghi
  // vào regress_baseline.json kèm lý do (cùng nhóm với DarkArenaFight:local_fight, Lôi Đài cần cấp 52).
  CrossArenaFight: { pre: [["CrossClearArenaFightCD", []]], params: async () => [await crossFoe("CrossMatchArenaFighters"), 1, "", "", 1] },
  CrossDarkArenaFight: { pre: [["CrossClearDarkArenaFightCD", []]], params: async () => [await crossFoe("CrossMatcDarkhFighters"), 1, "", "", 1] },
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

// Client dùng chung khớp reply theo func_name; mốc chờ 1500 ms như cũ.
// ArenaFight: server nạp engine + mô phỏng cả trận trong worker (lần đầu ~1 s, T45) ⇒ chờ lâu hơn 1500 ms.
const askOne = (cmd, params) => conn.ask(cmd, params, cmd === "ArenaFight" ? 15000 : 1500);
const ask = async (cmd) => {
  if (PROBE[cmd]) return probeAsk(cmd);
  const setup = FIGHT_SETUP[cmd];
  if (!setup) return askOne(cmd, []);
  const before = await askOne(setup[0], setup[1]);
  const sign = before && before.data && before.data.sign;
  if (!sign) return before;
  return askOne(cmd, setup[2](sign));
};
(async () => {
  conn = await WSC.connect(PORT);
  let bad = 0;
  const results = [];
  for (const [cmd, fields] of Object.entries(spec)) {
    if (cmd.startsWith("?")) { console.log(cmd, "(dynamic cmd) guards:", fields.join(",")); continue; }
    const r = await ask(cmd);
    if (r.timeout) { console.log(cmd, "NO REPLY"); bad++; results.push({ cmd, issue: "no_reply" }); continue; }
    // T45: ArenaFight do SERVER chốt ⇒ reply mang `settled:true` + `fight_data` (client nhánh else, PkTeamSet.js:
    // 506-562) thay cho `local_fight` (nhánh client tự chạy, nay chỉ còn cho biên nhận cũ). Trường nhánh cũ
    // được thay bằng cặp settled+fight_data — vẫn bắt reply lỗi/thiếu biên bản.
    const SETTLED = { ArenaFight: ["local_fight"] };
    const settledOk = !!(SETTLED[cmd] && r.data && r.data.settled === true && typeof r.data.fight_data === "string" && r.data.fight_data.length > 0);
    const miss = fields.filter((f) => !(settledOk && SETTLED[cmd].includes(f)) && (!r.data || r.data[f] === undefined || r.data[f] === null || r.data[f] === 0 || r.data[f] === ""));
    if (miss.length) { bad++; console.log(cmd, "guard fields missing/falsy:", miss.join(","), r.error ? "(error: " + r.error.msg + ")" : ""); results.push({ cmd, fields: miss }); }
  }
  require("fs").writeFileSync("missing_guards.json", JSON.stringify(results, null, 1));
  console.log("commands with failing guards:", bad);
  conn.close();
})();
