// T183b — click kiểm Boss Guild: A (chủ bang, UI) + B (WS, phái 1 lính). A: làng → Bang → nút "Boss Guild" → "Đánh"
// → tab "Lính thuê" → chọn ninja + 1 lính → "Bắt đầu" → xem trận → bảng kết quả → Xếp hạng (2 tab) → Quà → Thể lệ.
//   CLICK_SLOT=9 node work/tools/click/scenarios/t183_guild_boss.js --fresh --shots work/tools/reports/T183
// Tiền đề trên slot: open_guild_lv=1, join_hours=0, hire.min_power_ratio=0 (ghi bằng SQL server_tunables + pg_notify).
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const fixture = require("../fixture");
const common = require("./common");

const HEROES = [10010, 10020, 10030, 10040, 10250, 10050, 10060];
const ev = (c, js) => lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js));
const evv = async (c, js) => ((await ev(c, "(function(){try{return {v:(" + js + ")};}catch(e){return {e:String(e.message||e)};}})()")).value || {});
const closeView = (c, cls) => ev(c, "(function(){var v=cc.director.getRunningScene();(function w(n){var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++){if(ch[i] instanceof " + cls + "){ch[i].onClose();return;}w(ch[i]);}})(v);})()");

(async () => {
  const { c, acc, shots, result } = await common.prepare({
    name: "t183_guild_boss",
    fixture: { lv: 40, gold: 100000000, stone: 10000, vip: 8, heroes: HEROES },
  });
  const strong = (id) => lib.dbSql(c, "UPDATE character_heroes SET data = data || jsonb_build_object('lv', 270, 'quality', 17) WHERE character_id = $1", [id]);
  const shot = (n) => lib.shot(c, path.join(shots, n)).catch(() => null);

  const accB = await fixture.build({ slot: c.slot, out: path.join(shots, "accB.json"), lv: 40, gold: 1000000, stone: 1000, heroes: HEROES, guide: "done" });
  await lib.getJson("http://127.0.0.1:" + c.player + "/reload").catch(() => null);   // ngắt phiên cũ trước khi sửa DB
  await lib.sleep(4000);
  strong(acc.character_id); strong(accB.character_id);
  const home = await openMod.ensureHome(c, acc, {});
  result.check("về làng sau khi tăng cấp ninja", home.ok, home.why || "");
  const A = await lib.wsLogin(c, acc), B = await lib.wsLogin(c, accB);
  const gname = "B" + String(Date.now()).slice(-6);
  let r = await A.conn.ask("CreateGroup", [gname, 20806]);
  result.check("A lập bang", !r.error, JSON.stringify(r.error || {}));
  await A.conn.ask("GroupSetting", [20806, 2, 30]);
  const gid = Number((((await A.conn.ask("PlayerGroupInfo", [])).data || {}).playerGroup || {}).group_id);
  r = await B.conn.ask("ApplyGroup", [gid]);
  result.check("B vào bang", !r.error, JSON.stringify(r.error || {}));
  r = await B.conn.ask("SetHire", [10020]);
  result.check("B phái lính", !r.error, JSON.stringify(r.error || {}));
  try { B.conn.close(); A.conn.close(); } catch (e) { /* đã đóng */ }

  const opened = await openMod.open(c, "union", {});
  result.check("mở màn Bang", opened.ok, opened.why || opened.how);
  await lib.sleep(1500);
  await shot("t183_01_union.png");

  let k = await act.click(c, "Boss Guild", { wait: 3500 });
  result.check("bấm nút Boss Guild", k.ok, k.why || "");
  await lib.sleep(2500);
  let labs = await common.labels(c);
  result.check("màn chính: Bậc 1 + HP + lượt", labs.indexOf("Bậc 1") >= 0 && labs.some((t) => /^HP còn /.test(t)) && labs.some((t) => /^Lượt còn 3\//.test(t)), JSON.stringify(labs.slice(0, 14)));
  result.check("'Chưa có người kết liễu' + chip Phá giáp", labs.indexOf("Chưa có người kết liễu") >= 0 && labs.some((t) => /^Phá giáp \+/.test(t)));
  await shot("t183_02_main.png");

  k = await act.click(c, "Đánh", { wait: 2500 });
  result.check("bấm Đánh ⇒ màn chọn đội", k.ok && (await common.labels(c)).indexOf("Chọn đội đánh Boss") >= 0, k.why || "");
  await shot("t183_03_embattle_ninja.png");
  k = await act.click(c, "Lính thuê", { wait: 2500 });
  result.check("tab Lính thuê hiện lính của B", k.ok && (await common.labels(c)).some((t) => /^Giá \d/.test(t)), k.why || "");
  await shot("t183_04_embattle_hire.png");
  const pick = await evv(c, "(function(){var L=[];(function w(n){if(n.onPickHire&&n.onStart)L.push(n);var ch=n.getChildren?n.getChildren():[];for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());var e=L[0];if(!e)return 'no view';var row=e._hires[0];e.onPickHire(row,row.player_id+'_'+row.hero_id,false);e.setTab(0);var hs=e._myHeroes();e.onPickNinja(hs[0],false);e.onPickNinja(hs[1],false);return e._sel.length+'/'+(e._hire?1:0);})()");
  result.check("chọn 2 ninja + 1 lính thuê", pick.v === "2/1", JSON.stringify(pick));
  await shot("t183_05_embattle_picked.png");
  await act.setTimeScale(c, 8).catch(() => null);
  k = await act.click(c, "Bắt đầu", { wait: 3000 });
  result.check("bấm Bắt đầu", k.ok, k.why || "");
  let got = false;
  for (let i = 0; i < 90 && !got; i++) {
    await lib.sleep(i === 0 ? 1200 : 2000);
    if (i === 0) await act.setTimeScale(c, 1).catch(() => null);   // T193: ảnh giữa trận (đội boss = đúng Vĩ thú)
    if (i === 0) await shot("t193_mid_battle.png");
    if (i === 0) await act.setTimeScale(c, 8).catch(() => null);
    const l = await common.labels(c);
    if (l.indexOf("Kết quả trận đánh") >= 0 || l.indexOf("Hạ Boss!") >= 0) { got = true; break; }
    // bảng Thắng/Thua mặc định của game: mũi tên vàng góc phải dưới = tiếp tục (về làng → màn Bang → bảng kết quả)
    if (l.indexOf("Dữ liệu") >= 0) await act.click(c, null, { at: [992, 497], label: "tiếp tục", wait: 3500 });
  }
  await act.setTimeScale(c, 1).catch(() => null);
  result.check("sau trận hiện bảng kết quả", got);
  const rl = await common.labels(c);
  result.check("kết quả: sát thương gốc/gây ra, HP còn, quà", rl.indexOf("Sát thương gốc") >= 0 && rl.indexOf("Sát thương gây ra") >= 0 && rl.some((t) => /^HP còn /.test(t)) && rl.indexOf("Quà trận đánh") >= 0, JSON.stringify(rl.slice(-14)));
  await shot("t183_06_result.png");
  await act.click(c, "Đóng", { wait: 2000 });

  k = await act.click(c, "Xếp hạng", { wait: 2500 });
  let rk = await common.labels(c);
  result.check("Xếp hạng tab Trong guild", k.ok && rk.indexOf("Sát thương tuần") >= 0 && rk.some((t) => /^Hạng của bạn: 1/.test(t)), JSON.stringify(rk.slice(-12)));
  await shot("t183_07_rank_guild.png");
  await act.click(c, "Guild toàn server", { wait: 2500 });
  rk = await common.labels(c);
  result.check("Xếp hạng tab Guild toàn server", rk.indexOf("Sát thương") >= 0 && rk.some((t) => /Hạng guild của bạn|Guild chưa có hạng/.test(t)), JSON.stringify(rk.slice(-10)));
  await shot("t183_08_rank_server.png");
  await closeView(c, "GuildBossRankView");
  await lib.sleep(500);
  k = await act.click(c, "Quà", { wait: 2500 });
  let q = await common.labels(c);
  result.check("Quà: Shukaku + nhóm quà", q.some((t) => /Shukaku/.test(t)) && q.indexOf("Người kết liễu") >= 0, JSON.stringify(q.slice(0, 12)));
  await shot("t183_09_rewards_tier.png");
  await act.click(c, "Theo tuần", { wait: 2000 });
  await shot("t183_10_rewards_week.png");
  await closeView(c, "GuildBossRewardsView");
  await lib.sleep(500);
  k = await act.click(c, "Thể lệ", { wait: 2000 });
  q = await common.labels(c);
  result.check("Thể lệ: số từ server, không {x}/undefined/NaN", q.some((t) => /3 lượt đánh/.test(t)) && !q.some((t) => /undefined|NaN|\{[a-z_]+\}/.test(t)), JSON.stringify(q.slice(0, 5)).slice(0, 300));
  await shot("t183_11_rules.png");
  const pr = await common.problems(c);
  result.check("không lỗi JS/listener", pr.length === 0, JSON.stringify(pr.slice(0, 3)));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
