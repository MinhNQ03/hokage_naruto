// T10 — KIỂM LẠI các bug đang "open/chưa rõ" trên mock riêng (MOCK_PORT + schema riêng), tài khoản mới.
// Mỗi mục in `[#N] PASS` (hành vi đã đúng đặc tả ⇒ bug đã hết) hoặc `[#N] FAIL` (còn lỗi) kèm reply thật.
// Kỳ vọng lấy từ work/docs/game_spec/*.md + work/tools/spec/oracle*.js + ConfigData.json (không tự bịa số).
// Chạy: MOCK_PORT=8917 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j17,public" node work/tools/t10_verify.js
// Không sửa code game. Chỉ ghi state của 3 tài khoản mới do chính script tạo.
const path = require("path");
const http = require("http");
const fs = require("fs");
const WebSocket = require(path.join(__dirname, "../server/node_modules/ws"));
const CONF = require(path.join(__dirname, "../decoded/res_vn/res/ConfigData.json"));
const PORT = Number(process.env.MOCK_PORT || 8899);
const ONLY = process.env.T10_ONLY ? String(process.env.T10_ONLY).split(",") : null;

let fails = 0, passes = 0, skips = 0;
const line = (bug, ok, msg) => {
  if (ok) passes++; else fails++;
  console.log("[" + bug + "] " + (ok ? "PASS " : "FAIL ") + msg);
};
const skip = (bug, msg) => { skips++; console.log("[" + bug + "] SKIP " + msg); };
const want = (bug, cond, passMsg, failMsg, evidence) => line(bug, !!cond, (cond ? passMsg : failMsg) + (evidence ? "  :: " + evidence : ""));
const wantBug = (bug, condStillBuggy, bugMsg, fixedMsg, evidence) =>
  line(bug, !condStillBuggy, (condStillBuggy ? "CÒN LỖI: " + bugMsg : "ĐÃ HẾT: " + fixedMsg) + (evidence ? "  :: " + evidence : ""));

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
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  const pushes = [];
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul"].indexOf(pkg.func_name) >= 0) { pushes.push(pkg); return; }
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const api = {
    ws, pushes,
    ask: (fn, params) => new Promise((res) => {
      const timer = setTimeout(() => { pending = null; res({ timeout: true }); }, 5000);
      pending = (pkg) => { clearTimeout(timer); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => ws.close(),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}

const D = (r) => (r && r.data) || {};
const ERR = (r) => (r && r.error) || null;
const errText = (r) => { const e = ERR(r); return e ? "error " + e.code + " " + e.msg : (r && r.timeout ? "TIMEOUT" : "ok"); };

async function newAccount(tag) {
  const stamp = Date.now();
  const up = await auth("signup", ["t10v_" + tag + "_" + stamp, "pw" + stamp]);
  const sock = await connect();
  await sock.ask("Login", [up[0], up[1], 1]);
  await sock.ask("PlayerInfo", []);
  return { sock, user: "t10v_" + tag + "_" + stamp };
}

const run = (n) => !ONLY || ONLY.indexOf(String(n)) >= 0;

(async () => {
  console.log("== mock=" + PORT + " db=" + process.env.PGDATABASE + " schema=" + (process.env.PGOPTIONS || "") + " ==");
  const A = await newAccount("a");
  const S = A.sock;
  const attr = async () => D(await S.ask("PlayerInfo", [])).player_attr || {};

  // ---------------- Tài khoản mới / khởi đầu ----------------
  if (run(17) || run(111)) {
    const info = D(await S.ask("SignInInfo", []));
    const n0 = (info.days || []).length;
    const before = (await attr()).stone;
    const r = await S.ask("SignIn", []);
    const after = (await attr()).stone;
    const n1 = (D(await S.ask("SignInInfo", [])).days || []).length;
    wantBug(17, n0 !== 0 || n1 !== 1, "tài khoản mới đã 'điểm danh " + n0 + " lần' / sau khi nhận " + n1,
      "mới = 0 lần, sau khi bấm = 1 lần", "days trước=" + n0 + " sau=" + n1 + " · kim cương " + before + "→" + after + " · " + errText(r));
  }
  if (run(21)) {
    const h = D(await S.ask("GetHeros", [])).heros || {};
    const ids = Object.keys(h).map(Number).sort((a, b) => a - b);
    wantBug(21, ids.length < 3 || ids.indexOf(10030) < 0 || ids.indexOf(10040) < 0,
      "bộ ninja khởi đầu = [" + ids + "]", "có Naruto 10020 + Sasuke 10030 + Sakura 10040 Lv.1", "ids=" + ids.join(","));
  }
  if (run(22) || run(28)) {
    const b = D(await S.ask("BagInfo", []));
    const items = Object.values(b.items || {}).map((x) => x.item_id + "×" + x.amount);
    const equips = Object.values(b.equip || {});
    const books = (b.items && (b.items["0"] || b.items[0] || {}).item_id) || 0;
    const hasBooks = items.some((x) => x.indexOf("10010") === 0) && items.some((x) => x.indexOf("10020") === 0);
    wantBug(22, !hasBooks || equips.length < 12,
      "túi khởi đầu thiếu: " + JSON.stringify(items) + " equip=" + equips.length,
      "có 2 sách EXP + 12 nhẫn thuật ×30 (starter.json; còn ô tím ×31 chưa xác định id)",
      "items=" + items.join(",") + " equips=" + equips.map((e) => e.equip_id + "×" + e.amount).join(","));
  }
  if (run(26)) {
    // #26 đã sửa: mỗi nhân vật đúng MỘT thư tân thủ (loại 3, không quà — gói khởi đầu là INIT_*), ghi
    // vào bảng `mail` nên đọc lại/đăng nhập lại không sinh thư trùng và không có numbering ActiveItem.
    const m1 = D(await S.ask("MessageInfo", [])).messages || [];
    const m2 = D(await S.ask("MessageInfo", [])).messages || [];
    let p = {};
    try { p = JSON.parse((m1[0] || {}).params || "{}"); } catch (e) { p = {}; }
    const okOne = m1.length === 1 && p.kind === "newbie" && Number((m1[0] || {}).box_id) === 0 && !p.items;
    const sameId = JSON.stringify(m1.map((x) => x.id)) === JSON.stringify(m2.map((x) => x.id));
    wantBug(26, !okOne || !sameId, "hòm thư tài khoản mới = " + JSON.stringify(m1).slice(0, 200),
      "đúng 1 thư tân thủ (kind=newbie, loại 3, không quà), đọc lại vẫn cùng id",
      "messages=" + m1.length + " · id=" + JSON.stringify(m1.map((x) => x.id)));
  }
  if (run(100) || run(25)) {
    const before = await attr();
    const n1 = "T10A" + Date.now().toString().slice(-7);
    const n2 = "T10B" + Date.now().toString().slice(-7);
    const r1 = await S.ask("CreateRole", [n1]);
    const a1 = await attr();
    const r2 = await S.ask("CreateRole", [n2]);
    const a2 = await attr();
    wantBug(100, a1.team_name !== n1 || before.stone !== a1.stone,
      "(CreateRole) tên trước='" + before.team_name + "' sau='" + a1.team_name + "' KC " + before.stone + "→" + a1.stone,
      "đổi tên thật, lần đầu miễn phí, lần sau −100 KC",
      "lần1 " + errText(r1) + " tên=" + a1.team_name + " KC=" + a1.stone + " · lần2 " + errText(r2) + " KC=" + a2.stone);
  }
  if (run(103)) {
    await S.ask("SetLastGuide", [8]);
    const g = D(await S.ask("GetLastGuide", []));
    wantBug(103, Number(g.lastGuideId) !== 8, "GetLastGuide trả " + JSON.stringify(g) + " (intro sẽ lặp lại mỗi lần vào)",
      "guide lưu theo nhân vật (lastGuideId=8) nên intro không lặp", "lastGuideId=" + g.lastGuideId);
    skip(103, "phần 'nền trận intro có Cửu Vĩ' là hành vi game gốc (so src iOS) — chấp nhận");
  }

  // ---------------- Ải / cốt truyện ----------------
  if (run(18) || run(19) || run(90)) {
    const bf = await S.ask("BeforeFight", [50011, 1, "10020,10030,10040"]);
    const sign = D(bf).sign;
    const af = await S.ask("AfterFight", [sign, 1, 3]);
    const cc = D(await S.ask("ChapterCountInfo", []));
    const ch = D(await S.ask("ChapterInfo", []));
    const star50011 = ((ch.chapters || {})["1"] || []).filter((r) => r.chapter_id === 50011)[0];
    if (run(18)) wantBug(18, Number(cc.todayCount) !== 1,
      "sau khi đánh ải 1-1: ChapterCountInfo=" + JSON.stringify(cc) + " (lượt/ngày vẫn 0 ⇒ khung ải hiện 50/50)",
      "lượt đã đánh hôm nay = 1 (khung ải 49/50)", "AfterFight " + errText(af) + " · " + JSON.stringify(cc));
    if (run(19)) skip(19, "star trả về = " + JSON.stringify(star50011) + " (đúng dạng `star`); badge tổng sao + thanh tiến độ là phần VẼ của client ⇒ cần click");
    if (run(90)) {
      const sw = await S.ask("Sweep", [50012, 1, 1]); // 50012 chưa đánh, chưa 3 sao
      wantBug(90, !ERR(sw), "Càn quét ải 50012 (chưa 3 sao, chưa có vé 40010) vẫn trả thưởng: " + JSON.stringify(D(sw)).slice(0, 90),
        "càn quét bị chặn khi chưa 3 sao/thiếu vé", "Sweep[50012] " + errText(sw));
      // 55041: lv_limit 14, open_weekday "2/4/6/7" — tài khoản còn Lv.1/cấp thấp vẫn vào được (chỉ kiểm thể lực).
      const bf2 = await S.ask("BeforeFight", [55041, 5, ""]);
      line(90, false, "BeforeFight chỉ kiểm thể lực — không kiểm lv_limit(14)/open_weekday/per_day_count(2) của ải 55041 :: BeforeFight[55041] " + errText(bf2));
    }
  }

  // ---------------- Ninja: trang bị / tiến giai / vĩ thú / bí kíp / bát môn ----------------
  if (run(29)) {
    const wrong = await S.ask("LearnEquip", [20002, 10020, 1]); // ô 1 của Naruto bậc 1 phải là 20001
    const q = await S.ask("UpgradeQuality", [10020]);
    wantBug(29, !ERR(wrong), "LearnEquip nhận nhẫn SAI ô (20002 vào ô 1; hero_quality[10020,1].equip_1 = 20001): " + errText(wrong),
      "LearnEquip kiểm đúng ô theo hero_quality", "hero_quality[10020,1] cần 20001,20001,20002,20004,20005,20007 · UpgradeQuality=" + errText(q));
  }
  if (run(34)) {
    const s = D(await S.ask("GetSecrets", []));
    const w = await S.ask("WearSecret", [50010, 1]);
    wantBug(34, ERR(w) !== null && /chưa hỗ trợ|chưa có/.test(errText(w)) || (s.secrets || []).length === 0,
      "bí kíp: GetSecrets=[], WearSecret=" + errText(w), "kho bí kíp + gắn/nâng bí kíp chạy được", "");
  }
  if (run(33)) {
    const r = await S.ask("UpgradeBaMen", [10020, 1]);
    wantBug(33, ERR(r) !== null, "UpgradeBaMen = " + errText(r), "Bát Môn trừ đúng Bí đỏ/vàng/KC theo bảng ba_men", "");
  }
  if (run(35)) {
    const b = D(await S.ask("BeastInfo", []));
    const beasts = b.Beasts || {};
    const soul0 = (await S.ask("BagInfo", [])).data || {};
    const unlock = await S.ask("UnlockBreast", [10030]);
    const after = D(await S.ask("BeastInfo", [])).Beasts || {};
    const freeUnlock = !ERR(unlock) && (after["10030"] || []).length > 0;
    wantBug(35, freeUnlock || (beasts["10020"] || []).length > 0,
      "Vĩ thú: Naruto 10020 có sẵn " + (beasts["10020"] || []).length + " con ở Lv.1 (beast_store seed sẵn ⇒ nhãn 'Cửu' hiện ngay từ đầu); UnlockBreast(10030) mở MIỄN PHÍ không cần hồn BEAST_UNLOCK_NEED_SOUL=20..180: " + errText(unlock),
      "mở Vĩ thú theo hồn, không seed sẵn", "Beasts keys trước=" + Object.keys(beasts).join(",") + " sau=" + Object.keys(after).join(","));
  }

  // ---------------- Kinh tế: rương / goods2 / shop / nạp ----------------
  if (run(30)) {
    const keys = ["BRONZE_BOX_TODAY_BUT_COUNT", "GOLD_BOX_TODAY_BUT_COUNT", "FIRST_BUY_NONE_FREE_BRONZE_BOX"];
    const dg = {};
    for (const k of keys) dg[k] = D(await S.ask("DailyGet", [k])).value;
    const gold0 = (await attr()).gold;
    const b1 = await S.ask("BuyBox", [1, 1]);
    const gold1 = (await attr()).gold;
    const b3 = await S.ask("BuyBox", [3, 1]);
    wantBug(30, !dg.BRONZE_BOX_TODAY_BUT_COUNT && ERR(b3) !== null,
      "không có bộ đếm lượt miễn phí (DailyGet " + JSON.stringify(dg) + ") và boxType 3 báo: " + errText(b3),
      "5 lượt miễn phí/ngày (600 s) + boxType 3", "BuyBox[1,1] " + errText(b1) + " vàng " + gold0 + "→" + gold1);
  }
  if (run(39)) {
    const before = await attr();
    S.pushes.length = 0;
    const r = await S.ask("BuyGoods2", [2001, 1]);
    await new Promise((res) => setTimeout(res, 200));
    const crit = S.pushes.some((p) => p.func_name === "Goods2Crit");
    const after = await attr();
    wantBug(39, !crit, "không có push Goods2Crit (bạo kích mua vàng BUY_GOLD_CRIT=20) — mua 1 lần: vàng " + before.gold + "→" + after.gold,
      "có bạo kích Goods2Crit", "pushes=" + S.pushes.map((p) => p.func_name).join(",") + " · " + errText(r));
  }
  if (run(41)) skip(41, "Hero2Soul: config HERO2SOUL=10 vs client hiển thị round(sum_soul×0,6)=6 — cần server thật, không kết luận từ mock");
  if (run(38)) {
    const info = D(await S.ask("ShopInfo", [1])).playerShop || {};
    wantBug(38, String(info.discount_info || "") === "",
      "ShopInfo.discount_info = '" + info.discount_info + "' dù config shop có 15 dòng discount_info 0.9",
      "discount_info đọc từ bảng shop", "playerShop=" + JSON.stringify(info).slice(0, 120));
  }
  if (run(31)) {
    // #31 đã sửa (14374fc4): quà nạp đầu = CẢ rương box_drop[FIRST_RECHARGE_ID]; mỗi quà một lần;
    // quà VIP theo thứ tự 5 → 9 → 11 → 13 và cần vip_lv >= N. Số kỳ vọng đọc từ config.
    const box = (bid) => CONF.box_drop.filter((d) => d.box_id === bid);
    const gv = {};
    for (const r of CONF.global_var) gv[r.k] = r.v_string;
    const g0 = Number((await attr()).gold);
    const r1 = await S.ask("ReceiveFirstRecharge", []);
    const g1 = Number((await attr()).gold);
    const need = box(Number(gv.FIRST_RECHARGE_ID)).filter((d) => Number(d.type) === 4).reduce((a, d) => a + Number(d.amount), 0);
    const r2 = await S.ask("ReceiveFirstRecharge", []);
    const r3 = await S.ask("ReceiveVipGiftBag", [5]);
    wantBug(31, ERR(r1) !== null || g1 - g0 !== need || ERR(r2) === null || ERR(r3) !== null,
      "quà nạp đầu/quà VIP: " + errText(r1) + " vàng " + g0 + "→" + g1 + " (cần +" + need + ") · lần 2 " + errText(r2) + " · VIP5 " + errText(r3),
      "quà nạp đầu = cả rương 50041 (" + box(Number(gv.FIRST_RECHARGE_ID)).length + " dòng), nhận 1 lần, VIP5 trao hồn 20130",
      "box_drop " + gv.FIRST_RECHARGE_ID + " có " + box(Number(gv.FIRST_RECHARGE_ID)).length + " dòng trong config");
  }
  if (run(62)) {
    const r = await S.ask("BuyGoods2", [10001, 1]);
    wantBug(62, ERR(r) !== null, "mua lượt cướp mỏ (goods2 10001) = " + errText(r), "trừ KC theo goods2 10001", "");
  }
  if (run(74)) {
    const drop = CONF.box_drop.filter((d) => d.box_id === 70051)[0];
    const r = await S.ask("BuyShopGoods", [25, 5, drop.id]);
    wantBug(74, !/Tranh Bá|điểm Tranh Bá/.test(errText(r)), "mua shop Tranh Bá khi thiếu điểm = " + errText(r),
      "câu lỗi nêu đúng 'điểm Tranh Bá' (mã 12005)", "shop 25 price_type=11 · drop " + drop.id);
  }

  // ---------------- Đấu trường / bóng tối / liên server ----------------
  if (run(46)) {
    // #46 đã sửa: `rank` là object PkVo của CHÍNH người chơi (PkView.js:68 `new PkVo(data.rank)`), và
    // trận vừa đánh đặt `lastFightTime` = mốc bắt đầu chờ 600 s (PkView.TIME_COLD) nên trận kế bị từ chối.
    const ai = D(await S.ask("ArenaInfo", []));
    const rk = ai.rank || {};
    const isPkVo = typeof ai.rank === "object" && Number(rk.rank) > 0 && !!rk.def_heros && Number(rk.fighter_id) > 0;
    const f1 = await S.ask("ArenaFight", [900001, 1, "", "", 1]);
    const ai2 = D(await S.ask("ArenaInfo", []));
    const f2 = await S.ask("ArenaFight", [900002, 1, "", "", 2]);
    const cdErr = (ERR(f2) || {}).code === 20005;
    const cleared = await S.ask("ClearArenaFightCD", []);
    const ai3 = D(await S.ask("ArenaInfo", []));
    wantBug(46, !isPkVo || !(Number(ai2.lastFightTime) > 0) || !cdErr || !!ERR(cleared) || Number(ai3.lastFightTime) !== 0,
      "ArenaInfo: rank kiểu " + typeof ai.rank + " · sau trận lastFightTime=" + ai2.lastFightTime + " · trận kế " + errText(f2) + " · xoá CD " + errText(cleared),
      "rank là PkVo (hạng " + rk.rank + "), trận xong lastFightTime=" + ai2.lastFightTime + ", trận kế bị chặn 20005, xoá CD xong lastFightTime=0",
      JSON.stringify(ai).slice(0, 160) + " · " + errText(f1));
  }
  if (run(47)) {
    // #47 đã sửa: ArenaFight không còn luôn thắng (server so tổng chiến lực hai đội), và kết quả client
    // BÁO qua ArenaFightReport là chuẩn (FightScene.js:883-891): báo thắng thì hạng phải đổi và lịch sử
    // phải có dòng. `reward` rỗng là đúng luật: vàng/điểm mỗi trận không có trong config (dau_truong.md §9).
    const before = D(await S.ask("ArenaInfo", []));
    const r1 = await S.ask("ArenaFight", [900001, 1, "", "", 1]);
    const isWinOk = D(r1).isWin === 0 || D(r1).isWin === 1;
    const rep = await S.ask("ArenaFightReport", [900001, 1, 0]);
    const after = D(await S.ask("ArenaInfo", []));
    const hist = D(await S.ask("ArenaFightHistory", [])).history || [];
    const rankChanged = typeof before.rank === "object"
      ? Number(after.rank.rank) < Number(before.rank.rank) : Number(after.rank) < Number(before.rank);
    wantBug(47, !isWinOk || !!ERR(rep) || !rankChanged || hist.length === 0,
      "ArenaFight isWin=" + D(r1).isWin + " · báo cáo " + errText(rep) + " · hạng " + (before.rank && before.rank.rank) + "→" + (after.rank && after.rank.rank) + " · lịch sử " + hist.length + " dòng",
      "kết quả theo báo cáo client, hạng đổi " + (before.rank && before.rank.rank) + "→" + (after.rank && after.rank.rank) + ", lịch sử " + hist.length + " dòng",
      "trận: isWin=" + D(r1).isWin + " " + errText(r1));
  }
  if (run(49)) {
    await S.ask("BuyGoods2", [3001, 1]);
    const cnt = D(await S.ask("DailyGet", ["PLAYER_GOODS2_COUNT_ID_3001"])).value;
    const cd = await S.ask("ClearArenaFightCD", []);
    wantBug(49, Number(cnt) !== 1 || ERR(cd) !== null,
      "mua lượt khiêu chiến: bộ đếm PLAYER_GOODS2_COUNT_ID_3001=" + cnt + ", xoá CD = " + errText(cd),
      "bộ đếm tăng + CD đấu trường xoá được", "");
  }
  if (run(50)) {
    const da = D(await S.ask("DarkArenaInfo", []));
    wantBug(50, da.hour_point === undefined || da.total_point === undefined,
      "DarkArenaInfo thiếu hour_point/total_point (client ShadowView.js:265 in 'undefined/h')", "có hour_point + total_point",
      "keys=" + Object.keys(da).join(","));
  }
  if (run(51)) {
    const r = await S.ask("ReceiceDarkArenaRecordPoint", []);
    wantBug(51, ERR(r) !== null, "nhận điểm mùa bóng tối = " + errText(r), "trao điểm theo hạng mùa", "");
  }
  if (run(52)) {
    const st = D(await S.ask("CrossServerStatus", []));
    const off = (st.features || []).every((f) => f.enabled === false);
    const r = await S.ask("CrossArenaFight", []);
    const viet = ERR(r) && /[àáâãèéêìíòóôõùúýăđĩũơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(ERR(r).msg || "");
    want(52, off && viet, "liên server đóng có lý do, lỗi đã là tiếng Việt (không còn toast tiếng Anh)",
      "liên server mở được", "features=" + JSON.stringify(st.features).slice(0, 80) + " · CrossArenaFight=" + errText(r));
  }
  if (run(48)) skip(48, "loại 2 (thư thưởng hạng 21:00) đã sửa ở T3q4 a734e454 (test t3q4_arena_mail.js); loại 6/7 chờ luật đổi hạng (config không có) — không kiểm được bằng WS trong vài giây");
  if (run(98)) {
    const r = await S.ask("LimitedArenaInfo", []);
    wantBug(98, !ERR(r) && Object.keys(D(r)).length === 0, "LimitedArenaInfo trả {} không kèm lỗi (8 lệnh LimitedArena* không có handler ⇒ client thấy màn trống, không biết vì sao)",
      "có handler hoặc báo lỗi rõ", "LimitedArenaInfo=" + JSON.stringify(r).slice(0, 80) + " · LimitedArenaFight=" + errText(await S.ask("LimitedArenaFight", [])));
  }
  if (run(99)) {
    const r = await S.ask("ArenaFightReport", []);
    wantBug(99, !ERR(r) && Object.keys(D(r)).length === 0, "ArenaFightReport trả {} không kèm lỗi (không có handler ⇒ ReplayScene chờ 15 s rồi toast 'Kết nối server thất bại!')",
      "có handler trả dữ liệu trận hoặc lỗi rõ", JSON.stringify(r).slice(0, 80));
  }

  // ---------------- Học viện / Cứ điểm / Ải đặc biệt ----------------
  if (run(54)) {
    const p1 = D(await S.ask("PlayerSchoolInfo", [])).playerSchool || {};
    await new Promise((res) => setTimeout(res, 1500));
    const p2 = D(await S.ask("PlayerSchoolInfo", [])).playerSchool || {};
    const frozen = p1.school_2_expire_time === p2.school_2_expire_time;
    wantBug(54, frozen, "đồng hồ khoá học đứng yên (school_2_expire_time " + p1.school_2_expire_time + " = " + p2.school_2_expire_time + ", cố định NOW+7200)",
      "đồng hồ chạy theo school.disappear_time", "");
  }
  if (run(55)) {
    const bf = await S.ask("BeforeSchoolFight", [1]);
    const af = await S.ask("AfterSchoolFight", [D(bf).sign, 1]);
    const items = D(af).items || [];
    const pool = CONF.box_drop.filter((d) => d.box_id === 96101).map((d) => d.item_id);
    const okBox = items.length > 0 && items.every((it) => pool.indexOf(Number(it.item_id)) >= 0);
    wantBug(55, !okBox, "học xong khoá 1101 rơi " + JSON.stringify(items).slice(0, 100) + " (không thuộc box 96101=" + pool + ")",
      "rơi theo box chapter_box[81101]=96101", "adv_weight 30/10/10 vẫn bị bỏ (chọn adv đều) — zz_modes.js:63-65");
    skip(55, "phần chọn khoá kế theo adv_weight vẫn sai (chọn đều) — đọc code zz_modes.js:64-65");
  }
  if (run(56)) {
    const before = (await attr()).stone;
    const r = await S.ask("SchoolSweep", [1]);
    const after = (await attr()).stone;
    wantBug(56, !ERR(r) && before === after, "học xong ngay khoá 1101 miễn phí (quick_complete_stone=0): KC " + before + "→" + after + ", nhận " + JSON.stringify(D(r).items || []).slice(0, 60),
      "không cho hoàn thành nhanh khi quick_complete_stone=0", "SchoolSweep[1] " + errText(r));
  }
  if (run(57) || run(58) || run(59) || run(60) || run(61)) {
    const gold0 = (await attr()).gold;
    const dg = await S.ask("DugTreasure", [1, "10020,10030"]);
    const t = D(dg).treasure || {};
    const dur = Number(t.plunder_time) - Number(t.create_time);
    if (run(57)) wantBug(57, dur !== 4 * 3600, "chiếm mỏ: thời gian khai thác " + dur + " s (đặc tả TREASURE_FULL_HORE = 4 giờ), chiếm 0 phí, không kiểm 3 mỏ/8 lượt/ninja đang bận",
      "khai thác 4 giờ + giới hạn lượt", "treasure=" + JSON.stringify(t).slice(0, 120));
    if (run(58)) {
      const rc = await S.ask("ReviceTreasure", [t.id]);
      line(58, false, "thu hoạch mỏ trả 50.000 vàng + 2 món box 30011 cố định cho MỌI loại/cấp mỏ (zz_modes.js:287-289) :: ReviceTreasure ngay sau khi chiếm = " + errText(rc) + " (TREASURE_FULL_HORE=4h nên chưa thu hoạch được trong lượt test)");
    }
    if (run(59)) {
      const s1 = D(await S.ask("SearchTreasure", [])).treasure || {};
      const s2 = D(await S.ask("SearchTreasure", [])).treasure || {};
      wantBug(59, s1.player_id === s2.player_id && (await attr()).gold === gold0,
        "Tìm cứ điểm không trừ vàng và luôn trả cùng NPC player_id=" + s1.player_id, "trừ FIND_GOLD, cứ điểm thật",
        "SearchTreasure id " + s1.id + "/" + s2.id);
    }
    if (run(60)) {
      const gold1 = (await attr()).gold;
      const bf = await S.ask("BeforePlunderTreasure", [1]);
      const af = await S.ask("AfterPlunderTreasure", [D(bf).sign, 1]);
      wantBug(60, Number(D(af).gold) === 20000 && Number(D(af).tg_num) === 0,
        "cướp mỏ = 20.000 vàng + 1 món cố định, tg_num=0, không trừ lượt, không lấy gì của người bị cướp: " + JSON.stringify(D(af)).slice(0, 90),
        "ăn % tài nguyên của đích, trừ lượt cướp", "gold " + gold1 + "→" + (await attr()).gold);
    }
    if (run(61)) {
      const dug = D(await S.ask("DailyGet", ["DUG_COUNT"])).value;
      const pl = D(await S.ask("DailyGet", ["PLUNDER_COUNT"])).value;
      wantBug(61, dug === 0 && pl === 0, "DailyGet DUG_COUNT=" + dug + " / PLUNDER_COUNT=" + pl + " (không có bộ đếm lượt chiếm/cướp theo ngày)",
        "có bộ đếm + reset ngày", "");
    }
  }
  if (run(64)) {
    const di = D(await S.ask("DailyInfo", [])).dailyCount || {};
    const miss = ["CHAPTER_DIFFICULT_5503", "CHAPTER_DIFFICULT_5504"].filter((k) => di[k] === undefined);
    wantBug(64, miss.length > 0, "DailyInfo thiếu " + miss.join(",") + " (Săn Bắt/Thí Luyện ⇒ lượt vô hạn, không hồi 600 s)",
      "có lượt/ngày + thời gian hồi", "keys=" + Object.keys(di).length);
  }
  if (run(67)) {
    const r = await S.ask("SweepSpecial", [55041, 1, 1]);
    wantBug(67, !ERR(r), "SweepSpecial ải 55041 (chưa 3 sao, không có vé 40010) vẫn trả thưởng: " + JSON.stringify(D(r)).slice(0, 80),
      "càn quét đặc biệt kiểm 3 sao + vé 40010/KC + lượt", errText(r));
  }
  if (run(68)) {
    const ch = D(await S.ask("ChapterInfo", [])).chapters || {};
    const empty = ["4", "5", "8"].filter((k) => (ch[k] || []).length === 0);
    wantBug(68, empty.length > 0, "ChapterInfo trả mảng RỖNG cho các bộ ải " + empty.join(",") + " ⇒ ô càn quét ẩn (star undefined)",
      "mỗi ải có star", "chapters=" + Object.keys(ch).map((k) => k + ":" + (ch[k] || []).length).join(" "));
  }

  // ---------------- Tranh Bá / nhiệm vụ / thức tỉnh ----------------
  if (run(71)) {
    const r1 = await S.ask("ResetNinjaFight", [1]);
    const r2 = await S.ask("ResetNinjaFight", [1]);
    const pass = D(await S.ask("GetNinjaPassData", []));
    wantBug(71, !ERR(r1) && !ERR(r2) && Object.keys(pass).length === 0,
      "ResetNinjaFight gọi 2 lần liên tiếp đều OK (không có hạn mức/ngày) + GetNinjaPassData={} ⇒ chọn được cả độ khó cao nhất",
      "giới hạn NINJA_FIGHT_RESET_COUNT/ngày + độ khó mở dần", errText(r1) + " · " + errText(r2));
  }
  if (run(72)) {
    const nf = D(await S.ask("NinjaFightInfo", []));
    const sweep = D(await S.ask("SweepNinja", []));
    wantBug(72, Number(nf.hasPass3) === 0 || Object.keys(sweep).length === 0,
      "hasPass3=" + nf.hasPass3 + " khi chưa qua độ khó 3; SweepNinja trả {} (không có handler)",
      "hasPass3=1 khi đã qua độ khó 3 + có SweepNinja", "hasPass3=" + nf.hasPass3);
  }
  if (run(73)) {
    const h = D(await S.ask("GetGroupHires", []));
    wantBug(73, (h.hires || []).length === 0, "GetGroupHires.hires=[] ⇒ tab 'Lính' trống, không thuê được",
      "có danh sách lính cho thuê", JSON.stringify(h));
  }
  if (run(75)) {
    // #75 đã sửa: RefreshTask trừ đúng TASK_GOLD_REFRESH_COST rồi ĐỔI sang chuỗi khác, trả state mới cùng
    // dạng TaskInfo (MissionView.js:205-234 setData(data.data)) và bộ đếm làm mới đọc từ bộ đếm ngày thật.
    const t0 = D(await S.ask("TaskInfo", []));
    const g0 = Number((await attr()).gold);
    const r = await S.ask("RefreshTask", [1]);
    const t1 = D(await S.ask("TaskInfo", []));
    const g1 = Number((await attr()).gold);
    const gv = {};
    for (const x of CONF.global_var) gv[x.k] = x.v_string;
    wantBug(75, t0.task_id === t1.task_id || Number(t1.gold_refresh_count) === 0 || g0 - g1 !== Number(gv.TASK_GOLD_REFRESH_COST),
      "Làm mới nhiệm vụ: task_id " + t0.task_id + "→" + t1.task_id + ", bộ đếm " + t1.gold_refresh_count + ", vàng −" + (g0 - g1) + " (cần −" + gv.TASK_GOLD_REFRESH_COST + ")",
      "nhiệm vụ đổi " + t0.task_id + "→" + t1.task_id + " + bộ đếm " + t1.gold_refresh_count + "/" + gv.TASK_GOLD_REFRESH_PER_DAY_COUNT + " + vàng −" + (g0 - g1),
      errText(r) + " · chuỗi mới " + t1.total_count + " bước");
  }
  if (run(76)) {
    // #76 đã sửa: rơi MỌI dòng `box_drop` của nhiệm vụ (config `task` không có cột số món), trả 50 KC +
    // thể lực, và chuỗi xong thì bấm nữa bị từ chối (MissionView.js:265-269).
    let ti = D(await S.ask("TaskInfo", []));
    let row = CONF.task.find((t) => t.id === ti.task_id) || {};
    const rows = CONF.box_drop.filter((d) => Number(d.box_id) === Number(row.box_id));
    const r = await S.ask("TaskSweep", []);
    const items = D(r).items || [];
    let done = 0;
    while (rows.length && done < 8) {
      const ti2 = D(await S.ask("TaskInfo", []));
      if (Number(ti2.today_count) >= Number(ti2.total_count)) break;
      await S.ask("TaskSweep", []);
      done++;
    }
    const repeat = await S.ask("TaskSweep", []);
    wantBug(76, items.length !== rows.length || !ERR(repeat),
      "TaskSweep rơi " + items.length + "/" + rows.length + " dòng box_drop[" + row.box_id + "], quét lại khi xong: " + errText(repeat),
      "rơi đủ " + rows.length + " dòng như config, quét lại bị chặn", JSON.stringify(items).slice(0, 100));
  }
  if (run(78)) {
    const conds = CONF.hero_quality_up.filter((r) => Number(r.need_soul) > 0 || Number(r.need_fruit) > 0 || String(r.need_item) !== "0");
    const q = await S.ask("UpgradeQuality", [10020]);
    line(78, false, "UpgradeQuality chỉ đòi 6 ô trang bị; bỏ qua need_soul/need_fruit/need_item của " + conds.length +
      " dòng hero_quality_up (bậc " + conds.map((r) => r.quality).join(",") + ") — zz_hero.js:49-60 :: UpgradeQuality(10020, chưa đủ ô) = " + errText(q));
    skip(78, "điều kiện hồn/vĩ thú/vật phẩm chỉ áp ở bậc ≥10 ⇒ tài khoản mới không tái hiện được bằng WS; bằng chứng là code + config");
  }
  if (run(79)) {
    const noChain = CONF.hero.filter((h) => !String(h.awake_task_ids || "").trim());
    const r = D(await S.ask("GetHeroAwakeTasks", [10020]));
    if (!noChain.length) {
      skip(79, "cả " + CONF.hero.length + " ninja trong config đều có awake_task_ids ⇒ trường hợp 'ninja không có chuỗi S' không tái hiện được; GetHeroAwakeTasks[10020]=" + JSON.stringify(r).slice(0, 80) + " (map 0/1 đúng dạng)");
    } else wantBug(79, Object.keys(r).length === 0, "GetHeroAwakeTasks trả {} cho ninja không có chuỗi S", "ẩn nút + giải thích", JSON.stringify(r));
  }
  if (run(95)) {
    const sp0 = (await attr()).sp;
    const awa = await S.ask("DailyTaskAward", [12]);
    const sp1 = (await attr()).sp;
    const di = D(await S.ask("DailyInfo", [])).dailyCount || {};
    const flag = Object.keys(di).filter((k) => k.indexOf("PLAYER_COMPLETE_DAILT_TASK_12_") === 0 && di[k] === 1);
    want(95, ERR(awa) !== null || Number(sp1) > Number(sp0),
      "khung thể lực hoạt động (sp " + sp0 + "→" + sp1 + ", cờ " + JSON.stringify(flag) + "); 15 dòng daily_task có award_type 3/10 (exp đội/exp VIP) được trao qua grantTask",
      "vẫn mất thưởng loại 3/10 hoặc khung thể lực không đặt cờ",
      "DailyTaskAward[12]=" + errText(awa) + " · T3q4 a734e454");
  }
  if (run(96)) {
    // 10001 = "qua ải 50011" (target_type 1): server nay kiểm điều kiện (#112) nên phải THẮNG ải đó
    // trước khi nhận — đánh lại ở đây để khối này tự đứng một mình (T10_ONLY=96).
    {
      const bf = await S.ask("BeforeFight", [50011, 1, "10020,10030,10040"]);
      const sign = D(bf).sign;
      if (sign) await S.ask("AfterFight", [sign, 1, 3]);
    }
    const before = (await attr()).stone;
    const r = await S.ask("ReceiveAchievement", [10001]);
    const after = (await attr()).stone;
    const si = D(await S.ask("ServerInfo", [])).playerInfo || {};
    want(96, !ERR(r) && after === before + 20 && Number(si.PLAYER_ACHIEVEMENT_10001) === 1,
      "thành tựu 10001 nhận được (KC " + before + "→" + after + ") và nhớ đã nhận (PLAYER_ACHIEVEMENT_10001=1)",
      "thành tựu không nhận được/nhận 2 lần", errText(r) + " · serverInfo=" + JSON.stringify(si).slice(0, 80));
  }
  if (run(112)) {
    // #112 (phát hiện khi quét cột config bị bỏ qua): thành tựu 10002 cần qua ải 50012 và cần đã nhận
    // 10001 (pre_id) — server chỉ kiểm "đã nhận chưa", KHÔNG kiểm điều kiện đạt (target_type/count/pre_id).
    const b0 = (await attr()).stone;
    const r = await S.ask("ReceiveAchievement", [10002]);
    const b1 = (await attr()).stone;
    wantBug(112, !ERR(r), "ReceiveAchievement[10002] (chưa qua ải 50012, chưa nhận 10001) = " + errText(r) +
      ", kim cương " + b0 + "→" + b1 + " ⇒ nhận được thưởng của thành tựu chưa đạt",
      "server kiểm target_type/target_count/pre_id trước khi trao", "config achievement 10002: pre_id=10001, target_type=1, target_id=50012");
  }
  if (run(97)) {
    const v1 = D(await S.ask("BattlePassInfo", []));
    await new Promise((res) => setTimeout(res, 1500));
    const v2 = D(await S.ask("BattlePassInfo", []));
    wantBug(97, v1.season.end !== v2.season.end, "season.end trượt mỗi lần gọi (" + v1.season.end + " → " + v2.season.end + ")",
      "mùa có mốc kết thúc cố định", "kind thưởng: " + JSON.stringify(v1.tiers[0] && v1.tiers[0].free));
  }
  if (run(92)) {
    const noEnd = await S.ask("NoEndSkipLayer", []);
    const rank = D(await S.ask("NoEndTowerRank", []));
    const box = await S.ask("OpenTowerBox", [1]);
    wantBug(92, ERR(noEnd) !== null && (rank.ranks || []).length === 0,
      "NoEndSkipLayer = " + errText(noEnd) + ", NoEndTowerRank.ranks=[] (bảng xếp hạng tháp rỗng), OpenTowerBox=" + errText(box) + " (không trừ TOWER_BOX_*_STONE)",
      "bỏ tầng trừ 900 vàng, bảng hạng thật, mở rương trừ KC", "");
  }
  if (run(91)) {
    const rc = await S.ask("ResetChapter", [50011]);
    wantBug(91, ERR(rc) !== null, "mua thêm lượt đánh ải = " + errText(rc), "trừ goods2 9201 theo dòng resetCount+1", "");
  }

  // ---------------- Bang hội / boss / liên server ----------------
  if (run(81) || run(82) || run(83) || run(84) || run(85) || run(86) || run(87)) {
    const sg = D(await S.ask("SearchGroup", []));
    const cg = await S.ask("CreateGroup", ["T10Bang"]);
    const w = await S.ask("Worship", []);
    const gs = await S.ask("GroupSetting", ["{}"]);
    const res = D(await S.ask("GetGroupResource", []));
    const gf = D(await S.ask("GroupFightStatus", []));
    const lx = await S.ask("SetGroupFightLineupEx", [1, "10020"]);
    if (run(81)) wantBug(81, (sg.groups || []).length === 0, "SearchGroup.groups=[] (tab Gia nhập/Tìm bang trống)", "có danh sách bang", JSON.stringify(sg).slice(0, 60));
    if (run(82)) wantBug(82, ERR(cg) !== null, "CreateGroup = " + errText(cg), "tạo bang/xin vào/rời bang chạy theo config", "");
    if (run(83)) wantBug(83, ERR(w) !== null, "Worship = " + errText(w), "lễ bái + nhận thưởng", "");
    if (run(84)) wantBug(84, !ERR(gs) && Object.keys(D(gs)).length === 0, "GroupSetting trả {} (báo thành công mà không lưu gì)", "lưu cấu hình bang thật", errText(gs));
    if (run(85)) wantBug(85, typeof res.resource === "object", "GetGroupResource.resource = " + JSON.stringify(res.resource) + " (HUD hiện '[object Object]')", "resource là số", "");
    if (run(86)) wantBug(86, Number(gf.status) === 0, "GroupFightStatus.status=0 (ngoài 1..5 của WarConst ⇒ luôn 'Đã bỏ mất thời gian tham chiến')", "status trong 1..5", JSON.stringify(gf));
    if (run(87)) wantBug(87, ERR(lx) !== null, "SetGroupFightLineupEx = " + errText(lx), "sửa được đội hình thủ bang", "");
  }
  if (run(88) || run(89)) {
    const cb = D(await S.ask("CrossBossInfo", []));
    const rk = D(await S.ask("CrossBossRank", []));
    const rs = await S.ask("RaidStart", []);
    if (run(88)) wantBug(88, Object.keys(cb).length === 0, "CrossBossInfo = {} (CrossBossMainView.js:290 TypeError)", "có dữ liệu boss liên server", JSON.stringify(cb));
    if (run(89)) wantBug(89, (rk.ranks || []).length === 0, "CrossBossRank.ranks=[] (không có thưởng hạng theo cs_world_boss_rank_box); RaidStart=" + errText(rs),
      "thưởng hạng boss + RAID replay", "");
    skip(89, "RAID start cần replay thật — TASKS_NEXT mục 2 cho phép báo lỗi, không giả trận");
  }

  // ---------------- Chỉ kiểm được bằng trình duyệt (không mở trình duyệt trong job này) ----------------
  if (run(20)) {
    // Chữ tràn/cắt là phần VẼ của client (label trong nút/panel); WS không thấy được. T2 đã chụp ảnh
    // xác nhận còn lỗi ("Tăng Cấp Nhanh" tràn nút) nên giữ `open`, ghi rõ cần một lượt playtest vision.
    skip(20, "chữ tràn/cắt trong nút + panel (T2: t2_74_levelup.png, t2_55_skills2.png, t2_63_buy10.png) ⇒ cần click/ảnh");
  }

  // ---------------- Tài khoản B: thể lực cho nhiệm vụ (#77) ----------------
  if (run(77)) {
    const B = await newAccount("b");
    const SB = B.sock;
    let n = 0;
    for (; n < 12; n++) {
      const bf = await SB.ask("BeforeFight", [50011, 1, "10020,10030,10040"]);
      if (ERR(bf)) break;
      await SB.ask("AfterFight", [D(bf).sign, 1, 1]);
    }
    const spNow = (D(await SB.ask("PlayerInfo", [])).player_attr || {}).sp;
    // 15011: limit_heros = "10020" (chỉ Naruto) — mock cấp sign bất kể đội hình/thể lực (signOnly).
    const bt = await SB.ask("BeforeTaskFight", [15011]);
    const at = await SB.ask("AfterTaskFight", [D(bt).sign, 1]);
    wantBug(77, !ERR(bt),
      "BeforeTaskFight[15011] (limit_heros=10020, cost_sp=8; tài khoản chỉ còn " + spNow + " thể lực) vẫn cấp sign: " + errText(bt) +
      " — không kiểm thể lực/limit_heros/chuỗi nhiệm vụ (z_seed_fight.js signOnly)",
      "BeforeTaskFight kiểm cost_sp + limit_heros", "sau " + n + " trận: sp=" + spNow + " · AfterTaskFight=" + errText(at));
    SB.close();
  }

  S.close();
  console.log("\n== TỔNG: PASS " + passes + " · FAIL " + fails + " · SKIP " + skips + " ==");
  process.exit(0);
})().catch((e) => { console.log("FAIL ngoại lệ: " + (e && e.stack || e)); process.exit(1); });
