// KỊCH BẢN CLICK KIỂM — LÔI ĐÀI KAGE 3 VÁN (J64 #139).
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
    name: "dark_arena_flow",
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

  // 4. Bước tiếp theo ×2 → Đồng ý → ván 1 → ván 2 → ván 3 (mỗi ván là một cảnh đánh THẬT).
  const bt1 = await act.click(c, "Bước tiếp theo", { wait: 900 });
  const bt2 = await act.click(c, "Bước tiếp theo", { wait: 900 });
  const ok = await act.click(c, "Đồng ý", { wait: 4000, shot: path.join(shots, "j64_04_vao_tran.png") });
  result.check("bấm đủ 'Bước tiếp theo' ×2 rồi 'Đồng ý' để vào trận", bt1.ok && bt2.ok && ok.ok && ok.reaction !== "dead",
    [bt1.reaction, bt2.reaction, ok.reaction].join(" / "));
  await runRound(c, nav, result, shots, "van1");
  await clickResultExit(nav, c);
  await lib.sleep(1200);
  await runRound(c, nav, result, shots, "van2");
  await clickResultExit(nav, c);
  await lib.sleep(1200);
  await runRound(c, nav, result, shots, "van3");
  await lib.shot(c, path.join(shots, "j64_05_ket_qua_ca_tran.png"));

  // 5. Về làng → mở lại Lôi Đài: hạng ĐÃ ĐỔI (điều 7) + còn 4/5 lượt + Lịch sử có dòng.
  await clickResultExit(nav, c);
  const home = await waitLabel(c, /Cốt Truyện/i, 20000);
  result.check("thoát màn kết quả về làng", !!home, (await labelsOf(c)).slice(0, 4).join(" / "));
  const after = await waitDark(c, acc.character_id, (d) => d.history.length > 0 && (d.rank !== before.rank || d.fightCount > before.fightCount), 25000);
  result.check("server đã áp kết quả: lượt tăng đúng 1 (mỗi TRẬN 1 lượt), có dòng Lịch sử",
    after.fightCount === before.fightCount + 1 && after.history.length > 0,
    "fightCount " + before.fightCount + "→" + after.fightCount + " · rows=" + after.history.length);
  const row = after.history[0] || {};
  result.check("Lịch sử có đủ 3 cột ván + hạng đổi khi thắng (điều 7)",
    [row.is_atk_win_1, row.is_atk_win_2, row.is_atk_win_3].every((x) => x === 1 || x === 2)
    && ((row.is_atk_win_1 === 1 && row.is_atk_win_2 === 1) || row.is_atk_win_3 === 1),
    JSON.stringify({ w: [row.is_atk_win_1, row.is_atk_win_2, row.is_atk_win_3], rank_change: row.rank_change }));
  result.check("THẮNG ⇒ hạng đổi sang hạng đối thủ cao hơn (điều 7)", after.rank < before.rank,
    "rank " + before.rank + "→" + after.rank + " (rank_change=" + row.rank_change + ")");

  const open2 = await openMod.open(c, "shadow", {});
  result.check("mở lại màn Lôi Đài", open2.ok, open2.how + (open2.why ? " — " + open2.why : ""));
  lb = await labelsOf(c);
  result.check("màn hiện HẠNG MỚI sau trận (người chơi nhìn thấy)", lb.includes(String(after.rank)),
    "hạng " + after.rank + " có trên màn: " + lb.includes(String(after.rank)));
  await lib.shot(c, path.join(shots, "j64_06_hang_doi.png"));

  const hist = await act.click(c, "Lịch sử", { wait: 2500, shot: path.join(shots, "j64_07_lich_su.png") });
  lb = await labelsOf(c);
  result.check("mở Lịch sử có dòng trận vừa đánh (tên đối thủ + thời gian)",
    hist.ok && !!row.def_name && lb.some((t) => String(t) === String(row.def_name)),
    "đối thủ=" + row.def_name + " · " + lb.filter((t) => /trước/.test(t)).join(" "));

  // 6. Không lỗi JS/listener trong suốt lượt click.
  const log = await lib.log(c);
  const bad = (log.listenerErrors || []).concat(log.events || []);
  result.check("không lỗi JS/listener", bad.length === 0, bad.slice(0, 3).join(" | "));

  const sum = result.summary();
  process.exit(sum.fail ? 1 : 0);
})().catch((e) => {
  console.error("LỖI kịch bản: " + ((e && e.stack) || e));
  process.exit(1);
});
