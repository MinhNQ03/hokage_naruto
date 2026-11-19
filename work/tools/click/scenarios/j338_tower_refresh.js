// J338 — Làm mới Tháp Vô Cực, kiểm như NGƯỜI CHƠI: tháp đã vượt 5 tầng (kỷ lục 7, dựng bằng
// fixture `noEnd`: server đọc `misc.noEnd`, zz_modes.js:687-689) ⇒ bấm thật "Làm mới" ⇒ hộp thoại xác
// nhận ("Trở về cấp 1 sau khi làm mới, cấp tối đa giữ nguyên") ⇒ OK ⇒ chữ "Làm mới miễn phí tháng này:0"
// ⇒ bấm lần 2 ⇒ "Mỗi tháp chỉ được làm mới 1 lần mỗi tháng!" ⇒ mở lại tháp: về Tầng 1.
// Chạy: node work/tools/click/scenarios/j338_tower_refresh.js --fresh --shots work/tools/reports/J338/shots
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

(async () => {
  const { c, shots, result } = await common.prepare({
    name: "j338_thap_vo_cuc",
    fixture: { lv: 60, gold: 2000000, stone: 20000, vip: 6, noEnd: { 10: { layer: 5, max_layer: 7, chest: 0 } } },
  });
  const keep = (ls) => ls.filter((t) => /Làm mới|^Tầng \d|Đã vượt/.test(t)).join(" | ");

  const opened = await openMod.open(c, "noend", { timeout: 20000 });
  result.check("mở Tháp Vô Cực", opened.ok, opened.why || opened.how);
  if (!opened.ok) { result.summary(); process.exit(1); }
  await lib.sleep(1000);

  const l0 = await common.labels(c);
  result.check("đầu tháng: 'Làm mới miễn phí tháng này: 1'", l0.includes("Làm mới miễn phí tháng này:1"), keep(l0));
  result.check("tháp đang đánh tiếp từ tầng 6 (không phải tầng 1)", l0.some((t) => /^Tầng \d+$/.test(t)) && !l0.includes("Tầng 1"), keep(l0));
  await lib.shot(c, path.join(shots, "1_truoc_lam_moi.png"));

  await lib.hookReplies(c);
  const r1 = await act.click(c, "Làm mới", { wait: 1500, shot: path.join(shots, "2_hop_thoai_xac_nhan.png") });
  result.check("bấm thật nút 'Làm mới'", r1.ok && r1.reaction !== "dead", r1.reaction || r1.why);
  const l1 = await common.labels(c);
  result.check("hiện hộp thoại 'Trở về cấp 1 sau khi làm mới…'", l1.some((t) => /Trở về c.*p 1 sau khi làm mới/.test(t)),
    l1.filter((t) => /Trở về/.test(t)).join(" | "));

  const r2 = await act.click(c, "OK", { wait: 3000, shot: path.join(shots, "3_sau_lam_moi.png") });
  result.check("bấm OK trong hộp thoại", r2.ok, r2.reaction || r2.why);
  const rep = JSON.stringify(await lib.repliesTake(c));
  result.check("server trả BuyGoods2 không lỗi", rep.includes("BuyGoods2") && !/BuyGoods2[^}]*error/.test(rep), rep.slice(0, 220));
  const l2 = await common.labels(c);
  result.check("chữ lượt về 0", l2.includes("Làm mới miễn phí tháng này:0"), keep(l2));

  const r3 = await act.click(c, "Làm mới", { wait: 1500, shot: path.join(shots, "4_chan_lan_2.png") });
  const toast = (r3.toasts || []).join(" | ") + " || " + (await common.labels(c)).join(" | ");
  result.check("lần 2 trong tháng bị chặn ('1 lần mỗi tháng')", /1 lần mỗi tháng/.test(toast), toast.slice(0, 220));

  await openMod.open(c, "home", {});
  const again = await openMod.open(c, "noend", { timeout: 20000 });
  const l3 = await common.labels(c);
  result.check("mở lại tháp: về Tầng 1", again.ok && l3.includes("Tầng 1"), keep(l3));
  await lib.shot(c, path.join(shots, "5_mo_lai_tang_1.png"));

  const probs = await common.problems(c);
  result.check("không lỗi JS/listener", probs.length === 0, probs.slice(0, 3).join(" || "));

  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + ((e && e.stack) || e)); process.exit((e && e.exitCode) || 1); });
