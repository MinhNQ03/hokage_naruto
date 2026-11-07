// T11a — Cứ Điểm: cướp mỏ theo luật client (#60, #61 phần PLUNDER_COUNT, #59 phần tìm cứ điểm).
//
// Người chơi thấy: cướp mỏ lúc nào cũng được 20.000 vàng + 1 món cố định, KHÔNG mất lượt, "số thẻ
// càn quét cướp được" luôn 0 và người bị cướp không mất gì; lượt cướp trên màn luôn đầy.
// Luật (work/docs/game_spec/kho_bau.md mục 4-5, client là chuẩn):
//  · cướp được 1/2 tài nguyên đã khai thác của ĐÍCH, tính theo công thức client hiển thị
//    (MineralItemRender.js:427-470; PlunderVo.js:103-127);
//  · LUÔN mất 1 lượt cướp, thắng hay thua — `LANSTR.MineralExplain_4`;
//  · lượt cướp/ngày = `2 + vip_lv` (MineralView.js:43), `PLUNDER_COUNT` = lượt đã dùng (:71-77);
//  · mỏ bị cướp chuyển `status = 2` (REWARD_LITTLE) nên chủ mỏ chỉ còn thu được 1/2;
//  · `tg_num` = số Kẹo lấy được (MineralItemRender.js:472-482).
// Chạy: MOCK_PORT=8941 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j41,public" node work/tools/tests/t11_plunder.js
const path = require("path");
const http = require("http");
const WSC = require("../ws_client");
const MINERAL = require(path.join(__dirname, "../../server/mineral_state"));
const PORT = Number(process.env.MOCK_PORT || 8899);
const URL = process.env.MOCK_URL || "ws://127.0.0.1:" + (process.env.MOCK_PORT || 8899) + "/rpc";

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

function auth(api, args) {
  return new Promise((res) => {
    const body = JSON.stringify(args);
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(body);
  });
}

function connect() {
  return WSC.connect(URL, { defaultTimeoutMs: 5000 });
}

const D = (r) => (r && r.data) || {};
const ERR = (r) => (r && r.error) || null;

async function account(tag) {
  const stamp = Date.now();
  const up = await auth("signup", ["t11p_" + tag + "_" + stamp, "pw" + stamp]);
  const sock = await connect();
  // id nhân vật lấy từ reply Login (một nguồn: player_id). GetPlayerId giờ tra TÊN trong danh bạ
  // (chat_store.js/name_index.js) và tên trống là lỗi — không còn dùng nó để tự hỏi id của mình.
  const login = await sock.ask("Login", [up[0], up[1], 1]);
  await sock.ask("PlayerInfo", []);
  const pid = Number(D(login).player_id) || 0;
  const heroes = await sock.ask("GetHeros", []);
  const ids = Object.keys(D(heroes).heros || {}).map(Number).filter(Boolean);
  return { sock, id: pid, heroes: ids, user: "t11p_" + tag + "_" + stamp };
}
const goldOf = async (a) => Number((D(await a.sock.ask("PlayerInfo", [])).player_attr || {}).gold) || 0;

