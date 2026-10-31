// Canh LOẠI LỖI "dữ liệu mồi/seed còn sót" cho 6 NHÓM mà work/tools/new_account_audit.js CHƯA phủ
// (đợt kiểm toán T4c: Bát Môn/bí kíp, ninja tool/kỹ năng, avatar/khung, thư-bạn-bang, tháp-ải-chiến
// dịch-học viện, lượt mua/bộ đếm/điểm danh/vòng quay). new_account_audit đã có RULES cho các lệnh khác
// của 6 nhóm đó (GetSecrets, Secret, Hero2Soul, NinjaTool, MessageInfo, PlayerGroupInfo, ChapterInfo,
// PlayerTowerInfo, PlayerSchoolInfo, RaidInfo, DailyInfo, ShopInfo, SkillUpgradeInfo, LuckyLogs,
// NinjaFightInfo, GetPlayerId...) — script này chỉ giữ phần CÒN THIẾU để không trùng.
//
// Luật: mỗi lệnh đọc phải hoặc (a) SẠCH theo kỳ vọng của đặc tả, hoặc (b) nằm trong KNOWN kèm lý do +
// mục đặc tả đã ghi nhận (preset của mock, KHÔNG phải seed mới). Có FAIL = exit 1.
//
//   MOCK_PORT=8912 node work/tools/seed_groups_audit.js
//
// Port/schema suy ra từ MOCK_PORT (không cổng cứng) — xem work/tools/ports.js và port_audit.js.
const path = require("path");
const WebSocket = require(path.join(__dirname, "../server/node_modules/ws"));

const PORT = Number(process.env.MOCK_PORT || 8912);
const ACC = "seedaudit_" + String(Date.now()).slice(-7);
const CONF = require(path.join(__dirname, "../decoded/res_vn/res/ConfigData.json"));
const GOODS = {};
for (const g of CONF.goods) GOODS[g.id] = g;
const HERO_IDS = new Set(CONF.hero.map((r) => Number(r.id)));

// Mốc bắt đầu chạy: dùng để bỏ qua dòng chat do lần chạy TRƯỚC ghi (id nhân vật đếm lại sau MOCK_RESET).
const START = Math.floor(Date.now() / 1000) - 1;
const fails = [];
const fail = (m) => { fails.push(m); console.log("FAIL " + m); };
const ok = (m) => console.log("ok   " + m);
const known = (m) => console.log("KNOWN " + m);
const emptyArr = (v) => !v || (Array.isArray(v) ? v.length === 0 : Object.keys(v).length === 0);
const emptyObj = (v) => !v || (typeof v !== "object" || Object.keys(v).length === 0);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function auth(api, body) {
  return fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }).then((r) => r.json());
}

