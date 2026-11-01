// isolation_audit.js — keep the "data of one player leaks into another player / another server" class of
// bug out of the mock (T5a review, NGUYÊN TẮC SỐ 1 in work/tools/dsh/LESSONS.md).
//
// In-process, on the same handler table index.js serves (server/rpc_handlers.js):
//   A = character on S1 that runs EVERY handler (all delta_audit cases, then every command with
//       generic params; forward, then in reverse), B = another character on S1, C = a character on S2,
//   D = the default state (what a module would have captured at load time; it plays on S1).
// Before and after A's workload, every display command (delta_audit READ_ONLY x a few params) is
// probed on B, C and D, and their full state is compared. Any change on C (other server), or on B/D
// (same server) outside the per-server SHARED fields below, is a leak => FAIL.
// A built-in leaky handler proves the check bites.
//
// Usage: node isolation_audit.js     exit 0 = isolated, 1 = leak found
const path = require("path");
const SERVER = path.join(__dirname, "../server");
const S = require(path.join(SERVER, "state"));
global.__currency = S.currency;
global.__player = S.attr;
global.__server_id = 0;
const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();
const { CASES, READ_ONLY } = require("./delta_audit");

// Display commands that SHOULD show what other players on the same server did: only the listed
// fields may change on B/D; every other field of the reply is per character and must not.
// Kênh chung MỌI server (kể cả C ở server khác): Liên SV đúng nghĩa là liên server (chat_store.js).
const CROSS_SHARED = { LsvChatHistory: true };
const SHARED = {
  LsvChatHistory: ["chats"], // kênh Liên SV chung mọi server
  ChatMessage: ["chats"], // kênh Thế giới chung theo server (tab Bang/Riêng chỉ có tin của mình)
  GuildGrowthInfo: ["level", "exp", "expRequired", "fund", "skills"], // bang chung theo server; cống hiến/lượt quyên góp theo nhân vật
  // Bang hội là state CHUNG của server (T11d, guild_store.js): A tạo bang thì B/D cùng server phải thấy
  // bang đó trong danh sách/bảng hạng — đúng luật, không phải rò rỉ. `logs` (đơn xin của CHÍNH người
  // xem) vẫn phải theo nhân vật nên không nằm trong danh sách miễn kiểm.
  BestMatchGroups: ["groups"],
  SearchGroup: ["groups"],
  GroupRank: ["groups"],
  // Bảng hạng Đấu trường là state CHUNG của server (T12, arena_ladder.js): A vào đấu trường/đổi hạng
  // thì B cùng server thấy dòng của A trong top 50, thấy A giữ hạng 1 và NPC tương ứng mất đi — đúng
  // luật, không phải rò rỉ (C ở server KHÁC vẫn phải không đổi: không có trong CROSS_SHARED). Cả gói
  // được phép đổi vì khoá của MatchFighters CHÍNH LÀ số hạng, không phải danh sách field cố định.
  ArenaRank: "*",
  MatchFighters: "*",
  PlayerArenaInfo: "*",
};
const unshared = (cmd, json) => {
  if (SHARED[cmd] === "*") return "{}";
  const o = JSON.parse(json);
  for (const f of SHARED[cmd]) delete o[f];
  return JSON.stringify(o);
};

// Negative control: a handler with a module-level mutable, the bug this audit exists to catch.
const leakBox = { n: 0 };
handlers.__LeakWrite = () => { leakBox.n += 1; return {}; };
handlers.__LeakRead = () => ({ n: leakBox.n });

const D = S.getState();
function mk(serverId, id) {
  const st = S.makeState();
  st.server_id = serverId;
  st.player.id = id;
  return st;
}
const A = mk(1, 9001), B = mk(1, 9002), C = mk(2, 9003);

function on(st, fn) {
  const prev = S.getState(), pp = global.__player, ps = global.__server_id;
  S.setState(st);
  global.__player = st.attr;
  global.__server_id = st.server_id;
  try { return fn(); } catch (e) { return { __throw: String(e && e.message) }; } finally {
    st.takePushes();
    S.setState(prev);
    global.__player = pp;
    global.__server_id = ps;
  }
}

// Timestamps (s or ms) move between two reads; everything else must be identical.
// Số ĐẾM NGƯỢC (refreshTime của tháp, thời gian còn lại của CD/phiên) cũng đổi mỗi giây dù dữ liệu của
// ai — không phải rò rỉ. Trước đây `PlayerTowerInfo.refreshTime` làm bước này đỏ ngẫu nhiên (10 FAIL ở
// lần chạy 4, cùng một nhân vật, chỉ khác giây đọc).
// Chỉ ĐÚNG các khoá là SỐ ĐẾM NGƯỢC (giảm 1 mỗi giây). KHÔNG che `left`/`remain`/`cd`/`countdown` trần:
// những tên đó còn dùng cho bộ đếm/hạn mức của nhân vật (`GuildGrowthInfo.donations.*.left`,
// `DailyGet … left`) — che hết sẽ làm audit mù trước rò rỉ bộ đếm thật (review T12a).
const VOLATILE = /^(refresh_?time|left_?time|remain_?time|time_?left|cd_?left|cd_?time)$/i;
const norm = (v) => JSON.stringify(v, (k, x) => {
  if (typeof x !== "number") return x;
  if (x >= 1e9) return 0;              // mốc thời gian tuyệt đối
  if (VOLATILE.test(k)) return 0;      // đếm ngược: đổi theo giây
  return x;
});
const stateOf = (st) => norm({ player: st.player, attr: st.attr, items: st.items, equips: st.equips, tools: st.tools,
  heroes: st.heroes, arena: st.arena, goods2Count: st.goods2Count, guide: st.guide, boxDraws: st.boxDraws, misc: st.misc });

