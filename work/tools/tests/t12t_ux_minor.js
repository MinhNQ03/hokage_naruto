// T12t — 2 lỗi UX nhỏ phát hiện khi CLICK kiểm 1.0.3 (#126, #127).
//
// #126 (Đấu trường): ⏸ → "Thoát chiến đấu" lần 1 KHÔNG thoát vì popup "Thăng cấp đội" hiện ĐÈ lên panel
//   tạm dừng và nuốt luôn cú bấm (popup đặt `bgTouch` phủ toàn màn) ⇒ phải bấm lần 2.
// #127 (Vòng quay): mục "Quy tắc" TRỐNG — client chỉ lấy nội dung từ `basic.descble` của SERVER (phần sau
//   dấu "$"/"%"); mock gửi một câu không có dấu phân cách nên khung tiêu đề vẫn được vẽ mà nội dung rỗng.
//
// LOẠI LỖI (LESSONS "Sửa theo LOẠI lỗi"): "Một popup/khối chữ của client được quyết định bởi dữ liệu
// THIẾU hoặc bởi cờ trạng thái SAI, nên nó hiện ra ĐÈ lên màn đang dùng (nuốt cú bấm) hoặc hiện ra RỖNG."
//   Tầng 1 — điều kiện hiện popup lên cấp (Player.js): chỉ xét cờ `isFighting` (chỉ PvE bật) thay vì
//           "đang ở cảnh trận" ⇒ trận Đấu trường (không bật cờ) hiện popup ngay giữa trận. GỐC của #126.
//   Tầng 2 — khối "Quy tắc" của LotteryView: luôn vẽ tiêu đề + khung, nội dung lấy từ dữ liệu server
//           (`descble`), không phân biệt "không có nội dung". GỐC của #127.
//   Tầng 3 — cùng họ trong CÙNG màn quay: băng tiêu đề đọc `basic.name.split(";")[1]`, mock gửi tên
//           không có ";" ⇒ băng tiêu đề cũng TRỐNG. Sửa ở server: tên = tiêu đề sự kiện của chính nó.
//
// Cách kiểm (chạy CODE THẬT của client, không chép lại logic):
//   A. Player.js: chạy nguyên văn listener `PlayerAttr` + `inFightScene` + `showPendingLevelUp` với stub
//      4 cảnh: (1) isFighting (PvE), (2) cảnh FightScene mà cờ isFighting = false (Đấu trường — ca lỗi),
//      (3) ReplayScene, (4) màn làng. Popup CHỈ được dựng ở cảnh 4; 3 cảnh kia phải hoãn (pendingLevelUp)
//      rồi hiện khi vào làng. Đối chứng âm: bản Player.js TRƯỚC khi sửa phải FAIL ở cảnh 2/3.
//   B. LotteryView: chạy nguyên văn `initLayer` với stub, đếm số lần vẽ nhãn `lottery_label_rules` và số
//      ScrollView "Quy tắc" cho 3 kiểu `descble` (mock hiện tại / có luật / rỗng) + chạy `ruleText`.
//      Đối chứng âm: bản LotteryView TRƯỚC khi sửa luôn vẽ khung (kể cả khi rỗng) ⇒ FAIL.
//   C. Server (WS thật): LuckyInfo → mọi vòng quay có `name` dạng "tên;phụ đề" đúng bằng tiêu đề sự kiện
//      của chính nó (data/events.json) và vế sau KHÔNG rỗng (nếu không thì băng tiêu đề trống).
//
// Cách chạy tay: PGDATABASE=ninja_test node work/tools/tests/t12t_ux_minor.js
// Trong regress: cổng/schema suy ra từ MOCK_PORT qua work/tools/ports.js (schema t<MOCK_PORT>_t12t).
const path = require("path");
const cp = require("child_process");
const fs = require("fs");
const PORTS = require("../ports");

const SCHEMA = process.env.T12T_SCHEMA || PORTS.schema("t12t");
process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness } = require("../t7b_harness");

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(71, "T12T_MOCK_PORT") });

const CLIENT = path.join(__dirname, "../../client/src");
const PLAYER_FILE = path.join(CLIENT, "baseModel/Player.js");
const LOTTERY_FILE = path.join(CLIENT, "modules/lottery/LotteryView.js");
// Commit master TRƯỚC khi sửa #126/#127 — đối chứng âm (phải bị bắt).
const BEFORE_FIX = "ee438f2d";

