// T182 — click kiểm: Trại Lính phải HIỆN ninja CỦA MÌNH đang cho thuê ở tab "Tất cả".
// Dựng trạng thái bằng WS (lập bang, "Phái Lính" 1 ninja), mở màn bằng open.js (`camp` = goUnion →
// bấm THẬT nút "Trại Lính"), bấm tab "Tất cả", chụp ảnh danh sách.
//   CLICK_SLOT=8 node work/tools/click/scenarios/hire_camp.js --fresh --shots work/tools/reports/T182
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const HERO = 10010;

(async () => {
  const { c, acc, shots, result } = await common.prepare({
    name: "t182_hire_camp",
    fixture: { lv: 30, gold: 1000000, stone: 10000, vip: 8, heroes: [10010, 10020, 10030, 10040, 10250] },
  });

  // Lập bang + phái ninja X qua WS thật (cùng nhân vật đang mở trong Chrome).
  const ws = await lib.connect(c);
  const auth = await lib.auth(c, "signin", [acc.user, acc.pass]);
  const lg = await ws.ask("Login", [auth[0], auth[1], acc.server || 1]);
  result.check("WS Login cùng nhân vật", Number((lg.data || {}).player_id) === Number(acc.character_id),
    JSON.stringify(lg.error || {}));
  const meName = String(((await ws.ask("PlayerInfo", [])).data.player_attr || {}).team_name || "");
  const gname = ("T" + String(Date.now()).slice(-6));   // ≤ 8 ký tự, không đụng bang của lần chạy trước
  const grp = await ws.ask("CreateGroup", [gname, 20806]);
  result.check("lập bang", !grp.error, JSON.stringify(grp.error || {}));
  const hire = await ws.ask("SetHire", [HERO]);
  result.check("Phái Lính ninja " + HERO, !hire.error, JSON.stringify(hire.error || {}));
  const ex = (await ws.ask("GetPlayerHireEx", [])).data || {};
  result.check("GetPlayerHireEx có lính của mình (tên chủ = " + meName + ")",
    ((ex.hires || [])[0] || {}).player_name === meName, JSON.stringify((ex.hires || [])[0] || {}).slice(0, 160));

  const opened = await openMod.open(c, "camp", {});
  result.check("mở Trại Lính (goUnion → nút Trại Lính)", opened.ok, opened.why || opened.how);
  if (!opened.ok) { result.summary(); process.exit(1); }
  const labs = (await lib.labels(c)).map(String);
  result.check("dòng lính hiện \"Lực chiến N   Giá thuê M\"", labs.some((t) => /^Lực chiến \d+\s+Giá thuê \d+/.test(t)), JSON.stringify(labs.slice(-8)));
  await lib.shot(c, path.join(shots, "t182_camp_my.png")).catch(() => null);

  await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent("RuleText.refresh(true); 1"));
  await lib.sleep(1200);
  await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent("cc.director.getRunningScene().addChild(new MercenaryExplainView(), 9); 1"));
  await lib.sleep(1200);
  const labsR = (await lib.labels(c)).map(String);
  result.check("màn Quy tắc nói theo lực chiến, không còn {x}", labsR.some((t) => /4% lực chiến/.test(t)) && !labsR.some((t) => /\{[a-z_]+\}/.test(t)), JSON.stringify(labsR.slice(-5)).slice(0, 300));
  await lib.shot(c, path.join(shots, "t182_rules.png")).catch(() => null);
  await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent("var L=cc.director.getRunningScene().getChildren(); L[L.length-1].removeFromParent(); 1"));

  // Màn Phái lính (cùng sự kiện nút "Phái lính" bắn ra): có chữ "LC n" dưới mỗi ninja, ninja yếu "Quá yếu".
  await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent("EventDispatcher.shared().dispatchEvent(EventConst.clickDispatchHires, []); 1"));
  await lib.sleep(2500);
  const labs2 = (await lib.labels(c)).map(String);
  result.check("màn Phái lính có nhãn \"LC n\"", labs2.some((t) => /^LC \d+$/.test(t)), JSON.stringify(labs2.slice(-8)));
  await lib.shot(c, path.join(shots, "t182_dispatch.png")).catch(() => null);
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0);
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
