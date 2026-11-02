// T11e — #48: ĐỦ 3 loại thư thưởng hạng Đấu trường (2/6/7) + ReadMessage trao đúng rương.
//
// Người chơi thấy: thắng Đấu trường đổi hạng nhưng hòm thư KHÔNG có thư nào báo "lần đầu vào top 2000"
// hay "thưởng xếp hạng vượt cấp", và thư có rương thì nhận không ra quà.
// Luật (work/docs/game_spec/thu.md mục "Quy tắc — loại thư" + dau_truong.md §5):
//  · Loại 2 (Mail.TYPE_PK)  = thưởng hạng hằng ngày 21:00, mang `box_id` theo `arena_rank_box`
//    (`box_id` cột 1) — đã sửa ở T3q4 a734e454, test t3q4_arena_mail.js.
//  · Loại 6 (TYPE_ARENA_FIRST_IN_2K)  = "Lần đầu vào top 2000 Đấu Trường" (MailReward_pkfirst2k).
//  · Loại 7 (TYPE_ARENA_BEST_RANK_CHANGE) = "Thưởng xếp hạng đấu trường vượt cấp" (thư mỗi mốc hạng
//    cao nhất mới).
//  · Bug #133: hai thư này là thư THƯỞNG nên phải mang rương — mốc hạng = MỘT dòng `arena_rank_box`
//    (client hiện đúng bảng này ở màn Quy tắc: `PkExplain.js:23-26` + `mainCtrl/Config.js:886-896`
//    nạp cột `box_id`), quà = `box_drop[box_id]`. Loại 7 phát MỘT thư cho mỗi mốc vượt qua trong trận,
//    loại 6 phát MỘT lần khi vào top 2000 với rương của mốc hạng mới.
//  · Thư có rương: client đọc `data.box_id` trước rồi mới `data.params.boxId`, bội `params.multi + 1`
//    (MailReward.js:321-345) ⇒ server trao CẢ các dòng `box_drop` qua state.giveRewards.
// Chạy: MOCK_PORT=8945 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j45,public" \
//       node work/tools/tests/t11e_arena_mail.js
const path = require("path");
const http = require("http");
const WSC = require("../ws_client");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const PORT = Number(process.env.MOCK_PORT || 8899);
let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}

function connect() {
  return WSC.connect(PORT, { defaultTimeoutMs: 5000 });
}

const mails = async (s) => ((await s.ask("MessageInfo", [])).data || {}).messages || [];
const attr = async (s) => ((await s.ask("PlayerInfo", [])).data || {}).player_attr || {};
const paramsOf = (m) => { try { return JSON.parse(m.params || "{}"); } catch (e) { return {}; } };
// Chờ thư do GAME phát (insert bảng `mail` + nạp lại hòm thư là async sau khi trả lời lệnh).
async function waitMail(s, pred, ms) {
  const stop = Date.now() + (ms || 4000);
  for (;;) {
    const list = await mails(s);
    const hit = list.filter(pred);
    if (hit.length) return { list, hit };
    if (Date.now() > stop) return { list, hit: [] };
    await sleep(120);
  }
}
const typeOf = (m) => Number(m.message_type);
const MAIL_TYPES = { 2: "Mail.TYPE_PK", 3: "Mail.TYPE_SYS", 6: "Mail.TYPE_ARENA_FIRST_IN_2K", 7: "Mail.TYPE_ARENA_BEST_RANK_CHANGE" };
// Rương của MỐC hạng theo đúng bảng client nạp (`mainCtrl/Config.js:886-896` → `arena_rank_box.box_id`).
const ARENA_BOX = (rank) => {
  const r = (CONF.arena_rank_box || []).find((x) => Number(rank) >= Number(x.rank_start) && Number(rank) <= Number(x.rank_end));
  return r ? Number(r.box_id) : 0;
};

