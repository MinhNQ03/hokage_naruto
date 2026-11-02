// Nhiều người chơi CÙNG LÚC trên một server: mỗi tài khoản chạy hành trình journey.js SONG SONG qua
// WebSocket; sau đó kiểm 4 điều:
//   1. Trạng thái khởi đầu của N tài khoản GIỐNG HỆT nhau và khớp oracle.newAccountState().
//   2. KHÔNG ai thấy thay đổi của người khác: mỗi tài khoản làm một việc khác nhau (số lượt mua vàng,
//      số ải đã đánh) → vàng/KC/túi của từng người phải đúng oracle của CHÍNH người đó; người không làm
//      gì (idle) phải giữ nguyên trạng thái khởi đầu.
//   3. Vàng/KC/túi sau từng bước khớp oracle (goods2 theo bộ đếm lượt mua, chapter theo coin/team_exp).
//   4. Ledger Postgres (CHỈ ĐỌC, chỉ nhân vật của tài khoản tj2_*) cộng dồn delta = số dư hiện tại.
//   MOCK_PORT=8899 node work/tools/journey/multi.js            # N=5
//   MOCK_PORT=8899 node work/tools/journey/multi.js --n=5
// Exit 0 = mọi kiểm PASS.
const path = require("path");
const PORTS = require("../ports");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const oracle = require(path.join(__dirname, "../spec/oracle.js"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const N = Number((process.argv.find((a) => a.startsWith("--n=")) || "").split("=")[1]) || 5;
const PASSWORD = "123456";
const STAMP = String(Date.now()).slice(-6);
const ACCOUNTS = Array.from({ length: N }, (_, i) => `tj2_multi_${i + 1}_${STAMP}`);
// Việc riêng của từng tài khoản (khác nhau để bắt rò state giữa người chơi):
//   số lượt mua vàng bằng kim cương (BuyGoods2 2001) và số ải đã đánh (50011, 50012, ...)
const PLAN = ACCOUNTS.map((_, i) => ({ buys: i % 3, stages: i % 4, idle: i === N - 1 }));
const CHAPTERS = [50011, 50012, 50013, 50014];

const results = [];
function check(step, name, expected, actual, note) {
  const ok = JSON.stringify(expected) === JSON.stringify(actual);
  results.push({ step, name, expected, actual, ok, note });
  console.log(`${ok ? "PASS" : "FAIL"} [${step}] ${name}` + (ok ? "" : `\n     kỳ vọng: ${JSON.stringify(expected)}\n     thực tế: ${JSON.stringify(actual)}`) + (note ? `\n     ${note}` : ""));
  return ok;
}
const info = (step, name, text) => console.log(`INFO [${step}] ${name}: ${text}`);

// ------------------------------------------------------------------ WS session (1 người chơi)
const auth = (api, body) =>
  fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then((r) => r.json());

async function connect(account) {
  const [uid, sess] = await auth("signup", [account, PASSWORD]);
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/rpc`);
  const waiting = {};
  const pushes = []; // chỉ push Goods2Crit (hệ số bạo kích mua vàng) — xem buyGold()
  await new Promise((res, rej) => {
    ws.on("open", res);
    ws.on("error", rej);
  });
  ws.on("message", (raw) => {
    const pkg = JSON.parse(raw.toString());
    const fn = waiting[pkg.func_name];
    if (fn && !pkg.push) {
      delete waiting[pkg.func_name];
      fn(pkg);
    } else if (pkg.func_name === "Goods2Crit") {
      // Push bạo kích mua vàng (#124) — giữ lại để kỳ vọng vàng dùng ĐÚNG hệ số của lượt đó.
      pushes.push(pkg);
    }
  });
  const send = (name, params = []) =>
    new Promise((res) => {
      const timer = setTimeout(() => {
        delete waiting[name];
        res({ func_name: name, data: null, timeout: true });
      }, 15000);
      waiting[name] = (pkg) => {
        clearTimeout(timer);
        res(pkg);
      };
      ws.send(JSON.stringify({ func_name: name, params }));
    });
  const data = async (name, params = []) => {
    const r = await send(name, params);
    if (r.timeout) throw new Error(`${account}: không có trả lời cho ${name}`);
    const out = r.data && typeof r.data === "object" ? r.data : {};
    if (r.error) out.__error = r.error;
    return out;
  };
  const attr = async () => (await data("PlayerInfo", [])).player_attr || {};
  return { account, ws, send, data, attr, uid, sess, pushes };
}

// Mua một lượt vàng bằng kim cương (goods2 2001) và trả HỆ SỐ BẠO KÍCH THẬT của chính lượt đó.
// Nguồn hệ số: push `Goods2Crit {crit}` server đẩy ngay trong lượt mua (TRƯỚC reply, `server/gold_crit.js`
// + client ShopGold.js:80-103). Không có push ⇒ hệ số 1. Không đoán, không "khoảng" (bug #124).
async function buyGold(S) {
  const mark = S.pushes.length;
  await S.send("BuyGoods2", [2001]);
  const p = S.pushes.slice(mark).filter((x) => x.func_name === "Goods2Crit").pop();
  return p ? Number((p.data || {}).crit) : 1;
}

function bagMap(bag, key, idField) {
  const out = {};
  for (const k of Object.keys(bag[key] || {})) {
    const r = bag[key][k];
    out[r[idField] || k] = (out[r[idField] || k] || 0) + (Number(r.amount) || 0);
  }
  return out;
}
const heroMap = (h) => {
  const out = {};
  for (const k of Object.keys(h.heros || {})) out[k] = { lv: h.heros[k].lv, exp: h.heros[k].exp, quality: h.heros[k].quality };
  return out;
};
const pick = (o, keys) => keys.reduce((a, k) => (o && k in o ? ((a[k] = o[k]), a) : a), {});

// Ảnh chụp trạng thái người chơi — chỉ các trường so được với oracle.
async function snapshot(S) {
  const a = await S.attr();
  const bag = await S.data("BagInfo", []);
  const heros = await S.data("GetHeros", []);
  const guide = await S.data("GetLastGuide", []);
  return {
    attr: pick(a, ["team_lv", "team_exp", "vip_lv", "gold", "stone", "sp"]),
    heroes: Object.keys(heroMap(heros)).map(Number).sort((x, y) => x - y),
    items: bagMap(bag, "items", "item_id"),
    equips: bagMap(bag, "equip", "equip_id"),
    guide: guide.lastGuideId,
  };
}

// ------------------------------------------------------------------ hành trình riêng từng người
async function playJourney(S, plan, idx) {
  const step = `P${idx + 1}`;
  await S.data("Login", [S.uid, S.sess, 0]);
  const start = await snapshot(S);
  if (plan.idle) {
    info(step, "người chơi đứng yên", "chỉ đăng nhập, không làm gì (dùng để bắt rò state)");
    return { start, after: start, plan };
  }

  // hộp quà đầu (2 rương tutorial miễn phí) — mọi người đều mở, cùng kết quả
  for (const box of [1, 2]) await S.send("BuyBox", [box, 1]);

  // mua vàng bằng kim cương: số lượt khác nhau cho từng người. Mỗi lượt lưu HỆ SỐ BẠO KÍCH server đã áp
  // (push Goods2Crit) để kỳ vọng vàng dùng đúng hệ số của chính lượt đó — bug #124.
  let goldBuyRows = [];
  for (let k = 0; k < plan.buys; k++) {
    const countReply = await S.data("DailyGet", ["PLAYER_GOODS2_COUNT_ID_2001"]);
    const bought = Number((countReply || {}).value || 0) || 0;
    const row = oracle.goods2Row(2001, bought);
    if (!row) break; // hết lượt mua hôm nay
    const crit = await buyGold(S);
    goldBuyRows.push(Object.assign({}, row, { crit }));
  }

  // đánh ải: số ải khác nhau cho từng người
  let stageGold = 0, stageExp = [], spRows = [];
  for (let i = 0; i < plan.stages; i++) {
    const id = CHAPTERS[i];
    const cfg = oracle.CONFIG.chapter.find((c) => c.id === id);
    const sp = (await S.attr()).sp || 0;
    if (sp < cfg.cost_sp) {
      const spCount = Number((await S.data("DailyGet", ["PLAYER_GOODS2_COUNT_ID_1001"])).value || 0) || 0;
      const row = oracle.goods2Row(1001, spCount);
      if (row) {
        await S.send("BuyGoods2", [1001]);
        spRows.push(row);
      }
    }
    const bf = (await S.send("BeforeFight", [id, 1, ""])).data || {};
    if (!bf.sign) {
      stageExp.push({ id, error: JSON.stringify(bf) });
      break;
    }
    const before = await S.attr();
    await S.data("AfterFight", [bf.sign, 1, 3]);
    const after = await S.attr();
    stageGold += cfg.coin * 3; // lần đầu qua ải 3 sao: vàng ×3
    stageExp.push({ id, team_lv: after.team_lv, team_exp: after.team_exp, sp: after.sp, before_sp: before.sp, cost: cfg.cost_sp });
  }

  const after = await snapshot(S);
  return { start, after, plan, goldBuyRows, stageGold, stageExp, spRows };
}

// ------------------------------------------------------------------ kỳ vọng theo oracle
function expectedState(j) {
  const spec = oracle.newAccountState();
  if (j.plan.idle) return null;
  // Vàng từ lượt mua = goods2.value × HỆ SỐ BẠO KÍCH thật của lượt đó (push Goods2Crit, bug #124) —
  // KHÔNG lấy `value` trần (20% lượt được ×2) và không nới thành khoảng.
  const goldFromBuys = j.goldBuyRows.reduce((a, r) => a + oracle.goods2Gold(r.value, r.crit), 0);
  const stoneSpent = j.goldBuyRows.reduce((a, r) => a + (Number(r.price_type) === 2 ? Number(r.price) : 0), 0)
    + (j.spRows || []).reduce((a, r) => a + (Number(r.price_type) === 2 ? Number(r.price) : 0), 0);
  let exp = { team_lv: spec.team_lv, team_exp: spec.team_exp };
  for (const s of j.stageExp) {
    const cfg = oracle.CONFIG.chapter.find((c) => c.id === s.id);
    if (!cfg) continue;
    exp = oracle.afterTeamExp(exp.team_lv, exp.team_exp, cfg.team_exp);
  }
  return {
    team_lv: exp.team_lv,
    gold: spec.gold + goldFromBuys + j.stageGold,
    stone: spec.stone - stoneSpent,
    heroes: [...new Set(spec.heroes.concat(oracle.firstBoxHeroes()))].sort((a, b) => a - b),
  };
}

// ------------------------------------------------------------------ ledger (Postgres, CHỈ ĐỌC)
function dbConfig() {
  const fs = require("fs");
  const os = require("os");
  const file = process.env.NINJA_DB_ENV || path.join(os.homedir(), ".config/ninja-game/db.env");
  const env = {};
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  // Biến môi trường PG* THẮNG file (giống server/db/config.js): regress chạy trên ninja_test với
  // schema riêng qua PGOPTIONS, nếu chỉ đọc file thì kiểm ledger lại nhìn DB `ninja` của người dùng.
  for (const k of ["PGHOST", "PGPORT", "PGDATABASE", "PGUSER", "PGPASSWORD", "PGOPTIONS"]) {
    if (process.env[k] !== undefined && process.env[k] !== "") env[k] = process.env[k];
  }
  return env;
}

async function ledgerCheck(accounts) {
  // Dùng psql (CHỈ ĐỌC): chỉ chạy SELECT, không ghi gì vào DB `ninja`.
  const { execFileSync } = require("child_process");
  const cfg = dbConfig();
  const psql = (sql) =>
    execFileSync("psql", ["-h", cfg.PGHOST || "127.0.0.1", "-p", String(cfg.PGPORT || 5432),
      "-U", cfg.PGUSER, "-d", PORTS.testDatabase(), "-Atc", sql],
      { env: Object.assign({}, process.env, { PGPASSWORD: cfg.PGPASSWORD }), encoding: "utf8" }).trim();
  const names = accounts.map((a) => "'" + a.account + "'").join(",");
  let rows;
  try {
    rows = psql(`select a.username || '|' || c.id || '|' || c.gold || '|' || c.stone
                   from characters c join accounts a on a.id = c.account_id
                  where a.username in (${names})`).split("\n").filter(Boolean);
  } catch (e) {
    check("DB", "đọc ledger Postgres", "kết nối được", String(e.message).split("\n")[0]);
    return;
  }
  check("DB", "mỗi tài khoản có đúng 1 nhân vật", N, rows.length, `tài khoản: ${accounts.map((a) => a.account).join(",")}`);
  const start = oracle.newAccountState();
  for (const row of rows) {
    const [username, characterId, gold, stone] = row.split("|");
    const led = psql(`select kind, coalesce(sum(delta),0) from ledger where character_id = ${Number(characterId)} group by kind`);
    const kinds = {};
    for (const line of led.split("\n").filter(Boolean)) {
      const [kind, d] = line.split("|");
      kinds[kind] = Number(d);
    }
    // Người có thay đổi thì ledger phải có dòng cho loại tiền đó (người đứng yên: không có dòng nào).
    const changedGold = Number(gold) !== start.gold;
    const changedStone = Number(stone) !== start.stone;
    check("DB", `ledger ${username}: có dòng cho loại tiền đã đổi`, true,
      (!changedGold || "gold" in kinds) && (!changedStone || "stone" in kinds),
      `vàng đổi: ${changedGold}, KC đổi: ${changedStone}; kind: ${Object.keys(kinds).join(",")}`);
    check("DB", `ledger ${username}: vàng khởi đầu + Σdelta = số dư`, true, start.gold + (kinds.gold || 0) === Number(gold),
      `${start.gold} + ${kinds.gold || 0} = ${Number(gold)}`);
    check("DB", `ledger ${username}: KC khởi đầu + Σdelta = số dư`, true, start.stone + (kinds.stone || 0) === Number(stone),
      `${start.stone} + ${kinds.stone || 0} = ${Number(stone)}`);
  }
}

// ------------------------------------------------------------------ main
(async () => {
  console.log(`# ${N} tài khoản mới chạy SONG SONG trên ws://127.0.0.1:${PORT}/rpc\n`);
  const sessions = await Promise.all(ACCOUNTS.map((a) => connect(a)));
  info(0, "tài khoản", ACCOUNTS.join(", "));

  // Kế hoạch lộ ra để đọc log; chạy song song thật bằng Promise.all.
  PLAN.forEach((p, i) => info(`P${i + 1}`, "việc riêng", `mua vàng ${p.buys} lần, đánh ${p.stages} ải` + (p.idle ? " (đứng yên)" : "")));
  const journeys = await Promise.all(sessions.map((S, i) => playJourney(S, PLAN[i], i)));

  // 1. khởi đầu giống hệt nhau + khớp oracle
  const spec = oracle.newAccountState();
  const first = journeys[0].start;
  journeys.forEach((j, i) => {
    check(`P${i + 1}`, "trạng thái khởi đầu giống người chơi đầu tiên", first, j.start,
      `nguồn: oracle.newAccountState() + account.md`);
    check(`P${i + 1}`, "trạng thái khởi đầu khớp oracle", pick(spec, ["team_lv", "team_exp", "vip_lv", "gold", "stone", "sp"]), j.start.attr);
  });

  // 2. sau hành trình: đúng oracle của CHÍNH mình, không dính state người khác
  journeys.forEach((j, i) => {
    const exp = expectedState(j);
    if (!exp) {
      check(`P${i + 1}`, "đứng yên: vàng/KC/túi y nguyên như lúc đăng nhập", j.start.attr, j.after.attr);
      return;
    }
    check(`P${i + 1}`, "sau hành trình: vàng đúng oracle (mua vàng + thắng ải)", exp.gold, j.after.attr.gold,
      `mua ${j.goldBuyRows.length} lần (+${j.goldBuyRows.reduce((a, r) => a + oracle.goods2Gold(r.value, r.crit), 0)}` +
      `${j.goldBuyRows.some((r) => Number(r.crit) > 1) ? ", có bạo kích ×" + j.goldBuyRows.filter((r) => Number(r.crit) > 1).map((r) => r.crit).join("/") : ""}), ải (+${j.stageGold})`);
    check(`P${i + 1}`, "sau hành trình: kim cương đúng oracle", exp.stone, j.after.attr.stone,
      `đã trừ ${exp.stone === j.after.attr.stone ? "đúng" : "SAI"} theo goods2.price_type=2`);
    check(`P${i + 1}`, "sau hành trình: ninja = khởi đầu + 2 rương", exp.heroes, j.after.heroes,
      "nguồn: oracle.firstBoxHeroes() (box_drop 50013/50023)");
    check(`P${i + 1}`, "sau hành trình: cấp đội theo oracle.afterTeamExp", exp.team_lv, j.after.attr.team_lv,
      `ải đã đánh: ${j.stageExp.map((s) => s.id).join(",") || "không"}`);
  });

  // 2b. người đứng yên phải y nguyên; người làm nhiều hơn phải khác người làm ít hơn
  const idles = journeys.filter((j) => j.plan.idle);
  idles.forEach((j, i) => {
    check("cách ly", "người đứng yên không bị ai đổi state", j.start.attr, j.after.attr);
  });
  const active = journeys.filter((j) => !j.plan.idle);
  for (let a = 0; a < active.length; a++)
    for (let b = a + 1; b < active.length; b++) {
      // Cùng kế hoạch VÀ cùng dãy hệ số bạo kích ⇒ vàng phải giống hệt; khác kế hoạch ⇒ phải khác.
      // (Dãy bạo kích là ngẫu nhiên nên hai người cùng kế hoạch vẫn có thể lệch — không phải rò state.)
      const sameCrit = JSON.stringify(active[a].goldBuyRows.map((r) => r.crit)) ===
        JSON.stringify(active[b].goldBuyRows.map((r) => r.crit));
      const same = active[a].plan.buys === active[b].plan.buys && active[a].plan.stages === active[b].plan.stages && sameCrit;
      const goldSame = active[a].after.attr.gold === active[b].after.attr.gold;
      check("cách ly", `P: hai người khác việc phải khác số dư (hoặc giống hệt nếu cùng việc)`, same, goldSame,
        `mua ${active[a].plan.buys}/${active[b].plan.buys}, ải ${active[a].plan.stages}/${active[b].plan.stages}, vàng ${active[a].after.attr.gold}/${active[b].after.attr.gold}`);
    }

  // 3. mọi socket còn sống (không ai bị ngắt vì người khác)
  check("kết nối", "cả N kết nối còn mở sau khi chạy song song", N, sessions.filter((s) => s.ws.readyState === 1).length);

  // 4. ledger Postgres (chờ persist ghi xong — ghi SAU khi trả lời)
  await new Promise((r) => setTimeout(r, 2500));
  await ledgerCheck(sessions);

  const fail = results.filter((r) => !r.ok);
  console.log(`\n# ${results.length - fail.length}/${results.length} PASS, ${fail.length} FAIL`);
  if (fail.length) {
    console.log("# FAIL:");
    for (const f of fail) console.log(`  - [${f.step}] ${f.name}: kỳ vọng ${JSON.stringify(f.expected)} / thực tế ${JSON.stringify(f.actual)}`);
  }
  sessions.forEach((s) => s.ws.close());
  process.exit(fail.length ? 1 : 0);
})().catch((e) => {
  console.error("LỖI CHẠY:", (e && e.stack) || e);
  process.exit(2);
});
