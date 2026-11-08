// T45 — LÔI ĐÀI do SERVER mô phỏng 3 ván: vào trận (phát lại 3 biên bản) → Thoát GIỮA ván ⇒ MainScene ngay, Lịch sử có dòng.
// Cần mock có MOCK_DARK_HOUR=15 (ép giờ mở): MOCK_DARK_HOUR=15 bash work/tools/click/env.sh up 69
// (đã gồm trong chuỗi cũ:)
//
// Chuỗi người chơi thật: làng → Lôi Đài → "Khiêu chiến" → chọn đối thủ (Khiêu chiến ở thẻ) → màn đội hình
// (3 đội 5/5 đã xếp) → Bước tiếp theo ×2 → Đồng ý → CẢNH ĐÁNH THẬT (ván 1) → kết quả → ván 2 → kết quả →
// ván 3 → kết quả CẢ TRẬN → về làng → mở lại Lôi Đài: hạng ĐÃ ĐỔI (điều 7), còn 4/5 lượt → "Lịch sử" có dòng.
//
// Tài khoản mẫu do fixture dựng (Lv52 + 15 ninja + 3 đội công/thủ + ninja cùng cấp) — state bằng script,
// hành vi trong trận là CLICK THẬT, kết quả do ENGINE của client quyết định (không phải server đoán).
//
//   bash work/tools/click/env.sh up 3
//   node work/tools/click/fixture.js --slot 3 --lv 52 ... --dark --hero-lv 52 --out work/tools/click/logs/3/j64_acc.json
//   node work/tools/click/scenarios/dark_arena_flow.js --slot 3 \
//        --acc work/tools/click/logs/3/j64_acc.json --shots work/tools/reports/T15d
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const HERO_15 = "10010,10020,10030,10040,10050,10060,10070,10080,10090,10100,10110,10120,10130,10140,10150";
const RESULT_EXIT = [981, 506]; // nút mũi tên thoát màn kết quả (nút ảnh, /ui không có chữ)
const CARD_FALLBACK = { x: 568, y: 404 }; // nút "Khiêu chiến" của thẻ đối thủ thứ nhất

const labelsHaveClock = (labels) => labels.some((t) => /^\d\d:\d\d$/.test(t));
const labelsOf = async (c) => (await common.labels(c));

// Đọc trạng thái Lôi Đài trong DB (T5b ghi sau mỗi lệnh): hạng, lượt đã dùng, lịch sử.
function darkOf(c, characterId) {
  const rows = lib.dbSql(c, "SELECT data FROM characters WHERE id = $1", [characterId]);
  const d = rows[0] && (typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data);
  return {
    rank: Number((((d || {}).misc || {}).darkArena || {}).rank) || 0,
    fightCount: Number((((d || {}).misc || {}).darkArena || {}).fightCount) || 0,
    history: (((d || {}).arena || {}).dark_history) || [],
  };
}
async function waitDark(c, characterId, pred, ms) {
  const end = Date.now() + (ms || 20000);
  let last = null;
  while (Date.now() < end) {
    last = darkOf(c, characterId);
    if (pred(last)) return last;
    await lib.sleep(300);
  }
  return last;
}
// Nút "Khiêu chiến" của thẻ đối thủ (ccui.Button không có title ⇒ /ui trả listener rỗng): lấy node bấm
// được nhỏ nằm giữa màn, thay vì đoán toạ độ.
async function findFoeCard(nav) {
  const bs = (await nav.buttons()).filter((b) => b.enabled !== false && !String(b.label || "").trim()
    && b.w > 80 && b.w < 200 && b.y > 300 && b.y < 500);
  return bs.sort((a, b) => a.x - b.x)[0] || null;
}
async function waitLabel(c, re, ms) {
  return lib.waitFor(async () => (await labelsOf(c)).some((t) => re.test(t)), String(re), ms || 30000, 400);
}
async function clickResultExit(nav, c) {
  await nav.press({ x: RESULT_EXIT[0], y: RESULT_EXIT[1] }, { wait: 2500 });
}
async function runRound(c, nav, result, shots, tag) {
  const inFight = await lib.waitFor(async () => (/FightScene/.test(String(await nav.where())) ? "FightScene" : null), "FightScene", 25000, 400);
  result.check("ván " + tag + ": vào cảnh đánh thật (FightScene)", !!inFight, String(inFight || "").slice(0, 40));
  await act.setTimeScale(c, 20); // fast_fight: chỉ Verify mode
  await lib.shot(c, path.join(shots, "j64_" + tag + "_trong_tran.png"));
  const ended = await waitLabel(c, /Dữ liệu/i, 90000);
  result.check("ván " + tag + ": trận kết thúc, có màn kết quả", !!ended, (await labelsOf(c)).slice(-5).join(" / "));
  await act.setTimeScale(c, 1);
  await lib.shot(c, path.join(shots, "j64_" + tag + "_ket_qua.png"));
  return ended;
}

