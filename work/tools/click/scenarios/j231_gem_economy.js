// J231 — chỉ chuẩn bị scenario; chạy SAU khi code server/client đã sẵn sàng.
// CLICK_SLOT=7 node work/tools/click/scenarios/j231_gem_economy.js --fresh \
//   --slot 7 --shots work/tools/reports/J231
// Nguồn: _template.js + gem_flow.js; fixture.js:54-63,153-160 parse [kind:]id:count.
// PartnerGem.js:207-225 không giữ property cho từng nút đá (biến local `tactic`).
// act.js:119-178 của clone chỉ nhận _btn*, nên không có selector clickMember có nguồn.
// Fallback có nguồn: Tactic.js:287-300 loại đá đã khảm khỏi túi; PartnerGem.js:477
// refresh danh sách sau WearSecret và :221-225 tự chọn loại đầu còn lại. Ba loại,
// mỗi loại một viên => click Khảm ba lần, không cần tự duyệt node hay thêm UI.
const fs = require("fs");
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const SHOTS = path.resolve(__dirname, "../../reports/J231");
const EXPECTED = [{ id: 40401, pos: 104 }, { id: 40501, pos: 105 }, { id: 40601, pos: 106 }];
const READ_GEMS = `(function(){
  return (gamePlayer.tactics || []).filter(function(t){
    return t.equipData && Number(t.equipData.type) === 3;
  }).map(function(t){ return {id:t.id, equipId:Number(t.equipId),
    heroId:Number(t.heroId || 0), pos:Number(t.equipPos || 0)}; });
})()`;
async function gemsOf(c) {
  const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(READ_GEMS));
  if (!r || !Array.isArray(r.value)) throw new Error("không đọc được gamePlayer.tactics: " + JSON.stringify(r));
  return r.value;
}

