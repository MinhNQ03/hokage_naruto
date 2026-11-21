// J361 — Tháp Vô Cực (độ khó 10): rương tầng hiện Bí đỏ đúng + mở rương ⇒ túi tăng đúng + màn Luật.
//   node work/tools/click/scenarios/t361_tower_vc.js --slot 30 --layer 6 --shots work/tools/reports/T361
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

(async () => {
  const L = Number(common.args().opt("layer", 1));
  const { c, acc, shots, result } = await common.prepare({
    name: "t361_tower_vc_L" + L,
    fixture: { lv: 60, gold: 2000000, stone: 20000, vip: 6, noEnd: { 10: { layer: L, max_layer: L, chest: 1 } } },
  });
  const opened = await openMod.open(c, "noend", { timeout: 20000 });
  result.check("mở Tháp Vô Cực", opened.ok, opened.why || opened.how);
  await lib.sleep(1200);
  const l0 = await common.labels(c);
  const bag = () => { const r = lib.dbSql(c, "SELECT COALESCE(sum(amount),0)::int AS n FROM character_items WHERE character_id=$1 AND item_id=10140", [acc.character_id]); return r[0] ? r[0].n : -1; };
  const exp = Math.min(15, 1 + Math.floor((L - 1) / 5));
  const b0 = bag();
  await lib.hookReplies(c);
  await act.click(c, null, { at: [567, 440], wait: 2500 });
  const rep = JSON.stringify(await lib.repliesTake(c));
  const l1 = await common.labels(c);
  console.log("LABELS", l1.join(" | ").slice(0, 500));
  result.check("[L" + L + "] server trả OpenNoEndTowerBox không lỗi", /OpenNoEndTowerBox/.test(rep) && !/OpenNoEndTowerBox[^}]*error/.test(rep), rep.slice(0, 200));
  const ix = l1.indexOf("Nhận thưởng");
  const xs = l1.slice(0, ix).filter((t) => /^×\d/.test(t));
  const pk = xs.length && Number(String(xs[xs.length - 1]).replace(/\D/g, "")) === exp ? [xs.join(" ")] : [];
  await lib.shot(c, path.join(shots, "tower_L" + L + "_1_mo_ruong.png"));
  result.check("[L" + L + "] popup quà hiện Bí đỏ ×"+exp+" (dòng ×N cuối)", pk.length > 0, pk.join("|"));
  await lib.sleep(2500);
  const b1 = bag();
  result.check("[L" + L + "] túi Bí đỏ tăng đúng +" + exp, b1 - b0 === exp, b0 + " -> " + b1);
  await act.click(c, "OK", { wait: 1000 });
  const rr = await act.click(c, "Quy tắc", { wait: 1500 });
  const l2 = await common.labels(c);
  const rule = l2.filter((t) => t.length > 12);
  console.log("RULE", rule.join(" || ").slice(0, 900));
  await lib.shot(c, path.join(shots, "tower_L" + L + "_2_luat.png"));
  result.check("[L" + L + "] màn Luật có dòng Bí đỏ", rule.some((t) => /Bí đỏ/.test(t)), "");
  const probs = await common.problems(c);
  result.check("[L" + L + "] không lỗi JS", probs.length === 0, probs.slice(0, 3).join("|"));
  process.exit(result.summary().fail ? 1 : 0);
})().catch((e) => { console.error("LỖI: " + ((e && e.stack) || e)); process.exit(1); });
