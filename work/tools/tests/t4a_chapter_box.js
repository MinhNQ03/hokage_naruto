// T4a — bug class "rơi đồ lấy box bằng công thức tự chế" (#63, #65, #66, #70).
//
// Người chơi thấy: đánh ải Săn Bắt / Thí Luyện / Chinh Phục xong KHÔNG rơi món nào (dù màn ải vẫn
// liệt kê phần thưởng); mở rương Tranh Bá ra đồ của box khác và không bao giờ có điểm Tranh Bá.
// Nguyên nhân: server tự tính box = chapterId − 40000 (55041 → 15041, 60001 → 20001 = box không tồn
// tại), trong khi box thật nằm ở bảng `chapter_box` (55041 → 40041, 60001 → 60011/60012).
// Kỳ vọng lấy từ oracle_modes.chapterBoxId / chapterBoxRewards (đọc chính bảng chapter_box):
//  1. S.chapterBoxId(ải) khớp oracle cho MỌI ải có dòng chapter_box.
//  2. Bốn chế độ: Before*Fight trả `items` khác rỗng và mọi món thuộc box_drop của box thật;
//     After*Fight trao đúng chừng ấy món vào túi.
//  3. Rương Tranh Bá (OpenNinjaFightBox): số món = chapter.min/max_box_drop của ải, nội dung thuộc
//     chapter_box của ải đó.
const path = require("path");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const O = require("../spec/oracle_modes");
const S = require(path.join(__dirname, "../../server/state"));

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

const boxDropPool = {};
for (const r of CONF.box_drop) (boxDropPool[r.box_id] = boxDropPool[r.box_id] || []).push(r);
const chapterById = {};
for (const c of CONF.chapter) chapterById[c.id] = c;
const boxesOf = (cid) => CONF.chapter_box.filter((r) => Number(r.chapter_id) === Number(cid)).map((r) => Number(r.box_id));

// ---- 1. khớp oracle cho mọi ải + box phải có box_drop
let mismatch = 0, noPool = 0;
for (const r of CONF.chapter_box) {
  const cid = Number(r.chapter_id);
  if (S.chapterBoxId(cid) !== O.chapterBoxId(cid)) mismatch++;
}
check(mismatch === 0, "S.chapterBoxId khớp oracle_modes.chapterBoxId cho mọi " + CONF.chapter_box.length + " dòng chapter_box");
for (const cid of Object.keys(chapterById)) {
  const rows = S.chapterBoxes(cid);
  if (rows.length && rows.every((r) => !(boxDropPool[r.box_id] || []).length)) noPool++;
}
// 102 ải (ải cao cấp/các chế độ khác) có chapter_box trỏ box mà ConfigData không có dòng box_drop —
// đó là thiếu dữ liệu config, không phải công thức. Bốn chế độ đang sửa phải sạch (kiểm ở dưới).
console.log("INFO  " + noPool + " ải có chapter_box trỏ box không có box_drop trong config (dữ liệu config thiếu)");

// ải của 4 chế độ đang sửa: Săn Bắt (difficult 5), Thí Luyện (4), Chinh Phục (8), Tranh Bá (6).
const modeChapters = (difficult) => CONF.chapter.filter((c) => Number(c.difficult) === difficult).map((c) => Number(c.id));
for (const [name, difficult] of [["Săn Bắt", 5], ["Thí Luyện", 4], ["Chinh Phục", 8], ["Tranh Bá", 6]]) {
  const ids = modeChapters(difficult);
  const bad = ids.filter((cid) => S.chapterBoxId(cid) !== O.chapterBoxId(cid) || S.chapterBoxes(cid).length === 0 ||
    !S.chapterBoxes(cid).some((r) => (boxDropPool[r.box_id] || []).length));
  const wrongOld = ids.filter((cid) => S.chapterBoxId(cid) === Number(cid) - 40000);
  check(bad.length === 0, name + ": " + ids.length + " ải đều có box theo chapter_box (sai " + bad.length + ")");
  check(wrongOld.length < ids.length, name + ": " + wrongOld.length + "/" + ids.length + " ải còn trùng công thức chapterId-40000 (ải đặc biệt thì phải khác)");
}

// ---- 2. bốn chế độ qua handler thật (in-process, không cần WS): items khác rỗng + đúng box
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
global.__player = S.attr;
// Ải Thí Luyện/Săn Bắt/Chinh Phục đòi cấp đội 14..45 (chapter.lv_limit; T11b #90 áp đúng luật), nên
// đặt tài khoản ở cấp đủ vào — phép kiểm ở đây là BẢNG RƠI ĐỒ, không phải luật mở ải.
S.attr.team_lv = 120;
const HEROES = String(Object.keys(S.starterLoadout().heroes).join(","));

function poolOfChapter(cid) {
  const ids = new Set();
  for (const box of boxesOf(cid)) for (const r of boxDropPool[box] || []) ids.add(Number(r.item_id));
  return ids;
}