(async () => {
  const S = await common.prepare({
    name: "dark_server_exit",
    fixture: { lv: 52, gold: 1000000, stone: 10000, vip: 8, guide: "done", heroes: HERO_15, dark: true, heroLv: 52 },
  });
  const { c, acc, shots, result } = S;
  const nav = lib.nav(c);

  // 1. Mở màn Lôi Đài bằng click ở làng (open.js gọi hàm mở màn của client). Hạng khởi đầu do
  // `DarkArenaInfo` của lần mở màn đầu cấp + T5b ghi lại, nên đọc SAU bước này.
  const open1 = await openMod.open(c, "shadow", {});
  result.check("mở được màn Lôi Đài Kage", open1.ok, open1.how + (open1.why ? " — " + open1.why : ""));
  if (!open1.ok) { result.summary(); process.exit(1); }
  const before = await waitDark(c, acc.character_id, (d) => d.rank > 0, 20000);
  result.check("tài khoản có hạng Lôi Đài > 0 trước trận", before.rank > 0, "rank=" + before.rank);
  let lb = await labelsOf(c);
  result.check("màn có 3 đội thủ/đội công + nút Khiêu chiến + Lịch sử",
    lb.some((t) => /Quy tắc/.test(t)) && lb.some((t) => /Khiêu chiến/.test(t)) && lb.some((t) => /Lịch sử/.test(t)),
    lb.filter((t) => /Quy tắc|Khiêu chiến|Lịch sử|Bảng XH/.test(t)).join(" / "));
  await lib.shot(c, path.join(shots, "j64_01_mo_man.png"));

  // 2. "Khiêu chiến" (màn chính) → danh sách 3 đối thủ.
  const main = await act.click(c, "Khiêu chiến", { wait: 2500, shot: path.join(shots, "j64_02_doi_thu.png") });
  result.check("bấm 'Khiêu chiến' mở danh sách đối thủ", main.ok && main.reaction !== "dead", main.reaction || main.why);
  const card = await lib.waitFor(async () => findFoeCard(nav), "thẻ đối thủ", 8000, 300);
  result.check("danh sách có thẻ đối thủ bấm được", !!card, card ? "x=" + Math.round(card.x) + " y=" + Math.round(card.y) : "không thấy");
  if (!card) { result.summary(); process.exit(1); }

  // 3. "Khiêu chiến" ở THẺ đối thủ → màn đội hình 3 đội 5/5.
  const pressed = await nav.press({ x: (card || CARD_FALLBACK).x, y: (card || CARD_FALLBACK).y }, { wait: 3000 });
  result.check("chọn được đối thủ (vào màn đội hình Lôi Đài)", !!pressed && pressed.reaction !== "dead", (pressed && pressed.reaction) || "");
  lb = await labelsOf(c);
  const teams = lb.filter((t) => /Đội [123]\s*\(5\/5\)/.test(t));
  const power = lb.find((t) => /Chiến lực/i.test(t)) || "";
  result.check("màn đội hình có đủ 3 đội 5/5 + chiến lực", teams.length === 3 && /[1-9]\d*/.test(power.replace(/,/g, "")),
    teams.join(" / ") + " · " + power.replace(/\s+/g, " "));
  await lib.shot(c, path.join(shots, "j64_03_doi_hinh.png"));

  // 4. Bước tiếp theo ×2 → Đồng ý → server mô phỏng 3 ván + chốt → client PHÁT LẠI (ReplayScene).
  await lib.hookReplies(c);
  const bt1 = await act.click(c, "Bước tiếp theo", { wait: 900 });
  const bt2 = await act.click(c, "Bước tiếp theo", { wait: 900 });
  const t0 = Date.now();
  const ok = await act.click(c, "Đồng ý", { wait: 500 });
  result.check("bấm đủ 'Bước tiếp theo' ×2 rồi 'Đồng ý' để vào trận", bt1.ok && bt2.ok && ok.ok && ok.reaction !== "dead", [bt1.reaction, bt2.reaction, ok.reaction].join(" / "));
  let rs = [], fightReply = null, replaying = false;
  for (let i = 0; i < 80 && !replaying; i += 1) {
    await lib.sleep(500);
    rs = rs.concat(await lib.repliesTake(c));
    fightReply = rs.filter((x) => x.cmd === "DarkArenaFight").pop() || fightReply;
    if (fightReply) replaying = labelsHaveClock(await labelsOf(c)) && !(await nav.atHome());
  }
  const fd = fightReply && fightReply.data;
  result.check("T45d: DarkArenaFight trả gói NHỎ local_fight + server_settle (3 seed + đội thủ, không biên bản)", !!fd && fd.local_fight === 1 && fd.server_settle === 1 && JSON.stringify(fd).length < 20000,
    fd ? JSON.stringify({ lf: fd.local_fight, ss: fd.server_settle, bytes: JSON.stringify(fd).length, ms_to_scene: Date.now() - t0 }) : "không có reply");
  result.check("vào cảnh trận ván 1 (client tự đánh)", replaying, String(await nav.where()).slice(0, 40));
  await lib.sleep(2500);
  await lib.shot(c, path.join(shots, "t45_dark_replay.png"));
  await nav.press({ x: 62, y: 51 }, { wait: 1200 });
  await lib.repliesTake(c);
  const tExit = Date.now();
  const q = await act.click(c, "Thoát chiến đấu", { wait: 0 });
  let tHome = 0;
  for (let i = 0; i < 200; i += 1) { if (await nav.atHome()) { tHome = Date.now(); break; } await lib.sleep(50); }
  result.check("bấm 'Thoát chiến đấu' giữa ván ⇒ về MainScene", q.ok && !!tHome, "ms từ bấm Thoát tới MainScene: " + (tHome ? tHome - tExit : "KHÔNG về"));
  console.log("EXIT_MS " + (tHome ? tHome - tExit : -1));
  const after = await lib.repliesTake(c);
  result.check("thoát KHÔNG sinh ArenaFightReport", !after.some((x) => x.cmd === "ArenaFightReport"), after.map((x) => x.cmd).join(","));
  const st = await waitDark(c, acc.character_id, (d) => d.history.length > 0, 40000);
  const row = st.history[0] || {};
  result.check("server đã chốt: lượt +1, Lịch sử có dòng 3 cột ván, hạng đúng kết quả",
    st.fightCount === before.fightCount + 1 && st.history.length > 0 && [row.is_atk_win_1, row.is_atk_win_2, row.is_atk_win_3].every((x) => x === 1 || x === 2)
    && (row.is_atk_win === 1 ? st.rank < before.rank : st.rank === before.rank),
    JSON.stringify({ fc: [before.fightCount, st.fightCount], rank: [before.rank, st.rank], isWin: row.is_atk_win }));
  const open2 = await openMod.open(c, "shadow", {});
  const hist = await act.click(c, "Lịch sử", { wait: 2800, shot: path.join(shots, "t45_dark_lich_su.png") });
  lb = await labelsOf(c);
  result.check("mở Lịch sử thấy dòng trận vừa đánh", open2.ok && hist.ok && lb.some((t) => /trước/.test(t)), lb.filter((t) => /trước/.test(t)).join(" "));
  const log = await lib.log(c);
  const bad = (log.listenerErrors || []).concat(log.events || []);
  result.check("không lỗi JS/listener", bad.length === 0, bad.slice(0, 3).join(" | "));
  const sum = result.summary();
  process.exit(sum.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + ((e && e.stack) || e)); process.exit(1); });