(async () => {
  const stamp = Date.now() + "_" + Math.floor(Math.random() * 1e6);
  const up = await auth("signup", ["t11e_mail_" + stamp, "pw" + stamp]);
  if (!up || !up[0]) { console.log("FAIL  không đăng ký được tài khoản"); process.exit(1); }
  const s = await connect();
  const login = await s.ask("Login", [up[0], up[1], 1]);
  check(!!(login.data && login.data.player_id), "đăng nhập + tạo nhân vật");
  await s.ask("PlayerInfo", []);

  // ---------- 1. Trước khi đánh trận: chỉ có thư tân thủ, KHÔNG có thư mốc hạng ----------------
  let list = await mails(s);
  check(list.length === 1 && typeOf(list[0]) === 3,
    "hòm thư tài khoản mới: đúng 1 thư tân thủ (loại 3), chưa có thư mốc hạng (thực tế " + JSON.stringify(list.map(typeOf)) + ")");

  // ---------- 2. Trận Đấu trường ĐẦU TIÊN leo vào top 2000 ⇒ thư loại 6 (một lần) ----------------
  // T12 (arena_ladder.js): tài khoản mới nhận hạng TRỐNG ngẫu nhiên 2000–4000, nên chưa vào top 2000
  // thì chưa có thư loại 6; muốn có thì phải THẮNG một đối thủ hạng ≤ 2000 (đổi chỗ). Đối thủ lấy từ
  // ArenaRank như client (PkRankView): hàng hạng 1..50, fighter_id = 900000+hạng (NPC) hoặc id người thật.
  const info = (await s.ask("ArenaInfo", [])).data || {};
  const myRank0 = Number(info.rank && info.rank.rank);
  check(myRank0 >= 2000 && myRank0 <= 4000,
    "ArenaInfo.rank là PkVo, hạng trống ban đầu = " + myRank0 + " (2000–4000, chưa vào top 2000)");
  const ranksOf = (d) => ((d || {}).ranks || []);
  const rowAt = async (rank) => ranksOf((await s.ask("ArenaRank", [])).data).find((x) => Number(x.rank) === rank) || {};

  // Hạng 2 trước (hạng 1 để dành cho mốc thứ hai): thắng ⇒ 1 thư loại 6 + thư loại 7 cho TỪNG mốc hạng
  // vượt qua (bug #133: thư mốc hạng phải mang rương `arena_rank_box` của chính mốc đó).
  const row2 = await rowAt(2);
  const fid2 = Number(row2.fighter_id);
  check(fid2 > 0, "ArenaRank có hàng hạng 2 để khiêu chiến (fighter_id " + fid2 + ")");
  const f1 = await s.ask("ArenaFight", [fid2, 1, "", "", 1]);
  check(!f1.error, "ArenaFight hạng 2 chạy được (trận đầu tiên)");
  const rep = await s.ask("ArenaFightReport", [fid2, 1, 0]);
  check(!rep.error, "ArenaFightReport [" + fid2 + ", 1] = thắng theo kết quả client báo: " + JSON.stringify(rep.error || "ok"));
  let w = await waitMail(s, (m) => typeOf(m) === 6);
  check(w.hit.length === 1, "sau trận đầu vào top 2000: có ĐÚNG 1 thư loại 6 (" + MAIL_TYPES[6] + "), thực tế " + w.hit.length);
  const m6 = w.hit[0] || {};
  const p6 = paramsOf(m6);
  check(typeOf(m6) === 6 && Number(m6.box_id) === ARENA_BOX(2),
    "thư loại 6 mang rương mốc hạng 2 = " + ARENA_BOX(2) + " (thực tế " + m6.box_id + ")");
  check(p6.kind === "arena_first_2k" && Number(m6.has_read) === 0,
    "thư loại 6: params.kind = " + p6.kind + " (chống trùng ở DB) và chưa đọc (chấm đỏ bật)");

  // ---------- 3. Thắng Đấu trường (client báo kết quả thật) ⇒ thư loại 7 mỗi mốc hạng mới --------
  // Kết quả client báo qua ArenaFightReport là CHUẨN (dau_truong.md §11, #47): dùng nó để mô phỏng
  // trận thắng thật mà không phải cày chiến lực — server hoàn lại ước lượng rồi áp lại theo thắng.
  await sleep(400);
  list = await mails(s);
  const tierStarts = (fromRank) => CONF.arena_rank_box
    .filter((r) => Number(r.rank_start) >= 2 && Number(r.rank_end) <= fromRank - 1)
    .map((r) => Number(r.rank_start));
  const crossed = tierStarts(myRank0).filter((x) => x !== 2); // mốc 2 đã trả ở thư loại 6
  let sevens = list.filter((m) => typeOf(m) === 7);
  check(sevens.length === crossed.length,
    "hạng " + myRank0 + "→2: mỗi mốc vượt qua MỘT thư loại 7 (" + crossed.length + "), thực tế " + sevens.length);
  check(sevens.every((m) => Number(m.box_id) > 0) && !sevens.some((m) => Number(m.box_id) === ARENA_BOX(2)),
    "mọi thư loại 7 mang rương của mốc (không mốc nào rương 0, không lặp mốc 2 đã trả ở thư loại 6)");
  const m7a = sevens.find((m) => paramsOf(m).kind === "arena_best_rank_tier_101") || {};
  check(paramsOf(m7a).kind === "arena_best_rank_tier_101" && Number(m7a.box_id) === ARENA_BOX(101),
    "mốc 101–200: thư loại 7 box " + m7a.box_id + " = rương mốc 101 (" + ARENA_BOX(101) + ")");

  // Mốc kế: hạng 2 → 1 (đánh người giữ hạng 1) ⇒ thư loại 7 thứ hai, kind khác.
  await sleep(150);
  await s.ask("ClearArenaFightCD", []);
  const row1 = await rowAt(1);
  const fid1 = Number(row1.fighter_id);
  await s.ask("ArenaFight", [fid1, 1, "", "", 1]);
  const rep2 = await s.ask("ArenaFightReport", [fid1, 1, 0]);
  check(!rep2.error, "thắng người giữ hạng 1: " + JSON.stringify(rep2.error || "ok"));
  w = await waitMail(s, (m) => typeOf(m) === 7 && paramsOf(m).kind === "arena_best_rank_tier_1");
  check(w.hit.length === 1, "hạng 2→1: thêm 1 thư loại 7 cho mốc hạng 1 (thực tế " + w.hit.length + ")");
  check(Number(w.hit[0].box_id) === ARENA_BOX(1), "thư mốc hạng 1 mang rương " + ARENA_BOX(1) + " (thực tế " + (w.hit[0] || {}).box_id + ")");

  // Hạng đã là 1: thắng tiếp KHÔNG cải thiện hạng cao nhất ⇒ KHÔNG có thư loại 7 mới.
  await s.ask("ClearArenaFightCD", []);
  const row3 = await rowAt(3);
  const fid3 = Number(row3.fighter_id);
  await s.ask("ArenaFight", [fid3, 1, "", "", 1]);
  await s.ask("ArenaFightReport", [fid3, 1, 0]);
  await sleep(500);
  list = await mails(s);
  sevens = list.filter((m) => typeOf(m) === 7);
  const sixes = list.filter((m) => typeOf(m) === 6);
  check(sevens.length === crossed.length + 1 && sixes.length === 1,
    "không thư trùng: 1 thư loại 6 + " + (crossed.length + 1) + " thư loại 7 (thực tế " + sixes.length + "/" + sevens.length + ")");
  const kinds = sevens.map((m) => paramsOf(m).kind);
  check(new Set(kinds).size === kinds.length, "không kind nào lặp (" + kinds.length + " thư, " + new Set(kinds).size + " kind)");

  // ---------- 4. Nhận thư mốc hạng: trao ĐÚNG rương của mốc, nhận lần hai bị từ chối -----------
  const a0 = await attr(s);
  const read = await s.ask("ReadMessage", [m6.id]);
  check(!read.error, "ReadMessage thư loại 6 = " + JSON.stringify(read.error || "ok"));
  const a1 = await attr(s);
  const want6 = [4, 5, 9].map((t) => [t, CONF.box_drop.filter((r) => Number(r.box_id) === ARENA_BOX(2) && Number(r.type) === t)
    .reduce((s2, r) => s2 + (Number(r.amount) || 0), 0)]);
  const got6 = { 4: Number(a1.gold) - Number(a0.gold), 5: Number(a1.stone) - Number(a0.stone), 9: Number(a1.arena_point) - Number(a0.arena_point) };
  check(want6.every(([t, v]) => got6[t] === v) && want6.some(([, v]) => v > 0),
    "ReadMessage thư loại 6 trao ĐÚNG rương " + ARENA_BOX(2) + ": vàng/KC/điểm = " +
    JSON.stringify(got6) + " (config " + JSON.stringify(want6) + ")");
  await sleep(200);
  const listAfter = await mails(s);
  const again = listAfter.find((m) => Number(m.id) === Number(m6.id));
  check(!again || Number(again.has_read) === 1,
    "DB đánh dấu đã đọc: thư " + m6.id + " has_read = " + (again ? again.has_read : "không còn trong danh sách"));
  const read2 = await s.ask("ReadMessage", [m6.id]);
  check(!!read2.error, "đọc lại thư mốc hạng = lỗi (không nhân đôi): " + ((read2.error || {}).msg || ""));

  s.close();

  // ---------- 5. ReadMessage trao ĐÚNG rương: box_id, params.boxId, bội params.multi ------------
  // Kiểm ở tầng handler (không cần DB) với thư dựng đúng dạng mail_store.view trả cho client.
  const S = require(path.join(__dirname, "../../server/state"));
  const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
  global.__player = S.attr;
  const ATTR_OF = { 4: "gold", 5: "stone", 9: "arena_point", 10: "sp", 11: "dark_arena_point", 8: "ninja_point" };
  const boxSum = (boxId, multi) => {
    const out = { gold: 0, stone: 0, arena_point: 0, sp: 0, dark_arena_point: 0, ninja_point: 0 };
    for (const r of CONF.box_drop.filter((x) => Number(x.box_id) === Number(boxId))) {
      const k = ATTR_OF[Number(r.type)];
      if (k) out[k] += (Number(r.amount) || 0) * (multi || 1);
    }
    return out;
  };
  const fakeMail = (id, boxId, extra) => ({
    id, box_id: boxId, has_read: 0, message_type: 2, send_name: "Hệ thống", create_time: 1,
    params: JSON.stringify(Object.assign({}, extra || {})), admin_id: null,
  });

  S.getState().mails = [fakeMail(9101, 80017)];                     // hộp 80017 = hạng 101–200 (vàng/KC/điểm)
  const before = Object.assign({}, S.attr);
  const r1 = handlers.ReadMessage([9101]);
  const want1 = boxSum(80017);
  check(!r1.error && S.attr.gold === before.gold + want1.gold && S.attr.stone === before.stone + want1.stone &&
    S.attr.arena_point === before.arena_point + want1.arena_point,
    "ReadMessage trao CẢ rương box_drop[80017]: vàng +" + want1.gold + ", KC +" + want1.stone + ", điểm +" + want1.arena_point +
    " (thực tế " + (S.attr.gold - before.gold) + "/" + (S.attr.stone - before.stone) + "/" + (S.attr.arena_point - before.arena_point) + ")");

  const before2 = Object.assign({}, S.attr);
  S.getState().mails = [fakeMail(9102, 0, { boxId: 80017 })];       // client đọc data.params.boxId khi box_id = 0
  const r2 = handlers.ReadMessage([9102]);
  check(!r2.error && S.attr.gold === before2.gold + want1.gold,
    "ReadMessage nhận rương qua `params.boxId` khi cột box_id = 0 (vàng +" + (S.attr.gold - before2.gold) + ")");

  const before3 = Object.assign({}, S.attr);
  S.getState().mails = [fakeMail(9103, 80017, { multi: 2 })];       // params.multi = 2 ⇒ bội 3 (MailReward.js:322)
  const r3 = handlers.ReadMessage([9103]);
  const want3 = boxSum(80017, 3);
  check(!r3.error && S.attr.gold === before3.gold + want3.gold && S.attr.stone === before3.stone + want3.stone,
    "ReadMessage nhân bội `params.multi + 1` = 3: vàng +" + want3.gold + " (thực tế " + (S.attr.gold - before3.gold) + ")");

  // Quà GM (`params.items`, numbering ActiveItem) vẫn trao đúng loại — đường giveRewards("active").
  const before4 = Object.assign({}, S.attr);
  S.getState().mails = [fakeMail(9104, 0, { items: [{ type: 3, item_id: 0, amount: 12345 }, { type: 4, item_id: 0, amount: 678 }] })];
  const r4 = handlers.ReadMessage([9104]);
  check(!r4.error && S.attr.gold === before4.gold + 12345 && S.attr.stone === before4.stone + 678,
    "ReadMessage quà GM (ActiveItem 3 = vàng, 4 = kim cương): +" + (S.attr.gold - before4.gold) + " vàng, +" +
    (S.attr.stone - before4.stone) + " KC");

  console.log("T11e arena mail: " + passes + " PASS, " + fails + " FAIL");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  test chạy hết (không throw) — " + e.message); process.exit(1); });