async function connect() {
  const [uid, sess] = await auth("signup", [ACC, "123456"]);
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/rpc`);
  const waiting = {};
  ws.on("message", (raw) => {
    const pkg = JSON.parse(raw.toString());
    if (pkg.push) return;
    if (waiting[pkg.func_name]) { const fn = waiting[pkg.func_name]; delete waiting[pkg.func_name]; fn(pkg); }
  });
  await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); });
  const send = (name, params = []) => new Promise((res) => {
    const t = setTimeout(() => { delete waiting[name]; res({ func_name: name, timeout: true }); }, 10000);
    waiting[name] = (p) => { clearTimeout(t); res(p); };
    ws.send(JSON.stringify({ func_name: name, params }));
  });
  const login = await send("Login", [uid, sess, 0]);
  if (login.error) throw new Error("Login lỗi: " + JSON.stringify(login.error));
  const me = Number((login.data && (login.data.player_id || (login.data.player && login.data.player.id))) || 0);
  return { ws, send, me };
}

// ------------------------------------------------------------------ kỳ vọng
// Mỗi hàm trả về danh sách lỗi (rỗng = đạt). ctx = { me }.
const RULES = {
  // --- nhóm 4: bang hội mẫu (chưa có bang ⇒ mọi danh sách rỗng, không bịa bang/thành viên)
  BestMatchGroups: (d) => (emptyArr(d.groups) ? [] : ["groups=" + JSON.stringify(d.groups).slice(0, 200)]),
  SearchGroup: (d) => (emptyArr(d.groups) ? [] : ["groups=" + JSON.stringify(d.groups).slice(0, 200)]),
  GroupApplyLogList: (d) => (emptyArr(d.logs) ? [] : ["logs=" + JSON.stringify(d.logs).slice(0, 200)]),
  GroupRank: (d) => (emptyArr(d.groups) ? [] : ["groups=" + JSON.stringify(d.groups).slice(0, 200)]),
  GroupResource: (d) => (emptyObj(d.resource) ? [] : ["resource=" + JSON.stringify(d.resource).slice(0, 200)]),
  GroupStatus: (d) => (Number(d.status) || Number(d.cs_status) ? ["status=" + d.status + " cs_status=" + d.cs_status + " (chưa có bang)"] : []),
  // Giai đoạn bang chiến phải thuộc 1..5 của client (WarConst.js:10-15: 1 rảnh, 2 ghép, 3 chuẩn bị,
  // 4 đánh, 5 kết thúc). Luật cũ đòi 0 nên báo FAIL đúng cái bug #86 đã sửa (status=0 ngoài 1..5 làm
  // nút "Tham chiến" luôn báo "Đã bỏ mất thời gian tham chiến").
  GroupFightStatus: (d) => ([1, 2, 3, 4, 5].indexOf(Number(d.status)) < 0
    ? ["status=" + d.status + " ngoài 1..5 của WarConst"]
    : []),
  // Quỹ bang là state CHUNG của server (bang_hoi.md:160 ghi rõ mock đặt quỹ đầu 5.000) — chỉ canh phần
  // theo nhân vật: cấp bang 1, exp 0, cống hiến 0, chưa góp lượt nào.
  GuildGrowthInfo: (d) => {
    const bad = [];
    if (Number(d.level) !== 1) bad.push("level=" + d.level + " (kỳ vọng 1)");
    if (Number(d.exp)) bad.push("exp=" + d.exp);
    if (Number(d.contribution)) bad.push("contribution=" + d.contribution + " (chưa góp)");
    for (const [k, v] of Object.entries(d.donations || {})) {
      if (Number(v.left) !== Number(v.limit)) bad.push(`donations.${k}.left=${v.left}/${v.limit} (chưa góp)`);
    }
    for (const s of d.skills || []) if (Number(s.level)) bad.push(`skills.${s.key}.level=${s.level} (chưa nâng)`);
    if (Number(d.fund) === 5000) known("GuildGrowthInfo.fund=5000 — quỹ đầu của server, đã ghi bang_hoi.md:160");
    return bad;
  },

  // --- nhóm 5: tháp / chiến dịch
  // Tầng tháp: tài khoản mới ở cur_layer 1 ⇒ chưa tầng nào có has_pass; đội thủ là NPC nhưng phải là
  // hero id CÓ trong config (không bịa id).
  GetTowerLayer: (d) => {
    const l = d.layer || {};
    const bad = [];
    if (Number(l.has_pass)) bad.push("layer " + l.layer + " has_pass=" + l.has_pass + " (chưa qua tầng nào)");
    let hs = [];
    try { hs = JSON.parse(l.heros || "[]"); } catch (e) { return ["heros không phải JSON: " + String(l.heros).slice(0, 60)]; }
    if (!hs.length) bad.push("heros rỗng (client cần đội thủ để vẽ tầng)");
    for (const h of hs) if (!HERO_IDS.has(Number(h.hero_id))) bad.push("đội thủ có hero_id lạ: " + h.hero_id);
    return bad;
  },
  // "Đánh lại chiến dịch": client đọc data["1"]/data["2"] (đã qua độ khó 1/2) và so `== 0`
  // (ExpeditionAgainView.js:71-84) ⇒ trả `{}` làm guard luôn false ⇒ chọn được độ khó chưa mở.
  // Đã ghi tranh_ba.md:190 (chưa sửa) ⇒ KNOWN, nhưng phải có đúng 2 khoá kiểu số.
  GetNinjaPassData: (d) => {
    const keys = Object.keys(d || {});
    if (!keys.length) return ["reply rỗng {} — client so data[\"1\"] == 0 nên guard luôn FALSE, chọn được độ khó 3 dù chưa qua (tranh_ba.md:190)"];
    const bad = [];
    for (const k of ["1", "2"]) if (!(k in d)) bad.push("thiếu khoá \"" + k + "\"");
    for (const [k, v] of Object.entries(d)) if (typeof v !== "number") bad.push(`data["${k}"] kiểu ${typeof v} (client so sánh số)`);
    return bad;
  },
  // Cứ Điểm khoá ở Lv30 (kho_bau.md:147) ⇒ tài khoản mới không có mỏ của mình; đối thủ NPC là dữ liệu
  // hợp lệ (kho_bau.md: "đối thủ"), nhưng KHÔNG được là mỏ của chính mình.
  // TreasureInfo chỉ trả cứ điểm CÓ THẬT (#57): tài khoản mới chưa chiếm mỏ nào và cũng chưa
  // SearchTreasure ⇒ id lạ phải báo lỗi "Không tìm thấy mỏ này", không được bịa một cứ điểm NPC.
  TreasureInfo: (d, ctx) => {
    const t = d.treasure || {};
    const bad = [];
    if (Number(t.player_id) === Number(ctx.me)) bad.push("mỏ của chính mình khi chưa khai thác (player_id=" + t.player_id + ")");
    if (!t.id) bad.push("không có cứ điểm nào (id lạ) nhưng reply không kèm lỗi — phải báo lỗi thay vì bịa mỏ");
    if (Number(t.player_id) >= 900000) known("TreasureInfo trả mỏ NPC (player_id=" + t.player_id + ") — đối thủ NPC, không phải seed của tài khoản");
    return bad;
  },
  // Tranh Bá: client chỉ gán this._battleData = data.data rồi xin GetGroupFighter (JoinWarView.js:77-90)
  // ⇒ chỉ cần là object, không được lỗi.
  BattleInfo: (d) => (d && typeof d === "object" ? [] : ["reply không phải object"]),
  // Bảng hạng tháp vô hạn: trước T11e mock trả rỗng (bug #92); nay trả dòng THẬT của các nhân vật đang
  // online. Tài khoản mới KHÔNG được thấy ai khác trong bảng (bịa NPC leo tháp) — chỉ được có chính mình.
  NoEndTowerRank: (d, ctx) => (d.ranks || []).filter((r) => Number(r.player_id) !== Number(ctx.me))
    .map((r) => "ranks có dòng của người khác (player_id=" + r.player_id + "): " + JSON.stringify(r).slice(0, 100)),
  GetChapterPerDayCountMulti: (d) => (Number(d.multi) ? ["multi=" + d.multi + " (chưa đánh ải nào)"] : []),

  // --- nhóm 6: lượt mua / bộ đếm / vòng quay
  // buyCount phải là CỘT CONFIG goods.buy_count (số lần mua được), không phải số lần đã mua.
  GoodsInfo: (d) => {
    const ids = String(d.goodsId || "").split(";").filter(Boolean);
    const counts = String(d.buyCount || "").split(",").map(Number);
    if (ids.length !== counts.length) return ["goodsId (" + ids.length + ") và buyCount (" + counts.length + ") lệch số phần tử"];
    const bad = [];
    ids.forEach((id, i) => {
      const cfg = GOODS[id];
      if (!cfg) return bad.push("goods " + id + " không có trong Config.goods");
      if (Number(cfg.buy_count) !== counts[i]) bad.push(`goods ${id} buyCount=${counts[i]} (config ${cfg.buy_count}) — buyCount phải là số lần MUA ĐƯỢC`);
    });
    return bad;
  },
  Goods2Crit: (d) => (typeof d.crit === "number" ? [] : ["crit=" + JSON.stringify(d.crit) + " (client chỉ cần số)"]),
  GetSoulShopInfo: (d) => {
    const bad = [];
    if (!emptyArr(d.buyedHeroIds)) bad.push("buyedHeroIds=" + JSON.stringify(d.buyedHeroIds) + " (chưa mua)");
    for (const [k, v] of Object.entries(d.boxIds || {})) if (!GOODS[v] && !CONF.box_drop.some((x) => Number(x.id) === Number(v))) bad.push(`boxIds[${k}]=${v} không có trong config`);
    return bad;
  },
  // Vòng quay: định nghĩa 9101 do mock tự chế (lucky_wheel.md:34) — chỉ canh phần theo nhân vật:
  // không có logs, không có bộ đếm riêng (PlayerLuckyInfo đã có RULES ở new_account_audit).
  LuckyInfo: (d) => {
    const bad = [];
    if (!emptyObj(d.luckys)) known("LuckyInfo.luckys có " + Object.keys(d.luckys).length + " vòng quay — dữ liệu mock tự chế, đã ghi lucky_wheel.md:34");
    for (const k of Object.keys(d)) if (/^(gold|stone|item)_?(count|left|times)$/.test(k) && Number(d[k])) bad.push(`${k}=${d[k]} (chưa quay lần nào)`);
    return bad;
  },
  // --- Lỗ hổng của CHÍNH bộ canh: `NOT_OWN` của new_account_audit miễn kiểm 74 lệnh đọc. Quét riêng
  // (work/tools/seed_notown_scan.js + seed_groups/11_notown_scan_8912.txt) thấy 12 lệnh có field "mùi
  // tiến độ"; 11 là dữ liệu NPC/config đúng đặc tả, còn lại phải canh: dữ liệu của NGƯỜI KHÁC/NPC thì
  // không được biến thành đội hình của chính mình, và id lạ không được trả đội hình bịa.
  // `handlers/zzz_record_fixes.js`: T4c đã sửa để id ngoài 800001..800005 trả lỗi thay vì rơi về đối thủ #1
  // (`|| 0`) — trước đó bấm một fighter_id lạ vẫn thấy "đội hình cấp 50, quality 17" của NPC.
  PlayerDarkArenaInfo: (d) => {
    const bad = [];
    const rows = ["def_heros_1", "def_heros_2", "def_heros_3"];
    for (const k of rows) {
      let hs = [];
      try { hs = JSON.parse(d[k] || "[]"); } catch (e) { return [k + " không phải JSON"]; }
      if (!hs.length) bad.push(k + " rỗng (client cần đội thủ để vẽ chi tiết đối thủ)");
      for (const h of hs) if (!HERO_IDS.has(Number(h.hero_id))) bad.push(k + " có hero_id lạ: " + h.hero_id);
    }
    if (!bad.length) known("PlayerDarkArenaInfo trả đội hình NPC (lv 50/quality 17) — dữ liệu đối thủ, đúng đặc tả; id lạ nay trả lỗi");
    return bad;
  },
  // Danh sách đối thủ bóng tối/đấu trường: phải là NPC (id 800001+) và KHÔNG chứa chính mình.
  MatcDarkhFighters: (d, ctx) => {
    const rows = Object.values(d || {});
    if (!rows.length) return ["không có đối thủ nào (client lặp key để vẽ danh sách)"];
    const bad = [];
    for (const r of rows) if (Number(r.player_id) === Number(ctx.me) || Number(r.fighter_id) === Number(ctx.me)) bad.push("danh sách có chính mình: " + JSON.stringify(r).slice(0, 80));
    return bad;
  },
  MatchFighters: (d, ctx) => {
    const rows = Object.values(d || {});
    const bad = [];
    for (const r of rows) if (Number(r.player_id) === Number(ctx.me)) bad.push("danh sách đấu trường có chính mình: " + JSON.stringify(r).slice(0, 80));
    for (const r of rows) if (Number(r.win_count) > 0 && !String(r.player_name || "").trim()) bad.push("đối thủ thắng " + r.win_count + " trận nhưng không có tên");
    return bad;
  },
  // Bang đối thủ của bang chiến: tài khoản mới CHƯA có bang ⇒ chỉ được là dữ liệu NPC (không phải bang
  // của mình), và phải có cấp/số thành viên để client vẽ.
  OpponentInfo: (d) => {
    const g = d.group || {};
    const bad = [];
    if (!Object.keys(g).length) bad.push("group rỗng");
    if (Number(g.level) > 0) known("OpponentInfo group.level=" + g.level + ", member_count=" + g.member_count + " — bang ĐỐI THỦ NPC, không phải bang của tài khoản mới");
    return bad;
  },
  // ServerInfo mang hạng đấu trường của chính mình (ARENA_BEAST_RANK) — phải là số, không phải chuỗi bịa.
  ServerInfo: (d) => {
    const rank = (d.playerInfo || {}).ARENA_BEAST_RANK;
    if (rank === undefined) return [];
    return typeof rank === "number" ? [] : ["playerInfo.ARENA_BEAST_RANK kiểu " + typeof rank];
  },
  // --- nhóm 3: chat (nguồn hiển thị avatar/khung của người khác)
  ChatMessage: (d) => (emptyArr(d.chats) ? [] : ["chats=" + JSON.stringify(d.chats).slice(0, 200) + " (mock không có lịch sử chat)"]),
  // Chat thế giới là state CHUNG của server (người khác nói thì tài khoản mới vẫn thấy — social_store),
  // nên không đòi rỗng; chỉ đòi KHÔNG có dòng nào nhận là của chính mình (seed "đã chat" của tài khoản mới).
  // Chat thế giới là state CHUNG của server và tích luỹ qua các lần chạy tool (fuzz gửi chat bằng tài
  // khoản khác). Sau MOCK_RESET id nhân vật đếm lại từ 1 nên một dòng chat CŨ có thể mang đúng
  // player_id của tài khoản vừa tạo — chỉ dòng nào được ghi SAU khi audit này bắt đầu mới là "seed cho
  // tài khoản mới".
  LsvChatHistory: (d, ctx) => (d.chats || [])
    .filter((c) => Number(c.player_id) === Number(ctx.me) && Number(c.create_time) >= Number(ctx.start))
    .map((c) => "chats có dòng của chính mình: " + JSON.stringify(c).slice(0, 120)),
};

// Lỗi ĐÃ GHI nhận trong đặc tả nhưng CHƯA sửa: không tính là FAIL (regress xanh), nhưng nếu sau này
// trả đúng thì in nhắc xoá khỏi danh sách này.
// Lệnh chỉ trả dữ liệu khi đã có đối tượng thật; tài khoản mới chưa có nên phải trả LỖI (không bịa
// dữ liệu). Không phải seed ⇒ không tính là bug.
const ERROR_OK = {
  TreasureInfo: "chưa chiếm mỏ nào ⇒ id lạ phải báo 'Không tìm thấy mỏ này' (kho_bau.md: không bịa cứ điểm)",
};

const KNOWN_BUGS = {};

const CALLS = [
  ["BestMatchGroups", []], ["SearchGroup", []], ["GroupApplyLogList", []], ["GroupRank", []],
  ["GroupResource", []], ["GroupStatus", []], ["GroupFightStatus", []], ["GuildGrowthInfo", []],
  ["GetTowerLayer", [0]], ["GetTowerLayer", [1]], ["GetTowerLayer", [2]],
  ["GetNinjaPassData", []], ["TreasureInfo", [0]], ["BattleInfo", []], ["NoEndTowerRank", []],
  ["GetChapterPerDayCountMulti", []], ["GoodsInfo", ["1001;2001;3001;3105"]], ["Goods2Crit", []],
  ["GetSoulShopInfo", []], ["LuckyInfo", []], ["ChatMessage", []], ["LsvChatHistory", []],
  // Các lệnh nằm trong NOT_OWN của new_account_audit (bị miễn kiểm) nhưng vẫn mang dữ liệu
  // gắn với người chơi/NPC — canh riêng (xem seed_notown_scan.js).
  ["PlayerDarkArenaInfo", [800001]], ["MatcDarkhFighters", []], ["MatchFighters", []],
  ["OpponentInfo", []], ["ServerInfo", []],
];

(async () => {
  const { ws, send, me } = await connect();
  let passed = 0;
  let knownBug = 0;
  const ctx = { me, start: START };
  for (const [name, params] of CALLS) {
    const r = await send(name, params);
    const label = name + (params.length ? " " + JSON.stringify(params) : "");
    if (r.timeout || r.error) {
      // Lệnh chỉ có dữ liệu khi đối tượng CÓ THẬT: tài khoản mới chưa có ⇒ lỗi rõ ràng là ĐÚNG.
      if (r.error && ERROR_OK[name]) { ok(label + " — lỗi đúng: " + r.error.msg); continue; }
      fail(label + " → " + JSON.stringify(r.error || "TIMEOUT"));
      continue;
    }
    const bad = (RULES[name] || (() => []))(r.data, ctx);
    if (bad.length) {
      if (KNOWN_BUGS[name]) { knownBug++; console.log("KNOWN-BUG " + label + " → " + bad.join("; ")); continue; }
      fail(label + " → " + bad.join("; "));
      continue;
    }
    passed++;
    ok(label + " → " + JSON.stringify(r.data).slice(0, 120));
    if (KNOWN_BUGS[name]) console.log("note: " + name + " nay đã trả đúng — xoá khỏi KNOWN_BUGS (" + KNOWN_BUGS[name] + ")");
  }
  console.log("\ngọi " + CALLS.length + " lệnh đọc của 6 nhóm (phần new_account_audit chưa phủ)");
  ws.close();
  if (fails.length) { console.log("seed_groups_audit: FAIL " + fails.length + " / " + CALLS.length); process.exit(1); }
  console.log("seed_groups_audit: PASS — " + passed + "/" + CALLS.length + " lệnh sạch, " +
    knownBug + " KNOWN-BUG (đã ghi đặc tả, chưa sửa)");
})().catch((e) => { console.error("FATAL", e); process.exit(1); });