const PROBE_PARAMS = [undefined, [1], [2], [10070], ["PLAYER_GOODS2_COUNT_ID_2001"]];
const probes = [];
for (const e of READ_ONLY) {
  const cmd = typeof e === "string" ? e : e.cmd;
  if (!handlers[cmd]) continue;
  for (const raw of typeof e === "string" ? PROBE_PARAMS : [e.params]) probes.push({ cmd, params: raw });
}
probes.push({ cmd: "__LeakRead", params: undefined });
// `params` có thể là HÀM (delta_audit: tính lại sau restore(), vd PlayerArenaInfo lấy đối thủ từ
// MatchFighters) ⇒ gọi lại mỗi lần probe.
const probeAll = (st) => probes.map((p) => on(st, () => norm(handlers[p.cmd](typeof p.params === "function" ? p.params() : p.params))));

// Warm up lazy per-character values, then keep only probes that read the same twice in a row.
const CHARS = { B, C, D };
const SAME_SERVER = { B: true, C: false, D: true };
const base = {};
for (const [k, st] of Object.entries(CHARS)) {
  probeAll(st);
  const r1 = probeAll(st), r2 = probeAll(st);
  base[k] = { probes: r1, stable: r1.map((x, i) => x === r2[i]), state: stateOf(st) };
}
const aBefore = probeAll(A);

// ---- A's workload: every case, then every command with generic params. Round 2 runs in reverse
// order, so a leak that an undo command cancels in one order (AddBlack ... RemoveFromBlack) shows in
// the other; B/C/D are compared after each round. ----
const GENERIC = [undefined, [], [1], [1, 1], [2, 1], [10070], [10070, 1], [10070, 1, 1], ["x", "y"]];
const rich = () => { A.attr.gold = 1e9; A.attr.stone = 1e7; A.attr.sp = 1e5; };
const fails = new Set();
const sharedHits = new Set();
const skipped = new Set();
let leakCaught = false;
function compare(round) {
  for (const [k, st] of Object.entries(CHARS)) {
    if (stateOf(st) !== base[k].state) fails.add(`${k}: state của nhân vật khác bị đổi khi A chạy lệnh (vòng ${round})`);
    probeAll(st).forEach((x, i) => {
      if (!base[k].stable[i]) { skipped.add(probes[i].cmd); return; }
      if (x === base[k].probes[i]) return;
      const p = probes[i];
      if (p.cmd === "__LeakRead") { leakCaught = true; return; }
      if ((SAME_SERVER[k] || CROSS_SHARED[p.cmd]) && SHARED[p.cmd] && unshared(p.cmd, x) === unshared(p.cmd, base[k].probes[i])) { sharedHits.add(p.cmd); return; }
      fails.add(`${k}: ${p.cmd} ${JSON.stringify(p.params)} đổi theo A (vòng ${round}) — ${base[k].probes[i].slice(0, 80)} -> ${x.slice(0, 80)}`);
    });
  }
}
let calls = 0;
for (let round = 1; round <= 2; round++) {
  const order = (a) => (round === 1 ? a : a.slice().reverse());
  for (const c of order(CASES)) {
    on(A, () => {
      rich();
      const ctx = c.setup ? c.setup() : undefined;
      handlers[c.cmd](typeof c.params === "function" ? c.params(ctx) : c.params);
    });
    calls += 1;
  }
  for (const cmd of order(Object.keys(handlers))) {
    for (const params of GENERIC) {
      on(A, () => { rich(); return handlers[cmd](params && params.slice()); });
      calls += 1;
    }
  }
  compare(round);
}
const aAfter = probeAll(A);
const aMoved = aAfter.filter((x, i) => x !== aBefore[i]).length;
if (process.env.ISO_DEBUG) console.log("A probes moved: " + [...new Set(probes.filter((p, i) => aAfter[i] !== aBefore[i]).map((p) => p.cmd))].join(" "));

console.log(`isolation_audit: ${calls} lệnh trên A, ${probes.length} probe x B/C/D (không ổn định, bỏ qua: ${[...skipped].join(", ") || "-"})`);
console.log(`A tự thấy thay đổi ở ${aMoved} probe; B thấy dữ liệu chung server: ${[...sharedHits].join(", ") || "-"}`);
if (!leakCaught) fails.add("đối chứng: handler rò rỉ cố ý KHÔNG bị bắt — audit hỏng");
if (aMoved === 0) fails.add("đối chứng: workload của A không đổi probe nào — audit không chạy thật");
for (const f of fails) console.log("FAIL  " + f);
console.log(fails.size ? `KẾT QUẢ: FAIL (${fails.size})` : "KẾT QUẢ: PASS — B/S1, C/S2, D không bị A làm đổi (đối chứng rò rỉ bị bắt)");
process.exit(fails.size ? 1 : 0);
