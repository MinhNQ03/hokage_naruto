// T154 — thanh icon màn chính: admin ẩn RAID BOSS ⇒ người đang online thấy icon biến mất ngay (không vào lại).
//   node work/tools/click/scenarios/t154_main_bar.js --fresh --shots work/tools/reports/T154/shots
// Bước: mở màn chính → chụp bar_default → admin ghi hidden=["raid"] (lõi admin/api/uiconfig.save, cùng
// cách fixture.js gọi adjust) → chờ 2 s → chụp bar_raid_hidden → /ui: hết "RAID BOSS", còn "BATTLE PASS".
const path = require("path");
const lib = require("../lib");
const openMod = require("../open");
const common = require("./common");

(async () => {
  const { c, shots, result } = await common.prepare({
    name: "t154_main_bar",
    fixture: { lv: 30, gold: 1000000, stone: 10000, vip: 8 },
  });

  const opened = await openMod.open(c, "home", {});
  result.check("mở màn chính", opened.ok, opened.why || opened.how);
  if (!opened.ok) { result.summary(); process.exit(1); }

  await lib.shot(c, path.join(shots, "bar_default.png"));
  const before = await common.labels(c);
  console.log("nhãn mặc định: " + before.filter((t) => /RAID|BATTLE/i.test(t)).join(" | "));

  const adminRows = lib.dbSql(c, "SELECT id FROM admin_users ORDER BY id LIMIT 1");
  const adminId = adminRows.length ? Number(adminRows[0].id) : 1;
  const uicfg = require(path.join(lib.WORK, "admin/api/uiconfig"));
  const saved = await uicfg.save({ body: { reason: "T154 kiểm click ẩn raid", hidden: ["raid"], first_gift: null },
    admin: { id: adminId }, ip: "127.0.0.1", params: [], query: {} });
  result.check("admin ghi hidden=raid", !!saved, JSON.stringify(saved || null).slice(0, 200));

  await new Promise((r) => setTimeout(r, 2000));
  await lib.shot(c, path.join(shots, "bar_raid_hidden.png"));
  const after = await common.labels(c);
  result.check("không còn nhãn RAID BOSS", !after.some((t) => /RAID BOSS/i.test(t)), after.filter((t) => /RAID/i.test(t)).join(" | "));
  // BATTLE PASS là ẢNH (không có nhãn chữ trong /ui): dò toàn bộ nút /ui có tên/khoá battle.
  const ui = await (await fetch("http://127.0.0.1:" + c.player + "/ui")).text();
  result.check("còn icon BATTLE PASS (nút /ui)", /battle/i.test(ui), ui.match(/.{0,60}battle.{0,60}/i) ? ui.match(/.{0,60}battle.{0,60}/i)[0] : "không có nút battle trong /ui");
  result.check("không lỗi JS/listener", (await common.problems(c)).length === 0);

  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