const read = (f) => fs.readFileSync(f, "utf8");
const atCommit = (rev, rel) => cp.execFileSync("git", ["-C", path.join(__dirname, "../../.."), "show", rev + ":" + rel], { encoding: "utf8", maxBuffer: 1 << 26 });

// Cắt thân một hàm từ `startMarker` (vd "PlayerAttr, function(cmd, data) {") tới dấu } cân bằng.
function bodyAfter(src, marker) {
  const i = src.indexOf(marker);
  if (i < 0) return null;
  const open = src.indexOf("{", i + marker.length - 1);
  if (open < 0) return null;
  let depth = 0;
  for (let j = open; j < src.length; j += 1) {
    if (src[j] === "{") depth += 1;
    else if (src[j] === "}") { depth -= 1; if (!depth) return src.slice(open + 1, j); }
  }
  return null;
}

function check(name, cond, detail) {
  if (cond) { H.pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { H.fail += 1; H.failures.push(name); console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
}
const info = (m) => console.log("      " + m);

// ---------------------------------------------------------------- A. #126 — Player.js (code thật)
// Dựng một "game player" giả dùng NGUYÊN VĂN thân hàm lấy từ file nguồn: listener PlayerAttr,
// inFightScene, showPendingLevelUp, toGuide. Trả kết quả từng ca.
function runPlayerAttr(playerSrc, opts) {
  const o = opts || {};
  const FightScene = function FightScene() {};
  const ReplayScene = function ReplayScene() {};
  // Cảnh đang chạy: instance của lớp trên (ca trong trận) hoặc object thường (màn làng).
  const kind = o.scene || "village";   // "fight" | "replay" | "village" — dựng bằng CHÍNH lớp stub ở đây
  const scene = kind === "fight" ? new FightScene() : kind === "replay" ? new ReplayScene() : { kind: "village" };
  scene.added = [];
  scene.addChild = function (n, z) { this.added.push({ node: n, z: z }); };

  const popups = [];   // TeamLevelUpView được dựng
  const events = [];   // dispatchEvent
  function TeamLevelUpView(lv, sp) { this.kind = "TeamLevelUpView"; this.lv = lv; this.sp = sp; popups.push(this); }
  const gameGuide = { onGuideToElite() {}, onGuideToHero() {}, onGuideToForest() {}, onGuideToFriendship() {}, onGuideToTrials() {}, onGuideToNinjaFight() {} };
  const cc = { director: { getRunningScene: () => scene } };
  const EventDispatcher = { shared: () => ({ dispatchEvent: (e) => events.push(e), addListener() {}, removeListenerByDelgate() {} }) };
  const pkgReader = { getPkgError: () => 0 };
  const Cache = { isUseSdk: false };
  const SdkManager = { instance: () => ({ sendLevelUpInfo() {} }) };
  const EventConst = { updateTeamLevel: "updateTeamLevel" };
  const SVRCMD = { PlayerAttr: "PlayerAttr" };
  const ConfigGlobalVar = new Proxy({}, { get: () => 0 });

  const player = {
    _last_lv: o.lastLv === undefined ? 25 : o.lastLv,
    _last_sp: 100,
    isFighting: !!o.isFighting,
    team_lv: o.teamLv === undefined ? 30 : o.teamLv,
    sp: 110,
    pendingLevelUp: null,
    levelCfg: () => ({ init_sp: 0 }),
    updatePlayer(data) { this.team_lv = data.team_lv; this.sp = data.sp; },
  };
  // Toàn bộ thân hàm lấy NGUYÊN VĂN từ file nguồn; tham số của new Function là môi trường stub.
  const runner = (marker, params, args, fallback) => {
    const body = bodyAfter(playerSrc, marker);
    if (body === null) {
      // Bản TRƯỚC khi sửa chưa có hàm này (vd inFightScene) ⇒ dùng hàm giả để chạy đúng code cũ.
      if (fallback) return fallback;
      throw new Error("không cắt được " + marker);
    }
    const outer = new Function(...params, "return (function(){" + body + "});");
    return function () { return outer(...args).call(this); };
  };
  player.toGuide = runner("toGuide : function() {", ["ConfigGlobalVar", "gameGuide"], [ConfigGlobalVar, gameGuide]);
  player.inFightScene = runner("inFightScene : function() {", ["cc", "FightScene", "ReplayScene"], [cc, FightScene, ReplayScene],
    () => false);   // bản cũ: không có inFightScene ⇒ luôn false (đúng hành vi cũ)
  player.showPendingLevelUp = runner("showPendingLevelUp : function() {", ["cc", "TeamLevelUpView", "gameGuide"], [cc, TeamLevelUpView, gameGuide]);

  const listener = bodyAfter(playerSrc, "addListener(SVRCMD.PlayerAttr, function(cmd, data) {");
  if (!listener) return { error: "không cắt được thân listener PlayerAttr trong " + PLAYER_FILE };

  const run = new Function("cmd", "data", "cc", "TeamLevelUpView", "EventDispatcher", "EventConst", "pkgReader",
    "Cache", "SdkManager", "ConfigGlobalVar", "gameGuide", "SVRCMD", "FightScene", "ReplayScene",
    "return (function(cmd, data){ " + listener + " }).call(this, cmd, data);");

  const fire = (lv) => run.call(player, "PlayerAttr", { data: { team_lv: lv, sp: 110 } }, cc, TeamLevelUpView,
    EventDispatcher, EventConst, pkgReader, Cache, SdkManager, ConfigGlobalVar, gameGuide, SVRCMD, FightScene, ReplayScene);
  fire(o.teamLv === undefined ? 30 : o.teamLv);
  const afterPacket = { popups: popups.length, pending: player.pendingLevelUp ? Object.assign({}, player.pendingLevelUp) : null, added: scene.added.length };

  // Rồi về làng: MainScene gọi showPendingLevelUp — popup phải hiện ở ĐÂY.
  player.showPendingLevelUp.call(player, cc, TeamLevelUpView, gameGuide);
  const afterVillage = { popups: popups.length, pending: player.pendingLevelUp, added: scene.added.length };
  return { afterPacket, afterVillage, events };
}

function partA() {
  const src = read(PLAYER_FILE);
  const oldSrc = atCommit(BEFORE_FIX, "work/client/src/baseModel/Player.js");

  console.log("\n== A. #126 — popup lên cấp KHÔNG được dựng khi đang ở cảnh trận");
  // (1) PvE: cờ isFighting = true (hành vi #108 đã có — không được hồi quy).
  const pve = runPlayerAttr(src, { isFighting: true, scene: "village" });
  check("A1 PvE (isFighting) hoãn popup, ghi pendingLevelUp 25→30",
    pve.afterPacket.popups === 0 && pve.afterPacket.pending && pve.afterPacket.pending.lv === 25,
    JSON.stringify(pve.afterPacket));
  check("A1b về làng: hiện đúng 1 popup, pending đã xoá",
    pve.afterVillage.popups === 1 && pve.afterVillage.pending === null, JSON.stringify(pve.afterVillage));

  // (2) CA LỖI #126: cảnh FightScene (Đấu trường) mà cờ isFighting = false.
  const arena = runPlayerAttr(src, { isFighting: false, scene: "fight" });
  check("A2 trận Đấu trường (FightScene, isFighting=false) KHÔNG dựng popup trên cảnh trận",
    arena.afterPacket.popups === 0 && arena.afterPacket.added === 0, JSON.stringify(arena.afterPacket));
  check("A2b trận Đấu trường: hoãn lại (pendingLevelUp) để hiện khi về làng",
    arena.afterPacket.pending && arena.afterPacket.pending.lv === 25, JSON.stringify(arena.afterPacket.pending));
  check("A2c về làng: đúng 1 popup lên cấp 25→30 hiện Ở LÀNG",
    arena.afterVillage.popups === 1 && arena.afterVillage.pending === null, JSON.stringify(arena.afterVillage));

  // (3) Xem lại trận (ReplayScene) — cùng lớp: không dựng popup trong cảnh phát lại.
  const replay = runPlayerAttr(src, { isFighting: false, scene: "replay" });
  check("A3 ReplayScene: hoãn popup, không dựng trên cảnh xem lại",
    replay.afterPacket.popups === 0 && replay.afterPacket.pending && replay.afterVillage.popups === 1,
    JSON.stringify(replay.afterPacket));

  // (4) Màn làng: giữ hành vi cũ — hiện ngay.
  const village = runPlayerAttr(src, { isFighting: false, scene: "village" });
  check("A4 màn làng: popup hiện NGAY (không đổi hành vi cũ)",
    village.afterPacket.popups === 1 && village.afterPacket.pending === null, JSON.stringify(village.afterPacket));
  check("A4b màn làng: về làng lần nữa không hiện popup thứ hai (không lặp)",
    village.afterVillage.popups === 1, JSON.stringify(village.afterVillage));

  check("A5 mọi ca đều báo updateTeamLevel (icon cấp trên HUD đổi màu) — không hồi quy",
    pve.events.length === 1 && arena.events.length === 1 && village.events.length === 1,
    "pve=" + pve.events.length + " arena=" + arena.events.length + " village=" + village.events.length);

  // ĐỐI CHỨNG ÂM: bản trước khi sửa phải bị bắt ở đúng ca 2/3.
  const oldArena = runPlayerAttr(oldSrc, { isFighting: false, scene: "fight" });
  check("A6 đối chứng âm: Player.js trước khi sửa DỰNG popup giữa trận Đấu trường (bị bắt)",
    oldArena.afterPacket.popups === 1 && oldArena.afterPacket.added === 1, JSON.stringify(oldArena.afterPacket));
  const oldReplay = runPlayerAttr(oldSrc, { isFighting: false, scene: "replay" });
  check("A6b đối chứng âm: bản cũ DỰNG popup trong cảnh xem lại trận",
    oldReplay.afterPacket.popups === 1, JSON.stringify(oldReplay.afterPacket));
}

// ---------------------------------------------------------------- B. #127 — LotteryView (code thật)
// Chạy nguyên văn initLayer với stub: đếm khối "Quy tắc" (nhãn lottery_label_rules + ScrollView).
function runLotteryInit(lotterySrc, basic) {
  const created = { ruleLabel: 0, ruleScroll: 0, labels: [] };
  const ANYF = function () {};
  const ANY = new Proxy(ANYF, {
    get: (t, k) => {
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === "length") return 0;
      if (k === "x" || k === "y" || k === "width" || k === "height") return 0;
      return ANY;
    },
    apply: () => ANY,
    construct: () => ANY,
  });
  const LotteryConst = { res_label_rules: "#lottery_label_rules.png", res_label_record: "#lottery_label_record.png", res_lottery_title: "t", res_lottery_bg: "bg", res_turntable: "tt", res_reward_frame: "rf", res_lottery_guangbiao: "gb", perAngle: 30, itemRadius: 190, gridRadius: 170, gridSum: 12 };
  const NumUnit = {
    initImage: (x, y, res) => { if (res === LotteryConst.res_label_rules) created.ruleLabel += 1; return ANY; },
    initLabel: (x, y, parent, size, text) => { created.labels.push(String(text)); return { height: 0, width: 0, setDimensions() {}, setPosition() {} }; },
    initBtnClose: () => ANY,
    initLabelBlack: () => ANY,
    prompts: () => ANY,
    initButtonUI: () => ANY,
  };
  const ccui = {
    ScrollView: {
      DIR_VERTICAL: 1,
      create: () => { created.ruleScroll += 1; return { setDirection() {}, setTouchEnabled() {}, setSize() {}, setPosition() {}, setInnerContainerSize() {} }; },
    },
    ListView: { DIR_VERTICAL: 1, create: () => ({ setDirection() {}, setTouchEnabled() {}, setSize() {}, setBackGroundColorType() {}, setBackGroundColor() {}, addChild() {}, setItemsMargin() {} }) },
    Layout: { create: () => ANY },
  };
  const cc = { p: () => ({ x: 0, y: 0 }), size: () => ({ width: 0, height: 0 }), color: Object.assign(() => 1, { WHITE: 1 }), LayerColor: function () {}, Menu: function () { return ANY; }, MenuItemImage: function () { return ANY; }, degreesToRadians: (d) => d, Sprite: { create: () => ANY }, rect: () => ({}), rectContainsPoint: () => false, eventManager: { addListener() {}, removeListeners() {} }, EventListener: { create: () => ({}), TOUCH_ONE_BY_ONE: 1 } };
  const selfBase = {
    _data: { basic, items: [] },
    _awardItems: [], _awardLogs: [], _tabItems: [], _selectedGrids: [], _allAwardItems: [], _redPoint: {},
    _super() {}, addChild() {}, addRes() {}, updateData() {}, onClose() {}, onSelectJoin() {},
  };
  // Mọi phương thức KHÁC của LotteryView (không liên quan khối "Quy tắc") là no-op: test chỉ quan tâm
  // khối đó, nhưng vẫn chạy nguyên văn cả initLayer để phép kiểm đúng là hành vi thật.
  const self = new Proxy(selfBase, {
    get: (t, k) => (k in t ? t[k] : () => ANY),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  const initLayer = bodyAfter(lotterySrc, "initLayer: function() {");
  if (!initLayer) return { error: "không cắt được initLayer trong " + LOTTERY_FILE };
  // `LotteryView.ruleText` bên trong initLayer: lấy NGUYÊN VĂN từ file (bản cũ không có ⇒ không có hàm này
  // và initLayer của bản cũ tự tách chuỗi tại chỗ — đúng như code cũ).
  const ruleBodySrc = bodyAfter(lotterySrc, "LotteryView.ruleText = function (basic) {");
  const LotteryView = {};
  if (ruleBodySrc !== null) LotteryView.ruleText = (basic) => new Function("basic", ruleBodySrc)(basic);
  const fn = new Function("cc", "ccui", "NumUnit", "LotteryConst", "LANSTR", "WINSIZE", "res_lottery", "resPlist", "UiRes", "gameColor", "SVRCMD", "Netty", "EventDispatcher", "pkgReader", "Cache", "gamePlayer", "Config", "Loading", "LotteryView",
    "return (function(){" + initLayer + "}).call(this);");
  try {
    fn.call(self, cc, ccui, NumUnit, LotteryConst, ANY, { width: 1136, height: 657 }, "res_lottery", ANY, ANY, { gold: 1, white: 1 },
      ANY, ANY, ANY, { getPkgError: () => 0 }, ANY, ANY, ANY, ANY, LotteryView);
  } catch (e) {
    return { error: "initLayer ném lỗi: " + (e && e.message) };
  }
  return created;
}

// ruleText: nguyên văn hàm tĩnh của client.
function runRuleText(lotterySrc, basic) {
  const body = bodyAfter(lotterySrc, "LotteryView.ruleText = function (basic) {");
  if (!body) return { error: "không cắt được LotteryView.ruleText trong " + LOTTERY_FILE };
  return { value: new Function("basic", body)(basic) };
}

function partB() {
  const src = read(LOTTERY_FILE);
  const oldSrc = atCommit(BEFORE_FIX, "work/client/src/modules/lottery/LotteryView.js");
  const MOCK_DESC = "Mỗi lượt quay nhận ngẫu nhiên một phần thưởng.";   // dữ liệu mock hiện tại (không có dấu phân cách)
  const WITH_RULES = "Chúc bạn may mắn!$1. Mỗi lượt tốn 50.000 vàng;2. Mỗi ngày 100 lượt";
  const EMPTY_RULES = "Chúc bạn may mắn$";

  console.log("\n== B. #127 — khối \"Quy tắc\" không được vẽ RỖNG");

  // ruleText (code thật)
  const t1 = runRuleText(src, { descble: MOCK_DESC });
  check("B1 ruleText: descble không có dấu phân cách ⇒ \"\" (không có nội dung luật)", t1.value === "", JSON.stringify(t1));
  const t2 = runRuleText(src, { descble: WITH_RULES });
  check("B2 ruleText: phần sau \"$\" được lấy, \";\" thành xuống dòng",
    t2.value === "1. Mỗi lượt tốn 50.000 vàng\n2. Mỗi ngày 100 lượt", JSON.stringify(t2.value));
  const t3 = runRuleText(src, { descble: "Chúc bạn may mắn%a;b" });
  check("B3 ruleText: chấp nhận cả dấu \"%\" (định dạng cũ client hỗ trợ)", t3.value === "a\nb", JSON.stringify(t3.value));
  const t4 = runRuleText(src, { descble: EMPTY_RULES });
  check("B4 ruleText: dấu phân cách nhưng vế sau rỗng ⇒ \"\"", t4.value === "", JSON.stringify(t4.value));
  const t5 = runRuleText(src, {});
  check("B5 ruleText: thiếu descble ⇒ \"\" (không ném lỗi)", t5.value === "" && !t5.error, JSON.stringify(t5));
  const t6 = runRuleText(src, { descble: null });
  check("B6 ruleText: descble null ⇒ \"\" (không ném lỗi)", t6.value === "" && !t6.error, JSON.stringify(t6));

  // initLayer (code thật): khối "Quy tắc" chỉ được vẽ khi có nội dung.
  const r1 = runLotteryInit(src, { name: "Gold Roulette;Quay bằng vàng hoặc kim cương", descble: MOCK_DESC });
  check("B7 descble của mock (không có luật): KHÔNG vẽ tiêu đề \"Quy tắc\" và KHÔNG tạo khung cuộn",
    !r1.error && r1.ruleLabel === 0 && r1.ruleScroll === 0, JSON.stringify(r1));
  const r2 = runLotteryInit(src, { name: "Gold Roulette;Quay bằng vàng hoặc kim cương", descble: WITH_RULES });
  check("B8 descble CÓ luật: vẽ đúng 1 tiêu đề + 1 khung cuộn (không mất tính năng)",
    !r2.error && r2.ruleLabel === 1 && r2.ruleScroll === 1, JSON.stringify(r2));
  check("B8b khung cuộn chỉ chứa nội dung luật đã tách",
    !r2.error && r2.labels.indexOf("1. Mỗi lượt tốn 50.000 vàng\n2. Mỗi ngày 100 lượt") >= 0, JSON.stringify(r2.labels.slice(0, 3)));
  const r3 = runLotteryInit(src, { name: "Gold Roulette;x", descble: EMPTY_RULES });
  check("B9 descble rỗng vế sau: không vẽ khối rỗng", !r3.error && r3.ruleLabel === 0 && r3.ruleScroll === 0, JSON.stringify(r3));

  // ĐỐI CHỨNG ÂM: bản cũ vẽ khung "Quy tắc" cả khi không có nội dung.
  const o1 = runLotteryInit(oldSrc, { name: "Gold Roulette;Quay bằng vàng hoặc kim cương", descble: MOCK_DESC });
  check("B10 đối chứng âm: LotteryView trước khi sửa VẼ khung \"Quy tắc\" rỗng (bị bắt)",
    !o1.error && o1.ruleLabel === 1 && o1.ruleScroll === 1, JSON.stringify(o1));
}

// ---------------------------------------------------------------- C. Server — tên vòng quay (WS thật)
async function partC() {
  console.log("\n== C. LuckyInfo: tên vòng quay đúng dạng \"tên;phụ đề\" (băng tiêu đề không trống)");
  const ACT = require(path.join(__dirname, "../../server/activity_store"));
  const ws = await (async () => {
    await H.startMock();
    const pl = await H.playAs(1, "t12t");
    return pl.ws;
  })();
  const reply = await H.rpc("LuckyInfo", [], ws);
  const luckys = (reply.data && reply.data.luckys) || {};
  const items = (reply.data && reply.data.items) || {};
  const ids = Object.keys(luckys).map(Number);
  check("C1 LuckyInfo trả đủ vòng quay có trong sự kiện types=101",
    ACT.LOTTERY_IDS.every((id) => ids.indexOf(Number(id)) >= 0), "ids=" + JSON.stringify(ids));
  let badName = [], badItems = [];
  for (const id of ids) {
    const ev = ACT.activityById(id);
    const parts = String(luckys[id].name || "").split(";");
    const want = String((ev && ev.title) || "");
    if (!parts[1] || parts[0] + ";" + parts[1] !== want) badName.push(id + ": " + JSON.stringify(luckys[id].name) + " ≠ " + JSON.stringify(want));
    if (!Array.isArray(items[id]) || !items[id].length) badItems.push(String(id));
  }
  check("C2 mỗi vòng quay: name = tiêu đề sự kiện CỦA CHÍNH NÓ, vế sau không rỗng", badName.length === 0, badName.join(" | "));
  check("C3 mỗi vòng quay có bảng thưởng (items[id] khác rỗng)", badItems.length === 0, badItems.join(","));
  // Bất kể server gửi descble gì: nội dung hiện ra = ruleText(descble) — rỗng thì KHÔNG có khối rỗng.
  const src = read(LOTTERY_FILE);
  for (const id of ids) {
    const rt = runRuleText(src, luckys[id]);
    const shown = runLotteryInit(src, luckys[id]);
    const hasText = rt.value !== "";
    check("C4 vòng quay " + id + ": khối \"Quy tắc\" chỉ có khi server có nội dung luật",
      !shown.error && shown.ruleLabel === (hasText ? 1 : 0) && shown.ruleScroll === (hasText ? 1 : 0),
      "rule=" + JSON.stringify(rt.value).slice(0, 40) + " label=" + shown.ruleLabel + " scroll=" + shown.ruleScroll);
    if (!hasText) info("vòng quay " + id + ": server (mock) KHÔNG có nội dung luật trong basic.descble ⇒ ẩn khối (nguồn luật thật: chưa xác định)");
  }
  try { ws.close(); } catch (e) { /* đã đóng */ }
}

(async () => {
  partA();
  partB();
  try { await partC(); } catch (e) { check("C0 gọi được LuckyInfo", false, String((e && e.message) || e)); }
  await H.finish();
})().catch((e) => { console.error("LỖI", e && e.message); process.exit(1); });
