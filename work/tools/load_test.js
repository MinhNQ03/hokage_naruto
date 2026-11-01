// T5c — load & stability test for the local mock (Postgres + persist sau mỗi lệnh).
//
// Mô phỏng N người chơi thật trên mỗi server (mặc định 150 × 3 server): mỗi bot ĐĂNG KÝ tài khoản
// thật qua /auth rồi Login vào server 1/2/3, sau đó lặp các lệnh mà người chơi thường làm
// (ChapterInfo, BeforeFight/AfterFight, UseItem sách EXP, BuyBox, BuyGoods2, SignIn, chat,
// MatchFighters/ArenaFight, MessageInfo) với nhịp 0.5–2 s/lệnh ngẫu nhiên.
//
// Số đo (ghi ra work/tools/reports/T5c/):
//  - p50/p95/p99 độ trễ trả lời THEO TỪNG lệnh
//  - số lỗi, tách "lỗi hợp lệ" (hết thể lực, hết lượt, đã điểm danh…) và lỗi BẤT THƯỜNG
//  - RAM tiến trình mock (GET /__metrics), số kết nối Postgres (pg_stat_activity)
//  - độ trễ hàng đợi persist + thời gian transaction, thời gian capture/handler theo lệnh
//
// Ba phép kiểm toàn vẹn sau tải:
//  1. state cuối (vàng/KC/túi/hero trong Postgres) == trạng thái khởi đầu (starter.json) + tổng
//     ledger delta, và chuỗi ledger liên tục (before[i] == after[i-1], after == before + delta).
//  2. 10% bot bị ngắt socket ĐỘT NGỘT giữa chừng → đăng nhập lại: không mất dữ liệu đã trả lời OK.
//  3. restart mock (/__shutdown, MOCK_TEST=1) giữa tải → lên lại, mọi bot đăng nhập lại thấy đúng.
//
// Dùng:
//   MOCK_PORT=8905 node load_test.js                    # 150 × 3 server × 5 phút
//   LOAD_TAG=smoke LOAD_BOTS=30 LOAD_DURATION_MS=45000 LOAD_RAMP_MS=5000 LOAD_RESTART=0 \
//     LOAD_KILL_PCT=0 LOAD_ENFORCE=1 node load_test.js  # bản rút gọn cho regress (có ngưỡng)
const path = require("path");
const http = require("http");
const fs = require("fs");
const { spawn } = require("child_process");

// Trước khi nạp db/config: phiên của load test tự đánh dấu để phép đếm pg_stat_activity không tính
// chính nó vào số kết nối của mock.
process.env.PGAPPNAME = process.env.PGAPPNAME || "t5c_load_test";

const WebSocket = require(path.join(__dirname, "../server/node_modules/ws"));
const CONF = require(path.join(__dirname, "../decoded/res_vn/res/ConfigData.json"));
const SERVER_DIR = path.join(__dirname, "../server");
// PGAPPNAME (đặt trước khi nạp config) làm mọi kết nối của load test hiện đúng tên trong
// pg_stat_activity → phép đếm "kết nối của mock" không tính nhầm chúng.
const { pool: dbPool } = require(path.join(SERVER_DIR, "db/config"));
// Trạng thái khởi đầu (một nguồn: data/starter.json + INIT_* trong state.makeState).
const S = require(path.join(SERVER_DIR, "state"));
// Luật "đối thủ Đấu trường" dùng chung (MatchFighters như client) — xem work/tools/arena_foe.js.
const ARENA = require("./arena_foe");

const CFG = {
  port: Number(process.env.MOCK_PORT || 8899),
  bots: Number(process.env.LOAD_BOTS || 150),           // bot mỗi server
  servers: Number(process.env.LOAD_SERVERS || 3),
  durationMs: Number(process.env.LOAD_DURATION_MS || 300000),
  rampMs: Number(process.env.LOAD_RAMP_MS || 20000),    // dàn bot trong khoảng này
  killPct: Number(process.env.LOAD_KILL_PCT === undefined ? 10 : process.env.LOAD_KILL_PCT),
  restart: process.env.LOAD_RESTART === "1",
  verify: process.env.LOAD_VERIFY !== "0",
  enforce: process.env.LOAD_ENFORCE === "1",
  tag: process.env.LOAD_TAG || "load",
  outDir: process.env.LOAD_OUT || path.join(__dirname, "reports/T5c"),
  // Ngưỡng (chỉ áp dụng khi LOAD_ENFORCE=1, dùng cho bước regress load_smoke)
  maxP95: Number(process.env.LOAD_MAX_P95 || 200),
  maxQueueP95: Number(process.env.LOAD_MAX_QUEUE_P95 || 300),
  maxPg: Number(process.env.LOAD_MAX_PG || 25),
  maxRssGrowthPct: Number(process.env.LOAD_MAX_RSS_GROWTH || 60),
  maxAbnormal: Number(process.env.LOAD_MAX_ABNORMAL || 0),
};
const PUSHES = new Set(["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "TaskUpdate"]);
const RUN_ID = Date.now().toString(36);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (a, b) => a + Math.random() * (b - a);
const pct = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))] : 0);
const now = () => Number(process.hrtime.bigint()) / 1e6;

// ---------------------------------------------------------------- lệnh & dữ liệu từ config
const BOOK_IDS = CONF.item.filter((r) => Number(r.item_type) === 1 && Number(r.add_exp) > 0).map((r) => Number(r.id));
const BOOK_SET = new Set(BOOK_IDS);
// Ải đầu game (ải người chơi mới mở): lấy từ config, chỉ lấy ải có thể lực phải trả > 0.
const CHAPTERS = CONF.chapter
  .filter((c) => Number(c.cost_sp) > 0 && Number(c.cost_sp) <= 12 && Number(c.team_exp) > 0)
  .sort((a, b) => a.id - b.id)
  .slice(0, 12)
  .map((c) => ({ id: Number(c.id), cost_sp: Number(c.cost_sp) || 0 }));
const HERO_IDS = (S.STARTER.heroes || []).map((h) => Number(h.id));
const HERO = HERO_IDS[0] || 10020;
const GOODS_GOLD = 2001;      // KC -> vàng (goods2 price 10 KC cho lượt đầu)
const GOODS_STAMINA = 1001;   // KC -> thể lực
const CHAT_LINES = ["ai đấu trường không", "xin chào cả làng", "ae cho xin kn với", "ải này khó quá",
  "đang cày exp cho Naruto", "có ai bán trang bị không", "hôm nay điểm danh chưa", "server mượt ghê"];

