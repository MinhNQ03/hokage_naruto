// T47: kiểm các hàm thuần của bảng dòng đổi (nhóm Đổi thưởng types 15) ở trang admin Chu kỳ.
// t7b.js chạm `window` lúc nạp nên không require được: đọc file, cắt khối T47 + exchangeParse/Build + vài hàm phụ, chạy trong vm.
// Chạy: node work/tools/tests/t47_admin_exchange_table.js   (exit 1 nếu có ca FAIL)
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const text = fs.readFileSync(path.resolve(__dirname, "../../admin/public/t7b.js"), "utf8");
const grab = (re, what) => { const m = text.match(re); if (!m) { console.log("FAIL: không thấy " + what); console.log("TỔNG: 0 PASS / 1 FAIL"); process.exit(1); } return m[0]; };
const code = [
  grab(/function exchangeParse\([\s\S]*?\n}\n[\s\S]*?function exchangeBuild\([\s\S]*?\n}\n/, "exchangeParse/Build"),
  grab(/const exchangeTitle[\s\S]*?(?=\n\/\/ "mô tả chính)/, "khối T47 (exchangeTitle…moveExchangeLine)"),
  grab(/function contentSplit\([\s\S]*?\n}\n[\s\S]*?function contentJoin\([\s\S]*?\n}\n/, "contentSplit/Join"),
  grab(/function nextEventId\([\s\S]*?\n}\n/, "nextEventId"),
  grab(/function newGroupRow\([\s\S]*?\n}\n/, "newGroupRow"),
  grab(/function groupEvents\([\s\S]*?\n}\n/, "groupEvents"),
  grab(/function ensureOption\([\s\S]*?\n}\n/, "ensureOption (T48)"),
  grab(/function mergeEdited\([\s\S]*?\n}\n/, "mergeEdited"),
].join("\n");
const sb = {};
vm.runInNewContext(code + "\n;Object.assign(this,{exchangeBuild,exchangeParse,isExchangeGroup,toExchangeGroup,rowsToExchangeGroup,exchangeGroupToRows,exchangeDupNeed,exchangeSplitLine,appendExchangeLine,moveExchangeLine,contentSplit,contentJoin,nextEventId,newGroupRow,groupEvents,ensureOption,mergeEdited});", sb);
const F = sb;

let pass = 0, fail = 0;
const J = (x) => JSON.stringify(x);
function check(name, fn) {
  try { const r = fn(); if (r === true) { pass++; console.log("PASS " + name); } else { fail++; console.log("FAIL " + name + " — " + r); } }
  catch (e) { fail++; console.log("FAIL " + name + " — ném lỗi: " + e.message); }
}
const mk = (id, sort, cond, rw) => ({ id, title: "Scroll Exchange;Đổi cuộn", content: "mô tả;dòng 2<>phụ", kind: 120, types: 15, conditions: cond, cycle: "forever", why: "w" + id, from: 1000, to: 2000, sort, rewards: rw || [{ type: 1, item_id: 5, amount: 1 }] });
const rows = [
  mk(120001, 1, "5;0;1,10001,100"),
  mk(120002, 2, "1;3;1,10001,100-1,10001,200-3,0,50"),
  { id: 999, title: "Khác;x", content: "", kind: 1000, types: 7, conditions: "3", cycle: "week", why: "", from: 0, to: 0, sort: 0, rewards: [] },
];

check("round-trip nhóm <-> rows giữ nguyên mọi trường", () => {
  const grp = rows.slice(0, 2);
  const g = F.rowsToExchangeGroup(grp);
  const back = F.exchangeGroupToRows(g.header, g.lines, 120002);
  // thứ tự dòng = sort giảm dần: 120002 trước
  const want = [grp[1], grp[0]].map((e) => Object.assign({}, e));
  return J(back.map((e) => [e.id, e.title, e.content, e.kind, e.types, e.conditions, e.cycle, e.why, e.from, e.to, e.rewards]))
    === J(want.map((e) => [e.id, e.title, e.content, e.kind, e.types, e.conditions, e.cycle, e.why, e.from, e.to, e.rewards])) || J(back);
});
check("sort giảm dần theo thứ tự dòng, >= 0", () => {
  const g = F.rowsToExchangeGroup(rows.slice(0, 2));
  const back = F.exchangeGroupToRows(g.header, g.lines, 0);
  return back[0].sort > back[1].sort && back[1].sort >= 0 || J(back.map((e) => e.sort));
});
check("header áp cho mọi dòng (trừ content: riêng từng dòng)", () => {
  const g = F.rowsToExchangeGroup(rows.slice(0, 2));
  g.header.name = "Tên mới"; g.header.sub = ""; g.header.kind = 130; g.header.cycle = "week"; g.header.from = 5; g.header.to = 9; g.header.content = "a<>b";
  g.lines[0].content = "100 Golden Key"; g.lines[1].content = "200 Golden Key";
  const back = F.exchangeGroupToRows(g.header, g.lines, 0);
  return back.every((e) => e.title === "Tên mới" && e.kind === 130 && e.cycle === "week" && e.from === 5 && e.to === 9 && e.types === 15) || J(back);
});
check("mỗi row giữ content riêng của dòng (header.content chỉ là mặc định)", () => {
  const g = F.rowsToExchangeGroup(rows.slice(0, 2));
  g.header.content = "mặc định<>phụ";
  g.lines[0].content = "100 Golden Key"; g.lines[1].content = "200 Golden Key";
  const back = F.exchangeGroupToRows(g.header, g.lines, 0);
  return J(back.map((e) => e.content)) === J(["100 Golden Key", "200 Golden Key"]) || J(back.map((e) => e.content));
});
check("dòng thiếu content (undefined) rơi về header.content", () => {
  const g = F.rowsToExchangeGroup(rows.slice(0, 1));
  g.header.content = "mặc định";
  delete g.lines[0].content;
  return F.exchangeGroupToRows(g.header, g.lines, 0)[0].content === "mặc định" || J(g.lines[0]);
});
check("round-trip rows có content khác nhau giữ nguyên từng dòng", () => {
  const grp = [Object.assign({}, rows[0], { content: "100 Golden Key" }), Object.assign({}, rows[1], { content: "200 Golden Key<>phụ" })];
  const g = F.rowsToExchangeGroup(grp);
  const back = F.exchangeGroupToRows(g.header, g.lines, 120002);
  const want = { 120001: "100 Golden Key", 120002: "200 Golden Key<>phụ" };
  return back.length === 2 && back.every((e) => e.content === want[e.id]) || J(back.map((e) => [e.id, e.content]));
});
check("dòng chưa có id nhận baseId+1, +2", () => {
  const g = F.rowsToExchangeGroup(rows.slice(0, 1));
  g.lines.push(Object.assign({}, g.lines[0], { id: 0 }), Object.assign({}, g.lines[0], { id: 0 }));
  const back = F.exchangeGroupToRows(g.header, g.lines, 120005);
  return J(back.map((e) => e.id)) === "[120001,120006,120007]" || J(back.map((e) => e.id));
});
check("conditions dòng đổi = exchangeBuild(times,vip,need), rewards = nhận", () => {
  const g = F.rowsToExchangeGroup([rows[1]]);
  const l = g.lines[0];
  return l.times === 1 && l.vip === 3 && l.need.length === 3 && F.exchangeBuild({ times: l.times, vip: l.vip, items: l.need }) === rows[1].conditions || J(l);
});
check("thêm dòng: id = max+1, nằm cuối, kế thừa header, sort không âm", () => {
  const out = F.appendExchangeLine(rows, [0, 1], 120002);
  const n = out[out.length - 1];
  const sorts = out.slice(0, 2).map((e) => e.sort);
  return out.length === 4 && n.id === 120003 && n.title === rows[0].title && n.kind === 120 && n.types === 15 && n.content === rows[0].content &&
    n.from === 1000 && n.to === 2000 && n.sort >= 0 && sorts.every((s) => s > n.sort) && rows[0].sort === 1 || J({ n, sorts });
});
check("thêm dòng khi sort nhỏ nhất = 0 thì cả nhóm +1", () => {
  const r2 = [mk(1, 0, "1;0;1,2,3"), mk(2, 0, "1;0;1,2,4")];
  const out = F.appendExchangeLine(r2, [0, 1], 2);
  return out[2].sort === 0 && out[0].sort === 1 && out[1].sort === 1 || J(out.map((e) => e.sort));
});
check("cảnh báo món Cần trùng: 100 + 200 Chìa = 300", () => {
  const g = F.rowsToExchangeGroup([rows[1]]);
  const d = F.exchangeDupNeed(g.lines[0]);
  return d.length === 1 && d[0].item_id === 10001 && J(d[0].amounts) === "[100,200]" || J(d);
});
check("dòng không trùng thì không cảnh báo", () => F.exchangeDupNeed(F.rowsToExchangeGroup([rows[0]]).lines[0]).length === 0);
check("tách dòng trùng: 2 dòng, mỗi dòng 1 món Chìa + món không trùng ở dòng đầu", () => {
  const l = F.rowsToExchangeGroup([rows[1]]).lines[0];
  const parts = F.exchangeSplitLine(l);
  return parts.length === 2 && J(parts[0].need) === J([{ type: 1, item_id: 10001, amount: 100 }, { type: 3, item_id: 0, amount: 50 }]) &&
    J(parts[1].need) === J([{ type: 1, item_id: 10001, amount: 200 }]) && parts[0].id === 120002 && parts[1].id === 0 &&
    parts.every((p) => p.times === 1 && p.vip === 3 && J(p.get) === J(l.get)) || J(parts);
});
check("tách xong không còn trùng; qua exchangeGroupToRows cấp id mới", () => {
  const g = F.rowsToExchangeGroup([rows[1]]);
  const lines = F.exchangeSplitLine(g.lines[0]);
  const back = F.exchangeGroupToRows(g.header, lines, 120009);
  return back.length === 2 && back[0].id === 120002 && back[1].id === 120010 && lines.every((l) => F.exchangeDupNeed(l).length === 0) && back[0].sort > back[1].sort || J(back);
});
check("đổi thứ tự dòng bằng sort", () => {
  const out = F.moveExchangeLine(rows, [0, 1], 1, 1); // 120002 (đang trên) xuống dưới
  const g = F.rowsToExchangeGroup([out[0], out[1]]);
  return J(g.lines.map((l) => l.id)) === "[120001,120002]" && rows[1].sort === 2 || J(g.lines.map((l) => l.id));
});
check("đổi thứ tự khi 2 dòng cùng sort vẫn đổi được", () => {
  const r2 = [mk(1, 0, "1;0;1,2,3"), mk(2, 0, "1;0;1,2,4")];
  const out = F.moveExchangeLine(r2, [0, 1], 1, -1);
  return J(F.rowsToExchangeGroup(out).lines.map((l) => l.id)) === "[2,1]" || J(out.map((e) => e.sort));
});
check("isExchangeGroup: chỉ khi mọi dòng types 15", () => F.isExchangeGroup(rows, [0, 1]) && !F.isExchangeGroup(rows, [0, 2]) && !F.isExchangeGroup(rows, []));
check("contentSplit/Join round-trip", () => F.contentSplit("a;b<>c")[1] === "c" && F.contentJoin("a;b", "c") === "a;b<>c" && F.contentJoin("a", "") === "a" && F.contentSplit("x")[1] === "");
check("nextEventId theo kind + bỏ id trùng", () => F.nextEventId(rows, 120) === 120003 && F.nextEventId(rows, 130) === 130001 && F.nextEventId([{ kind: 5, id: 5001 }, { kind: 6, id: 5002 }], 5) === 5003);
check("newGroupRow: kind đầu của thẻ, Đổi Thưởng => types 15 hợp lệ, giờ +7 ngày", () => {
  const r = F.newGroupRow(rows, { card: 2, kinds: [240, 230], title: "Đổi Thưởng" }, " Nhóm X ", 1700000030);
  const g = F.newGroupRow(rows, { card: 99, kinds: [], title: "Khác" }, "Y", 1700000030);
  const o = F.newGroupRow(rows, { card: 1, kinds: [2060], title: "Nạp" }, "Z", 1700000030);
  return r.kind === 240 && r.types === 15 && r.title.startsWith("Nhóm X;") && r.to - r.from === 7 * 86400 && r.from % 60 === 0 &&
    F.exchangeParse(r.conditions).items.length === 1 && g.kind === 99 && o.types !== 15 && o.kind === 2060 || J({ r, g, o });
});
check("cây luôn đủ 5 thẻ kể cả trống", () => {
  const meta = { cards: [1, 2, 3, 4, 99].map((c) => ({ card: c, title: "T" + c })), kinds: [] };
  return F.groupEvents([], meta).length === 5;
});

check("T48 toExchangeGroup: conditions \"0\" => \"1;0;\", đúng dạng giữ, rewards giữ, dòng ngoài nhóm nguyên object", () => {
  const rw = [{ type: 1, item_id: 5, amount: 2 }];
  const src = [
    { id: 1, types: 100, conditions: "0", rewards: rw },
    { id: 2, types: 100, conditions: "2;1;5,10,1", rewards: rw },
    { id: 3, types: 15, conditions: "3;0;", rewards: [] },
  ];
  const out = F.toExchangeGroup(src, [0, 1]);
  return out[0].types === 15 && out[0].conditions === "1;0;" && out[1].conditions === "2;1;5,10,1" && out[1].types === 15 &&
    out[0].rewards !== rw && JSON.stringify(out[0].rewards) === JSON.stringify(rw) && out[2] === src[2] && src[0].types === 100 || J(out);
});

// T48: ô chọn kind/types/chu kỳ luôn giữ giá trị hiện tại (kind tự do thẻ 99 không bị nhảy thẻ).
const mkOpt = (v) => ({ value: v, label: v + " — (không có trong danh sách)" });
check("T48 kind 9001 không có trong meta ⇒ danh sách có 9001 được thêm", () => {
  const out = F.ensureOption([{ value: 120, label: "a" }], 9001, mkOpt);
  return out.length === 2 && out[1].value === 9001 && out[1].label.indexOf("9001") === 0 || J(out);
});
check("T48 giá trị có sẵn ⇒ không thêm trùng (kể cả khác kiểu số/chuỗi)", () => {
  const items = [{ value: 120, label: "a" }, { value: 7, label: "b" }];
  const a = F.ensureOption(items, 120, mkOpt), b = F.ensureOption(items, "7", mkOpt);
  return a.length === 2 && b.length === 2 || J([a, b]);
});
check("T48 cur rỗng/undefined ⇒ không thêm, không sửa mảng gốc", () => {
  const items = [{ value: 1, label: "x" }];
  const a = F.ensureOption(items, undefined, mkOpt), b = F.ensureOption(items, "", mkOpt);
  return a.length === 1 && b.length === 1 && items.length === 1 || J([a, b]);
});
check("T48 ensureOption không sửa mảng items gốc khi thêm", () => {
  const items = [{ value: 1, label: "x" }];
  F.ensureOption(items, 9001, mkOpt);
  return items.length === 1 || J(items);
});
check("T48 rows kind 9001 + mergeEdited giữ kind ⇒ groupEvents vẫn ở thẻ 99", () => {
  const meta = { kinds: [{ kind: 120, card: 2, card_title: "Scroll" }], cards: [{ card: 2, title: "Đổi" }] };
  const rows = [{ id: 1, sort: 0, title: "Gold Roulette;Vòng quay", kind: 9001, types: 7, cycle: "week", conditions: "1", content: "", from: 0, to: 0, why: "", rewards: [] }];
  const edited = rows.map((e) => Object.assign({}, e, { kind: 9001 }));
  const merged = F.mergeEdited(rows, edited);
  const cards = F.groupEvents(merged, meta);
  const c99 = cards.find((c) => c.card === 99);
  return !!c99 && c99.groups.length === 1 && c99.groups[0].idx.join() === "0" && merged[0].kind === 9001 || J(cards);
});


// T53: trường off (tạm tắt sự kiện)
check("T53 mergeEdited + vòng nhóm<->rows giữ off", () => {
  const r2 = [Object.assign({}, rows[0], { off: true }), rows[1]];
  const m = F.mergeEdited(r2, [{ id: 120001 }, { id: 120002 }]);
  const g = F.rowsToExchangeGroup(r2);
  const back = F.exchangeGroupToRows(g.header, g.lines, 120002);
  const b1 = back.find((e) => e.id === 120001), b2 = back.find((e) => e.id === 120002);
  return (m[0].off === true && m[1].off === undefined && b1.off === true && !("off" in b2)) || J([m, back]);
});
{
  const SCH = require("../../server/events_schema.js");
  const GOLD = [{ type: 3, item_id: 0, amount: 1 }];
  const base = () => ({ reset_hour: 0, events: [Object.assign({}, rows[0], { rewards: GOLD, conditions: "5;0;3,0,100" })] });
  const errOf = (off) => { const d = base(); if (off !== undefined) d.events[0].off = off; return SCH.validate(d).errors.filter((x) => /\boff\b/.test(x)); };
  check("T53 schema nhận off true/false/không có", () => (errOf(true).length === 0 && errOf(false).length === 0 && errOf().length === 0) || J([errOf(true), errOf(false), errOf()]));
  check("T53 schema từ chối off \"x\"/1", () => (errOf("x").some((e) => /off/.test(e)) && errOf(1).some((e) => /off/.test(e))) || J(errOf("x")));
  const os = require("os"), f = path.join(os.tmpdir(), "t53_events_" + process.pid + ".json");
  const ev = (id, off) => Object.assign(mk(id, 1, "5;0;3,0,100", [{ type: 3, item_id: 0, amount: 1 }]), { kind: 120 }, off ? { off: true } : {});
  const filler = [1, 3, 4].map((c, k) => ({ id: 130001 + k, title: "Khác " + c, content: "", kind: Number(Object.keys(SCH.KIND_CARD).find((x) => SCH.KIND_CARD[x] === c)), types: 7, conditions: "3", cycle: "week", why: "", from: 1000, to: 1000 + 7 * 86400, sort: 0, rewards: [{ type: 3, item_id: 0, amount: 1 }] }));
  fs.writeFileSync(f, JSON.stringify({ reset_hour: 0, events: [ev(120001, true), ev(120002, false)].concat(filler) }));
  process.env.GAME_EVENTS_FILE = f;
  const AS = require("../../server/activity_store.js");
  const r = AS.reload();
  check("T53 activity_store: sự kiện off biến mất, bên cạnh còn", () => {
    const ids = (a) => (a || []).map((e) => Number(e.id));
    const ok = r.ok && AS.activityById(120001) == null && !!AS.activityById(120002) && !AS.ALL.some((e) => e.id === 120001) && AS.ALL.some((e) => e.id === 120002);
    const pl = JSON.stringify(AS.eventsForClient(1500)); // processList/bumpType/activityById đều đọc ALL (đã lọc ở build)
    return (ok && !pl.includes("120001")) || J([r, ids(AS.ALL), AS.activityById(120001)]);
  });
  try { fs.unlinkSync(f); } catch (_) { /* tạm */ }
}
check("T53 nút Lưu events gửi mergeEdited(CYC.rows, collect()) (không rơi off)", () => {
  const ok = /api\("\/api\/cycle\/events",\s*\{\s*method:\s*"POST",\s*body:\s*\{\s*events:\s*mergeEdited\(CYC\.rows,\s*collect\(\)\)/.test(text);
  return ok || "thiếu mergeEdited(CYC.rows, collect()) ở POST /api/cycle/events";
});

// T53 fix2: trang tải lại (cycNormalize) phải giữ off, nếu không Tạm tắt "bật" lại sau khi tải.
check("T53 fix2 cycNormalize trích từ nguồn giữ off:true, không thêm off khi không có", () => {
  const m = text.match(/const cycNormalize = [\s\S]*?\n\}, e\.off === true \? \{ off: true \} : \{\}\);\n/);
  if (!m) return "không thấy cycNormalize";
  const fn = vm.runInNewContext(m[0].replace("const cycNormalize", "cycNormalize") + ";cycNormalize", {});
  const base = { id: 1, title: "t", content: "c", kind: 120, types: 15, conditions: "1", cycle: "week", why: "w", from: 1, to: 2, sort: 3, rewards: [{ type: 3, item_id: 0, amount: 5 }] };
  const on = fn(Object.assign({}, base, { off: true })), no = fn(base);
  return (on.off === true && !("off" in no) && on.id === 1 && no.rewards[0].amount === 5) || J([on, no]);
});
console.log("TỔNG: " + pass + " PASS / " + fail + " FAIL");
process.exit(fail ? 1 : 0);
