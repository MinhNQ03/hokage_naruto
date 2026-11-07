// T42: kiểm hàm groupEvents (cây Chu kỳ: Thẻ > Nhóm > sự kiện) của trang admin.
// t7b.js chạm `window` lúc nạp nên không require được trong node: đọc file, cắt đúng hàm bằng regex, chạy trong vm.
// Chạy: node work/tools/tests/t42_admin_event_tree.js   (exit 1 nếu có ca FAIL)
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const SRC = path.resolve(__dirname, "../../admin/public/t7b.js");
const text = fs.readFileSync(SRC, "utf8");
const m = text.match(/function groupEvents\([\s\S]*?\n}\n/);
const m2 = text.match(/function mergeEdited\([\s\S]*?\n}\n/);
const m3 = text.match(/function removeByIdx\([\s\S]*?\n}\n/);
if (!m) { console.log("FAIL: không tìm thấy groupEvents trong t7b.js"); console.log("TỔNG: 0 PASS / 1 FAIL"); process.exit(1); }
const sandbox = {};
if (!m2) { console.log("FAIL: không tìm thấy mergeEdited trong t7b.js"); console.log("TỔNG: 0 PASS / 1 FAIL"); process.exit(1); }
if (!m3) { console.log("FAIL: không tìm thấy removeByIdx trong t7b.js"); console.log("TỔNG: 0 PASS / 1 FAIL"); process.exit(1); }
vm.runInNewContext(m[0] + m2[0] + m3[0] + "\n;this.groupEvents = groupEvents; this.mergeEdited = mergeEdited; this.removeByIdx = removeByIdx;", sandbox);
const { groupEvents, mergeEdited, removeByIdx } = sandbox;

// Thứ tự thẻ trong meta khác số thẻ (2 đứng trước 1) để kiểm "thứ tự theo meta".
const META = {
  cards: [{ card: 2, title: "Đổi Thưởng" }, { card: 1, title: "Ưu Đãi Nạp" }, { card: 99, title: "Sự Kiện Khác" }],
  kinds: [{ kind: 10, card: 1 }, { kind: 15, card: 2 }],
};
const ev = (id, title, kind, sort) => ({ id, title, kind, sort: sort || 0 });

let pass = 0, fail = 0;
function check(name, fn) {
  try {
    const r = fn();
    if (r === true) { pass++; console.log("PASS " + name); }
    else { fail++; console.log("FAIL " + name + " — " + r); }
  } catch (e) { fail++; console.log("FAIL " + name + " — ném lỗi: " + e.message); }
}
const cardOf = (tree, n) => tree.find((c) => c.card === n);

const rows = [ev(1, "VIP Pack;VIP 9", 10), ev(2, "VIP Pack;VIP 10", 10), ev(3, "Scroll Exchange;x", 15)];
const tree = groupEvents(rows, META);

check("thứ tự thẻ theo meta.cards (2, 1, 99)", () => {
  const got = tree.map((c) => c.card).join(",");
  return got === "2,1,99" ? true : "được " + got;
});
check("thẻ 1 có 1 nhóm 2 sự kiện (VIP Pack)", () => {
  const c = cardOf(tree, 1);
  if (c.groups.length !== 1) return "số nhóm " + c.groups.length;
  const g = c.groups[0];
  if (g.name !== "VIP Pack" || g.idx.length !== 2) return "nhóm " + JSON.stringify(g);
  return true;
});
check("thẻ 2 có 1 nhóm (Scroll Exchange)", () => {
  const c = cardOf(tree, 2);
  if (c.groups.length !== 1 || c.groups[0].name !== "Scroll Exchange" || c.groups[0].idx.join() !== "2") return JSON.stringify(c);
  return true;
});
check("thẻ 99 có mặt dù rỗng", () => {
  const c = cardOf(tree, 99);
  return c && c.groups.length === 0 ? true : "được " + JSON.stringify(c);
});
check("sort giảm dần trong nhóm (sort 5 đứng trước sort 1)", () => {
  const r = [ev(1, "A;x", 10, 1), ev(2, "A;y", 10, 5)];
  const g = groupEvents(r, META)[1].groups[0];
  return g.idx.join() === "1,0" ? true : "idx " + g.idx.join();
});
check("sort bằng nhau thì id tăng dần", () => {
  const r = [ev(7, "A;x", 10, 3), ev(4, "A;y", 10, 3)];
  const g = groupEvents(r, META)[1].groups[0];
  return g.idx.join() === "1,0" ? true : "idx " + g.idx.join();
});
check("kind lạ (777) vào thẻ 99", () => {
  const r = [ev(5, "Lạ;x", 777)];
  const c = cardOf(groupEvents(r, META), 99);
  return c.groups.length === 1 && c.groups[0].name === "Lạ" && c.groups[0].idx.join() === "0" ? true : JSON.stringify(c);
});
check("tên nhóm cắt trước ';' và bỏ khoảng trắng", () => {
  const r = [ev(1, "  VIP Pack ;VIP 9", 10)];
  const g = cardOf(groupEvents(r, META), 1).groups[0];
  return g.name === "VIP Pack" ? true : "tên '" + g.name + "'";
});
check("mọi chỉ số sự kiện xuất hiện đúng 1 lần", () => {
  const all = [];
  groupEvents(rows.concat([ev(9, "Lạ;x", 777)]), META).forEach((c) => c.groups.forEach((g) => all.push(...g.idx)));
  all.sort((a, b) => a - b);
  return all.join() === "0,1,2,3" ? true : "được " + all.join();
});

check("mergeEdited: chữ nhập đè giá trị cũ, trường không có trên form giữ nguyên", () => {
  const rows = [{ id: 1, title: "A", x: 7 }, { id: 2, title: "B", x: 8 }];
  const got = mergeEdited(rows, [{ id: 1, title: "A2" }, { id: 2, title: "B", why: "w" }]);
  const want = [{ id: 1, title: "A2", x: 7 }, { id: 2, title: "B", x: 8, why: "w" }];
  return JSON.stringify(got) === JSON.stringify(want) ? true : "được " + JSON.stringify(got);
});
check("mergeEdited: không đổi số dòng và không sửa rows gốc", () => {
  const rows = [{ id: 1, title: "A" }];
  const got = mergeEdited(rows, [{ id: 1, title: "Z" }]);
  return got.length === 1 && rows[0].title === "A" ? true : "rows gốc bị đổi";
});
const R = () => [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }];
const ids = (rs) => rs.map((e) => e.id).join(",");
check("removeByIdx: xoá nhóm giữa (idx 1,2) giữ đúng phần còn lại", () => {
  const got = removeByIdx(R(), [1, 2]);
  return ids(got) === "1,4,5" ? true : "được " + ids(got);
});
check("removeByIdx: xoá cả thẻ (mọi idx) ra mảng rỗng", () => {
  const got = removeByIdx(R(), [0, 1, 2, 3, 4]);
  return got.length === 0 ? true : "còn " + ids(got);
});
check("removeByIdx: idx rỗng thì không đổi", () => {
  const rows = R();
  const got = removeByIdx(rows, []);
  return ids(got) === "1,2,3,4,5" && got !== rows ? true : "được " + ids(got);
});
check("removeByIdx: không sửa mảng gốc, bỏ qua idx lạ/trùng", () => {
  const rows = R();
  const got = removeByIdx(rows, [0, 0, 99]);
  return ids(got) === "2,3,4,5" && ids(rows) === "1,2,3,4,5" ? true : "got " + ids(got) + " / gốc " + ids(rows);
});
console.log("TỔNG: " + pass + " PASS / " + fail + " FAIL");
process.exit(fail ? 1 : 0);