// Lỗi HỢP LỆ: người chơi gặp bình thường (hết thể lực/lượt/tiền, đã điểm danh, chưa mở). Mọi lỗi
// khác bị coi là BẤT THƯỜNG và làm hỏng mục tiêu "0 lỗi".
// Phân loại theo MÃ LỖI (server/errors.js) chứ không dò câu chữ: câu chữ đổi là phân loại sai (bot chạm
// trần 5 lượt Đấu Trường bị tính là "lỗi bất thường" chỉ vì câu mới không khớp danh sách chữ cũ).
const ERRORS = require("../server/errors");
// Ba mã KHÔNG phải chuyện thường ngày: lỗi máy chủ, kết quả trận hết hiệu lực, tính năng bản test chưa
// có. Mọi mã còn lại trong catalogue là lý do người chơi gặp bình thường.
const NEVER_LEGIT = new Set([ERRORS.CODE.SERVER, ERRORS.CODE.FIGHT_EXPIRED, ERRORS.CODE.UNSUPPORTED]);
const LEGIT_CODES = new Set(ERRORS.codes().filter((c) => !NEVER_LEGIT.has(c)));
const LEGIT_ERRORS = ["chưa mở", "đã nhận", "Không đủ lượt"]; // lỗi cũ không kèm mã
const isLegit = (msg, code) => {
  const n = Number(code);
  if (Number.isFinite(n) && LEGIT_CODES.has(n)) return true;
  return !!msg && LEGIT_ERRORS.some((p) => String(msg).includes(p));
};

// ---------------------------------------------------------------- số đo thu thập
const perf = { cmd: new Map(), errors: new Map(), legit: new Map(), timeouts: 0 };
const stats = { startedAt: Date.now() };
function record(cmd, ms) {
  let a = perf.cmd.get(cmd);
  if (!a) { a = []; perf.cmd.set(cmd, a); }
  a.push(ms);
}
function recordError(cmd, msg, legit) {
  const bucket = legit ? perf.legit : perf.errors;
  const key = cmd + " | " + String(msg || "?").slice(0, 120);
  const cur = bucket.get(key) || { n: 0, cmd, msg: String(msg || "?") };
  cur.n += 1;
  bucket.set(key, cur);
}
const series = { t: [], rss: [], heap: [], queued: [], persistWait: [], persistWrite: [], pg: [], ws: [], online: [] };
let lastMetrics = null;
let lastPool = null;

