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

// Mốc cấp đội → tính năng mở (nguồn: global_var *_OPEN_LV; xem work/docs/game_spec/team_level.md)
const MILESTONES = {
  5: [["ải Tinh Anh (ChapterInfo)", "ChapterInfo"]],
  10: [["Đấu trường (ArenaInfo)", "ArenaInfo"], ["Đấu trường - đối thủ (MatchFighters)", "MatchFighters"], ["ải Anh Hùng (ChapterInfo)", "ChapterInfo"]],
  14: [["Vòng quay (LuckyInfo)", "LuckyInfo"]],
  15: [["Shop (ShopInfo)", "ShopInfo"]],
  20: [["Chat thế giới (ChatMessage)", "ChatMessage"]],
  25: [["Thí luyện (PlayerTrialInfo)", "PlayerTrialInfo"]],
  30: [["Kho báu (TreasureInfo)", "TreasureInfo"], ["Bang hội (GuildInfo)", "GuildInfo"], ["Tranh Bá (ExpeditionInfo)", "ExpeditionInfo"]],
  52: [["Học viện (PlayerSchoolInfo)", "PlayerSchoolInfo"], ["Lôi đài bóng tối (DarkArenaInfo)", "DarkArenaInfo"]],
  60: [["Tháp (PlayerTowerInfo)", "PlayerTowerInfo"]],
  70: [["Liên server (CrossServerStatus)", "CrossServerStatus"]],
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
      for (const [name, cmd] of MILESTONES[m]) {
        const r = await S.data(cmd, []);
        const ok = hasContent(r);
        rows.push({ lv: m, name, cmd, ok, detail: ok ? "có dữ liệu" : JSON.stringify(r.__error || "rỗng").slice(0, 120) });
        console.log(`  ${ok ? "OK  " : "LỖI "} cấp ${m}: ${name} → ${ok ? "có dữ liệu" : JSON.stringify(r.__error || "không có dữ liệu")}`);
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
    const bf = (await S.send("BeforeFight", [pick.id, 1, ""])).data || {};
    if (!bf.sign) {
      console.log(`  BeforeFight ${pick.id} lỗi: ${JSON.stringify(bf)}`);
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
