// T11e — thư thưởng hạng Đấu trường (2/6/7) + ReadMessage trao đúng quà.
//
// Người chơi thấy: thắng Đấu trường đổi hạng nhưng hòm thư KHÔNG có thư "lần đầu vào top 2000" hay
// "thưởng xếp hạng vượt cấp", hoặc thư có mà nhận không ra quà.
// LUẬT CỦA CHỦ GAME (2/11), sửa lại ở J60b — nguồn: `work/docs/game_spec/thu.md` §thư mốc hạng,
// `dau_truong.md` §5:
//  · Loại 2 (Mail.TYPE_PK) = thưởng hạng HẰNG NGÀY 20:00 (luật chủ game 2/11), mang `box_id` theo `arena_rank_box`
//    (`MailReward.js:44`, `:321-345`) — đã sửa ở T3q4 (test t3q4_arena_mail.js), KHÔNG đổi ở đây.
//  · Loại 7 (TYPE_ARENA_BEST_RANK_CHANGE) = KC LEO HẠNG: hạng cao nhất MỚI ⇒ KC = best_cũ - hạng_mới;
//    đánh lại trong vùng đã từng đạt ⇒ không có gì; lần đầu vào bảng ⇒ chỉ ghi nhận, không có KC.
//  · Mốc LẦN ĐẦU top 2000 / top 1000 / top 100 = mỗi mốc 1000 KC, đúng MỘT lần: top 2000 = loại 6,
//    top 1000/top 100 = loại 3 (`Mail.TYPE_SYS`) với `params.intro` tiếng Việt (Mail.js không có loại riêng).
//  · KHÔNG dùng `arena_rank_box` cho hai thư này (bảng đó là thưởng hạng HẰNG NGÀY). KC đính kèm qua
//    `params.items` (ActiveItem 4 = kim cương) — `MailReward.js:424-428` vẽ icon, `ReadMessage` trao
//    qua `S.giveRewards(items, "active")`, nhận đúng MỘT lần.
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
  const kindOf = (m) => { try { return String(JSON.parse(m.params || "{}").kind || ""); } catch (e) { return ""; } };
  const kcOf = (m) => { try { return (JSON.parse(m.params || "{}").items || []).filter((a) => Number(a.type) === 4)
    .reduce((t, a) => t + (Number(a.amount) || 0), 0); } catch (e) { return 0; } };
  check(list.length === 1 && typeOf(list[0]) === 3 && kindOf(list[0]) === "newbie",
    "hòm thư tài khoản mới: đúng 1 thư tân thủ (loại 3), chưa có thư mốc hạng (thực tế " + JSON.stringify(list.map(typeOf)) + ")");

  // ---------- 2. Trận đầu tiên vào top 2000 ⇒ KC leo hạng + đủ 3 thư mốc -----------------------
  // T12 (arena_ladder.js): tài khoản mới nhận hạng TRỐNG ngẫu nhiên 2000–4000. Thắng một đối thủ hạng
  // ≤ 2000 (đổi chỗ) mới vào được top 2000. Đối thủ lấy từ ArenaRank như client (PkRankView):
  // fighter_id = 900000+hạng (NPC) hoặc id người thật.
  const info = (await s.ask("ArenaInfo", [])).data || {};
  const myRank0 = Number(info.rank && info.rank.rank);
  check(myRank0 >= 2000 && myRank0 <= 4000,
    "ArenaInfo.rank là PkVo, hạng trống ban đầu = " + myRank0 + " (2000–4000, chưa vào top 2000)");
  const ranksOf = (d) => ((d || {}).ranks || []);
  const rowAt = async (rank) => ranksOf((await s.ask("ArenaRank", [])).data).find((x) => Number(x.rank) === rank) || {};

  const row2 = await rowAt(2);
  const fid2 = Number(row2.fighter_id);
  check(fid2 > 0, "ArenaRank có hàng hạng 2 để khiêu chiến (fighter_id " + fid2 + ")");
  const f1 = await s.ask("ArenaFight", [fid2, 1, "", "", 1, "WIN"]);
  check(!f1.error, "ArenaFight hạng 2 chạy được (trận đầu tiên)", JSON.stringify(Object.assign({}, f1.data, { fight_data: String((f1.data || {}).fight_data).length })));
  const rep = await s.ask("ArenaFightReport", [fid2, 1, 0]);
  check(!rep.error, "ArenaFightReport [" + fid2 + ", 1] = thắng theo kết quả client báo: " + JSON.stringify(rep.error || "ok"));

  const w7 = await waitMail(s, (m) => typeOf(m) === 7 && kcOf(m) > 0);
  const m7 = w7.hit[0] || {};
  check(w7.hit.length === 1 && kcOf(m7) === myRank0 - 2 && Number(m7.box_id) === 0,
    "thư loại 7 = KC leo hạng = " + myRank0 + " - 2 = " + (myRank0 - 2) + " KC (thực tế " + kcOf(m7) +
    ", " + w7.hit.length + " thư, box " + m7.box_id + " — KHÔNG lấy rương arena_rank_box)");
  check(Number(m7.has_read) === 0 && kindOf(m7) === "arena_best_rank_2",
    "thư loại 7 chưa đọc (chấm đỏ bật) và kind chống trùng = " + kindOf(m7));

  await sleep(300);
  list = await mails(s);
  const byKind = (k) => list.filter((m) => kindOf(m) === k);
  const k2k = byKind("arena_first_top2000")[0] || {};
  const k1k = byKind("arena_first_top1000")[0] || {};
  const k100 = byKind("arena_first_top100")[0] || {};
  const want2k = myRank0 > 2000 ? 1 : 0;   // best đúng 2000 thì trận xuống hạng 2 KHÔNG vượt mốc 2000
  check(byKind("arena_first_top2000").length === want2k &&
    (want2k ? Number(k2k.message_type) === 6 : true) &&
    byKind("arena_first_top1000").length === 1 && byKind("arena_first_top100").length === 1 &&
    Number(k1k.message_type) === 3 && Number(k100.message_type) === 3 &&
    JSON.parse(k1k.params || "{}").intro === "Lần đầu vào top 1000 Đấu Trường." &&
    JSON.parse(k100.params || "{}").intro === "Lần đầu vào top 100 Đấu Trường." &&
    kcOf(k1k) === 1000 && kcOf(k100) === 1000 && (want2k ? kcOf(k2k) === 1000 : true),
    "một trận vượt mốc nào có mốc đó: top 2000 (loại 6) chỉ khi cự ly thật sự vượt, top 1000/top 100 loại 3 + intro, mỗi mốc 1000 KC (" +
    [k2k, k1k, k100].map((m) => typeOf(m) + ":" + kcOf(m)).join(", ") + ")");

  // ---------- 3. Đánh lại vùng đã đạt: không có gì; hạng 2 → 1 = 1 KC ---------------------------
  await s.ask("ClearArenaFightCD", []);
  const row3 = await rowAt(3);
  const fid3 = Number(row3.fighter_id);
  const nSev0 = (await mails(s)).filter((m) => typeOf(m) === 7).length;
  await s.ask("ArenaFight", [fid3, 1, "", "", 1, "WIN"]);
  await s.ask("ArenaFightReport", [fid3, 1, 0]);
  await sleep(600);
  const nSev1 = (await mails(s)).filter((m) => typeOf(m) === 7).length;
  check(nSev1 === nSev0, "đánh lại trong vùng đã từng đạt (hạng 2, đánh hạng 3): không có thư KC (" + nSev0 + " → " + nSev1 + ")");

  await s.ask("ClearArenaFightCD", []);
  const row1 = await rowAt(1);
  const fid1 = Number(row1.fighter_id);
  await s.ask("ArenaFight", [fid1, 1, "", "", 1, "WIN"]);
  const rep2 = await s.ask("ArenaFightReport", [fid1, 1, 0]);
  check(!rep2.error, "thắng người giữ hạng 1: " + JSON.stringify(rep2.error || "ok"));
  const w1b = await waitMail(s, (m) => typeOf(m) === 7 && kcOf(m) === 1);
  list = await mails(s);
  const kinds = list.map(kindOf);
  check(w1b.hit.length === 1 && new Set(kinds).size === kinds.length &&
    list.filter((m) => kindOf(m).indexOf("arena_first_") === 0).length === 2 + want2k,
    "hạng 2 → 1 = 1 KC (1 thư loại 7), mốc KHÔNG phát lại, kind không lặp (" + kinds.join(",") + ")");

  // ---------- 4. Nhận thư: KC vào túi ĐÚNG một lần ---------------------------------------------
  const a0 = await attr(s);
  const read = await s.ask("ReadMessage", [m7.id]);
  const a1 = await attr(s);
  check(!read.error && Number(a1.stone) - Number(a0.stone) === myRank0 - 2,
    "ReadMessage thư loại 7 trao đúng " + (Number(a1.stone) - Number(a0.stone)) + " KC (= " + (myRank0 - 2) + ")");
  const read2 = await s.ask("ReadMessage", [m7.id]);
  const a2 = await attr(s);
  check(!!read2.error && Number(a2.stone) === Number(a1.stone),
    "đọc lại thư loại 7 = lỗi, KC không nhân đôi: " + ((read2.error || {}).msg || ""));

  const b0 = Number((await attr(s)).stone);
  await s.ask("ReadMessage", [k2k.id]);
  const b1 = Number((await attr(s)).stone);
  check(b1 - b0 === 1000, "đọc thư loại 6 (top 2000) = +" + (b1 - b0) + " KC — thư loại 6 HIỆN quà");

  const c0 = Number((await attr(s)).stone);
  await s.ask("ReadMessage", [k100.id]);
  const c1 = Number((await attr(s)).stone);
  check(c1 - c0 === 1000, "đọc thư mốc top 100 (loại 3 + intro) = +" + (c1 - c0) + " KC");

  // ---------- 5. MỖI NHÂN VẬT THEO TỪNG SERVER: cùng tài khoản sang server khác ⇒ nhân vật mới, đánh
  // lần đầu vẫn nhận lại theo luật (state + cờ của nhân vật, không dùng chung giữa hai server).
  const pid1 = Number(((await s.ask("PlayerInfo", [])).data || {}).player_id || 0) || undefined;
  const s2 = await connect();
  const login2 = await s2.ask("Login", [up[0], up[1], 2]);
  const pid2 = Number((login2.data || {}).player_id);
  check(!!pid2 && pid2 !== pid1, "cùng tài khoản sang server 2 = nhân vật KHÁC (player_id " + pid2 + ")");
  const info2 = (await s2.ask("ArenaInfo", [])).data || {};
  const r2s = Number(info2.rank && info2.rank.rank);
  const rowS2 = ranksOf((await s2.ask("ArenaRank", [])).data).find((x) => Number(x.rank) === 2) || {};
  const fidS2 = Number(rowS2.fighter_id);
  await s2.ask("ArenaFight", [fidS2, 1, "", "", 1, "WIN"]);
  const repS2 = await s2.ask("ArenaFightReport", [fidS2, 1, 0]);
  check(!repS2.error, "server 2: thắng hạng 2 = " + JSON.stringify(repS2.error || "ok"));
  const wS2 = await waitMail(s2, (m) => typeOf(m) === 7 && kcOf(m) > 0);
  const want2kS2 = r2s > 2000 ? 1 : 0;
  // Thư mốc được ghi bất đồng bộ sau reply (SIDE.due) — chờ đủ thay vì đọc ngay (T45b: bắt race khi server tính trận).
  let listS2 = await mails(s2);
  for (let i = 0; i < 40 && listS2.filter((m) => kindOf(m).indexOf("arena_first_") === 0).length < 2 + want2kS2; i += 1) {
    await new Promise((r) => setTimeout(r, 150));
    listS2 = await mails(s2);
  }
  check(wS2.hit.length === 1 && kcOf(wS2.hit[0]) === r2s - 2 &&
    listS2.filter((m) => kindOf(m).indexOf("arena_first_") === 0).length === 2 + want2kS2,
    "server 2 (nhân vật riêng) đánh lần đầu vẫn nhận theo luật: KC leo " + kcOf(wS2.hit[0]) + " = " + r2s +
    " - 2, mốc " + listS2.map(kindOf).filter((k) => k.indexOf("arena_first_") === 0).join(","));
  s2.close();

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