// ---------------------------------------------------------------- HTTP nhỏ
function httpJson(method, urlPath, body) {
  return new Promise((resolve) => {
    const req = http.request({ host: "127.0.0.1", port: CFG.port, path: urlPath, method }, (res) => {
      let d = "";
      res.on("data", (c) => (d += c));
      res.on("end", () => { try { resolve(JSON.parse(d)); } catch (e) { resolve(null); } });
    });
    req.on("error", () => resolve(null));
    // Mock treo (vd pool Postgres cạn) không được làm load test treo theo: mọi lời gọi HTTP có hạn.
    req.setTimeout(15000, () => { req.destroy(); resolve(null); });
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}
const authCall = (api, args) => httpJson("POST", "/auth?api=" + api, args);
const getMetrics = () => httpJson("GET", "/__metrics");
const mockReady = async () => {
  const r = await httpJson("GET", "/static/clientConfigData.json");
  return !!r;
};

// ---------------------------------------------------------------- bot
class Bot {
  constructor(index, serverId) {
    this.index = index;
    this.serverId = serverId;
    this.user = "t5c_" + RUN_ID + "_s" + serverId + "_" + index;
    this.pass = "pw" + RUN_ID + index;
    this.charId = 0;
    this.ws = null;
    this.pending = null;
    this.active = false;
    this.done = false;
    this.phase = "new";        // new -> running -> paused
    this.view = { gold: 0, stone: 0, sp: 0, team_lv: 1, items: {}, signedIn: false, arena: 0 };
    this.strayReplies = 0;
    this.witness = null;
    this.reconnectChecks = 0;
    this.reloginTries = 0;
    this.kicked = false;
    this.reconnectLoss = 0;
    this.reconnectGain = 0;
    this.loginFails = 0;
  }

  async auth() {
    for (let i = 0; i < 5; i++) {
      const r = await authCall("signup", [this.user, this.pass]);
      if (Array.isArray(r) && r.length === 2) return r;
      // Tài khoản đã tồn tại (chạy lại cùng RUN_ID) -> signin.
      const s = await authCall("signin", [this.user, this.pass]);
      if (Array.isArray(s) && s.length === 2) return s;
      await sleep(200 + i * 300);
    }
    throw new Error("auth thất bại cho " + this.user);
  }

  connect() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket("ws://127.0.0.1:" + CFG.port + "/rpc");
      ws.on("message", (raw) => {
        let pkg;
        try { pkg = JSON.parse(raw.toString()); } catch (e) { return; }
        if (PUSHES.has(pkg.func_name)) { this.applyPush(pkg); return; }
        // Chỉ nhận đúng gói trả lời của lệnh đang chờ. Gói khác (vd Login lỗi do tài khoản bị khoá từ
        // kênh admin) là chuyện ngoài lệnh — không được tính thành lỗi của lệnh đó.
        if (this.pending) {
          const f = this.pending;
          if (pkg.func_name === f.cmd) { this.pending = null; f.fn(pkg); }
          else { this.strayReplies += 1; if (pkg.func_name === "Login" && pkg.error) { this.pending = null; this.kicked = true; f.fn({ closed: true }); } }
        } else this.strayReplies += 1;
      });
      ws.on("error", () => {});
      ws.on("open", () => { this.ws = ws; resolve(ws); });
      // this.pending là {cmd, fn} (xem askCommand) — gọi f.fn, không gọi f (crash "f is not a function"
      // khi socket đóng giữa lúc chờ, đúng cảnh restart mock giữa tải).
      ws.on("close", () => { if (this.pending) { const f = this.pending; this.pending = null; f.fn({ closed: true }); } });
      setTimeout(() => reject(new Error("ws không mở được")), 15000);
    });
  }

  applyPush(pkg) {
    if (pkg.func_name === "PlayerAttr" && pkg.data) this.applyAttr(pkg.data);
  }

  applyAttr(attr) {
    if (attr.gold !== undefined) this.view.gold = Number(attr.gold);
    if (attr.stone !== undefined) this.view.stone = Number(attr.stone);
    if (attr.sp !== undefined) this.view.sp = Number(attr.sp);
    if (attr.team_lv !== undefined) this.view.team_lv = Number(attr.team_lv);
  }

  // Gửi 1 lệnh, đo độ trễ send -> reply khớp. `expected` = điều kiện trả lời ngay (không chờ).
  ask(cmd, params) {
    return new Promise((resolve) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) { resolve({ closed: true }); return; }
      const t0 = now();
      const timer = setTimeout(() => { this.pending = null; resolve({ timeout: true, ms: now() - t0 }); }, 15000);
      this.pending = { cmd, fn: (pkg) => { clearTimeout(timer); resolve(Object.assign({ ms: now() - t0 }, pkg)); } };
      try { this.ws.send(JSON.stringify({ func_name: cmd, params })); } catch (e) { clearTimeout(timer); this.pending = null; resolve({ closed: true }); }
    });
  }

  // Một lệnh "như người chơi": đo, phân loại lỗi, cập nhật hiểu biết về state.
  async call(cmd, params) {
    const r = await this.ask(cmd, params);
    if (r.timeout) {
      recordError(cmd, "TIMEOUT 15s", false);
      return r;
    }
    if (r.closed) return r;                     // socket chết (đang pause/restart): không tính lỗi
    if (r.ms !== undefined) record(cmd, r.ms);
    const err = r.error || (r.data && r.data.error);
    if (err) {
      const msg = err.msg || String(err);
      recordError(cmd, msg, isLegit(msg, err.code));
      if (msg.includes("Không đủ thể lực")) this.view.sp = 0;
      if (msg.includes("Không đủ vàng")) this.view.gold = 0;
      if (msg.includes("Không đủ kim cương")) this.view.stone = 0;
      if (msg.includes("Hôm nay đã điểm danh")) this.view.signedIn = true;
    } else {
      this.absorb(cmd, params, r.data || {});
    }
    return r;
  }

  // Học từ reply như client làm: vàng/KC/thể lực/túi. Pushes PlayerAttr đã cập nhật attr liên tục;
  // ở đây chỉ thêm phần túi (sách EXP) để lần sau không gọi UseItem khi đã hết.
  absorb(cmd, params, data) {
    if (cmd === "PlayerInfo" && data.player_attr) this.applyAttr(data.player_attr);
    if (cmd === "BagInfo" && data.items) {
      this.view.items = {};
      for (const v of Object.values(data.items)) if (v && v.amount !== undefined) this.view.items[Number(v.item_id)] = Number(v.amount);
    }
    if (cmd === "UseItem" && data.item) this.view.items[Number(data.item.item_id)] = Number(data.item.amount) || 0;
    if (cmd === "BuyBox" && Array.isArray(data.items)) {
      // Rương trộn loại: 1/6/7 = vật phẩm (state.grant), 2 = trang bị, 3 = ninja... Chỉ cộng loại
      // vật phẩm — id sách EXP (10010/10020/10030) TRÙNG id ninja, cộng cả ninja là bot tưởng có sách.
      for (const it of data.items) {
        if (!it || !it.item_id || [1, 6, 7].indexOf(Number(it.type)) < 0) continue;
        this.view.items[Number(it.item_id)] = (this.view.items[Number(it.item_id)] || 0) + Number(it.amount || 1);
      }
    }
    if (cmd === "BeforeFight") this.pendingSign = data.sign || null;
    if (cmd === "SignIn" && data.day) this.view.signedIn = true;
    if (cmd === "ArenaInfo") this.view.arena = Number(data.fightCount) || 0;
    if (cmd === "AfterFight" && data.gold !== undefined) this.view.sp = Math.max(0, this.view.sp - this.chapterCost);
  }

  bookId() {
    for (const id of BOOK_IDS) if ((this.view.items[id] || 0) > 0) return id;
    return 0;
  }

  // ---------------- các "hành động" của người chơi; ok() chặn trước khi gửi để không tạo lỗi giả
  actions() {
    const farmChapter = () => CHAPTERS[Math.floor(Math.random() * CHAPTERS.length)];
    return [
      { name: "farm", w: 34, ok: () => this.view.sp >= 6, run: async () => {
        const ch = farmChapter();
        this.chapterCost = ch.cost_sp;
        const bf = await this.call("BeforeFight", [ch.id, 1, String(HERO)]);
        if (bf.closed || bf.timeout || !bf.data || !bf.data.sign) return;
        await sleep(rand(300, 900));              // xem màn chuẩn bị/trận như người thật
        await this.call("AfterFight", [bf.data.sign, 1, 3]);
      } },
      { name: "chapter", w: 7, ok: () => true, run: () => this.call("ChapterInfo", []) },
      { name: "useItem", w: 6, ok: () => this.bookId() > 0, run: () => this.call("UseItem", [this.bookId(), HERO, 1]) },
      { name: "buyBoxGold", w: 6, ok: () => this.view.gold > 20000, run: () => this.call("BuyBox", [1, 1]) },
      { name: "buyBoxStone", w: 4, ok: () => this.view.stone > 200, run: () => this.call("BuyBox", [2, 1]) },
      { name: "buyGold", w: 4, ok: () => this.view.stone >= 10, run: () => this.call("BuyGoods2", [GOODS_GOLD]) },
      { name: "buyStamina", w: 6, ok: () => this.view.sp < 12 && this.view.stone >= 75, run: () => this.call("BuyGoods2", [GOODS_STAMINA]) },
      { name: "signIn", w: 1, ok: () => !this.view.signedIn, run: () => this.call("SignIn", []) },
      { name: "chat", w: 7, ok: () => true, run: () => {
        const line = CHAT_LINES[Math.floor(Math.random() * CHAT_LINES.length)];
        // Kênh Liên SV: LsvChatSend [nội dung]; kênh Thế giới: Chat [0, "", 0, nội dung] (trống = lỗi).
        return Math.random() < 0.5 ? this.call("LsvChatSend", [line]) : this.call("Chat", [0, "", 0, line]);
      } },
      { name: "arena", w: 6, ok: () => true, run: async () => {
        // Đối thủ lấy từ chính MatchFighters (PkView.js:97-100): T12 dùng NPC = 900000+hạng nên danh
        // sách id cố định 900001..900005 không còn đúng (hạng đó có thể do nhân vật thật giữ).
        const mf = await this.call("MatchFighters", []);
        if (mf.closed || mf.timeout) return;
        // Luật "đối thủ đấu trường" nằm MỘT chỗ: work/tools/arena_foe.js (MatchFighters như client).
        const foes = ARENA.rows(mf);
        if (!foes.length) return;
        await sleep(rand(200, 600));
        await this.call("ArenaFight", [Number(foes[Math.floor(Math.random() * foes.length)].fighter_id)]);
      } },
      { name: "mail", w: 6, ok: () => true, run: () => this.call("MessageInfo", []) },
      { name: "bag", w: 4, ok: () => true, run: () => this.call("BagInfo", []) },
      { name: "arenaInfo", w: 2, ok: () => true, run: () => this.call("ArenaInfo", []) },
    ];
  }

  async step() {
    const all = this.actions();
    const usable = all.filter((a) => a.ok());
    if (!usable.length) { await this.call("ChapterInfo", []); return; }
    let r = Math.random() * usable.reduce((s, a) => s + a.w, 0);
    let pick = usable[0];
    for (const a of usable) { r -= a.w; if (r <= 0) { pick = a; break; } }
    await pick.run();
  }

  // Vòng đời: auth -> connect -> Login -> đọc PlayerInfo/BagInfo (như client) -> lặp lệnh.
  async start(stopAt) {
    const acc = await this.auth();
    this.accId = acc[0];
    await this.connect();
    const login = await this.ask("Login", [acc[0], acc[1], this.serverId]);
    if (!login.data || !login.data.player_id) { this.loginFails += 1; throw new Error("Login thất bại: " + JSON.stringify(login).slice(0, 120)); }
    this.charId = Number(login.data.player_id);
    // Như client: đăng nhập xong đọc PlayerInfo (từ đó nhận push PlayerAttr) + túi.
    await this.call("PlayerInfo", []);
    await this.call("BagInfo", []);
    await this.call("ArenaInfo", []);
    return this.play(stopAt);
  }

  // Chơi tiếp trên socket hiện có (sau khi ngắt đột ngột rồi đăng nhập lại / mock restart).
  async play(stopAt) {
    this.phase = "running";
    while (this.active && Date.now() < stopAt) {
      await sleep(rand(500, 2000));               // nhịp người thật: 0.5–2 s mỗi lệnh
      if (!this.active || Date.now() >= stopAt) break;
      try { await this.step(); } catch (e) { recordError("step", String(e.message || e), false); }
      // Bị server ngắt (vd tài khoản bị khoá từ kênh admin) → vào lại như người chơi mở lại game.
      if (this.kicked && this.reloginTries < 3) {
        this.kicked = false;
        this.reloginTries += 1;
        await this.relogin().catch(() => {});
      }
    }
    this.phase = "stopped";
  }

  async relogin() {
    const acc = await this.auth();   // signup lại (đã có -> signin) để lấy session mới sau restart
    await this.connect();
    const login = await this.ask("Login", [acc[0], acc[1], this.serverId]);
    if (!login.data || !login.data.player_id) { this.loginFails += 1; return false; }
    if (this.charId && Number(login.data.player_id) !== this.charId) this.reconnectLoss += 1;
    const info = await this.call("PlayerInfo", []);
    const attr = (info.data && info.data.player_attr) || null;
    if (attr && this.witness) {
      if (Number(attr.gold) < this.witness.gold || Number(attr.stone) < this.witness.stone) this.reconnectLoss += 1;
      else if (Number(attr.gold) > this.witness.gold || Number(attr.stone) > this.witness.stone) this.reconnectGain += 1;
      this.reconnectChecks += 1;
    }
    return true;
  }
}

