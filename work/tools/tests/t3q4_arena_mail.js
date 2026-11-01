// T3q4 — thư thưởng hạng Đấu trường hằng ngày + reset bộ đếm theo ngày/chu kỳ.
// Người chơi #6: "Đấu trường đánh tăng hạng nhưng không có quà ở Thư". Đặc tả: thu.md mục "Thưởng hạng
// Đấu Trường" (bảng arena_rank_box, thư loại 2 gửi 21:00 hằng ngày), diem_danh.md, nhiem_vu_ngay.md
// (reset 05:00), hoat_dong.md (chu kỳ tuần).
//
// Cách kiểm: đồng hồ của server được đẩy bằng endpoint CHỈ CÓ Ở BẢN TEST `/__tick?now=<epoch>` (bật khi
// MOCK_TEST=1, chỉ nhận từ loopback, giống /__shutdown) để không phải chờ tới 21:00. Mọi số kỳ vọng lấy
// từ config qua oracle (arenaRankBox / boxRewards / CONF.daily_task.amount).
const path = require("path");
const ARENA = require("../arena_foe");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const O = require("../spec/oracle_modes");

const PORT = Number(process.env.MOCK_PORT || 8899);
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };

function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}
const httpGet = (p) => new Promise((res) => {
  http.get({ host: "127.0.0.1", port: PORT, path: p }, (r) => {
    let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res({ code: r.statusCode, body: JSON.parse(d) }); } catch (e) { res({ code: r.statusCode, body: d }); } });
  }).on("error", () => res({ code: 0, body: null }));
});
const tick = (epoch) => httpGet("/__tick?now=" + Math.floor(epoch));