// Mỗi chế độ chỉ mở vài thứ trong tuần (`chapter.open_weekday`, mốc 05:00 — san_bat_thi_luyen.md):
// lấy ải ĐẦU TIÊN của chế độ đang mở hôm nay; nếu hôm nay cả chế độ đóng thì bỏ phần chạy thật
// (phần đối chiếu chapter_box cho MỌI ải đã kiểm ở mục 1).
const SIDE = require(path.join(__dirname, "../../server/side_effects"));
const openToday = (c) => {
  const days = String((c && c.open_weekday) || "").split("/").map(Number).filter((n) => n > 0);
  return !days.length || days.indexOf(SIDE.weekday()) >= 0;
};
const openChapterOf = (difficult) => CONF.chapter.filter((c) => Number(c.difficult) === Number(difficult) && openToday(c))[0];
for (const [name, difficult] of [["Săn Bắt", 5], ["Thí Luyện", 4], ["Chinh Phục", 8]]) {
  const first = openChapterOf(difficult);
  if (!first) { console.log("INFO  " + name + ": hôm nay cả chế độ đóng (open_weekday) — bỏ phần chạy thật"); continue; }
  const cid = Number(first.id);
  const ch = chapterById[cid];
  S.attr.sp = 999;
  const before = handlers.BeforeSpecialFight([cid, difficult, HEROES]);
  check(!!before.sign, name + " BeforeSpecialFight ải " + cid + ": có sign");
  check((before.items || []).length >= 1,
    name + " ải " + cid + ": rơi " + (before.items || []).length + " món (trước đây 0 — box " + (cid - 40000) + " không tồn tại, box thật " + O.chapterBoxId(cid) + ")");
  const allowed = poolOfChapter(cid);
  check((before.items || []).every((r) => allowed.has(Number(r.item_id))),
    name + " ải " + cid + ": mọi món thuộc box_drop của chapter_box (" + before.items.map((r) => r.item_id).join(",") + ")");
  check((before.items || []).length <= Math.max(Number(ch.min_box_drop) || 1, Number(ch.max_box_drop) || 1),
    name + " ải " + cid + ": số món ≤ max_box_drop " + ch.max_box_drop);
  const itemBefore = (before.items || []).reduce((n, r) => n + (Number(r.amount) || 1), 0);
  const bagBefore = (S.items[before.items[0] && before.items[0].item_id] || 0);
  const after = handlers.AfterSpecialFight([before.sign, 1, 3]);
  check(!(after && after.error), name + " ải " + cid + ": AfterSpecialFight nhận trận");
  const granted = (after.items || []).length;
  check(granted === (before.items || []).length, name + " ải " + cid + ": thắng trao đúng " + granted + " món đã báo");
  const bagAfter = (S.items[before.items[0] && before.items[0].item_id] || 0);
  check(itemBefore === 0 || bagAfter > bagBefore, name + " ải " + cid + ": túi tăng thật (" + bagBefore + " -> " + bagAfter + ")");
}

// ---- 3. rương Tranh Bá: đúng ải, đúng box, số món theo config
{
  S.takePushes();
  handlers.ResetNinjaFight([0]);           // độ khó 1
  const bf = handlers.BeforeNinjaFight([HEROES]);
  const af = handlers.AfterNinjaFight([bf.sign, 1]);
  check(!(af && af.error), "Tranh Bá: thắng đợt 1");
  const box = handlers.OpenNinjaFightBox([1]);
  const ch = chapterById[60001];
  const allowed = poolOfChapter(60001);
  check((box.items || []).length >= 1, "Tranh Bá đợt 1: rương mở ra " + (box.items || []).length + " món (trước đây lấy box 60011 sai nội dung, 3 món)");
  // J132: mở rương đợt = mở TẤT CẢ dòng chapter_box của ải (ải 60001 = 2 rương), mỗi rương 1 món;
  // `min/max_box_drop` = số món MỖI rương, KHÔNG phải tổng (game_spec/tranh_ba.md:80-87,
  // client ExpeditionBoxView.js:43-75 gộp theo box_id). Sửa dòng cũ đòi "≤ max_box_drop 1".
  const chBoxCount = CONF.chapter_box.filter((r) => Number(r.chapter_id) === 60001).length;
  check((box.items || []).length === chBoxCount,
    "Tranh Bá đợt 1: số món = số rương chapter_box " + chBoxCount + " (được " + (box.items || []).length + ")");
  check((box.items || []).every((r) => allowed.has(Number(r.item_id))),
    "Tranh Bá đợt 1: nội dung thuộc chapter_box của ải 60001 (" + box.items.map((r) => r.item_id).join(",") + ")");
  const again = handlers.OpenNinjaFightBox([1]);
  check(!!(again && again.error), "Tranh Bá: mở lại cùng rương bị chặn");
}

// ---- 4. không còn công thức id box tự chế trong server (quét tĩnh)
{
  const fs = require("fs");
  const dir = path.join(__dirname, "../../server");
  const bad = [];
  const walk = (d) => {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (fs.statSync(p).isDirectory()) { if (f !== "node_modules") walk(p); continue; }
      if (!f.endsWith(".js")) continue;
      const src = fs.readFileSync(p, "utf8");
      src.split("\n").forEach((line, i) => {
        if (/^\s*(\/\/|\*)/.test(line)) return; // bỏ comment
        if (/chapterId\s*-\s*40000|chapter_id\s*-\s*40000|chapter\s*-\s*40000|60000\s*\+\s*difficult/.test(line)) bad.push(p + ":" + (i + 1) + " " + line.trim());
      });
    }
  };
  walk(dir);
  check(bad.length === 0, "không còn công thức box tự chế trong server" + (bad.length ? " — " + bad.join(" | ") : ""));
}

console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "KẾT QUẢ: PASS");
process.exit(fails ? 1 : 0);