// Dừng hẳn vòng lặp của bot (đang chạy 1 lệnh thì chờ lệnh đó trả lời) — trước khi ngắt socket/restart,
// để "mất dữ liệu" chỉ có thể là lỗi của server, không phải lệnh đang bay giữa đường.
async function waitStopped(b, timeoutMs = 8000) {
  const end = Date.now() + timeoutMs;
  while (b.phase === "running" && Date.now() < end) await sleep(50);
  for (let i = 0; i < 40 && b.pending; i++) await sleep(50);
  return b.phase !== "running" && !b.pending;
}

// ---------------------------------------------------------------- lấy mẫu 1 giây/lần
let sampler = null;
let downWindow = false;
// Phát hiện mock "kẹt": hàng đợi persist tăng mà số lượt ghi không tăng (đo ở T5c: pool cạn 2508 lượt
// chờ, Postgres rảnh) — báo FAIL thay vì để bài test treo im lặng.
const stall = { detected: false, at: "", lastWritten: -1, lastQueued: -1, still: 0 };
async function sample() {
  const m = await getMetrics();
  const t = Date.now();
  if (m && m.persist) {
    const queued = m.persist.queued || 0, written = m.persist.written || 0;
    if (queued > 50 && written === stall.lastWritten) {
      stall.still += 1;
      if (stall.still >= 6 && !stall.detected) {
        stall.detected = true;
        stall.at = "t+" + Math.round((t - stats.startedAt) / 1000) + "s";
        console.log("[STALL] mock ngừng ghi: " + queued + " lượt chờ, written=" + written);
      }
    } else {
      stall.still = 0;
    }
    stall.lastWritten = written;
    stall.lastQueued = queued;
  }
  series.t.push(t);
  if (m) {
    lastMetrics = m;
    series.rss.push(m.mem.rss_mb);
    series.heap.push(m.mem.heap_used_mb);
    series.queued.push(m.persist.queued);
    series.persistWait.push(m.persist.wait_ms.p95);
    series.persistWrite.push(m.persist.tx_ms.p95);
    series.persistPool = series.persistPool || [];
    series.persistPool.push(m.persist.pool_ms.p95);
    if (m.pg) { series.pgPool = series.pgPool || []; series.pgPool.push(m.pg.total); lastPool = m.pg; }
    series.ws.push(m.ws_open);
    series.online.push(m.online);
  } else {
    series.rss.push(null); series.heap.push(null); series.queued.push(null);
    series.persistWait.push(null); series.persistWrite.push(null); series.ws.push(0); series.online.push(0);
  }
  try {
    const r = await dbPool.query(
      "SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND coalesce(application_name,'') <> 't5c_load_test'"
    );
    series.pg.push(r.rows[0].n);
  } catch (e) { series.pg.push(null); }
}

// ---------------------------------------------------------------- restart mock giữa tải
function startMock() {
  const log = path.join(CFG.outDir, "mock_load.log");
  fs.mkdirSync(CFG.outDir, { recursive: true });
  const out = fs.openSync(log, "a");
  fs.writeSync(out, "\n=== restart " + new Date().toISOString() + " ===\n");
  const env = Object.assign({}, process.env, { MOCK_PORT: String(CFG.port), MOCK_TEST: "1", MOCK_RESET: "0" });
  delete env.PGAPPNAME;   // mock không được mang tên của load test (phép đếm kết nối sẽ trừ nhầm)
  const child = spawn(process.execPath, ["index.js"], { cwd: SERVER_DIR, env, detached: true, stdio: ["ignore", out, out] });
  child.unref();
  return child;
}

