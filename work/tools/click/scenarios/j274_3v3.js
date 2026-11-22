// J274 — CLICK THẬT Liên server 3v3 (`modules/cross3v3`): bảng chọn chế độ có ô thứ 2 "3v3" → màn 3v3
// (lệnh `Cross3v3ArenaInfo`) → Bảng XH → Quy tắc (tiếng Việt do RuleText dịch từ lang_en) → "Điều chỉnh"
// (đúng 3 đội, chỉ ninja ĐÃ THỨC TỈNH) → "Khiêu chiến" → đối thủ → đội hình 3 đội nạp sẵn → ván đấu.
// Chạy: CLICK_SLOT=7 PGDATABASE=ninja_test node work/tools/click/scenarios/j274_3v3.js --slot 7 \
//        --shots work/tools/reports/T274/shots
const path = require("path");
const fs = require("fs");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const HERO_15 = "10010,10020,10030,10040,10050,10060,10070,10080,10090,10100,10110,10120,10130,10140,10150";
const CMD = (list, re) => (list || []).map((x) => String((x && x.cmd) || "")).filter((n) => re.test(n));

// Nút "Khiêu chiến"/"Điều chỉnh" của Cross3v3View vẽ chữ bằng StrParser (không phải label) nên
// `--click <nhãn>` không thấy; tìm THẬT node có callback (`toChallenge`/`toAdjust`) rồi bấm toạ độ tâm.
(async () => {
  // Tự dựng hồ sơ (không dùng common.prepare) vì phải sửa `quality` trong DB TRƯỚC lần Login đầu tiên:
  // mock nạp state vào RAM lúc Login, sửa DB sau đó thì server vẫn thấy ninja chưa thức tỉnh.
  const { opt } = common.args();
  const c = lib.cfg(Number(opt("slot", process.env.CLICK_SLOT || 1)));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  fs.mkdirSync(shots, { recursive: true });
  const fixture = require("../fixture");
  const acc = await fixture.build({
    slot: c.slot, out: path.join(shots, "acc.json"), lv: 70, gold: 1000000, stone: 10000, vip: 8,
    guide: "done", heroes: HERO_15, heroLv: 70,
  });
  // Cổng 3v3 = 15 ninja ĐÃ THỨC TỈNH (cross_arena.KINDS["3v3"].needAwake; state.awakeFlag: quality ≥ 12).
  lib.dbSql(c, "UPDATE character_heroes SET data = jsonb_set(data, '{quality}', '12'::jsonb) WHERE character_id = $1",
    [Number(acc.character_id)]);
  const result = new lib.Result("j274_3v3");
  const home0 = await openMod.ensureHome(c, acc, {});
  if (!home0.ok) throw new Error("không vào được màn làng: " + home0.why);

  // 3 đội × 5 ninja lưu qua đúng lệnh của client; bảng hạng 3v3 rỗng vẫn có đối thủ NPC (cross_arena.rowAtLv).
  const ws = await lib.wsLogin(c, acc);
  const ids = HERO_15.split(",");
  const set = await ws.conn.ask("CrossSet3v3ArenaLineup",
    [2, ids.slice(0, 5).join(","), ids.slice(5, 10).join(","), ids.slice(10, 15).join(",")]);
  ws.conn.close();
  result.check("lưu được 3 đội 3v3 (CrossSet3v3ArenaLineup)",
    !(set && set.error), JSON.stringify((set && set.error) || { ok: 1 }).slice(0, 120));

  // 1. Bảng chọn chế độ: ô 3v3 là ô THỨ 2 (ảnh #choose_3v3.png, không nhãn chữ ⇒ bấm theo thuộc tính).
  const o1 = await openMod.open(c, "crossChoose", {});
  result.check("mở bảng chọn chế độ Liên server", o1.ok, o1.how + (o1.why ? " — " + o1.why : ""));
  if (!o1.ok) { result.summary(); process.exit(1); }
  await lib.sleep(1200);
  await lib.shot(c, path.join(shots, "j274_3v3_01_bang_chon.png"));

  await lib.hookCmds(c);
  await lib.cmdsTake(c);
  const go = await act.clickMember(c, "_btn_3v3", { wait: 2500, shot: path.join(shots, "j274_3v3_02_man_3v3.png") });
  // Lệnh đi theo chuỗi: CrossServerStatus (cổng vào liên server) → mở màn → Cross3v3ArenaInfo; gom dần.
  let cmds1 = [];
  const waitCmd = async (re, ms) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      cmds1 = cmds1.concat(await lib.cmdsTake(c));
      if (CMD(cmds1, re).length) return true;
      await lib.sleep(400);
    }
    return false;
  };
  const opened = await waitCmd(/CrossServerStatus/, 6000);
  // Như 7v7 (CrossShadowMainView): màn chính 3v3 là danh sách DẢI CẤP (Cross3v3ArenaAllRankInfo); bấm "Tham gia"
  // mới vào màn 3v3 của dải (Cross3v3ArenaInfo).
  if (opened) await waitCmd(/Cross3v3ArenaAllRankInfo/, 12000);
  result.check("bấm được ô 3v3 trong bảng chọn (gửi CrossServerStatus)", go.ok && opened,
    go.why || (cmds1 || []).map((x) => x.cmd).join(","));
  result.check("mở màn chính 3v3 (danh sách dải cấp, lệnh Cross3v3ArenaAllRankInfo)", CMD(cmds1, /Cross3v3ArenaAllRankInfo/).length > 0,
    (cmds1 || []).map((x) => x.cmd).join(","));
  await openMod.closeAll(c);

  // 2. Bảng xếp hạng 3v3.
  await openMod.open(c, "cross3v3", {});
  await lib.cmdsTake(c);
  const rank = await act.click(c, "Bảng XH", { wait: 2500, shot: path.join(shots, "j274_3v3_03_bang_hang.png") });
  const cmds2 = await lib.cmdsTake(c);
  result.check("mở Bảng XH 3v3 (lệnh Cross3v3ArenaRank)", rank.ok && CMD(cmds2, /Cross3v3ArenaRank/).length > 0,
    rank.reaction || "lệnh: " + (cmds2 || []).map((x) => x.cmd).join(","));
  await openMod.closeAll(c);

  // 3. Quy tắc: tiếng Việt dịch từ lang_en (RuleText OVERRIDE), số lấy từ RuleVars cs3_*.
  await openMod.open(c, "cross3v3", {});
  const rule = await act.click(c, "Quy tắc", { wait: 2500, shot: path.join(shots, "j274_3v3_04_luat.png") });
  const all = (await common.labels(c)).join(" | ");
  const title = /Luật Đấu Trường 3v3 liên server/.test(all) ? "Luật Đấu Trường 3v3 liên server" : "";
  result.check("màn Quy tắc 3v3 có tiêu đề tiếng Việt", rule.ok && !!title, title || all.slice(0, 80));
  const notEnough = await lib.nav(c).ev("String(LANSTR.CS_3v3Arena_notenoughawaken)");
  result.check("luật 3v3 tiếng Việt, đủ 8 điều, số thật (3 đội, 5 ninja, 22:00)",
    /8\./.test(all) && /3 đội/.test(all) && /5 ninja/.test(all) && /22:00/.test(all),
    (all.match(/\d\. [^\n]{0,60}/g) || []).join(" / ").slice(0, 200));
  result.check("cảnh báo thiếu ninja thức tỉnh nêu đúng số 15 (RuleVars cs3_awake_need)",
    /15/.test(String(notEnough)) && /thức tỉnh/.test(String(notEnough)), String(notEnough));
  await openMod.closeAll(c);

  // 4. "Điều chỉnh": đúng 3 đội và danh sách chỉ có ninja đã thức tỉnh.
  await openMod.open(c, "cross3v3", {});
  const adj = await act.clickMember(c, "_btn_adjust", { wait: 3000 });
  await lib.shot(c, path.join(shots, "j274_3v3_05_doi_hinh.png"));
  const ev = await lib.nav(c).ev(`(function(){ try {
    var s = cc.director.getRunningScene(), f = null;
    function walk(n, d) { if (!n || f || (d || 0) > 16) return;
      try { if (n._teamNum && n.hero_arr && n.hero_arr.length) { f = n; return; } } catch (e) {}
      var ch = n.getChildren ? n.getChildren() : []; for (var i = 0; i < ch.length; i++) walk(ch[i], (d || 0) + 1); }
    walk(s, 0);
    if (!f) return { ok: false, why: "không thấy màn đội hình" };
    var bad = 0, n = 0;
    for (var i = 0; i < f.hero_arr.length; i += 1) {
      var h = f.hero_arr[i]._hero || f.hero_arr[i].hero || f.hero_arr[i]._data;
      if (!h || !(h.id || h.hero_id)) continue; n += 1; if (!h.has_awake) bad += 1;
    }
    return { ok: true, teams: f._teamNum, n: n, bad: bad };
  } catch (e) { return { ok: false, why: String(e) }; } })()`);
  result.check("màn đội hình 3v3 = ĐÚNG 3 đội", adj.ok && ev && ev.ok && ev.teams === 3, JSON.stringify({ adj: { ok: adj.ok, why: adj.why }, ev: ev }));
  result.check("danh sách chỉ có ninja ĐÃ THỨC TỈNH", ev && ev.ok && ev.n > 0 && ev.bad === 0, JSON.stringify(ev));

  // 5. J368: nút "Khiêu chiến" phải NẰM TRONG MÀN và bấm được (bản lỗi đặt y âm ⇒ prod không ai đánh được).
  await openMod.closeAll(c);
  // Màn "Điều chỉnh" (Cross3v3SetView) không phải BaseLayer ⇒ closeAll không đóng; gỡ tay để khỏi đè nút.
  await lib.nav(c).ev(`(function(){ var s=cc.director.getRunningScene(); function w(n,d){ if(!n||d>20)return; var ch=n.getChildren?n.getChildren().slice():[];
    for(var i=0;i<ch.length;i++){ var x=ch[i]; if((x.onNextStep&&x._teamNum)||x.toChallenge) x.removeFromParent(); else w(x,d+1);} } w(s,0); return 1; })()`);
  await openMod.closeAll(c);
  await openMod.open(c, "cross3v3", {});
  await lib.sleep(1500);
  await lib.cmdsTake(c);
  const chal = await act.clickMember(c, "_btn_challenge", { wait: 3000, shot: path.join(shots, "j274_3v3_06_khieu_chien.png") });
  const cmds5 = await lib.cmdsTake(c);
  result.check("J368: bấm được nút Khiêu chiến ⇒ bốc đối thủ (CrossMatch3v3ArenaFighters)",
    chal.ok && CMD(cmds5, /CrossMatch3v3ArenaFighters/).length > 0, chal.why || (cmds5 || []).map((x) => x.cmd).join(","));

  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + ((e && e.stack) || e)); process.exit((e && e.exitCode) || 1); });