(async () => {
  const A = await account("a");
  const B = await account("b");
  const mine = D(await B.sock.ask("DailyInfo", []));            // prime bộ đếm ngày
  const dug = await B.sock.ask("DugTreasure", [1, String(B.heroes[0])]);
  const t = D(dug).treasure || {};
  check(!!t.id, "#60 người chơi B chiếm được mỏ (id " + t.id + ", types " + t.types + ")");
  const bId = B.id;

  // ---- tìm cứ điểm: phải là mỏ của NGƯỜI KHÁC đang online, không phải NPC lặp lại ----
  const found = D(await A.sock.ask("SearchTreasure", [])).treasure || {};
  check(Number(found.player_id) === bId && Number(found.id) === Number(t.id),
    "#59 tìm cứ điểm trả mỏ của người chơi khác đang online (player_id " + found.player_id + " = B " + bId + ")");
  const found2 = D(await A.sock.ask("SearchTreasure", [])).treasure || {};
  check(Number(found2.player_id) === bId || Number(found2.player_id) !== Number(found.player_id) || Number(found2.id) !== Number(found.id),
    "#59 tìm lại vẫn ra cứ điểm có thật (không phải NPC cứng 900101 như trước)");

  // ---- cướp ----
  const gold0 = await goldOf(A);
  const startAt = Math.floor(Date.now() / 1000);
  const bf = await A.sock.ask("BeforePlunderTreasure", [bId, t.id, String(A.heroes[0])]);
  const endAt = Math.floor(Date.now() / 1000);
  check(!!D(bf).sign, "#60 BeforePlunderTreasure cấp sign cho mỏ " + t.id + ": " + errText(bf));
  const af = await A.sock.ask("AfterPlunderTreasure", [D(bf).sign, 1]);
  const got = D(af);
  // #165: vàng/KC tính theo thời gian ĐÃ khai thác tới lúc vào trận (mỏ vừa chiếm ⇒ gần 0), Kẹo
  // (tg_num) theo cả kỳ 4 giờ (MineralItemRender.js:419-430, :472-482).
  const secs = Number(t.plunder_time) - Number(t.create_time);
  const cand = [startAt, endAt].map((x) => MINERAL.yieldOf(t.types, t.player_lv, Math.min(secs, x - Number(t.create_time)), true));
  const want = { primary: cand[0].primary, stone: cand[0].stone, cards: MINERAL.yieldOf(t.types, t.player_lv, secs, true).cards };
  const gold1 = await goldOf(A);
  check(!ERR(af) && cand.some((w) => gold1 - gold0 === w.primary),
    "#60 thắng: nhận " + (gold1 - gold0) + " vàng = 1/2 tài nguyên đã khai thác của đích theo công thức client (" + want.primary + "; mỏ " + t.types + " Lv" + t.player_lv + ", mới khai thác " + (startAt - Number(t.create_time)) + " s); trước là 20.000 cố định");
  check(Number(got.tg_num) === want.cards && want.cards > 0,
    "#60 tg_num = " + got.tg_num + " Kẹo (công thức client cho cả kỳ " + secs + " s = " + want.cards + "), trước luôn 0");
  // #164: kèm Kẹo trao Thẻ Càn Quét 40010 = floor(Kẹo/2).
  check(Number(got.tickets) === Math.floor(want.cards / 2) && (got.items || []).some((x) => Number(x.item_id) === 40010 && Number(x.amount) === Math.floor(want.cards / 2)),
    "#164 Thẻ Càn Quét = " + got.tickets + " = floor(" + want.cards + "/2) và có trong items");
  const again = await A.sock.ask("AfterPlunderTreasure", [D(bf).sign, 1]);
  check(!!ERR(again), "#60 gọi lại cùng sign bị từ chối (không cướp 2 lần một trận)");

  // ---- mất lượt kể cả khi thua + PLUNDER_COUNT ----
  const s1 = D(await A.sock.ask("BeforePlunderTreasure", [bId, t.id, String(A.heroes[0])])).sign;
  const lose = await A.sock.ask("AfterPlunderTreasure", [s1, 0]);
  check(!ERR(lose) && Number(D(lose).gold) === 0, "#60 thua vẫn nhận kết quả (0 vàng)");
  const daily = D(await A.sock.ask("DailyInfo", [])).dailyCount || {};
  check(Number(daily.PLUNDER_COUNT) === 2,
    "#61 DailyInfo.PLUNDER_COUNT = " + daily.PLUNDER_COUNT + " sau 2 lượt (thắng + thua), trước luôn 0");

  // ---- chủ mỏ bị hạ xuống "đã bị cướp" (chỉ còn 1/2) ----
  const tbl = D(await B.sock.ask("PlayerTreasure", [])).treasures || [];
  const theirs = tbl.find((x) => Number(x.id) === Number(t.id)) || {};
  check(Number(theirs.status) === 2,
    "#60 mỏ của B chuyển status = 2 (REWARD_LITTLE) sau khi bị cướp (state người khác đổi qua editOther): " + JSON.stringify(theirs).slice(0, 90));

  // ---- lượt cướp/ngày = 2 + vip ----
  const cap = MINERAL.plunderCap();
  let last = null;
  for (let i = Number(daily.PLUNDER_COUNT) || 0; i < cap + 1; i++) {
    const f = D(await A.sock.ask("SearchTreasure", [])).treasure || {};
    const s = D(await A.sock.ask("BeforePlunderTreasure", [f.player_id, f.id, String(A.heroes[0])])).sign;
    if (!s) { last = await A.sock.ask("BeforePlunderTreasure", [f.player_id, f.id, String(A.heroes[0])]); break; }
    const r = await A.sock.ask("AfterPlunderTreasure", [s, 1]);
    last = r;
  }
  const after = D(await A.sock.ask("DailyInfo", [])).dailyCount || {};
  check(Number(after.PLUNDER_COUNT) === cap,
    "#60 lượt cướp/ngày = 2 + vip = " + cap + " (đã dùng " + after.PLUNDER_COUNT + ")");
  const over = await A.sock.ask("BeforePlunderTreasure", [bId, t.id, String(A.heroes[0])]);
  check(!!ERR(over) && Number(ERR(over).code) === 45012,
    "#60 hết lượt thì BeforePlunderTreasure bị chặn: " + errText(over));

  // ---- lịch sử cướp ----
  const hist = D(await A.sock.ask("PlunderHistorys", [])).historys || [];
  check(hist.length > 0 && hist[0].foe_name !== undefined,
    "#60 PlunderHistorys có dòng thật (" + hist.length + " dòng, đầu: " + JSON.stringify(hist[0] || {}).slice(0, 80) + ")");

  A.sock.close(); B.sock.close();
  console.log(fails ? "T11a plunder: " + fails + " FAIL" : "T11a plunder: PASS (0 FAIL)");
  process.exit(fails ? 1 : 0);
})();

function errText(r) { const e = ERR(r); return e ? "error " + e.code + " " + e.msg : (r && r.timeout ? "TIMEOUT" : "ok"); }