async function restartMock() {
  downWindow = true;
  const before = await getMetrics();
  await httpJson("GET", "/__shutdown");
  for (let i = 0; i < 100; i++) { if (!(await mockReady())) break; await sleep(100); }
  const child = startMock();
  await sleep(300);
  if (child.exitCode !== null) throw new Error("mock mới thoát ngay (exit " + child.exitCode + ")");
  for (let i = 0; i < 120; i++) { if (await mockReady()) { downWindow = false; return before; } await sleep(250); }
  throw new Error("mock không lên lại sau restart");
}

// ---------------------------------------------------------------- kiểm toàn vẹn state vs ledger
function starterBaseline() {
  const st = S.makeState();
  const heroes = {};
  for (const [id, h] of Object.entries(st.heroes)) heroes[id] = { lv: Number(h.lv) || 1, exp: Number(h.exp) || 0 };
  return {
    gold: Number(st.attr.gold) || 0, stone: Number(st.attr.stone) || 0, sp: Number(st.attr.sp) || 0,
    items: Object.assign({}, st.items), equips: Object.assign({}, st.equips), heroes,
  };
}

async function verifyIntegrity(charIds) {
  const res = { characters: 0, sumChecked: 0, sumMismatch: [], chainRows: 0, chainBroken: [], firstBeforeBad: [], errors: [] };
  // Chờ hàng đợi persist rỗng: "đã trả lời thành công" nghĩa là đã ghi xong.
  for (let i = 0; i < 150; i++) {
    const m = await getMetrics();
    if (!m || m.persist.queued === 0) break;
    await sleep(200);
  }
  const base = starterBaseline();
  const ids = charIds.filter((x) => x > 0);
  if (!ids.length) { res.errors.push("không có nhân vật nào"); return res; }

  const chars = await dbPool.query("SELECT id, gold, stone, sp FROM characters WHERE id = ANY($1)", [ids]);
  const items = await dbPool.query("SELECT character_id, item_id, amount FROM character_items WHERE character_id = ANY($1)", [ids]);
  const equips = await dbPool.query("SELECT character_id, equip_id, amount FROM character_equips WHERE character_id = ANY($1)", [ids]);
  const heroes = await dbPool.query("SELECT character_id, hero_id, data FROM character_heroes WHERE character_id = ANY($1)", [ids]);
  const sums = await dbPool.query(
    `SELECT character_id, kind, ref_id, sum(delta)::bigint AS d FROM ledger WHERE character_id = ANY($1)
      GROUP BY character_id, kind, ref_id`, [ids]);
  // Chuỗi ledger: before[i] == after[i-1] và after == before + delta.
  const chain = await dbPool.query(
    `SELECT character_id, kind, ref_id, count(*)::int AS bad FROM (
        SELECT character_id, kind, ref_id, delta, before, after,
               lag(after) OVER (PARTITION BY character_id, kind, ref_id ORDER BY id) AS prev_after
          FROM ledger WHERE character_id = ANY($1)
     ) t WHERE after <> before + delta OR (prev_after IS NOT NULL AND before <> prev_after)
     GROUP BY character_id, kind, ref_id`, [ids]);
  // Dòng ledger ĐẦU TIÊN của mỗi (nhân vật, kind, ref) phải bắt đầu từ trạng thái khởi đầu.
  const firsts = await dbPool.query(
    `SELECT character_id, kind, ref_id, before FROM (
        SELECT character_id, kind, ref_id, before,
               row_number() OVER (PARTITION BY character_id, kind, ref_id ORDER BY id) AS rn
          FROM ledger WHERE character_id = ANY($1)
     ) t WHERE rn = 1`, [ids]);

  const finalOf = new Map();   // charId -> {gold, stone, sp, items:{}, equips:{}, heroes:{}}
  const rowOf = (id) => { let f = finalOf.get(id); if (!f) { f = { items: {}, equips: {}, heroes: {} }; finalOf.set(id, f); } return f; };
  for (const r of chars.rows) { const f = rowOf(Number(r.id)); f.gold = Number(r.gold); f.stone = Number(r.stone); f.sp = Number(r.sp); }
  for (const r of items.rows) rowOf(Number(r.character_id)).items[Number(r.item_id)] = Number(r.amount);
  for (const r of equips.rows) rowOf(Number(r.character_id)).equips[Number(r.equip_id)] = Number(r.amount);
  for (const r of heroes.rows) rowOf(Number(r.character_id)).heroes[Number(r.hero_id)] = { lv: Number((r.data || {}).lv) || 1, exp: Number((r.data || {}).exp) || 0 };

  const sumOf = new Map();     // key charId|kind|ref -> delta tổng
  for (const r of sums.rows) sumOf.set(r.character_id + "|" + r.kind + "|" + (r.ref_id === null ? "" : r.ref_id), Number(r.d));
  const sum = (id, kind, ref) => sumOf.get(id + "|" + kind + "|" + (ref === undefined || ref === null ? "" : ref)) || 0;
  // Mốc đầu của mỗi (nhân vật, kind, ref): dòng ledger ĐẦU TIÊN. Với nhân vật mới (ninja mở từ rương,
  // vật phẩm mới) không có trong starter.json thì đây là mốc duy nhất biết được — và chính nó đã được
  // đối chiếu với starter.json ở firstBeforeBad phía trên.
  const firstOf = new Map();
  for (const f of firsts.rows) firstOf.set(f.character_id + "|" + f.kind + "|" + (f.ref_id === null ? "" : f.ref_id), Number(f.before));
  const baseOf = (id, kind, ref) => {
    const k = id + "|" + kind + "|" + (ref === undefined || ref === null ? "" : ref);
    return firstOf.has(k) ? firstOf.get(k) : undefined;
  };

  res.chainRows = sums.rows.length;
  res.chainBroken = chain.rows.map((r) => r.character_id + "|" + r.kind + "|" + r.ref_id + " (" + r.bad + " dòng)");
  for (const f of firsts.rows) {
    let want;
    if (f.kind === "gold") want = base.gold;
    else if (f.kind === "stone") want = base.stone;
    else if (f.kind === "sp") want = base.sp;
    else if (f.kind === "item") want = base.items[f.ref_id] || 0;
    else if (f.kind === "equip") want = base.equips[f.ref_id] || 0;
    else if (f.kind === "hero") want = base.heroes[f.ref_id] ? 1 : 0;
    else if (f.kind === "hero_lv") want = (base.heroes[f.ref_id] || {}).lv || 0;
    else if (f.kind === "hero_exp") want = (base.heroes[f.ref_id] || {}).exp || 0;
    else continue;   // guide/attr khác: chỉ kiểm chuỗi liên tục
    if (Number(f.before) !== Number(want)) res.firstBeforeBad.push(f.character_id + "|" + f.kind + "|" + f.ref_id + ": ledger bắt đầu " + f.before + ", starter " + want);
  }

  // state cuối == starter + tổng delta (vàng, KC, thể lực, túi, trang bị, ninja)
  for (const id of ids) {
    const f = finalOf.get(id);
    if (!f) { res.sumMismatch.push("nhân vật " + id + " không có trong Postgres"); continue; }
    res.characters += 1;
    // state cuối == trạng thái khởi đầu (starter.json) + tổng ledger delta. Với thứ KHÔNG có trong
    // starter.json (ninja mở từ rương, vật phẩm mới) thì mốc là dòng ledger đầu tiên — chính mốc đó đã
    // được đối chiếu với starter ở firstBeforeBad.
    const check = (kind, ref, starterVal, inStarter, finalVal) => {
      const start = inStarter ? starterVal : baseOf(id, kind, ref);
      if (start === undefined) return;
      res.sumChecked += 1;
      const want = start + sum(id, kind, ref);
      if (Number(finalVal) !== want) {
        res.sumMismatch.push(id + "|" + kind + "|" + (ref || "") + ": DB " + finalVal + " ≠ mốc " + start + " + ledger " + sum(id, kind, ref) + " = " + want);
      }
    };
    check("gold", null, base.gold, true, f.gold);
    check("stone", null, base.stone, true, f.stone);
    check("sp", null, base.sp, true, f.sp);
    for (const itemId of new Set(Object.keys(base.items).concat(Object.keys(f.items)))) {
      check("item", Number(itemId), Number(base.items[itemId] || 0), Object.prototype.hasOwnProperty.call(base.items, itemId), Number(f.items[itemId] || 0));
    }
    for (const eqId of new Set(Object.keys(base.equips).concat(Object.keys(f.equips)))) {
      check("equip", Number(eqId), Number(base.equips[eqId] || 0), Object.prototype.hasOwnProperty.call(base.equips, eqId), Number(f.equips[eqId] || 0));
    }
    for (const heroId of new Set(Object.keys(base.heroes).concat(Object.keys(f.heroes)))) {
      const known = Object.prototype.hasOwnProperty.call(base.heroes, heroId);
      check("hero", Number(heroId), known ? 1 : 0, true, f.heroes[heroId] ? 1 : 0);
      check("hero_lv", Number(heroId), (base.heroes[heroId] || {}).lv || 0, known, (f.heroes[heroId] || {}).lv || 0);
      check("hero_exp", Number(heroId), (base.heroes[heroId] || {}).exp || 0, known, (f.heroes[heroId] || {}).exp || 0);
    }
  }
  return res;
}

