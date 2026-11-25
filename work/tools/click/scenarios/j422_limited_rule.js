// J422 — màn Đấu trường cấm chọn hiện luật mới: chốt hạng {arena_mail_hour}:00, không còn "00:00" / "tối thiểu N trận".
//   bash work/tools/click/env.sh up 69 && node work/tools/click/scenarios/j422_limited_rule.js --slot 69 --shots <dir>
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const act = require("../act");
(async () => {
  const { c, shots, result } = await common.prepare({ name: "j422_limited_rule", fixture: { lv: 60 } });
  const js = `(function(){ try { var sc = cc.director.getRunningScene(), m = null;
    (function w(n){ if (!n || m) return; if (n.goPkArea) { m = n; return; } var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) w(ch[i]); })(sc);
    if (!m) return { ok: false, why: 'no main' }; m.addChild(new ArenaLimitedView(m), 100); return { ok: true };
  } catch (e) { return { ok: false, why: String(e) }; } })()`;
  // J422b: thẻ "ĐẤU TRƯỜNG GIỚI HẠN" ở màn chọn chế độ (goPkArea) — không còn "Tối thiểu 3 trận"
  const pick = `(function(){ var sc = cc.director.getRunningScene(), m = null;
    (function w(n){ if (!n || m) return; if (n.goPkArea) { m = n; return; } var ch = n.getChildren(); for (var i = 0; i < ch.length; i++) w(ch[i]); })(sc);
    if (!m) return { ok: false }; m.goPkArea(); return { ok: true }; })()`;
  await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(pick));
  await lib.sleep(2500);
  await lib.shot(c, path.join(shots, "limited_card.png"));
  const card = (await common.labels(c)) || [];
  result.check("thẻ chọn chế độ: 'HH:00 chốt hạng, nhận Táo' và không còn 'Tối thiểu N trận'",
    card.some((t) => /\d{1,2}:00 chốt hạng, nhận Táo/.test(t)) && !card.some((t) => /Tối thiểu \d+ trận/.test(t)),
    card.filter((t) => /Táo|trận/.test(t)).join(" | ").slice(0, 200));
  await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent("(function(){ var sc=cc.director.getRunningScene(); var a=sc.getChildren(); for (var i=a.length-1;i>0;i--){ if (a[i].getLocalZOrder && a[i].getLocalZOrder()>=10 && !a[i].goPkArea){ a[i].removeFromParent(); } } return 1; })()"));
  const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js));
  await lib.sleep(2500);
  await lib.shot(c, path.join(shots, "limited_rule.png"));
  const labels = (await common.labels(c)) || [];
  const hit = labels.filter((t) => /Chốt hạng|Táo/.test(t));
  result.check("mở được màn Đấu trường cấm chọn", r && r.value && r.value.ok, JSON.stringify(r && r.value));
  void hit;
  const rr = await act.click(c, "Thể lệ", { wait: 1500, shot: path.join(shots, "limited_the_le.png") });
  const rl = (await common.labels(c)) || [];
  const r5 = rl.find((t) => /PHẦN THƯỞNG TÁO/.test(t)) || "";
  result.check("Thể lệ mục 5: tổng kết HH:00 (cùng giờ Đấu trường), không cần đủ số trận", rr.ok && /\d{1,2}:00 mỗi ngày \(cùng giờ Đấu trường\)/.test(r5) && /không cần đánh đủ/.test(r5), r5.slice(0, 200));
  result.check("không còn '00:00' / 'tối thiểu ... trận'", !labels.concat(rl).some((t) => /Thư lúc 00:00|tối thiểu \d+ trận|Đấu ít nhất \d+ trận/.test(t)), "");
  result.check("không lỗi JS/toast đỏ", (await common.problems(c)).length === 0, JSON.stringify((await common.problems(c)).slice(0, 2)));
  const s = result.summary(); process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
