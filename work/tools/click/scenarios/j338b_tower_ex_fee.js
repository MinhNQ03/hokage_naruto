// J338b (người dùng 19/11) — PHÍ làm mới Tháp Mở rộng, kiểm như NGƯỜI CHƠI:
// (A) Tháp Vô Cực 10 trước (để không còn hộp giá nào treo trên màn): vẫn "miễn phí", hộp xác nhận miễn phí, KC không đổi.
// (B) Tháp Mở rộng 11 (goods2 19001): dòng "Lượt làm mới tháng này: 1" (KHÔNG có chữ "miễn phí") ⇒ bấm thật
//     "Làm mới" ⇒ hộp giá 5000 + nút Mua ⇒ bấm Mua ⇒ KC trên HUD giảm ĐÚNG 5000, dòng lượt về 0, mở lại
//     tháp thì về Tầng 1 ⇒ bấm "Làm mới" lần 2 ⇒ bị chặn "1 lần mỗi tháng", không trừ thêm KC.
// Chạy: node work/tools/click/scenarios/j338b_tower_ex_fee.js --fresh --slot 18 --shots work/tools/reports/J338b/shots
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

(async () => {
  const { c, shots, result } = await common.prepare({
    name: "j338b_thap_mo_rong_phi",
    fixture: { lv: 60, gold: 2000000, stone: 20000, vip: 6,
      noEnd: { 10: { layer: 5, max_layer: 7, chest: 0 }, 11: { layer: 5, max_layer: 7, chest: 0 } } },
  });
  const keep = (ls) => ls.filter((t) => /Làm mới|^Tầng \d|Mua|5000|Cần/.test(t)).join(" | ");
  // KC thật trong ví (server) — dùng để đối chiếu HUD, không thay cho số người chơi nhìn thấy.
  const kc = async () => {
    const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" +
      encodeURIComponent("(function(){return Number(gamePlayer.getPrice(2))||0})()"));
    return Number(r && r.value) || 0;
  };
  const FREE_BOX = /Trở về c.*p 1 sau khi làm mới/;   // chữ riêng của hộp xác nhận MIỄN PHÍ
  const PRICE_BOX = /Mua lượt làm mới/;               // tiêu đề hộp TRẢ KIM CƯƠNG

  // ---------- A. THÁP VÔ CỰC 10: VẪN MIỄN PHÍ (không hồi quy) ----------
  const op10 = await openMod.open(c, "noend", { timeout: 20000 });
  await lib.sleep(1200);
  const l10 = await common.labels(c);
  result.check("tháp 10: mở được, vẫn 'Làm mới miễn phí tháng này: 1'",
    op10.ok && l10.some((t) => /Làm mới miễn phí tháng này:\s*1/.test(t)), keep(l10));
  const kc10 = await kc();
  const hud10 = await common.hudNumber(c, common.HUD_STONE[0], common.HUD_STONE[1]);
  await lib.shot(c, path.join(shots, "1_thap10_mien_phi.png"));
  const r10 = await act.click(c, "Làm mới", { wait: 1500, shot: path.join(shots, "2_thap10_hop_mien_phi.png") });
  const l10b = await common.labels(c);
  result.check("tháp 10: hộp xác nhận MIỄN PHÍ (không hộp giá)",
    r10.ok && l10b.some((t) => FREE_BOX.test(t)) && !l10b.some((t) => PRICE_BOX.test(t)), keep(l10b));
  await act.click(c, "OK", { wait: 3000 });
  const kc10b = await kc();
  result.check("tháp 10 làm mới xong KC KHÔNG đổi (" + kc10 + "→" + kc10b + ")", kc10 === kc10b, String(kc10b - kc10));

  // ---------- B. THÁP MỞ RỘNG 11: làm mới TỐN 5.000 KC ----------
  await openMod.open(c, "home", {});
  const opened = await openMod.open(c, "noendex11", { timeout: 20000 });
  result.check("mở Tháp Mở rộng độ khó 11", opened.ok, opened.why || opened.how);
  if (!opened.ok) { result.summary(); process.exit(1); }
  await lib.sleep(1400);

  const l0 = await common.labels(c);
  result.check("dòng lượt: 'Lượt làm mới tháng này: 1' (không có chữ 'miễn phí')",
    l0.some((t) => /^Lượt làm mới tháng này:\s*1$/.test(t)), keep(l0));
  // Đúng triệu chứng bug: màn tháp mở rộng từng hiện "Làm mới miễn phí tháng này: 1".
  result.check("không còn dòng 'Làm mới miễn phí tháng này: 1' (triệu chứng bug)",
    !l0.some((t) => /^Làm mới miễn phí tháng này:\s*1$/.test(t)), l0.filter((t) => /miễn phí/.test(t)).join(" | "));
  const kc0 = await kc();
  const hud0 = await common.hudNumber(c, common.HUD_STONE[0], common.HUD_STONE[1]);
  await lib.shot(c, path.join(shots, "3_thap11_truoc.png"));

  await lib.hookReplies(c);
  const r1 = await act.click(c, "Làm mới", { wait: 1500, shot: path.join(shots, "4_hop_gia.png") });
  result.check("bấm thật nút 'Làm mới'", r1.ok && r1.reaction !== "dead", r1.reaction || r1.why);
  const l1 = await common.labels(c);
  result.check("hộp giá hiện 5000 kim cương (KHÔNG phải hộp xác nhận miễn phí)",
    l1.some((t) => /5000/.test(t)) && l1.some((t) => PRICE_BOX.test(t)) && !l1.some((t) => FREE_BOX.test(t)), keep(l1));

  const r2 = await act.click(c, "Mua", { wait: 3500, shot: path.join(shots, "5_sau_mua.png") });
  result.check("bấm thật nút Mua trong hộp giá", r2.ok && r2.reaction !== "dead", r2.reaction || r2.why);
  const rep = JSON.stringify(await lib.repliesTake(c));
  result.check("server trả BuyGoods2 không lỗi", rep.includes("BuyGoods2") && !/BuyGoods2[^}]*"error"/.test(rep), rep.slice(0, 160));

  const kc1 = await kc();
  const hud1 = await common.hudNumber(c, common.HUD_STONE[0], common.HUD_STONE[1]);
  result.check("KC giảm ĐÚNG 5000 (ví " + kc0 + "→" + kc1 + ")", kc0 - kc1 === 5000, String(kc0 - kc1));
  result.check("số KC NGƯỜI CHƠI THẤY cũng giảm 5000 (" + hud0 + "→" + hud1 + ")",
    hud0 !== null && hud1 !== null && hud0 - hud1 === 5000, hud0 + " → " + hud1);

  // Đóng rồi mở lại tháp như người chơi: tầng đã về 1 và lượt đã dùng hết.
  await openMod.open(c, "home", {});
  const re = await openMod.open(c, "noendex11", { timeout: 20000 });
  await lib.sleep(1400);
  const l2 = await common.labels(c);
  result.check("làm mới xong, mở lại tháp: về Tầng 1", re.ok && l2.includes("Tầng 1"), keep(l2));
  result.check("lượt về 0: 'Lượt làm mới tháng này: 0'",
    l2.some((t) => /^Lượt làm mới tháng này:\s*0$/.test(t)), keep(l2));

  const r3 = await act.click(c, "Làm mới", { wait: 1500, shot: path.join(shots, "6_chan_lan_2.png") });
  const toast = (r3.toasts || []).join(" | ") + " || " + (await common.labels(c)).join(" | ");
  result.check("lần 2 cùng tháng bị chặn ('1 lần mỗi tháng')", /1 lần mỗi tháng/.test(toast), toast.slice(0, 180));
  result.check("lần 2 KHÔNG trừ thêm KC", (await kc()) === kc1, String(await kc()));

  const probs = await common.problems(c);
  result.check("không lỗi JS/listener", probs.length === 0, probs.slice(0, 3).join(" || "));

  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + ((e && e.stack) || e)); process.exit((e && e.exitCode) || 1); });
