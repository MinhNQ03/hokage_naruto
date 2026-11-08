// T45 — Đấu trường do SERVER mô phỏng: vào trận (phát lại biên bản server) → bấm Thoát GIỮA trận ⇒ về MainScene
// ngay (không mô phỏng nốt), Lịch sử có dòng, hạng đúng. Đo ms từ lúc bấm "Thoát chiến đấu" tới MainScene.
//   node work/tools/click/scenarios/arena_server_exit.js --slot 69
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const START_BTN = [1003, 575];
const PAUSE = [62, 51];
const HERO_LINEUP = "10010,10020,10030,10040,10250";
const clock = (labels) => labels.some((t) => /^\d\d:\d\d$/.test(t));
const rankOfInfo = (rs) => { const r = rs.filter((x) => x.cmd === "ArenaInfo").pop(); return r && r.data && r.data.rank ? Number(r.data.rank.rank) : 0; };

(async () => {
  const S = await common.prepare({ name: "arena_server_exit", fixture: { lv: 30, gold: 1000000, stone: 10000, vip: 8, heroes: HERO_LINEUP, arena: true } });
  const { c, shots, result } = S;
  const nav = lib.nav(c);
  await lib.hookReplies(c);
  let r = await openMod.open(c, "arena", {});
  result.check("mở được màn Đấu trường", r.ok, r.how + (r.why ? " — " + r.why : ""));
  if (!r.ok) { result.summary(); process.exit(1); }
  let rs = await lib.repliesTake(c);
  const rank0 = rankOfInfo(rs);
  let lb = await common.labels(c);
  if (lb.some((t) => /Chiến lần nữa/i.test(t)) && lb.some((t) => t === "Làm mới")) { await act.click(c, "Làm mới", { wait: 2200 }); await lib.sleep(1200); }
  const khieu = await act.click(c, "Khiêu chiến", { wait: 3000 });
  result.check("bấm được 'Khiêu chiến'", khieu.ok && khieu.reaction !== "dead", khieu.reaction || khieu.why);
  const t0 = Date.now();
  await nav.press({ x: START_BTN[0], y: START_BTN[1] }, { wait: 500 });
  // Đợi ArenaFight reply + cảnh phát lại (đồng hồ trận).
  let fightReply = null, replaying = false;
  for (let i = 0; i < 80 && !replaying; i += 1) {
    await lib.sleep(500);
    rs = rs.concat(await lib.repliesTake(c));
    fightReply = rs.filter((x) => x.cmd === "ArenaFight").pop() || fightReply;
    if (fightReply) replaying = clock(await common.labels(c)) && !(await nav.atHome());
  }
  const fd = fightReply && fightReply.data;
  result.check("T45d: ArenaFight trả gói NHỎ local_fight + server_settle (không biên bản)", !!fd && fd.local_fight === 1 && fd.server_settle === 1 && String(fd.fight_data || "") === "" && JSON.stringify(fd).length < 20000,
    fd ? JSON.stringify({ lf: fd.local_fight, ss: fd.server_settle, bytes: JSON.stringify(fd).length, ms_to_scene: Date.now() - t0 }) : "không có reply");
  result.check("vào cảnh trận (client tự đánh)", replaying, String(await nav.where()).slice(0, 40));
  await lib.sleep(2500);
  await lib.shot(c, path.join(shots, "t45_replay.png"));

  // Thoát giữa trận: ⏸ → "Thoát chiến đấu" → đo tới MainScene.
  await nav.press({ x: PAUSE[0], y: PAUSE[1] }, { wait: 1200 });
  rs = []; await lib.repliesTake(c);
  const tExit = Date.now();
  const q = await act.click(c, "Thoát chiến đấu", { wait: 0 });
  let tHome = 0;
  for (let i = 0; i < 200; i += 1) {
    if (await nav.atHome()) { tHome = Date.now(); break; }
    await lib.sleep(50);
  }
  result.check("bấm 'Thoát chiến đấu' ⇒ về MainScene", q.ok && !!tHome, "ms từ bấm Thoát tới MainScene: " + (tHome ? tHome - tExit : "KHÔNG về") + " (gồm ≤1 vòng poll 50 ms)");
  console.log("EXIT_MS " + (tHome ? tHome - tExit : -1));
  const after = await lib.repliesTake(c);
  result.check("thoát KHÔNG sinh ArenaFightReport (không mô phỏng nốt)", !after.some((x) => x.cmd === "ArenaFightReport"), after.map((x) => x.cmd).join(","));

  // Lịch sử + hạng đúng: mở lại Đấu trường.
  r = await openMod.open(c, "arena", {});
  rs = await lib.repliesTake(c);
  const rank1 = rankOfInfo(rs);
  result.check("mở lại Đấu trường được", r.ok, r.how);
  // Server tự chốt NỀN (không ai gửi ArenaFightReport): chờ dòng lịch sử trong DB (≤ 40 s) rồi đọc kết quả server.
  let srvWin = -1, tSettle = -1;
  const tS0 = Date.now();
  for (let i = 0; i < 80; i += 1) {
    const rows0 = lib.dbSql(c, "SELECT data->'arena'->'history'->0->>'is_atk_win' AS w FROM characters WHERE id = $1", [S.acc.character_id]);
    if (rows0 && rows0[0] && rows0[0].w !== null && rows0[0].w !== undefined) { srvWin = Number(rows0[0].w); tSettle = Date.now() - tS0; break; }
    await lib.sleep(500);
  }
  result.check("server tự chốt nền: có dòng lịch sử trong DB (không report)", srvWin >= 0, "sau " + tSettle + " ms kể từ lúc Thoát + mở lại");
  console.log("SETTLE_MS " + tSettle);
  await openMod.closeAll(c);
  await lib.repliesTake(c);
  r = await openMod.open(c, "arena", {});
  rs = await lib.repliesTake(c);
  const rank1b = rankOfInfo(rs) || rank1;
  const hist = await act.click(c, "Lịch sử", { wait: 2800, shot: path.join(shots, "t45_lich_su.png") });
  lb = await common.labels(c);
  const rows = lb.filter((t) => /(trước|giây|phút)$/i.test(t));
  result.check("Lịch sử có dòng trận vừa đánh", hist.ok && rows.length > 0, rows.slice(0, 2).join(" / "));
  const won = srvWin === 1;
  result.check("hạng đúng kết quả: thắng ⇒ lên hạng đối thủ, thua ⇒ giữ " + rank0, won ? rank1b > 0 && rank1b < rank0 : rank1b === rank0, "rank " + rank0 + " → " + rank1b + " (server is_atk_win=" + srvWin + ")");
  await openMod.closeAll(c);
  const bad = await common.problems(c);
  result.check("không lỗi JS/listener", bad.length === 0, bad.slice(0, 3).join(" | "));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
