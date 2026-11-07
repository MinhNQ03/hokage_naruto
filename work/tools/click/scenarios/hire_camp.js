// T33 (#180) — click kiểm: Trại Lính phải HIỆN ninja CỦA MÌNH đang cho thuê ở tab "Tất cả".
// Dựng trạng thái bằng WS (lập bang, "Phái Lính" 1 ninja), mở màn bằng open.js (`camp` = goUnion →
// bấm THẬT nút "Trại Lính"), bấm tab "Tất cả", chụp ảnh danh sách.
//   CLICK_SLOT=70 node work/tools/click/scenarios/hire_camp.js --fresh --shots work/tools/reports/T33
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const HERO = 10010;

(async () => {
  const { c, acc, shots, result } = await common.prepare({
    name: "t33_hire_camp",
    fixture: { lv: 30, gold: 1000000, stone: 10000, vip: 8, heroes: [10010, 10020, 10030] },
  });

  // Lập bang + phái ninja X qua WS thật (cùng nhân vật đang mở trong Chrome).
  const ws = await lib.connect(c);
  const auth = await lib.auth(c, "signin", [acc.user, acc.pass]);
  const lg = await ws.ask("Login", [auth[0], auth[1], acc.server || 1]);
  result.check("WS Login cùng nhân vật", Number((lg.data || {}).player_id) === Number(acc.character_id),
    JSON.stringify(lg.error || {}));
  const meName = String(((await ws.ask("PlayerInfo", [])).data.player_attr || {}).team_name || "");
  const gname = ("T33" + String(Date.now()).slice(-5));   // ≤ 8 ký tự, không đụng bang của lần chạy trước
  const grp = await ws.ask("CreateGroup", [gname, 20806]);
  result.check("lập bang", !grp.error, JSON.stringify(grp.error || {}));
  const hire = await ws.ask("SetHire", [HERO]);
  result.check("Phái Lính ninja " + HERO, !hire.error, JSON.stringify(hire.error || {}));
  const ex = (await ws.ask("GetPlayerHireEx", [])).data || {};
  result.check("GetPlayerHireEx có lính của mình (tên chủ = " + meName + ")",
    ((ex.hires || [])[0] || {}).player_name === meName, JSON.stringify((ex.hires || [])[0] || {}).slice(0, 160));

  // Đếm số lần TÊN CHỦ LÍNH xuất hiện trên màn: card trong tab "Tất cả" vẽ thêm 1 nhãn nữa
  // (UnionAllHiresItem.js:30-31) — trước khi sửa #180 tab này không có card nào.
  const count = async (t) => (await lib.labels(c)).filter((x) => String(x) === t).length;

  const opened = await openMod.open(c, "camp", {});
  result.check("mở Trại Lính (goUnion → nút Trại Lính)", opened.ok, opened.why || opened.how);
  if (!opened.ok) { result.summary(); process.exit(1); }

  // Mốc đếm phải lấy SAU khi màn đã mở và đang ở tab "Lính" (màn mở đầu bằng tab của mình —
  // MercenaryCampView.js:68,144): tên chủ lính lúc này chỉ có từ UnionView phía sau, chưa có card.
  const n0 = await count(meName);
  const tab = await act.click(c, "Tất cả", { wait: 2000, shot: path.join(shots, "t33_all_tab.png") });
  result.check("bấm tab Tất cả", tab.ok, tab.reaction || tab.why);
  const n1 = await count(meName);
  result.check("tab Tất cả có CARD lính của mình (+1 nhãn tên chủ: " + n0 + "→" + n1 + ")", n1 === n0 + 1,
    JSON.stringify((await lib.labels(c)).slice(-6)));

  const myTab = await act.click(c, "Lính", { wait: 1500, shot: path.join(shots, "t33_my_tab.png") });
  result.check("bấm tab Lính (danh sách của mình)", myTab.ok, myTab.reaction || myTab.why);
  await act.click(c, "Tất cả", { wait: 1200, shot: path.join(shots, "t33_all_tab2.png") });
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0);

  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
