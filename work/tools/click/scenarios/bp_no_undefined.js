// KỊCH BẢN MẪU 1 — BATTLE PASS không được in "undefined" (bug #125).
//
// Bug người chơi thấy: mở BATTLE PASS → tab "PHẦN THƯỞNG" → cả 10 ô thưởng in chữ "undefined" và dòng
// tiền tệ (vàng/thể lực) không có hình.
// Kiểm: mở màn (Verify mode: mở thẳng bằng open.js), rồi CLICK THẬT hai tab và soi nhãn trên màn:
//   * không có nhãn nào chứa "undefined"/"NaN";
//   * mỗi ô thưởng có TÊN (Vàng/Thể lực/…) và SỐ LƯỢNG (×N);
//   * tab "NHIỆM VỤ NGÀY" mở ra danh sách nhiệm vụ, không lỗi listener.
//
//   node work/tools/click/scenarios/bp_no_undefined.js --slot 1
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

(async () => {
  const S = await common.prepare({ name: "bp_no_undefined", fixture: { lv: 30, gold: 1000000, stone: 10000, vip: 8 } });
  const { c, shots, result } = S;

  // 1. Mở màn BATTLE PASS (badge ở làng) — chờ màn vẽ xong.
  const r = await openMod.open(c, "battlepass", {});
  result.check("mở được BATTLE PASS", r.ok, r.how + (r.why ? " — " + r.why : ""));
  if (!r.ok) { result.summary(); process.exit(1); }

  // 2. Tab PHẦN THƯỞNG: nhãn phải có tên + số lượng, không "undefined".
  let lb = await common.labels(c);
  const undef1 = lb.filter((t) => /undefined|NaN/i.test(t));
  result.check("PHẦN THƯỞNG: không nhãn 'undefined'", undef1.length === 0, undef1.slice(0, 5).join(" / "));
  const NAMES = /^(Vàng|Thể lực|Kim cương|Điểm đấu trường|EXP|Ninja|Trang bị|Bí kíp|Vật phẩm)$/i;
  const names = lb.filter((t) => NAMES.test(t));
  result.check("PHẦN THƯỞNG: ô thưởng có TÊN", names.length >= 5, names.slice(0, 8).join(", "));
  const amounts = lb.filter((t) => /^×\d[\d.,]*$/.test(t));
  result.check("PHẦN THƯỞNG: ô thưởng có SỐ LƯỢNG", amounts.length >= 10, amounts.length + " nhãn ×N");
  const banned = lb.filter((t) => /^(CHƯA MỞ|NHẬN)$/.test(t));
  result.check("PHẦN THƯỞNG: ô thưởng có nút trạng thái", banned.length >= 5, banned.length + " nút");
  await lib.shot(c, path.join(shots, "bp_1_phan_thuong.png"));

  // 3. CLICK THẬT tab NHIỆM VỤ NGÀY.
  const tab = await act.click(c, "NHIỆM VỤ NGÀY", { wait: 2200, shot: path.join(shots, "bp_2_nhiem_vu.png") });
  result.check("bấm được tab NHIỆM VỤ NGÀY", tab.ok && tab.reaction !== "dead", tab.reaction || tab.why);
  lb = await common.labels(c);
  const undef2 = lb.filter((t) => /undefined|NaN/i.test(t));
  result.check("NHIỆM VỤ NGÀY: không nhãn 'undefined'", undef2.length === 0, undef2.slice(0, 5).join(" / "));
  result.check("NHIỆM VỤ NGÀY: có danh sách nhiệm vụ", lb.some((t) => /DANH SÁCH NHIỆM VỤ/i.test(t)),
    lb.filter((t) => /nhiệm vụ/i.test(t)).slice(0, 3).join(" / "));

  // 4. Quay lại tab PHẦN THƯỞNG để chắc màn vẽ lại đúng.
  await act.click(c, "PHẦN THƯỞNG", { wait: 2000, shot: path.join(shots, "bp_3_back.png") });
  lb = await common.labels(c);
  result.check("quay lại PHẦN THƯỞNG vẫn sạch", lb.filter((t) => /undefined|NaN/i.test(t)).length === 0);

  // 5. Lỗi JS/listener trong cả quá trình.
  const bad = await common.problems(c);
  result.check("không lỗi JS/listener", bad.length === 0, bad.slice(0, 3).join(" | "));

  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
