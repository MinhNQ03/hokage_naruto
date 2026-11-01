// Cày một tài khoản bằng WebSocket: đánh ải liên tục (thắng 3 sao), mua thể lực khi hết, dùng sách EXP
// cho ninja, tới khi chạm các mốc CẤP ĐỘI mở tính năng. Mỗi mốc: gọi lệnh mở màn của tính năng mới và
// ghi lại kết quả (được / lỗi / không có dữ liệu) để đối chiếu work/docs/game_spec/team_level.md.
//   MOCK_PORT=8899 node work/tools/journey/grind.js [--to=20]
// Exit 0 = không mốc nào lỗi (mọi lệnh mở màn trả dữ liệu), 1 = có lỗi.
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const oracle = require(path.join(__dirname, "../spec/oracle.js"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const TO = Number((process.argv.find((a) => a.startsWith("--to=")) || "").split("=")[1]) || 20;
const ACC = "tj2_grind_" + String(Date.now()).slice(-6);
const PASSWORD = "123456";

// Mốc cấp đội → tính năng mở (nguồn: global_var *_OPEN_LV; xem work/docs/game_spec/team_level.md).
// Mỗi dòng: [tên hiện trên log, LỆNH CLIENT THẬT khi mở màn, lý do "rỗng hợp lệ" (tuỳ chọn)].
// T12a (đo trên tài khoản cấp 30 thật): 3 dòng cũ dùng lệnh KHÔNG có trong `Command.js`/handler
// (`PlayerTrialInfo`, `GuildInfo`, `ExpeditionInfo`) nên luôn báo LỖI oan; `TreasureInfo` cần một id mỏ
// có thật (gọi [] thì handler trả 29002 "Không tìm thấy mỏ này" — đúng luật #57). Nay dùng đúng lệnh:
//   · Thí luyện  → `DailyInfo`: lượt/ngày + mốc hồi tính theo KHU (`CHAPTER_DIFFICULT_55xx`,
//     `SPECIAL_CHAPTER_TIME_55xx` — TrainChooseView.js:54-59).
//   · Tranh Bá   → `NinjaFightInfo` + `GetNinjaPassData` (màn Tranh Bá/Chinh phục: wave, độ khó, mốc qua).
//   · Bang hội   → `PlayerGroupInfo` (trạng thái của mình; CHƯA vào bang thì `group` rỗng là ĐÚNG —
//     danh sách bang là `SearchGroup`, mà server mới chưa có bang nào).
//   · Kho báu    → `PlayerTreasure` (mỏ của mình; chưa chiếm mỏ nào thì danh sách rỗng là ĐÚNG).
const EMPTY_OK_GUILD = "chưa vào bang nào ⇒ chưa có dòng bang của mình (SearchGroup mới là danh sách)";
const EMPTY_OK_MINE = "chưa chiếm mỏ nào ⇒ danh sách mỏ rỗng là đúng (#57)";
const MILESTONES = {
  5: [["ải Tinh Anh (ChapterInfo)", "ChapterInfo"]],
  10: [["Đấu trường (ArenaInfo)", "ArenaInfo"], ["Đấu trường - đối thủ (MatchFighters)", "MatchFighters"], ["ải Anh Hùng (ChapterInfo)", "ChapterInfo"]],
  14: [["Vòng quay (LuckyInfo)", "LuckyInfo"]],
  15: [["Shop (ShopInfo)", "ShopInfo"]],
  20: [["Chat thế giới (ChatMessage)", "ChatMessage"]],
  25: [["Thí luyện (DailyInfo)", "DailyInfo"]],
  30: [["Kho báu (PlayerTreasure)", "PlayerTreasure", EMPTY_OK_MINE],
       ["Bang hội (PlayerGroupInfo)", "PlayerGroupInfo", EMPTY_OK_GUILD],
       ["Tranh Bá (NinjaFightInfo)", "NinjaFightInfo"],
       // GetNinjaPassData chỉ cần có KHOÁ mốc đã mở ({"1","2"}); giá trị rỗng = chưa qua mốc khó hơn (T4c).
       ["Tranh Bá - mốc qua (GetNinjaPassData)", "GetNinjaPassData", "trả khoá mốc đã mở ({\"1\",\"2\"}) là đúng; chưa qua mốc thì không có giá trị"]],
  52: [["Học viện (PlayerSchoolInfo)", "PlayerSchoolInfo"], ["Lôi đài bóng tối (DarkArenaInfo)", "DarkArenaInfo"]],
  60: [["Tháp (PlayerTowerInfo)", "PlayerTowerInfo"]],
  70: [["Liên server (CrossServerStatus)", "CrossServerStatus"]],
};

// `--tick`: khi ải bị chặn vì "hết lượt hôm nay" (mã 17000 — luật 50 lượt/ngày, z_seed_fight.gate), đẩy
// đồng hồ của mock sang ngày kế bằng endpoint CHỈ CÓ Ở BẢN TEST `/__tick?now=` (như tests/t3q3_state_exit.js)
// rồi đánh tiếp. Mặc định TẮT (không đổi hành vi cũ); tối đa TICK_MAX ngày để không chạy vô hạn.
const TICK = process.argv.includes("--tick");
const TICK_MAX = Number((process.argv.find((a) => a.startsWith("--tick-days=")) || "").split("=")[1]) || 12;
let ticked = 0;
const tickNextDay = async () => {
  const now = Math.floor(Date.now() / 1000) + 24 * 3600 * (ticked + 1);
  const r = await fetch(`http://127.0.0.1:${PORT}/__tick?now=${now}`).then((x) => x.json()).catch(() => null);
  ticked += 1;
  console.log(`  sang ngày ${ticked} (/__tick, ${r ? "ok" : "KHÔNG gọi được"}) — ải đã hết lượt/ngày`);
  return !!r;
};

const auth = (api, body) =>
  fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }).then((r) => r.json());

