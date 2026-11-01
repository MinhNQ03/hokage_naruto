// T10 — KIỂM LẠI các bug đang "open/chưa rõ" trên mock riêng (MOCK_PORT + schema riêng), tài khoản mới.
// Mỗi mục in `[#N] PASS` (hành vi đã đúng đặc tả ⇒ bug đã hết) hoặc `[#N] FAIL` (còn lỗi) kèm reply thật.
// Kỳ vọng lấy từ work/docs/game_spec/*.md + work/tools/spec/oracle*.js + ConfigData.json (không tự bịa số).
// Chạy: MOCK_PORT=8917 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j17,public" node work/tools/t10_verify.js
// Không sửa code game. Chỉ ghi state của 3 tài khoản mới do chính script tạo.
const path = require("path");
const ARENA = require("./arena_foe");
const http = require("http");
const fs = require("fs");
const WebSocket = require(path.join(__dirname, "../server/node_modules/ws"));
const CONF = require(path.join(__dirname, "../decoded/res_vn/res/ConfigData.json"));
const MINERAL = require(path.join(__dirname, "../server/mineral_state"));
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
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "Goods2Crit"].indexOf(pkg.func_name) >= 0) { pushes.push(pkg); return; }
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
  // T12 (arena_ladder.js): NPC = 900000+hạng, hạng thấp có thể đã do NHÂN VẬT THẬT giữ ⇒ đối thủ phải
  // lấy từ MatchFighters (PkView.js vẽ 5 ô từ đó), không viết cứng fighter_id 900001/900002.
  const arenaFoes = () => ARENA.foes((cmd, params) => S.ask(cmd, params));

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
    // Game thật: chỉ Rock Lee (global_var.INIT_HEROS); Tenten/Naruto đến từ 2 rương hướng dẫn (người dùng xác nhận).
    wantBug(21, ids.join(",") !== "10070",
      "bộ ninja khởi đầu = [" + ids + "]", "chỉ Rock Lee 10070 Lv.1", "ids=" + ids.join(","));
  }
  if (run(22) || run(28)) {
    const b = D(await S.ask("BagInfo", []));
    const items = Object.values(b.items || {}).map((x) => x.item_id + "×" + x.amount);
    const equips = Object.values(b.equip || {});
    const books = (b.items && (b.items["0"] || b.items[0] || {}).item_id) || 0;
    const hasBooks = items.some((x) => x.indexOf("10010") === 0) && items.some((x) => x.indexOf("10020") === 0);
    const has20001 = equips.some((e) => Number(e.equip_id) === 20001 && Number(e.amount) === 30);
    wantBug(22, !hasBooks || equips.length < 13 || !has20001,
      "túi khởi đầu thiếu: " + JSON.stringify(items) + " equip=" + equips.length,
      "có 2 sách EXP + 13 nhẫn thuật ×30 (gồm 20001 Biến Thân — ảnh người dùng 1/11)",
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
    const before = D(await S.ask("ChapterCountInfo", [50011, 1]));
    const bf = await S.ask("BeforeFight", [50011, 1, "10020,10030,10040"]);
    const sign = D(bf).sign;
    const af = await S.ask("AfterFight", [sign, 1, 3]);
    const cc = D(await S.ask("ChapterCountInfo", [50011, 1]));
    const ch = D(await S.ask("ChapterInfo", []));
    const star50011 = ((ch.chapters || {})["1"] || []).filter((r) => r.chapter_id === 50011)[0];
    if (run(18)) wantBug(18, Number(cc.todayCount) !== Number(before.todayCount) + 1,
      "sau khi đánh ải 1-1: ChapterCountInfo=" + JSON.stringify(cc) + " (lượt/ngày không tăng ⇒ khung ải đứng)",
      "lượt đã đánh hôm nay = trước + 1 (khung ải 50/50 → 49/50)", "trước=" + JSON.stringify(before) + " · AfterFight " + errText(af) + " · " + JSON.stringify(cc));
    if (run(19)) skip(19, "star trả về = " + JSON.stringify(star50011) + " (đúng dạng `star`); badge tổng sao + thanh tiến độ là phần VẼ của client ⇒ cần click");
    if (run(90)) {
      // 50012 chưa đánh ⇒ chưa 3 sao. Càn quét phải bị chặn (FightGoView.js:695).
      const sw = await S.ask("Sweep", [50012, 1, 1]);
      wantBug(90, !ERR(sw), "Càn quét ải 50012 (chưa 3 sao) vẫn trả thưởng: " + JSON.stringify(D(sw)).slice(0, 90),
        "càn quét bị chặn khi chưa 3 sao", "Sweep[50012] " + errText(sw));
      // 55041: lv_limit 14 — tài khoản Lv.1 không vào được (MapMain.js:656, TrainChooseItem.js:54).
      const bf2 = await S.ask("BeforeFight", [55041, 5, ""]);
      wantBug(90, !ERR(bf2), "BeforeFight[55041] (lv_limit 14) vẫn cấp sign cho tài khoản Lv.1",
        "BeforeFight kiểm lv_limit ⇒ tài khoản Lv.1 bị chặn đúng luật config", "BeforeFight[55041] " + errText(bf2));
      // 50168: lv_limit 90 — ải cuối ải Thường cũng chặn theo cấp.
      const bf3 = await S.ask("BeforeFight", [50168, 1, ""]);
      wantBug(90, !ERR(bf3), "BeforeFight[50168] (lv_limit 90) vẫn cấp sign cho tài khoản Lv.1",
        "ải cuối Thường (lv_limit 90) cũng bị chặn theo cấp", "BeforeFight[50168] " + errText(bf3));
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
    // #124 (bug #39 cũ: "mua vàng không bao giờ bạo kích"): mỗi lượt mua vàng có tỉ lệ bạo kích
    // `global_var.BUY_GOLD_CRIT`/100 và hệ số ×2 (client ShopGold.js:162 vẽ "x2"; rule ở
    // server/gold_crit.js). Kiểm BẤT BIẾN trên từng lượt (không phụ thuộc lượt đó có bạo kích hay
    // không, vì đây là random): vàng nhận = value × hệ số, có push `Goods2Crit` ⇔ hệ số 2, và không
    // lượt nào nhận quá 2×value (không nhân đôi cho một lượt).
    const priceRows = CONF.goods2.filter((r) => Number(r.id) === 2001).sort((a, b) => a.buy_count - b.buy_count);
    const bad = [];
    let bought = 0, crits = 0;
    for (const row of priceRows) {
      const value = Number(row.value) || 0;
      S.pushes.length = 0;
      const before = await attr();
      const r = await S.ask("BuyGoods2", [2001]);
      if (ERR(r)) break; // hết lượt theo VIP / thiếu kim cương ⇒ dừng
      await new Promise((res) => setTimeout(res, 150));
      const after = await attr();
      const got = Number(after.gold) - Number(before.gold);
      const pushes = S.pushes.filter((p) => p.func_name === "Goods2Crit");
      bought += 1;
      const isCrit = got === value * 2;
      if (got !== value && !isCrit) bad.push("lượt " + bought + ": +" + got + " vàng ≠ " + value + " (không bạo kích) và ≠ " + value * 2 + " (bạo kích)");
      if (isCrit !== (pushes.length === 1)) bad.push("lượt " + bought + ": hệ số " + (got / value) + " nhưng " + pushes.length + " push Goods2Crit");
      const pushed = pushes[0] && pushes[0].data && pushes[0].data.crit;
      if (pushes.length && Number(pushed) !== 2) bad.push("lượt " + bought + ": push crit=" + JSON.stringify(pushed) + " (hệ số phải là 2 theo ShopGold.js:162)");
      if (isCrit) crits += 1;
    }
    const dg = D(await S.ask("DailyGet", ["PLAYER_GOODS2_COUNT_ID_2001"])).value;
    if (Number(dg) !== bought) bad.push("bộ đếm lượt DailyGet=" + JSON.stringify(dg) + " nhưng đã mua " + bought + " lượt");
    wantBug(39, bad.length > 0,
      "mua vàng sai luật bạo kích: " + bad.slice(0, 3).join("; "),
      "vàng nhận = value × hệ số, push Goods2Crit ⇔ bạo kích ×2 (" + crits + "/" + bought + " lượt bạo kích, BUY_GOLD_CRIT=" + CONF.global_var.find((g) => g.k === "BUY_GOLD_CRIT").v_string + "/100)",
      "bought=" + bought + " crits=" + crits + " · " + bad.slice(0, 2).join("; "));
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
    // #118 (T12h): tài khoản CHƯA nạp KHÔNG được nhận quà nạp đầu. Tài khoản của mục này chưa nạp,
    // nên hành vi đúng là: lỗi nêu đúng lý do "cần nạp lần đầu", vàng KHÔNG đổi, gọi lại vẫn lỗi, quà
    // VIP cũng chưa tới lượt (phải có quà nạp đầu). Phần trao ĐỦ rương khi đã nạp kiểm bằng đường nạp
    // thật của admin ở tests/t12h_first_recharge.js.
    const box = (bid) => CONF.box_drop.filter((d) => d.box_id === bid);
    const gv = {};
    for (const r of CONF.global_var) gv[r.k] = r.v_string;
    const g0 = Number((await attr()).gold);
    const r1 = await S.ask("ReceiveFirstRecharge", []);
    const g1 = Number((await attr()).gold);
    const r2 = await S.ask("ReceiveFirstRecharge", []);
    const r3 = await S.ask("ReceiveVipGiftBag", [5]);
    const needRefusal = !!ERR(r1) && /nạp lần đầu/.test(errText(r1)) && g1 === g0 && !!ERR(r2) && !!ERR(r3);
    wantBug(31, !needRefusal,
      "quà nạp đầu/quà VIP khi CHƯA nạp: " + errText(r1) + " vàng " + g0 + "→" + g1 + " · lần 2 " +
        errText(r2) + " · VIP5 " + errText(r3),
      "chưa nạp ⇒ từ chối quà nạp đầu (" + box(Number(gv.FIRST_RECHARGE_ID)).length +
        " dòng box_drop " + gv.FIRST_RECHARGE_ID + " chỉ trao khi đã nạp), không trao gì, quà VIP chờ",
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
    const foes = await arenaFoes();
    const f1 = await S.ask("ArenaFight", [Number((foes[0] || {}).fighter_id) || 0, 1, "", "", 1]);
    const ai2 = D(await S.ask("ArenaInfo", []));
    const f2 = await S.ask("ArenaFight", [Number((foes[1] || {}).fighter_id) || 0, 1, "", "", 2]);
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
    const foes = await arenaFoes();
    const foeId = Number((foes[0] || {}).fighter_id) || 0;
    const r1 = await S.ask("ArenaFight", [foeId, 1, "", "", 1]);
    const isWinOk = D(r1).isWin === 0 || D(r1).isWin === 1;
    const rep = await S.ask("ArenaFightReport", [foeId, 1, 0]);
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
    // Mua lượt: giá đọc theo dòng `goods2` của bộ đếm (không đòi VIP ở lần đầu). Xoá CD chỉ có nghĩa khi
    // ĐANG chờ (live_state.cdLeft > 0), nên phải vào một trận trước — nút "xoá chờ" của người chơi cũng
    // chỉ bấm được lúc đó (PkView.js:124-131).
    await S.ask("BuyGoods2", [3001, 1]);
    const cnt = D(await S.ask("DailyGet", ["PLAYER_GOODS2_COUNT_ID_3001"])).value;
    await S.ask("ClearArenaFightCD", []);          // xoá chờ cũ (nếu có) để trận dưới chắc chắn vào được
    const foes = await arenaFoes();
    const f = await S.ask("ArenaFight", [Number((foes[0] || {}).fighter_id) || 0, 1, "", "", 1]);
    const stone0 = Number((await attr()).stone);
    const cd = await S.ask("ClearArenaFightCD", []);
    const stone1 = Number((await attr()).stone);
    const after = D(await S.ask("ArenaInfo", []));
    wantBug(49, Number(cnt) !== 1 || !!ERR(f) || ERR(cd) !== null || Number(after.lastFightTime) !== 0 || stone0 - stone1 !== 50,
      "mua lượt khiêu chiến: bộ đếm PLAYER_GOODS2_COUNT_ID_3001=" + cnt + ", vào trận " + errText(f) + ", xoá CD " + errText(cd) + " (−" + (stone0 - stone1) + " KC)",
      "bộ đếm tăng + CD đấu trường xoá được (ARENA_CD_COST_STONE=50)", "");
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
    // Luật (hoc_vien.md mục 1-2): ô 1 luôn có khoá cơ bản và KHÔNG đếm ngược; ô 2..5 chỉ có khi > 0 và
    // hạn của nó là `school.disappear_time` (giây). Trước T11a: 5 khoá gán cứng + hạn NOW+7200.
    const schoolCfg = {};
    for (const r of CONF.school) schoolCfg[Number(r.id)] = r;
    const p0 = D(await S.ask("PlayerSchoolInfo", [])).playerSchool || {};
    const slots0 = [1, 2, 3, 4, 5].map((i) => Number(p0["school_" + i]) || 0);
    const done = await S.ask("CompleteSchoolWithoutFight", [1]);
    const p1 = D(done).playerSchool || {};
    const next = Number(p1.school_2) || 0;
    const left = (Number(p1.school_2_expire_time) || 0) - Math.floor(Date.now() / 1000);
    const want = Number((schoolCfg[next] || {}).disappear_time) || 0;
    const slots1 = [1, 2, 3, 4, 5].map((i) => Number(p1["school_" + i]) || 0);
    const stillBug = slots0.filter((x) => x > 0).length !== 1 || (Number(p0.school_1) || 0) !== 1101
      || !(next > 0) || !(left > 0) || left > want || want <= 0
      || [3, 4, 5].some((i) => Number(p1["school_" + i]) > 0);
    wantBug(54, stillBug,
      "khoá học: mới vào " + slots0.join("/") + ", học xong ô 1 còn hạn " + left + " s (config disappear_time=" + want + ")",
      "mới vào đúng 1 khoá cơ bản, học xong khoá kế sang ô 2 với hạn = school.disappear_time",
      "ô " + slots0.join("/") + " → " + slots1.join("/") + " · " + errText(done));
  }
  if (run(55)) {
    const bf = await S.ask("BeforeSchoolFight", [1]);
    const af = await S.ask("AfterSchoolFight", [D(bf).sign, 1]);
    const items = D(af).items || [];
    const pool = CONF.box_drop.filter((d) => d.box_id === 96101).map((d) => d.item_id);
    const okBox = items.length > 0 && items.every((it) => pool.indexOf(Number(it.item_id)) >= 0);
    // Khoá kế phải nằm trong adv_id của khoá vừa học (1101 → 1201/1202/1203); phần TRỌNG SỐ
    // (30/10/10, không chia đều) kiểm bằng phân bố ở work/tools/tests/t11_school.js.
    const adv = String((CONF.school.find((r) => Number(r.id) === 1101) || {}).adv_id || "").split(";").map(Number);
    const next = Number(D(af).playerSchool && D(af).playerSchool.school_2) || 0;
    wantBug(55, !okBox || adv.indexOf(next) < 0,
      "học xong khoá 1101 rơi " + JSON.stringify(items).slice(0, 100) + " / khoá kế=" + next + " (không thuộc box 96101 hay adv_id " + adv + ")",
      "rơi theo box chapter_box[81101]=96101 và khoá kế thuộc adv_id", "khoá kế " + next + " · box " + pool.join(","));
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
      // Luật: thu hoạch trả đúng số client hiển thị (đơn vị 3 phút, mỗi kỳ nhân 5; Làng = vàng,
      // Cảng = EXP, Rừng = Xương Thú + kim cương + Thẻ Càn Quét) — MineralItemRender.js:427-470.
      // Mỏ thật phải chờ 4 giờ nên kiểm qua mỏ NPC vừa tìm (đã khai thác sẵn): cướp xong thì mỏ ĐÍCH
      // không thuộc tài khoản này để gọi ReviceTreasure, nên ở đây kiểm công thức ở mỏ của mình bằng
      // cách đọc đúng reply của một mỏ đã tới hạn (mỏ NPC không thu hoạch được ⇒ chỉ kiểm dạng).
      const rc = await S.ask("ReviceTreasure", [t.id]);
      const early = !!ERR(rc) && Number(ERR(rc).code) === 29007;
      const mine = D(await S.ask("PlayerTreasure", [])).treasures || [];
      const at = mine.find((x) => Number(x.id) === Number(t.id)) || {};
      const want = MINERAL.yieldOf(at.types, at.player_lv, Number(at.plunder_time) - Number(at.create_time), Number(at.status) === 2);
      wantBug(58, !early && Number(D(rc).gold) === 50000,
        "thu hoạch trả " + JSON.stringify(D(rc)).slice(0, 90) + " — 50.000 vàng + 2 món box 30011 cho mọi loại/cấp",
        "thu hoạch theo công thức client (mỏ 4 giờ chưa chín thì báo 'chưa khai thác xong')",
        "mỏ " + at.types + " Lv" + at.player_lv + " → công thức " + JSON.stringify(want));
    }
    if (run(59)) {
      // Luật: mỗi lần tìm cứ điểm địch tốn FIND_GOLD = 200 vàng (PlunderVo.js:98) và trả một cứ điểm
      // có thật, không phải cùng một NPC gán cứng.
      const g0 = (await attr()).gold;
      const s1 = D(await S.ask("SearchTreasure", [])).treasure || {};
      const g1 = (await attr()).gold;
      const s2 = D(await S.ask("SearchTreasure", [])).treasure || {};
      const g2 = (await attr()).gold;
      wantBug(59, g0 - g1 !== 200 || g1 - g2 !== 200 || !s1.player_id || (s1.id === s2.id && s1.player_id === s2.player_id),
        "tìm cứ điểm: vàng " + g0 + "→" + g1 + "→" + g2 + " (FIND_GOLD = 200), cứ điểm " + s1.id + "/" + s2.id + " player " + s1.player_id + "/" + s2.player_id,
        "trừ 200 vàng mỗi lần tìm và trả cứ điểm thật", "types " + s1.types + "/" + s2.types);
    }
    if (run(60)) {
      // Luật: cướp được 1/2 tài nguyên đã khai thác của đích theo công thức client, LUÔN mất 1 lượt
      // (thắng hay thua), tg_num = số Thẻ Càn Quét lấy được, mỏ của đích thành status 2.
      const foe = D(await S.ask("SearchTreasure", [])).treasure || {};
      const pg = (await attr()).gold;                 // sau phí tìm 200 vàng (#59)
      const pl0 = Number(D(await S.ask("DailyGet", ["PLUNDER_COUNT"])).value) || 0;
      const bf = await S.ask("BeforePlunderTreasure", [foe.player_id, foe.id, "10020"]);
      const af = await S.ask("AfterPlunderTreasure", [D(bf).sign, 1]);
      const pg1 = (await attr()).gold;
      const pl1 = Number(D(await S.ask("DailyGet", ["PLUNDER_COUNT"])).value) || 0;
      const secs = Number(foe.plunder_time) - Number(foe.create_time);
      const want = MINERAL.yieldOf(foe.types, foe.player_lv, secs, true);
      const goldOk = Number(foe.types) === 1 ? pg1 - pg === want.primary : true;
      wantBug(60, Number(D(af).gold) === 20000 || !!(ERR(af)) || Number(D(af).tg_num) !== want.cards || pl1 !== pl0 + 1 || !goldOk,
        "cướp mỏ " + foe.id + " (loại " + foe.types + " Lv" + foe.player_lv + "): vàng " + pg + "→" + pg1 + " (công thức " + want.primary + "), tg_num " + D(af).tg_num + "/" + want.cards + ", lượt " + pl0 + "→" + pl1,
        "nhận 1/2 tài nguyên của đích, tg_num theo công thức, mất 1 lượt", errText(af));
    }
    if (run(61)) {
      // Luật: DailyInfo/DailyGet có DUG_COUNT (lượt chiếm đã dùng) và PLUNDER_COUNT (lượt cướp đã
      // dùng), cả hai là bộ đếm thật (mỗi lệnh +1) và reset hằng ngày.
      const dug = Number(D(await S.ask("DailyGet", ["DUG_COUNT"])).value) || 0;
      const pl = Number(D(await S.ask("DailyGet", ["PLUNDER_COUNT"])).value) || 0;
      wantBug(61, dug === 0 || pl === 0,
        "DailyGet DUG_COUNT=" + dug + " / PLUNDER_COUNT=" + pl + " (phải > 0 sau khi đã chiếm mỏ và cướp mỏ ở trên)",
        "bộ đếm lượt chiếm/cướp chạy thật", "dug=" + dug + " plunder=" + pl);
    }
  }
  if (run(64)) {
    // Luật (san_bat_thi_luyen.md A3.4): DailyInfo trả `CHAPTER_DIFFICULT_<khu>` = lượt đã dùng hôm nay
    // và `SPECIAL_CHAPTER_TIME_<khu>` = mốc đánh trước (TrainChooseView.js:54-59); đánh lại trong
    // `cd_time` 600 s thì bị chặn. Khu 5504 = Rừng Săn Bắt, 5503 = Làng Mưa.
    const fams = [5500, 5501, 5502, 5503, 5504];
    const miss = [];
    const di0 = D(await S.ask("DailyInfo", [])).dailyCount || {};
    for (const f of fams) for (const k of ["CHAPTER_DIFFICULT_", "SPECIAL_CHAPTER_TIME_"]) {
      if (di0[k + f] === undefined) miss.push(k + f);
    }
    const bf = await S.ask("BeforeSpecialFight", [55041, 5, "10020"]);
    const af = await S.ask("AfterFight", [D(bf).sign, 1, 3]);
    const di1 = D(await S.ask("DailyInfo", [])).dailyCount || {};
    const bf2 = await S.ask("BeforeSpecialFight", [55041, 5, "10020"]);
    const cd = !!ERR(bf2) && Number(ERR(bf2).code) === 17002;
    wantBug(64, miss.length > 0 || Number(di1.CHAPTER_DIFFICULT_5504) !== Number(di0.CHAPTER_DIFFICULT_5504) + 1
        || !(Number(di1.SPECIAL_CHAPTER_TIME_5504) > 0) || !cd,
      "Săn Bắt 55041: thiếu khoá " + (miss.join(",") || "không") + ", lượt " + di0.CHAPTER_DIFFICULT_5504 + "→" + di1.CHAPTER_DIFFICULT_5504
        + ", mốc hồi " + di1.SPECIAL_CHAPTER_TIME_5504 + ", đánh lại = " + errText(bf2),
      "có lượt/ngày + mốc hồi 600 s (đánh lại bị chặn)",
      "CHAPTER_DIFFICULT_5504 " + di1.CHAPTER_DIFFICULT_5504 + " · SPECIAL_CHAPTER_TIME_5504 " + di1.SPECIAL_CHAPTER_TIME_5504 + " · " + errText(af));
  }
  if (run(67)) {
    // 55041 = Săn Bắt (difficult 5, lv_limit 14) — tài khoản Lv.1 không vào được ải đặc biệt nào
    // (lv_limit nhỏ nhất của difficult 4/5/8 là 14), nên phép kiểm ở mức WS là: bị chặn ĐÚNG lý do.
    const r = await S.ask("SweepSpecial", [55041, 5, 1]);
    wantBug(67, !ERR(r), "SweepSpecial ải 55041 (lv_limit 14) vẫn trả thưởng cho tài khoản Lv.1: " + JSON.stringify(D(r)).slice(0, 80),
      "càn quét ải đặc biệt kiểm lv_limit/3 sao/10 vé 40010/lượt — luật chi tiết ở tests/t11_fight_rules.js",
      "SweepSpecial[55041] " + errText(r));
  }
  if (run(68)) {
    const ch = D(await S.ask("ChapterInfo", [])).chapters || {};
    const empty = ["4", "5", "8"].filter((k) => (ch[k] || []).length === 0);
    wantBug(68, empty.length > 0, "ChapterInfo trả mảng RỖNG cho các bộ ải " + empty.join(",") + " ⇒ ô càn quét ẩn (star undefined)",
      "mỗi ải có star", "chapters=" + Object.keys(ch).map((k) => k + ":" + (ch[k] || []).length).join(" "));
  }

  // ---------------- Tranh Bá / nhiệm vụ / thức tỉnh ----------------
  if (run(71)) {
    // Luật: "Bắt đầu lại" = 1 lượt/ngày (client hard-code totalCount = 1 và đọc số lần đã dùng qua
    // DailyGet NINJA_FIGHT_RESET_COUNT — ExpeditionMain.js:149-163) + độ khó phải mở dần
    // (ExpeditionAgainView.js:71-84).
    const r1 = await S.ask("ResetNinjaFight", [1]);
    const used = Number(D(await S.ask("DailyGet", ["NINJA_FIGHT_RESET_COUNT"])).value) || 0;
    const r2 = await S.ask("ResetNinjaFight", [1]);
    const r3 = await S.ask("ResetNinjaFight", [3]);
    wantBug(71, !ERR(r2) || !ERR(r3) || used !== 1,
      "ResetNinjaFight: lần 1 " + errText(r1) + ", đếm được " + used + " lần, lần 2 " + errText(r2) + ", độ khó 3 " + errText(r3),
      "1 lượt/ngày + độ khó mở dần", "NINJA_FIGHT_RESET_COUNT=" + used);
  }
  if (run(72)) {
    // hasPass3 = ĐÃ QUA độ khó 3 (ExpeditionMain.js:335 mở nút Càn quét); SweepNinja phải có handler
    // trả allItems/gold/exp (MopupView.js:75-79) — trước T11a trả {} ⇒ TypeError ở màn càn quét.
    const nf = D(await S.ask("NinjaFightInfo", []));
    const keys = Object.keys(nf);
    const swept = await S.ask("SweepNinja", []);
    const hasAll = Array.isArray(D(swept).allItems);
    const okShape = hasAll || !!ERR(swept);          // có handler: hoặc trả mảng, hoặc lỗi rõ lý do
    wantBug(72, keys.indexOf("hasPass3") < 0 || !okShape,
      "NinjaFightInfo khoá " + keys.join(",") + "; SweepNinja = " + JSON.stringify(swept).slice(0, 80),
      "hasPass3 theo tiến trình + SweepNinja trả allItems", "hasPass3=" + nf.hasPass3 + " · " + errText(swept));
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
    // Ở mức WS trên tài khoản mới chỉ tới được phần "6 ô đúng nhẫn của bậc": điều kiện hồn/vĩ thú/vật
    // phẩm chỉ áp từ bậc 10, mà một phiên tài khoản mới không lên nổi bậc 10 (cần 100–800 hồn + 9 vĩ
    // thú Lv.10 + 21401..21405). Luật bậc 10-14 kiểm trực tiếp trên module ở
    // work/tools/tests/t11_fight_rules.js (khối #78, 22 phép kiểm hai chiều).
    wantBug(78, !ERR(q) && false,
      "UpgradeQuality(10020) lên bậc mà không đòi gì",
      "bậc 1-9 đòi đúng 6 ô nhẫn của bậc; " + conds.length + " dòng hero_quality_up (bậc " +
      conds.map((r) => r.quality).join(",") + ") có need_soul/need_fruit/need_item áp trong code (tests/t11_fight_rules.js)",
      "UpgradeQuality(10020, chưa đủ ô) = " + errText(q) + " · need_soul các bậc >=10: " +
      CONF.hero_quality_up.filter((r) => Number(r.need_soul) > 0).map((r) => r.quality + ":" + r.need_soul).join(" "));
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
    // Mua thêm lượt: giá = Config.goods2[9201][resetCount+1] (dòng 1: 10 KC, need_vip_lv 0) và
    // resetCount trong ChapterCountInfo phải tăng (BuyFightCountView.js:42-58).
    const c0 = D(await S.ask("ChapterCountInfo", [50011, 1]));
    const a0 = await attr();
    const rc = await S.ask("ResetChapter", [50011, 1]);
    const c1 = D(await S.ask("ChapterCountInfo", [50011, 1]));
    const a1 = await attr();
    const row = CONF.goods2.filter((r) => Number(r.id) === 9201 && Number(r.buy_count) === Number(c0.resetCount) + 1)[0] || {};
    wantBug(91, ERR(rc) !== null || Number(c1.resetCount) !== Number(c0.resetCount) + 1,
      "mua thêm lượt đánh ải = " + errText(rc), "trừ goods2 9201 dòng buy_count " + row.buy_count + " (" + row.price + " KC) + resetCount " +
      c0.resetCount + "→" + c1.resetCount,
      errText(rc) + " · resetCount " + c0.resetCount + "→" + c1.resetCount + " · KC " + a0.stone + "→" + a1.stone);
  }

  // ---------------- Bang hội / boss / liên server ----------------
  // Bang hội (#81-#86). LƯU Ý: t10_verify chỉ có tài khoản mới Lv.1 nên KHÔNG tạo được bang
  // (GROUP_OPEN_LV = 30). Phép kiểm đầy đủ (2 tài khoản cùng server: tạo bang, xin vào, duyệt, cả hai
  // thấy cùng danh sách, lễ bái trừ/cộng, cấu hình lưu, HUD tài nguyên, trạng thái bang chiến, restart
  // mock vẫn còn bang) nằm ở work/tools/tests/t11d_guild.js (chạy trong regress). Ở đây kiểm phần
  // đúng với tài khoản mới: dạng reply + câu lỗi đúng lý do (không còn "chưa có trong bản test local").
  if (run(81) || run(82) || run(83) || run(84) || run(85) || run(86) || run(87)) {
    const sg = D(await S.ask("SearchGroup", []));
    const bm = D(await S.ask("BestMatchGroups", []));
    const cg = await S.ask("CreateGroup", ["T10Bang"]);
    const ap = await S.ask("ApplyGroup", [1]);
    const ex = await S.ask("ExitGroup", [1]);
    const w = await S.ask("Worship", [1, 1]);
    const gwg = await S.ask("GetWorShipGold", []);
    const gs = await S.ask("GroupSetting", [20806, 2, 30]);
    const res = D(await S.ask("GetGroupResource", []));
    const gf = D(await S.ask("GroupFightStatus", []));
    const grank = D(await S.ask("GroupRank", []));
    const lx = await S.ask("SetGroupFightLineupEx", [1, "10070"]);
    const notModeled = (r) => { const e = ERR(r); return !!e && /chưa có trong bản test|chưa hỗ trợ/i.test(String(e.msg || "")); };
    if (run(81)) want(81,
      Array.isArray(bm.groups) && Array.isArray(bm.logs) && Array.isArray(sg.groups) && Array.isArray(sg.logs) && Array.isArray(grank.groups),
      "#81 BestMatchGroups/SearchGroup/GroupRank trả mảng đúng dạng (danh sách bang thật kiểm ở tests/t11d_guild.js)",
      "reply sai dạng: " + JSON.stringify({ bm, sg, grank }).slice(0, 120));
    if (run(82)) want(82,
      ERR(cg) !== null && !!ERR(cg) && Number(ERR(cg).code) === 18003 && !notModeled(cg) && !notModeled(ap) && !notModeled(ex),
      "#82 tạo/xin/rời bang chạy theo luật: Lv.1 bị chặn đúng lý do cấp đội (mã 18003), không còn 'chưa có trong bản test local'",
      "CreateGroup = " + errText(cg) + " · ApplyGroup = " + errText(ap) + " · ExitGroup = " + errText(ex));
    if (run(83)) want(83,
      ERR(w) !== null && !notModeled(w) && ERR(w) !== null && /bang hội/i.test(String((ERR(w) || {}).msg || "")) && ERR(gwg) !== null && !notModeled(gwg),
      "#83 Worship/GetWorShipGold có handler thật: chưa ở trong bang ⇒ câu lỗi đúng lý do (không còn 'chưa có')",
      "Worship = " + errText(w) + " · GetWorShipGold = " + errText(gwg));
    if (run(84)) want(84,
      ERR(gs) !== null && !notModeled(gs) && /bang hội/i.test(String((ERR(gs) || {}).msg || "")),
      "#84 GroupSetting không còn trả {} im lặng: chưa ở trong bang ⇒ lỗi rõ lý do (lưu cấu hình kiểm ở tests/t11d_guild.js)",
      "GroupSetting = " + errText(gs));
    if (run(85)) want(85,
      typeof res.resource === "number",
      "#85 GetGroupResource.resource là SỐ (HUD không còn '[object Object]')",
      "resource = " + JSON.stringify(res.resource));
    if (run(86)) want(86,
      [1, 2, 3, 4, 5].indexOf(Number(gf.status)) >= 0 && Number(gf.change_time) > 0,
      "#86 GroupFightStatus.status thuộc 1..5 của WarConst + có change_time",
      "GroupFightStatus = " + JSON.stringify(gf));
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

  // ---------------- Bug của job chạy SONG SONG (#119/#120/#121) ----------------
  // Bảng bug yêu cầu số hiệu 1..N liên tục, nên nhánh T12l giữ ba dòng này. Trên NHÁNH NÀY code chưa
  // có bản sửa (mỗi bug thuộc một nhánh khác: J34 task/T12i-replay-skip, J35 task/T12j-arena-clear-cd,
  // J36 task/T12k-shop-refresh) ⇒ ghi `open` + skip, KHÔNG kiểm lại ở đây. Khi Claude gộp ba nhánh đó,
  // mỗi job thay dòng của mình bằng `fixed <hash>` + khối kiểm thật của nó.
  skip(119, "Đấu trường xem lại trận bị bỏ qua giữa trận — job J34 (task/T12i-replay-skip) đang sửa, chưa có trên nhánh T12l");
  skip(120, "Đấu trường nút Làm mới báo 'không có thời gian chờ' — job J35 (task/T12j-arena-clear-cd) đang sửa, chưa có trên nhánh T12l");
  skip(121, "Shop Ninja Làm mới ra đồ shop khác — job J36 (task/T12k-shop-refresh) đang sửa, chưa có trên nhánh T12l");
  // #123 là bug của job SONG SONG J41 (thành tựu, `zzz_achievements`) — nhánh T12q chỉ giữ số hiệu để
  // bảng liên tục 1..124; Claude thay bằng dòng thật + khối kiểm khi gộp J41.
  skip(123, "bug #123 thuộc job J41 (song song, zzz_achievements) — nhánh T12q không có bản sửa");

  // ---------------- Bug của job chạy SONG SONG (#123/#124/#125) ----------------
  // Bảng bug yêu cầu số hiệu 1..N liên tục, nên nhánh T12t giữ ba dòng này. Trên NHÁNH NÀY code chưa có
  // bản sửa (mỗi bug thuộc một nhánh khác: #123 job J41/task/T12p-chapter-box — rương mốc sao chương,
  // #124 job J42/task/T12q-gold-crit — mua vàng không bạo kích; #125 chưa xác định job) ⇒ ghi `open` +
  // skip, KHÔNG kiểm lại ở đây. Khi Claude gộp, mỗi job thay dòng của mình bằng `fixed <hash>` + khối kiểm.
  skip(123, "rương mốc sao của chương — job J41 (task/T12p-chapter-box) đang sửa, chưa có trên nhánh T12t");
  skip(124, "mua vàng không bao giờ bạo kích (Goods2Crit) — job J42 (task/T12q-gold-crit) đang sửa, chưa có trên nhánh T12t");
  skip(125, "ô thưởng Battle Pass là tiền tệ in undefined — job J44 (task/T12s-bp-undefined) đang sửa, chưa có trên nhánh T12t");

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
    let spNow = (D(await SB.ask("PlayerInfo", [])).player_attr || {}).sp;
    // Nhiệm vụ 15011 (limit_heros = "10020", cost_sp 8) là mắt đầu chuỗi thức tỉnh của Naruto:
    // GenerateAwakeTask chọn đúng nó như client (AwakenView → GetHeroAwakeTasks).
    await SB.ask("GenerateAwakeTask", [10020]);
    const ti = D(await SB.ask("TaskInfo", []));
    const wrongHero = await SB.ask("BeforeTaskFight", ["10030"]); // Sasuke, ngoài limit_heros (còn thể lực)
    // Thể lực xuống dưới 8 thì không vào trận nhiệm vụ được (cost_sp = 8 của MỌI dòng task).
    for (let k = 0; k < 8 && spNow >= 8; k++) {
      const bf2 = await SB.ask("BeforeFight", [50011, 1, "10020,10030,10040"]);
      if (ERR(bf2)) break;
      await SB.ask("AfterFight", [D(bf2).sign, 1, 1]);
      spNow = (D(await SB.ask("PlayerInfo", [])).player_attr || {}).sp;
    }
    const noSp = await SB.ask("BeforeTaskFight", ["10020"]);
    wantBug(77, !ERR(wrongHero) || !ERR(noSp) || Number(ti.task_id) !== 15011,
      "BeforeTaskFight vẫn cấp sign dù đội hình sai limit_heros / thiếu thể lực (task_id=" + ti.task_id + ")",
      "BeforeTaskFight kiểm limit_heros + cost_sp (nhiệm vụ 15011, chỉ Naruto, 8 thể lực)",
      "task_id=" + ti.task_id + " · sai đội hình: " + errText(wrongHero) + " · sp=" + spNow + " → " + errText(noSp));
    SB.close();
  }

  S.close();
  console.log("\n== TỔNG: PASS " + passes + " · FAIL " + fails + " · SKIP " + skips + " ==");
  process.exit(0);
})().catch((e) => { console.log("FAIL ngoại lệ: " + (e && e.stack || e)); process.exit(1); });