(async () => {
  // Ghìm đúng slot, schema và thư mục ảnh trước common.prepare (mặc định của common là slot 1).
  const { opt } = common.args();
  if (Number(opt("slot", process.env.CLICK_SLOT || 7)) !== 7) throw new Error("J231 chỉ dùng slot 7");
  if (opt("acc")) throw new Error("J231 cần fixture mới lv95/vip0, không dùng --acc");
  if (opt("shots") && path.resolve(String(opt("shots"))) !== SHOTS) throw new Error("ảnh J231 phải ở " + SHOTS);
  if (!process.argv.includes("--slot")) process.argv.push("--slot", "7");
  if (!process.argv.includes("--shots")) process.argv.push("--shots", SHOTS);
  const c = lib.cfg(7);
  if (c.schema !== "c7") throw new Error("slot 7 phải dùng schema c7");
  const result = new lib.Result("j231_gem_economy");
  let acc = null;
  try {
    // lib.dbSql dùng DB *_test qua db.js. Không sửa state khảm; chỉ bật công tắc trước fixture.
    // Nguồn: admin/api/tunables.js:92-97; server/tunables.js:17-18,628-670 (NOTIFY theo schema).
    const schema = lib.dbSql(c, "SELECT current_schema() AS schema");
    if (!schema[0] || schema[0].schema !== "c7") throw new Error("DB kit không ở c7: " + JSON.stringify(schema));
    const flag = lib.dbSql(c, `WITH enabled AS (
      INSERT INTO c7.server_tunables (server_id, key, value, reason, updated_at)
      VALUES (0, 'gems.new_enabled', 1, 'J231 click fixture', now())
      ON CONFLICT (server_id, key) DO UPDATE SET value = EXCLUDED.value,
        reason = EXCLUDED.reason, updated_at = now()
      RETURNING value
    ) SELECT value, pg_notify($1, $2) FROM enabled`,
    [(process.env.TUNE_CHANNEL_BASE || "ninja_tunables") + "@c7", JSON.stringify({ type: "tunable_change", key: "gems.new_enabled", value: 1 })]);
    if (!result.check("bật gems.new_enabled=1 trong c7 trước fixture", Number((flag[0] || {}).value) === 1)) return;
    await lib.sleep(600); // listener tunables reload sau COMMIT trước lần cấp đá đầu tiên.
    const prepared = await common.prepare({ name: "j231_gem_economy", fixture: {
      lv: 95, vip: 0, gold: 3000000, name: "J231Ngoc",
      items: "equip:40401:1,equip:40501:1,equip:40601:1",
    } });
    acc = prepared.acc;
    const before = await gemsOf(c);
    if (!result.check("fixture có đúng 3 đá mới chưa khảm trong client",
      before.length === 3 && EXPECTED.every((e) => before.filter((g) => g.equipId === e.id && !g.heroId).length === 1),
      JSON.stringify(before))) return;
    const opened = await openMod.open(c, "gem", {});
    if (!result.check("mở màn Ngọc", opened.ok, opened.why || opened.how)) return;
    result.image(await lib.shot(c, path.join(SHOTS, "01_gem_before.png")));

    // act.click.cmds chỉ có tên lệnh (screen_nav); lib hook lưu cả params để kiểm pos.
    await lib.hookCmds(c);
    let heroId = 0;
    for (let i = 0; i < EXPECTED.length; i += 1) {
      const expected = EXPECTED[i];
      await lib.cmdsTake(c);
      const worn = await act.click(c, "Khảm", { wait: 2000 });
      const commands = await lib.cmdsTake(c);
      const sent = commands.find((x) => x.cmd === "WearSecret" && Number((x.params || [])[1]) === expected.pos);
      if (!result.check("click Khảm đá " + expected.id + " vào pos" + expected.pos,
        worn.ok && worn.reaction !== "dead" && !!sent, JSON.stringify({ why: worn.why, reaction: worn.reaction, cmds: commands }))) return;
      result.check("không toast lỗi khi khảm " + expected.id,
        !(worn.toasts || []).some((t) => /thất bại|không đủ|lỗi|chưa mở/i.test(String(t))), JSON.stringify(worn.toasts || []));
      const updated = await lib.waitFor(async () => {
        const gems = await gemsOf(c);
        return gems.find((g) => g.equipId === expected.id && g.heroId && g.pos === expected.pos) ? gems : null;
      }, "client nhận đá " + expected.id, 10000, 300);
      if (!result.check("gamePlayer.tactics nhận " + expected.id + " ở pos" + expected.pos, !!updated, JSON.stringify(updated))) return;
      const gem = updated.find((g) => g.equipId === expected.id);
      if (!heroId) heroId = gem.heroId;
      result.check("đá " + expected.id + " cùng ninja", gem.heroId === heroId, "heroId=" + gem.heroId);
    }
    const after = await gemsOf(c);
    result.check("client giữ đủ pos104/105/106 trên cùng ninja", EXPECTED.every((e) =>
      after.some((g) => g.equipId === e.id && g.pos === e.pos && g.heroId === heroId)), JSON.stringify(after));
    result.image(await lib.shot(c, path.join(SHOTS, "02_gem_pos104_105_106.png")));
    const shop = await openMod.open(c, "shop:ninja", {});
    if (!result.check("mở shop:ninja", shop.ok, shop.why || shop.how)) return;
    // Nguồn nhãn + ShopInfo(5): scenarios/j169_tb_shop.js:14,42-46; không đọc cây node shop.
    await lib.cmdsTake(c);
    const tab = await act.click(c, "Shop Tranh Bá", { byLabel: true, wait: 1800 });
    const shopCommands = await lib.cmdsTake(c);
    result.check("click nhãn Shop Tranh Bá gửi ShopInfo(5)", tab.ok && tab.reaction !== "dead"
      && shopCommands.some((x) => x.cmd === "ShopInfo" && Number((x.params || [])[0]) === 5),
    JSON.stringify({ why: tab.why, reaction: tab.reaction, cmds: shopCommands }));
    result.check("không toast lỗi ở Shop Tranh Bá", !(tab.toasts || []).some((t) => /thất bại|lỗi|chưa mở/i.test(String(t))), JSON.stringify(tab.toasts || []));
    const problems = await common.problems(c);
    result.check("không lỗi JS/listener", problems.length === 0, JSON.stringify(problems.slice(0, 3)));
  } catch (e) {
    result.check("hoàn tất scenario", false, e && e.stack || String(e));
  } finally {
    try {
      const final = await lib.shot(c, path.join(SHOTS, "03_final.png"));
      result.image(final);
      result.check("ghi ảnh cuối", !!final);
    } catch (e) { result.check("ghi ảnh cuối", false, String(e)); }
    const summary = result.summary();
    fs.mkdirSync(SHOTS, { recursive: true });
    fs.writeFileSync(path.join(SHOTS, "summary.json"), JSON.stringify(Object.assign(summary, {
      slot: 7, schema: "c7", characterId: acc && acc.character_id,
    }), null, 2) + "\n");
    process.exitCode = summary.fail ? 1 : 0;
  }
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exitCode = (e && e.exitCode) || 1; });
