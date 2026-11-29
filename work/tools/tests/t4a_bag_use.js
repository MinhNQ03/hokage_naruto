// T4a — bug class "dùng/bán vật phẩm trong túi trả thiếu kết quả" (#36, #37).
//
// Người chơi thấy: dùng Quyển tặng sách / Rương nhẫn cụ trong túi thì món đó MẤT mà không nhận được
// gì; ghép mảnh nhẫn thuật chỉ mất 1 mảnh, không mất vàng; bán nhiều món chỉ nhận tiền của 1 cái.
// Kỳ vọng lấy từ oracle.js (compoundNeed / boxItemUseCount / sellGold) + chính bảng item/equip:
//  1. Ghép mảnh: cần `equip.forge_amount` mảnh + `item.item_com_coin` vàng → +1 nhẫn `merge_id`.
//  2. item_type 9 (Quyển tặng sách): dùng phải trao sách EXP mà `item.function` ghi (… (N quyển)).
//  3. item_type 12 (Rương nhẫn cụ): mở ra món theo `box_drop[item.add_exp]`, "dùng 10" = 10 lượt.
//  4. SellManyItems: nhận Σ amount × sell_price như client hiện trên popup bán và mất đúng chỗ ấy.
const path = require("path");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const ORACLE = require("../spec/oracle");
const S = require(path.join(__dirname, "../../server/state"));

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };

const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
global.__player = S.attr;
global.__currency = S.currency;

const equipById = {};
for (const r of CONF.equip) equipById[r.id] = r;
const boxDrop = {};
for (const r of CONF.box_drop) (boxDrop[r.box_id] = boxDrop[r.box_id] || []).push(r);

// ---- 1. ghép mảnh theo oracle.compoundNeed
const chip = CONF.item.find((r) => Number(r.item_type) === 3 && Number(r.merge_id) && Number(r.item_com_coin) >= 0);
{
  const need = ORACLE.compoundNeed(chip.id);
  check(need.chips > 1, "mảnh " + chip.id + " cần " + need.chips + " mảnh + " + need.gold + " vàng (oracle.compoundNeed)");
  S.items[chip.id] = need.chips - 1;
  S.attr.gold = 1e9;
  const short = handlers.UseItem([chip.id, 0, 0]);
  check(!!(short && short.error), "thiếu mảnh: báo lỗi, không ghép");
  check(S.items[chip.id] === need.chips - 1, "thiếu mảnh: không mất mảnh");
  S.items[chip.id] = need.chips;
  const gold0 = S.attr.gold;
  const r = handlers.UseItem([chip.id, 0, 0]);
  check(!(r && r.error), "đủ mảnh + vàng: ghép được");
  check(S.items[chip.id] === 0, "mất đúng " + need.chips + " mảnh (còn " + S.items[chip.id] + ")");
  check(S.attr.gold === gold0 - need.gold, "mất đúng " + need.gold + " vàng");
  check((S.equips[need.out] || 0) >= 1 && (r.items || []).some((x) => Number(x.item_id) === need.out),
    "nhận 1 nhẫn thuật " + need.out + " (reply items[" + (r.items || []).length + "])");
}

// ---- 2. item_type 9: dùng là trao sách EXP ghi trong item.function
for (const it of CONF.item.filter((r) => Number(r.item_type) === 9)) {
  const text = String(it.function || "");
  const book = CONF.item.find((r) => Number(r.item_type) === 1 && text.indexOf(String(r.name)) >= 0);
  if (!book) continue;
  const m = /\((\d+)\s*quyển\)/.exec(text);
  const per = m ? Number(m[1]) : 1;
  S.items[it.id] = 1;
  const bagBefore = S.items[book.id] || 0;
  const r = handlers.UseItem([it.id, 0, 1]);
  check(!(r && r.error), "dùng " + it.id + " (" + it.name + "): thành công");
  check(S.items[it.id] === 0, "món " + it.id + " bị dùng hết");
  const bagAfter = S.items[book.id] || 0;
  check(bagAfter === bagBefore + per,
    "nhận " + per + " sách " + book.id + " " + book.name + " (" + bagBefore + " -> " + bagAfter + ")");
  check((r.items || []).some((x) => Number(x.item_id) === book.id && Number(x.amount) === per),
    "reply items[] khai đúng sách được tặng (popup dùng danh sách này)");
}

// ---- 3. item_type 12 (T94): mỗi rương = 1 lượt bốc; bể chính = cột merge_id (11010→52001, 11020→52002, 11030→52003);
// bể add_exp chỉ dùng cho lượt thứ 10 khi mở 10. Bể 52003 có thêm 130201 và 160201 (state.js ~644-652).
for (const it of CONF.item.filter((r) => Number(r.item_type) === 12 && Number(r.merge_id) > 0)) {
  const box = Number(it.merge_id);
  // Bể THẬT của server (state.js thêm dòng cho 52003 từ 11/11–15/11, 52001/52004 từ J446) — không phải ConfigData gốc.
  const allowed = new Set(S.boxDropRows(box).map((r) => Number(r.item_id)));
  check(allowed.size >= (boxDrop[box] || []).length, "bể server " + box + " chứa đủ dòng ConfigData");
  S.items[it.id] = 2;
  const r = handlers.UseItem([it.id, 0, 1]);
  check(!(r && r.error), "mở " + it.id + " (" + it.name + ", box " + box + "): thành công");
  check((r.items || []).length === 1, "mở 1 rương = 1 món (" + (r.items || []).length + ")");
  check((r.items || []).every((x) => allowed.has(Number(x.item_id))),
    "mọi món thuộc bể chính box_drop[" + box + "] — không còn items: [] (đồ mất)");
  check(S.items[it.id] === 1, "rương bị trừ 1 (còn " + S.items[it.id] + ")");
}

// ---- 4. SellManyItems: bán cả stack, tiền = Σ amount × sell_price
{
  const sellable = CONF.item.filter((r) => Number(r.sell_price) > 0 && Number(r.item_type) === 1).slice(0, 2);
  const [a, b] = sellable;
  S.items[a.id] = 3;
  S.items[b.id] = 5;
  const gold0 = S.attr.gold;
  const r = handlers.SellManyItems([a.id + "," + b.id]);
  const want = ORACLE.sellGold(a.id, 3) + ORACLE.sellGold(b.id, 5);
  check(!(r && r.error), "bán nhiều món: thành công");
  check(S.attr.gold === gold0 + want, "nhận đúng Σ số lượng × sell_price = " + want + " (thực tế " + (S.attr.gold - gold0) + ")");
  check(!(S.items[a.id] || 0) && !(S.items[b.id] || 0), "mất đúng số lượng đã bán (cả stack)");
  check(Number(r.gold) === want, "reply gold = " + want);
}

console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "KẾT QUẢ: PASS");
process.exit(fails ? 1 : 0);