// ---------------------------------------------------------------- bảng kết quả
function commandTable() {
  const rows = [];
  for (const [cmd, arr] of perf.cmd) {
    const s = arr.slice().sort((a, b) => a - b);
    rows.push({
      cmd, n: s.length,
      p50: +pct(s, 50).toFixed(1), p95: +pct(s, 95).toFixed(1), p99: +pct(s, 99).toFixed(1), max: +s[s.length - 1].toFixed(1),
    });
  }
  return rows.sort((a, b) => b.n - a.n);
}

function mdTable(rows, cols) {
  const head = "| " + cols.map((c) => c.title).join(" | ") + " |";
  const sep = "|" + cols.map(() => "---|").join("");
  const body = rows.map((r) => "| " + cols.map((c) => (typeof c.get === "function" ? c.get(r) : r[c.get])).join(" | ") + " |");
  return [head, sep].concat(body).join("\n");
}

function seriesStats(arr) {
  const v = arr.filter((x) => x !== null && x !== undefined);
  if (!v.length) return { min: 0, p50: 0, p95: 0, max: 0, last: 0 };
  const s = v.slice().sort((a, b) => a - b);
  return { min: s[0], p50: pct(s, 50), p95: pct(s, 95), max: s[s.length - 1], last: v[v.length - 1], first: v[0] };
}