const PUSH = ["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast", "Player"];
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (PUSH.indexOf(pkg.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const api = {
    ws,
    ask: (fn, params) => new Promise((res) => {
      const t = setTimeout(() => { pending = null; res({ timeout: true, func_name: fn }); }, 5000);
      pending = (pkg) => { clearTimeout(t); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => ws.close(),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}

const mails = async (s) => ((await s.ask("MessageInfo", [])).data || {}).messages || [];
const attr = async (s) => ((await s.ask("PlayerInfo", [])).data || {}).player_attr || {};
const daily = async (s) => ((await s.ask("DailyInfo", [])).data || {}).dailyCount || {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Thưởng của một rương theo bảng box_drop (numbering BOXDROPTYPE của server: 4 vàng, 5 kim cương,
// 9 điểm đấu trường, 1/6/7 vật phẩm, 2 trang bị, 3 ninja, 10 thể lực, 11 xu bóng tối, 13 ninja tool).
const ATTR_OF = { 4: "gold", 5: "stone", 9: "arena_point", 10: "sp", 11: "dark_arena_point", 8: "ninja_point" };
function boxReward(conf, boxId) {
  const rows = conf.box_drop.filter((r) => Number(r.box_id) === Number(boxId));
  const out = { gold: 0, stone: 0, arena_point: 0, sp: 0, items: 0 };
  for (const r of rows) {
    const key = ATTR_OF[Number(r.type)];
    if (key) out[key] += Number(r.amount) || 0;
    else if ([1, 2, 3, 6, 7, 13].indexOf(Number(r.type)) >= 0) out.items += Number(r.amount) || 1;
  }
  return { rows, out };
}

(async () => {
  // 21:00 giờ server là mốc phát thư hạng; "kỳ" của một thời điểm = ngày mà 21:00 của nó đã qua.
  const mailDayOf = (epochMs) => {
    const d = new Date(epochMs);
    if (d.getHours() < 21) d.setDate(d.getDate() - 1);
    const p = (n) => (n < 10 ? "0" + n : "" + n);
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  };

  const stamp = Date.now();
  const up = await auth("signup", ["t3q4_mail_" + stamp, "pw" + stamp]);
  if (!up || !up[0]) { console.log("FAIL  không đăng ký được tài khoản"); process.exit(1); }
  const s = await connect();
  const login = await s.ask("Login", [up[0], up[1], 1]);
  check(!!(login.data && login.data.player_id), "đăng nhập + tạo nhân vật");
  await s.ask("PlayerInfo", []);

  // ---------- 1. Hạng đấu trường của nhân vật + hộp thư nhận thư hạng của kỳ đang tới hạn ---------
  // T12 (arena_ladder.js): tài khoản mới nhận hạng TRỐNG ngẫu nhiên 2000–4000, còn `arena_rank_box` chỉ
  // có rương tới hạng 200 ⇒ phải leo vào top 200 bằng một trận THẮNG thật (ArenaFight + ArenaFightReport
  // như client báo kết quả), rồi mới kiểm thư thưởng hạng của mốc đó.
  // #116: ArenaFight chỉ nhận đối thủ ĐANG hiện trên màn, nên phải MỞ BẢNG XẾP HẠNG (ArenaRank —
  // PkRankView) rồi khiêu chiến một HÀNG CỦA BẢNG ĐÓ (top 50) — không bịa fighter_id ngoài danh sách.
  const need = async () => {
    let mine = Number(((await s.ask("ArenaInfo", [])).data || {}).rank.rank) || 0;
    if (mine > 0 && mine <= 200) return mine;
    const rows = ((await s.ask("ArenaRank", [])).data || {}).ranks || [];
    const row = rows.slice().sort((a, b) => Number(a.rank) - Number(b.rank)).find((x) => Number(x.rank) > 0 && Number(x.rank) < mine);
    if (!row) throw new Error("bảng xếp hạng không có hàng nào để khiêu chiến");
    const foe = Number(row.fighter_id);
    const f = await s.ask("ArenaFight", [foe, 1, "", "", 1]);
    if (f.error) throw new Error("ArenaFight: " + JSON.stringify(f.error));
    const rep = await s.ask("ArenaFightReport", [foe, 1, 0]);
    if (rep.error) throw new Error("ArenaFightReport: " + JSON.stringify(rep.error));
    mine = Number(((await s.ask("ArenaInfo", [])).data || {}).rank.rank) || 0;
    return mine;
  };
  await need();
  const arena = (await s.ask("ArenaInfo", [])).data || {};
  // #46: ArenaInfo.rank nay là OBJECT PkVo của chính người chơi (PkView.js:68 `new PkVo(data.rank)`).
  const rank = Number((arena.rank || {}).rank);
  check(rank > 0, "ArenaInfo.rank.rank = " + rank);
  const rankRow = O.arenaRankBox(rank);
  check(!!rankRow, "arena_rank_box có dòng cho hạng " + rank + " (box " + (rankRow && rankRow.box_id) + ")");
  // Nhân vật mới: hòm thư RỖNG (thu.md) — kỳ đang chạy chưa kết thúc nên không nhận thưởng của ngày
  // trước khi tạo nhân vật.
  // #26: hòm thư tài khoản mới có ĐÚNG 1 thư tân thủ (loại 3) — ở đây chỉ đếm thư THƯỞNG HẠNG (loại 2).
  const rankMails = (l) => l.filter((m) => Number(m.message_type) === 2);
  let list = rankMails(await mails(s));
  check(list.length === 0, "tài khoản mới: chưa có thư thưởng hạng của ngày cũ (thực tế " + list.length + ")");

  // ---------- 2. Không phát trùng trong cùng kỳ; sang kỳ mới (qua 21:00) thì phát ----------------
  const nowSec = Date.now() / 1000;
  let t = await tick(nowSec);
  check(t.code === 200, "/__tick chạy được (endpoint chỉ có ở bản test)");
  list = rankMails(await mails(s));
  check(list.length === 0, "tick trong cùng kỳ: chưa có thư thưởng hạng (vẫn " + list.length + ")");
  t = await tick(nowSec + 86400);
  await sleep(300);
  list = rankMails(await mails(s));
  check(list.length === 1, "sau 24h (kỳ mới): phát 1 thư thưởng hạng (thực tế " + list.length + ")");
  const m0 = list[0] || {};
  check(Number(m0.message_type) === 2, "thư là loại 2 (Mail.TYPE_PK — thưởng hạng Đấu Trường)");
  check(Number(m0.box_id) === Number(rankRow.box_id), "thư mang box_id " + rankRow.box_id + " theo arena_rank_box (thực tế " + m0.box_id + ")");
  let mparams = {};
  try { mparams = JSON.parse(m0.params || "{}"); } catch (e) { mparams = {}; }
  check(Number(mparams.rank) === rank, "params.rank = " + rank + " (client in 'hạng N' trong thư)");
  check(Number(m0.has_read) === 0, "thư mới chưa đọc ⇒ chấm đỏ thư bật");
  t = await tick(nowSec + 86400 + 300);
  await sleep(200);
  check(rankMails(await mails(s)).length === 1, "tick lại cùng kỳ 24h: KHÔNG phát trùng (vẫn 1 thư)");
  t = await tick(nowSec + 2 * 86400);
  await sleep(300);
  list = rankMails(await mails(s));
  check(list.length === 2, "sang kỳ thứ hai: phát thêm đúng 1 thư (thực tế " + list.length + ")");
  const days = list.map((m) => { try { return Number(JSON.parse(m.params || "{}").rank); } catch (e) { return 0; } });
  check(days.every((r) => r === rank), "mọi thư đều mang hạng " + rank + " của nhân vật");
  // Mốc 21:00 là mốc của KỲ: 20:59 vẫn thuộc kỳ hôm trước, 21:00 mới là kỳ hôm nay (thu.md).
  const SIDE = require(path.join(__dirname, "../../server/side_effects"));
  const today = new Date(nowSec * 1000);
  const at = (h, m) => Math.floor(new Date(today.getFullYear(), today.getMonth(), today.getDate(), h, m).getTime() / 1000);
  check(SIDE.arenaMailDay(at(20, 59)) === mailDayOf(at(12, 0) * 1000),
    "20:59 vẫn thuộc kỳ hôm trước (" + SIDE.arenaMailDay(at(20, 59)) + ")");
  check(SIDE.arenaMailDay(at(21, 0)) === mailDayOf(at(23, 0) * 1000),
    "21:00 mở kỳ mới (" + SIDE.arenaMailDay(at(21, 0)) + ")");
  // Hạng ngoài bảng arena_rank_box (> 200) không có thư (thu.md).
  check(SIDE.arenaRankBox(500) === null && !!SIDE.arenaRankBox(200),
    "hạng 200 có dòng arena_rank_box, hạng 500 thì không ⇒ không phát thư");

  // ---------- 3. Nhận thư: trao ĐÚNG cả rương theo box_drop, nhận lần hai bị từ chối --------------
  const { rows, out } = boxReward(O.CONF, rankRow.box_id);
  const before = await attr(s);
  const first = await s.ask("ReadMessage", [Number(list[0].id)]);
  const after = await attr(s);
  check(!first.error, "ReadMessage nhận thư thưởng hạng được — " + ((first.error || {}).msg || "ok"));
  for (const key of ["gold", "stone", "arena_point", "sp"]) {
    if (!out[key]) continue;
    check((Number(after[key]) || 0) - (Number(before[key]) || 0) === out[key],
      "nhận thư: +" + out[key] + " " + key + " theo box_drop của rương " + rankRow.box_id + " (thực tế " + ((Number(after[key]) || 0) - (Number(before[key]) || 0)) + ")");
  }
  check(rows.length > 0, "rương " + rankRow.box_id + " có " + rows.length + " dòng box_drop được trao");
  const again = await s.ask("ReadMessage", [Number(list[0].id)]);
  check(!!again.error, "nhận lại cùng thư bị từ chối (không nhân đôi quà) — " + ((again.error || {}).msg || ""));
  // Client ẩn thư đã nhận (MailView.js:59); server vẫn trả về với has_read = 1 và không cho nhận lại.
  const left = rankMails(await mails(s));
  const claimedView = left.find((m) => Number(m.id) === Number(list[0].id)) || {};
  check(left.length === 2 && Number(claimedView.has_read) === 1,
    "thư đã nhận có has_read = 1 (client ẩn), còn thư kia chưa đọc");

  // ---------- 4. Reset nhiệm vụ ngày lúc 05:00 ---------------------------------------------------
  const r1 = await s.ask("BuyBox", [1, 1]);
  let d = await daily(s);
  check(!r1.error && Number(d["PLAYER_DIALY_TASK_2"]) === 1, "trước khi reset: nhiệm vụ ngày type 2 = 1");
  // Bước 2 đã đẩy đồng hồ tới ngày +2, nên ở đây phải sang ngày +3 mới là một ngày mới.
  await tick(nowSec + 3 * 86400 + 3600);
  await sleep(300);
  d = await daily(s);
  check(Number(d["PLAYER_DIALY_TASK_2"]) === 0, "sang ngày mới (sau 05:00): nhiệm vụ ngày về 0 (thực tế " + d["PLAYER_DIALY_TASK_2"] + ")");
  check(!d["PLAYER_COMPLETE_DAILT_TASK_2"] && d["PLAYER_COMPLETE_DAILT_TASK_12_12"] === 0, "cờ đã nhận + cờ khung thể lực cũng reset");

  // ---------- 5. Reset tiến độ Hoạt động khi sang chu kỳ tuần ------------------------------------
  // Tiến độ đọc theo TYPES của sự kiện (types 17 = mua vàng; mua bằng kim cương còn làm types 5 tăng).
  const evInfo = async () => {
    const ev = (await s.ask("GetAllEvents", [])).data.events || {};
    const list = Object.values(ev).reduce((a, b) => a.concat(b), []);
    const types = {};
    for (const a of list) types[a.id] = Number(a.types);
    return types;
  };
  const typesOf = await evInfo();
  // Tiến độ theo type, BỎ các type không có bộ đếm riêng: 13 = cấp VIP hiện tại (không reset theo chu kỳ,
  // đúng ảnh VIP Pack "13/1"), 15 = số lượt đổi, 100 = chỉ hiển thị, 101 = vòng quay. Cộng cả chúng vào rồi
  // đòi "về 0" là sai mô hình (12 dòng types 13 × VIP 8 = 96).
  const DERIVED_TYPES = [13, 15, 100, 101];
  const proc = async () => {
    const l = (await s.ask("GetAllEventsProcess", [])).data.process_list;
    const out = {};
    for (const p of l) {
      const t = typesOf[p.event_id];
      if (t !== undefined && DERIVED_TYPES.indexOf(t) < 0) out[t] = (out[t] || 0) + Number(p.process || 0);
    }
    return out;
  };
  const sum = (l) => Object.keys(l).reduce((a, k) => a + Number(l[k] || 0), 0);
  const beforeEv = await proc();
  const bought = await s.ask("BuyGoods2", [2001]);
  const midEv = await proc();
  check(!bought.error && (midEv[17] || 0) === (beforeEv[17] || 0) + 1,
    "mua vàng: Hoạt động types 17 +1 (" + (beforeEv[17] || 0) + "→" + (midEv[17] || 0) + ")");
  // Đồng hồ đang ở "ngày kế tiếp + 2"; cộng 15 ngày nữa để chắc chắn qua mốc thứ Hai 05:00 (chu kỳ tuần).
  await tick(nowSec + 15 * 86400);
  await sleep(300);
  const afterEv = await proc();
  check(sum(afterEv) === 0, "sang tuần mới: tiến độ Hoạt động về 0 (thực tế tổng " + sum(afterEv) + " — " + JSON.stringify(afterEv) + ")");

  s.close();
  console.log("\nTỔNG: " + passes + " PASS / " + fails + " FAIL");
  console.log(fails ? "KẾT QUẢ: FAIL" : "KẾT QUẢ: PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  test chạy hết (không throw) — " + e.message); console.log(e.stack); process.exit(1); });
