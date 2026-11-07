// KỊCH BẢN — J112 #181: màn NGỌC (khảm/gỡ/ghép) phải có dữ liệu thật và bấm được.
//
// Tài khoản dựng bằng fixture: cấp đội 80 (= `global_var.GEM_OPEN_LV`, `PartnerMain.js:163`) + 8 viên
// Lục ngọc lv1 trao qua ĐÚNG đường GM "Trang bị" (ngọc `equip.type = 3` được server đưa vào kho bản ghi
// `misc.secrets` như bí kíp — client đọc ngọc từ `gamePlayer.tactics`, `Tactic.getAllGems`).
// Rồi bấm THẬT trong màn: "Khảm" (gắn 1 viên vào ô) và "Hợp thành" + "Ghép hết" (ghép ra ngọc lv2).
//
//   CLICK_SLOT=72 node work/tools/click/scenarios/gem_flow.js --slot 72 \
//     --shots work/tools/reports/T34
const path = require("path");
const fs = require("fs");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

// Túi/lỗ ngọc theo ĐÚNG dữ liệu client đang giữ (`gamePlayer.tactics`, không đọc state server).
const GEMS_JS = `(function(){ try {
  var g=(gamePlayer.tactics||[]).filter(function(t){ return t.equipData && t.equipData.type==3; });
  var r={total:g.length, worn:[], free:[], byId:{}};
  for (var i=0;i<g.length;i++){ var t=g[i]; r.byId[t.equipId]=(r.byId[t.equipId]||0)+1;
    if (t.heroId) r.worn.push({id:t.id,equipId:t.equipId,pos:t.equipPos}); else r.free.push({id:t.id,equipId:t.equipId,pos:t.equipPos}); }
  return r; } catch(e) { return {err:String(e)}; } })()`;
async function gemsOf(c) {
  const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(GEMS_JS));
  return (r && r.value) || {};
}

(async () => {
  const { c, shots, result } = await common.prepare({
    name: "gem_flow",
    fixture: { lv: 80, gold: 3000000, stone: 20000, vip: 8, items: "equip:40101:8", name: "J112Ngoc" },
  });

  const before = await gemsOf(c);
  result.check("túi ngọc có 8 viên Lục ngọc lv1 (client `gamePlayer.tactics`)",
    Number(before.total) === 8 && Number((before.byId || {})[40101]) === 8, JSON.stringify(before.byId));

  const opened = await openMod.open(c, "gem", {});
  result.check("mở được màn Ngọc", opened.ok, (opened.how || "") + (opened.why ? " — " + opened.why : ""));
  if (!opened.ok) { result.summary(); process.exit(1); }
  const shot0 = path.join(shots, "01_tui_ngoc.png");
  await lib.shot(c, shot0);
  result.image(shot0);
  const labels = (await lib.labels(c)).map((t) => String(t || "").trim()).filter(Boolean);
  result.check("màn Ngọc hiện TÊN đá + nút Khảm/Hợp thành",
    labels.some((t) => t.indexOf("Lục ngọc") === 0) && labels.includes("Khảm") && labels.includes("Hợp thành"),
    "nhãn: " + labels.join(" | ").slice(0, 200));

  // 1) Bấm "Khảm" — viên đang chọn (đầu danh sách) vào ô của ninja.
  const worn = await act.click(c, "Khảm", { wait: 2000, shot: path.join(shots, "02_sau_kham.png") });
  result.check("bấm 'Khảm' được", worn.ok && worn.reaction !== "dead", worn.reaction || worn.why || "");
  await lib.sleep(1200);
  const afterWear = await gemsOf(c);
  result.check("gắn 1 viên: client có 1 ngọc ĐANG KHẢM, túi còn 7",
    (afterWear.worn || []).length === 1 && (afterWear.free || []).length === 7,
    "worn " + JSON.stringify(afterWear.worn) + " free " + (afterWear.free || []).length);
  result.check("không toast lỗi sau khi khảm",
    !(worn.toasts || []).some((t) => /thất bại|không đủ|lỗi/i.test(String(t))), JSON.stringify((worn.toasts || []).slice(0, 3)));

  // 2) Bấm "Hợp thành" (mở hộp ghép ngọc) rồi "Ghép hết" — 4 viên 40101 → 1 viên 40102.
  const openBox = await act.click(c, "Hợp thành", { wait: 1500, shot: path.join(shots, "03_hop_ghep.png") });
  result.check("mở được hộp ghép ngọc", openBox.ok && openBox.reaction !== "dead", openBox.reaction || openBox.why || "");
  await lib.sleep(800);
  const craft = await act.click(c, "Ghép hết", { wait: 2500, shot: path.join(shots, "04_sau_ghep.png") });
  result.check("bấm 'Ghép hết' được", craft.ok && craft.reaction !== "dead", craft.reaction || craft.why || "");
  await lib.sleep(1500);
  const afterCraft = await gemsOf(c);
  result.check("ghép ra ngọc lv2 (40102) và trừ 4 viên 40101 (tổng còn 4 = 3 trong túi + 1 đang khảm)",
    Number((afterCraft.byId || {})[40102]) >= 1 && Number((afterCraft.byId || {})[40101]) === 4
      && (afterCraft.free || []).filter((g) => Number(g.equipId) === 40101).length === 3,
    "byId " + JSON.stringify(afterCraft.byId));
  result.check("không lỗi JS/listener trong màn Ngọc", (await common.problems(c)).length === 0,
    JSON.stringify((await common.problems(c)).slice(0, 2)));

  result.summary();
  process.exit(result.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