// ---------------------------------------------------------------- chạy
(async () => {
  const startedAt = Date.now();
  const stopAt = startedAt + CFG.durationMs;
  const total = CFG.bots * CFG.servers;
  console.log("T5c load: " + CFG.bots + " bot/server × " + CFG.servers + " server = " + total +
    " bot, " + Math.round(CFG.durationMs / 1000) + "s, mock :" + CFG.port + (CFG.restart ? ", có restart giữa tải" : "") +
    (CFG.killPct ? ", ngắt đột ngột " + CFG.killPct + "%" : ""));

  const bots = [];
  for (let s = 1; s <= CFG.servers; s++) for (let i = 0; i < CFG.bots; i++) bots.push(new Bot(i, s));

  // Tạo tài khoản + kết nối, dàn đều trong rampMs để không dồn 1 giây.
  const rampGap = total > 1 ? CFG.rampMs / total : 0;
  let started = 0;
  const starting = [];
  for (const b of bots) {
    b.active = true;
    starting.push(b.start(stopAt).then(() => { started += 1; }).catch((e) => { b.active = false; recordError("start", String(e.message || e), false); }));
    if (rampGap > 5) await sleep(rampGap);
  }

  sampler = setInterval(() => { sample().catch(() => {}); }, 1000);
  await sample();

  // Mốc 1: ngắt ĐỘT NGỘT socket của killPct% bot rồi đăng nhập lại (không mất dữ liệu đã trả lời).
  let killReport = null;
  if (CFG.killPct > 0) {
    await sleep(CFG.durationMs * 0.45);
    const victims = bots.filter((b, i) => i % Math.max(1, Math.round(100 / CFG.killPct)) === 0 && b.phase === "running");
    killReport = { victims: victims.length, reloginOk: 0, lost: 0, gained: 0, failed: 0 };
    for (const b of victims) b.active = false;
    for (const b of victims) {
      await waitStopped(b);                     // chốt "đã trả lời thành công" cuối cùng
      b.witness = { gold: b.view.gold, stone: b.view.stone, sp: b.view.sp };
      if (b.ws) b.ws.terminate();               // đóng socket ĐỘT NGỘT (không close frame)
    }
    await sleep(400);
    for (const b of victims) {
      const ok = await b.relogin().catch(() => false);
      if (!ok) { killReport.failed += 1; continue; }
      killReport.reloginOk += 1;
      b.active = true;
      // tiếp tục chơi tới hết giờ như người chơi mở lại game
      b.play(stopAt).catch(() => {});
    }
    killReport.lost = victims.reduce((s, b) => s + b.reconnectLoss, 0);
    killReport.gained = victims.reduce((s, b) => s + b.reconnectGain, 0);
  }

  // Mốc 2: restart mock giữa tải (persist.idle() trước khi thoát) → mọi bot đăng nhập lại.
  let restartReport = null;
  if (CFG.restart) {
    const wait = Math.max(0, startedAt + CFG.durationMs * 0.72 - Date.now());
    await sleep(wait);
    for (const b of bots) b.active = false;
    for (const b of bots) { await waitStopped(b); b.witness = { gold: b.view.gold, stone: b.view.stone, sp: b.view.sp }; }
    const before = await restartMock();
    restartReport = {
      metricsBefore: before && { rss_mb: before.mem.rss_mb, online: before.online, queued: before.persist.queued },
      reloginOk: 0, failed: 0, lost: 0, gained: 0, checks: 0,
    };
    for (const b of bots) {
      const ok = await b.relogin().catch(() => false);
      if (!ok) { restartReport.failed += 1; continue; }
      restartReport.reloginOk += 1;
      b.active = Date.now() < stopAt - 5000;
      if (b.active) b.play(stopAt).catch(() => {});
    }
    restartReport.lost = bots.reduce((s, b) => s + b.reconnectLoss, 0);
    restartReport.gained = bots.reduce((s, b) => s + b.reconnectGain, 0);
    restartReport.checks = bots.reduce((s, b) => s + b.reconnectChecks, 0);
  }

  await sleep(Math.max(0, stopAt - Date.now()));
  for (const b of bots) b.active = false;
  clearInterval(sampler);
  await Promise.allSettled(starting);
  await sleep(1500);                       // chờ lệnh cuối + persist ghi nốt
  for (const b of bots) { try { b.ws && b.ws.close(); } catch (e) {} }
  await sleep(800);

  // ---- kiểm toàn vẹn sau tải
  let integrity = null;
  if (CFG.verify) integrity = await verifyIntegrity(bots.map((b) => b.charId));

  // ---- tổng hợp
  const cmds = commandTable();
  const rss = seriesStats(series.rss), heap = seriesStats(series.heap), pgc = seriesStats(series.pg);
  const queued = seriesStats(series.queued), pwait = seriesStats(series.persistWait), pwrite = seriesStats(series.persistWrite);
  const ppool = seriesStats(series.persistPool || []);
  const poolStat = seriesStats(series.pgPool || []);
  const errs = Array.from(perf.errors.values()).sort((a, b) => b.n - a.n);
  const legit = Array.from(perf.legit.values()).sort((a, b) => b.n - a.n);
  const abnormal = errs.reduce((s, e) => s + e.n, 0);
  // Lỗi loại "reply lỗi nhưng state vẫn đổi" do mock tự báo (GET /__metrics): làm lệch ledger/DB.
  const invariants = (lastMetrics && lastMetrics.invariants) || [];
  const invariantN = invariants.reduce((s, r) => s + r.n, 0);
  const legitN = legit.reduce((s, e) => s + e.n, 0);
  const totalCmds = cmds.reduce((s, r) => s + r.n, 0);
  const overall = cmds.reduce((s, r) => s + r.n, 0) > 0
    ? (() => { const all = []; for (const arr of perf.cmd.values()) for (const v of arr) all.push(v); all.sort((a, b) => a - b);
        return { p50: +pct(all, 50).toFixed(1), p95: +pct(all, 95).toFixed(1), p99: +pct(all, 99).toFixed(1), n: all.length }; })()
    : { p50: 0, p95: 0, p99: 0, n: 0 };
  const lost = bots.reduce((s, b) => s + b.reconnectLoss, 0);
  const reloginFails = bots.reduce((s, b) => s + b.loginFails, 0) + (restartReport ? restartReport.failed : 0) + (killReport ? killReport.failed : 0);

  const failMsgs = [];
  if (!totalCmds) failMsgs.push("không có lệnh nào chạy xong");
  if (abnormal > 0) failMsgs.push(abnormal + " lỗi bất thường");
  if (invariantN > 0) failMsgs.push(invariantN + " lệnh trả lỗi mà vẫn đổi state");
  if (perf.timeouts) failMsgs.push(perf.timeouts + " timeout");
  if (integrity && integrity.sumMismatch.length) failMsgs.push(integrity.sumMismatch.length + " chỗ state ≠ starter + ledger");
  if (integrity && integrity.chainBroken.length) failMsgs.push(integrity.chainBroken.length + " chuỗi ledger đứt");
  if (integrity && integrity.firstBeforeBad.length) failMsgs.push(integrity.firstBeforeBad.length + " ledger không bắt đầu từ starter");
  if (lost) failMsgs.push(lost + " chỗ mất dữ liệu sau khi ngắt/restart");
  if (lastPool && lastPool.waiting > 0) failMsgs.push("còn " + lastPool.waiting + " kết nối pool đang chờ khi kết thúc");
  if (reloginFails) failMsgs.push(reloginFails + " lần đăng nhập lại thất bại");
  if (stall.detected) failMsgs.push("mock kẹt hàng đợi persist (" + stall.at + ") — pool/ghi DB không tiến");
  // ngưỡng chỉ áp dụng khi LOAD_ENFORCE=1 (regress)
  const th = [];
  if (CFG.enforce) {
    if (overall.p95 >= CFG.maxP95) failMsgs.push("p95 tổng " + overall.p95 + " ms ≥ " + CFG.maxP95 + " ms");
    // "Không rò kết nối" đo ở pool CỦA MOCK (tối đa 20 theo db/config.js). Số pg_stat_activity toàn DB
    // còn tính cả psql/mock của job khác đang mở trên cùng DB test, nên chỉ dùng làm thông tin.
    if (poolStat.max > CFG.maxPg) failMsgs.push("pool Postgres của mock " + poolStat.max + " > " + CFG.maxPg);
    if (lastPool && lastPool.waiting > 0) failMsgs.push("pool còn " + lastPool.waiting + " kết nối đang chờ");
    if (rss.first && rss.max > rss.first * (1 + CFG.maxRssGrowthPct / 100)) failMsgs.push("RAM tăng " + Math.round((rss.max / rss.first - 1) * 100) + "%");
    for (const r of cmds) if (r.p95 >= CFG.maxP95) failMsgs.push(r.cmd + " p95 " + r.p95 + " ms ≥ " + CFG.maxP95);
    if (abnormal > CFG.maxAbnormal) failMsgs.push("lỗi bất thường > " + CFG.maxAbnormal);
  }
  const ok = failMsgs.length === 0;

  // ---- ghi bằng chứng (repo, không /tmp)
  fs.mkdirSync(CFG.outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const base = path.join(CFG.outDir, CFG.tag + "_" + stamp);
  const result = {
    tag: CFG.tag, run_id: RUN_ID, started_at: new Date(startedAt).toISOString(), config: CFG,
    bots: total, connected: bots.filter((b) => b.charId > 0).length,
    commands: totalCmds, overall,
    per_command: cmds,
    errors: { abnormal, legit: legitN, timeouts: perf.timeouts, changed_on_error: invariants, abnormal_detail: errs, legit_detail: legit },
    postgres: { connections_stat_activity: pgc, pool_of_mock: poolStat, max_pool: 20, pool_last: lastPool },
    process: { rss_mb: rss, heap_used_mb: heap },
    persist: { queued: queued, wait_p95_ms: pwait, pool_p95_ms: ppool, tx_p95_ms: pwrite, server: lastMetrics ? lastMetrics.persist : null },
    server_commands: lastMetrics ? lastMetrics.cmds : [],
    stall: stall.detected ? { at: stall.at } : null,
    integrity, kill_10pct: killReport, restart_midway: restartReport,
    verdict: { ok, failures: failMsgs, enforced: CFG.enforce },
  };
  fs.writeFileSync(base + ".json", JSON.stringify(result, null, 1));

  // Bảng markdown (dán thẳng vào báo cáo T5c.md)
  const md = [];
  md.push("# T5c load — " + CFG.tag + " (" + new Date(startedAt).toISOString() + ")");
  md.push("");
  md.push("- " + CFG.bots + " bot/server × " + CFG.servers + " server = " + total + " bot, " + Math.round(CFG.durationMs / 1000) + " s, mock :" + CFG.port);
  md.push("- Lệnh hoàn tất: " + totalCmds + " — p50 " + overall.p50 + " ms, p95 " + overall.p95 + " ms, p99 " + overall.p99 + " ms");
  md.push("- Lỗi bất thường: " + abnormal + " · lỗi hợp lệ (hết thể lực/lượt/tiền): " + legitN + " · timeout: " + perf.timeouts +
    " · lệnh báo lỗi mà vẫn đổi state: " + invariantN);
  md.push("- Postgres: pool của mock max " + (poolStat.max || 0) + "/20 (cuối: total " + (lastPool ? lastPool.total : "-") +
    ", idle " + (lastPool ? lastPool.idle : "-") + ", waiting " + (lastPool ? lastPool.waiting : "-") + ")" +
    " · pg_stat_activity (toàn DB test, gồm psql/job khác): max " + (pgc.max || 0) +
    " · RAM mock: đầu " + rss.first + " MB → cuối " + rss.last + " MB (max " + rss.max + " MB)");
  md.push("- Persist: hàng đợi p95 " + pwait.p95 + " ms (max " + queued.max + " lệnh chờ) · chờ client pool p95 " + ppool.p95 +
    " ms · transaction p95 " + pwrite.p95 + " ms");
  md.push("");
  md.push("## Độ trễ theo lệnh");
  md.push(mdTable(cmds, [{ title: "Lệnh", get: "cmd" }, { title: "n", get: "n" }, { title: "p50", get: "p50" },
    { title: "p95", get: "p95" }, { title: "p99", get: "p99" }, { title: "max", get: "max" }]));
  if (invariants.length) {
    md.push(""); md.push("## Lệnh trả lỗi nhưng vẫn đổi state (làm lệch ledger)");
    md.push(mdTable(invariants, [{ title: "Lệnh", get: "cmd" }, { title: "n", get: "n" }]));
  }
  if (errs.length) {
    md.push(""); md.push("## Lỗi bất thường");
    md.push(mdTable(errs.slice(0, 30), [{ title: "Lệnh", get: "cmd" }, { title: "n", get: "n" }, { title: "msg", get: "msg" }]));
  }
  if (legit.length) {
    md.push(""); md.push("## Lỗi hợp lệ (người chơi gặp bình thường)");
    md.push(mdTable(legit.slice(0, 20), [{ title: "Lệnh", get: "cmd" }, { title: "n", get: "n" }, { title: "msg", get: "msg" }]));
  }
  md.push(""); md.push("## Kiểm toàn vẹn");
  md.push(integrity
    ? "- " + integrity.characters + " nhân vật, " + integrity.sumChecked + " phép so state cuối với starter + ledger; sai: " +
      integrity.sumMismatch.length + " · chuỗi ledger đứt: " + integrity.chainBroken.length + " · ledger không bắt đầu từ starter: " + integrity.firstBeforeBad.length
    : "- (bỏ qua: LOAD_VERIFY=0)");
  if (killReport) md.push("- Ngắt đột ngột " + killReport.victims + " bot (10%): đăng nhập lại " + killReport.reloginOk + "/" + killReport.victims +
    ", mất dữ liệu " + killReport.lost + ", thêm (thưởng đăng nhập) " + killReport.gained);
  if (restartReport) md.push("- Restart mock giữa tải: đăng nhập lại " + restartReport.reloginOk + "/" + total + ", mất dữ liệu " + restartReport.lost +
    ", kiểm " + restartReport.checks + " lần");
  md.push(""); md.push("## Kết luận");
  md.push(ok ? "PASS — đạt mục tiêu." : "FAIL — " + failMsgs.join("; "));
  fs.writeFileSync(base + ".md", md.join("\n") + "\n");

  // Dòng máy đọc được cho regress.sh (bước load_smoke): ok=1 khi MỌI ngưỡng đạt.
  console.log("LOAD_SUMMARY ok=" + (ok ? 1 : 0) + " cmds=" + totalCmds + " p50=" + overall.p50 + " p95=" + overall.p95 +
    " p99=" + overall.p99 + " abnormal=" + abnormal + " legit=" + legitN + " timeout=" + perf.timeouts +
    " changed_on_error=" + invariantN + " pool_max=" + (poolStat.max || 0) + " pg_stat_activity_max=" + (pgc.max || 0) +
    " rss_first=" + rss.first + " rss_max=" + rss.max +
    " persist_wait_p95=" + pwait.p95 + " persist_pool_p95=" + ppool.p95 + " persist_tx_p95=" + pwrite.p95 +
    " verify_mismatch=" + (integrity ? integrity.sumMismatch.length + integrity.chainBroken.length + integrity.firstBeforeBad.length : -1));
  console.log(md.join("\n"));
  console.log("\nJSON: " + base + ".json\nMD:   " + base + ".md");
  await dbPool.end().catch(() => {});
  process.exit(ok ? 0 : 1);
})().catch((e) => {
  console.error("LOAD TEST CRASH: " + (e && e.stack || e));
  process.exit(2);
});