async function connect() {
  const [uid, sess] = await auth("signup", [ACC, PASSWORD]);
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/rpc`);
  const waiting = {};
  ws.on("message", (raw) => {
    const pkg = JSON.parse(raw.toString());
    const fn = waiting[pkg.func_name];
    if (fn && !pkg.push) { delete waiting[pkg.func_name]; fn(pkg); }
  });
  await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); });
  const send = (name, params = []) => new Promise((res) => {
    const t = setTimeout(() => { delete waiting[name]; res({ timeout: true }); }, 15000);
    waiting[name] = (pkg) => { clearTimeout(t); res(pkg); };
    ws.send(JSON.stringify({ func_name: name, params }));
  });
  const data = async (n, p = []) => {
    const r = await send(n, p);
    const out = r.data && typeof r.data === "object" ? r.data : {};
    if (r.error) out.__error = r.error;
    if (r.timeout) out.__timeout = true;
    return out;
  };
  const attr = async () => (await data("PlayerInfo", [])).player_attr || {};
  return { ws, send, data, attr, uid, sess };
}

const hasContent = (o) => {
  if (!o || o.__error || o.__timeout) return false;
  const keys = Object.keys(o).filter((k) => !k.startsWith("__"));
  if (!keys.length) return false;
  return keys.some((k) => {
    const v = o[k];
    if (Array.isArray(v)) return v.length > 0;
    if (v && typeof v === "object") return Object.keys(v).length > 0;
    return true;
  });
};

(async () => {
  console.log(`# Cày cấp đội bằng WS — tài khoản ${ACC} @ ws://127.0.0.1:${PORT}/rpc (mục tiêu cấp ${TO})`);
  const S = await connect();
  await S.data("Login", [S.uid, S.sess, 0]);
  await S.data("BuyBox", [1, 1]);
  await S.data("BuyBox", [2, 1]);

  const chapters = oracle.CONFIG.chapter.filter((c) => c.id >= 50011 && c.id < 51000);
  // ưu tiên ải nhiều exp đội / ít thể lực
  const ranked = chapters.slice().sort((a, b) => (b.team_exp || 0) / (b.cost_sp || 1) - (a.team_exp || 0) / (a.cost_sp || 1));
  const milestones = Object.keys(MILESTONES).map(Number).sort((a, b) => a - b);
  const seen = new Set();
  const rows = [];
  let fights = 0, ramen = 0;

  const probe = async (lv) => {
    for (const m of milestones) {
      if (m > lv || seen.has(m)) continue;
      seen.add(m);
      for (const [name, cmd, emptyOk] of MILESTONES[m]) {
        const r = await S.data(cmd, []);
        const ok = hasContent(r);
        // Màn có trạng thái rỗng HỢP LỆ với tài khoản mới (chưa vào bang / chưa chiếm mỏ): không phải lỗi.
        const okEmpty = !ok && !r.__error && !r.__timeout && !!emptyOk;
        const detail = ok ? "có dữ liệu" : okEmpty ? "rỗng hợp lệ — " + emptyOk : JSON.stringify(r.__error || "rỗng").slice(0, 120);
        rows.push({ lv: m, name, cmd, ok: ok || okEmpty, detail });
        console.log(`  ${ok || okEmpty ? "OK  " : "LỖI "} cấp ${m}: ${name} → ${detail}`);
      }
    }
  };

  let attr = await S.attr();
  await probe(attr.team_lv);
  while (attr.team_lv < TO && fights < 3000) {
    // chọn ải đã mở khoá theo lv_limit
    const pick = ranked.find((c) => (c.lv_limit || 0) <= attr.team_lv) || chapters[0];
    if ((attr.sp || 0) < (pick.cost_sp || 0)) {
      const cnt = Number((await S.data("DailyGet", ["PLAYER_GOODS2_COUNT_ID_1001"])).value || 0) || 0;
      const row = oracle.goods2Row(1001, cnt);
      if (!row || Number(row.need_vip_lv || 0) > Number((await S.attr()).vip_lv || 0)) {
        console.log(`  HẾT thể lực và lượt mua ramen đã hết theo VIP (${ramen} lần, cần VIP ${row ? row.need_vip_lv : "?"}) → dừng ở cấp ${attr.team_lv}`);
        break;
      }
      const spBefore = attr.sp;
      const buy = await S.data("BuyGoods2", [1001]);
      ramen++;
      attr = await S.attr();
      if (buy.__error || (attr.sp || 0) <= (spBefore || 0)) {
        // Hết lượt mua thật (VIP chưa đủ) hoặc server từ chối: dừng, không mua lặp vô hạn.
        console.log(`  Không mua được thể lực nữa (${JSON.stringify(buy.__error || "sp không đổi")}) → dừng ở cấp ${attr.team_lv}, ${ramen} lần mua`);
        break;
      }
      continue;
    }
    // In cả `pkg.error`: server từ chối (hết lượt ải hôm nay, CD ải, thiếu thể lực…) thì `data` rỗng,
    // nên chỉ in `data` sẽ ra "lỗi: {}" — trông như mock trả {} im lặng và không biết vì sao dừng.
    const bfPkg = await S.send("BeforeFight", [pick.id, 1, ""]);
    const bf = bfPkg.data || {};
    if (!bf.sign) {
      const err = bfPkg.error || {};
      console.log(`  BeforeFight ${pick.id} bị từ chối: ${JSON.stringify(err.code ? err : bf)}`);
      // Hết lượt/ngày của ải (17000) mà được phép đẩy ngày ⇒ sang ngày kế rồi đánh tiếp.
      if (TICK && Number(err.code) === 17000 && ticked < TICK_MAX && (await tickNextDay())) continue;
      break;
    }
    await S.data("AfterFight", [bf.sign, 1, 3]);
    fights++;
    const before = attr.team_lv;
    attr = await S.attr();
    if (attr.team_lv !== before) {
      console.log(`  lên cấp đội ${before} → ${attr.team_lv} (sau ${fights} trận, ${ramen} lần mua thể lực)`);
      await probe(attr.team_lv);
    }
  }

  console.log(`\n# Kết quả: cấp đội ${attr.team_lv} (mục tiêu ${TO}), ${fights} trận, ${ramen} lần mua thể lực, vàng ${attr.gold}, thể lực ${attr.sp}`);
  console.log(`# Mốc đã chạm: ${[...seen].sort((a, b) => a - b).join(", ") || "không"}`);
  const bad = rows.filter((r) => !r.ok);
  console.log(`\n# ${rows.length - bad.length}/${rows.length} lệnh mở màn OK`);
  if (bad.length) {
    console.log("# LỖI:");
    for (const b of bad) console.log(`  - cấp ${b.lv}: ${b.name} → ${b.detail}`);
  }
  S.ws.close();
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error("LỖI CHẠY:", (e && e.stack) || e); process.exit(2); });
