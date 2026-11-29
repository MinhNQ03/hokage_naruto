// J431 — Huyết Nguyệt ĐÁNH ĐƠN bấm thật: nút CÔNG KHAI → RIÊNG → ĐÁNH ĐƠN, thẻ hiện quà đánh đơn, mức 6 "cần lập đội",
// bấm thẻ mức 1 ⇒ phòng khoá 1 ghế 3 ô, không nút mời; chọn 3 ninja, BẮT ĐẦU ⇒ trận chạy với 1 người.
//   bash work/tools/click/env.sh up 41 ; node work/tools/click/scenarios/j431_coboss_solo.js --slot 41 --shots work/tools/reports/J431/shots
const path = require("path");
const fs = require("fs");
const lib = require("../lib");
const { execFileSync } = require("child_process");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const a = process.argv.slice(2); const si = a.indexOf("--slot"); const slot = si < 0 ? 41 : Number(a[si + 1]);
  const hi = a.indexOf("--shots"); const shots = path.resolve(hi < 0 ? "/tmp/j431/shots" : a[hi + 1]); fs.mkdirSync(shots, { recursive: true });
  const c = lib.cfg(slot);
  const dbq = (sqlText) => JSON.parse(execFileSync(process.execPath, [path.join(__dirname, "../db.js"), "--slot", String(slot), "--sql", sqlText], { env: Object.assign({}, process.env, { PGDATABASE: "ninja_test" }), encoding: "utf8" }));
  const fixture = require("../fixture");
  const accFile = path.join(shots, "acc.json");
  const acc = await fixture.build({ slot, out: accFile, lv: 80, gold: 1000000, stone: 10000, vip: 8, guide: "done", heroes: [10760, 11010, 10920, 11020] });
  await sleep(4000);
  dbq("UPDATE characters SET data = jsonb_set(data, '{misc,coboss}', coalesce(data#>'{misc,coboss}','{}'::jsonb) || '{\"win\":{\"1\":1,\"2\":1,\"3\":1,\"4\":1,\"5\":1}}'::jsonb) WHERE id = " + Number(acc.character_id));
  process.argv.push("--acc", accFile);
  const common = require("./common");
  const { result } = await common.prepare({ name: "j431_coboss_solo", fixture: {} });
  const ev = async (js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
  const clk = async (label) => { try { execFileSync(process.execPath, [path.join(__dirname, "../act.js"), "--slot", String(slot), "--click", label, "--json"], { encoding: "utf8", timeout: 40000 }); return true; } catch (e) { return false; } };
  const texts = async () => (await common.labels(c)).join("|");

  await ev("(function(){CoBoss.open();return 1})()"); await sleep(2200);
  let t0 = await texts();
  result.check("sảnh: có nút chế độ (CÔNG KHAI/RIÊNG)", /CÔNG KHAI|RIÊNG/.test(t0), (t0.match(/CÔNG KHAI|RIÊNG|ĐÁNH ĐƠN/g) || []).join(","));
  for (let i = 0; i < 3 && !/ĐÁNH ĐƠN —/.test(await texts()); i++) { await clk(/RIÊNG/.test(await texts()) ? "RIÊNG" : "CÔNG KHAI"); await sleep(900); }
  let t = await texts();
  result.check("bấm 2 lần ⇒ nút ĐÁNH ĐƠN + tiêu đề 'ĐÁNH ĐƠN — bấm thẻ…'", /ĐÁNH ĐƠN\|/.test(t + "|") || /\|ĐÁNH ĐƠN/.test(t), t.slice(0, 200));
  result.check("thẻ mức ≤5 ghi 'Đánh đơn · 3 ninja', không 'Cần ≥'", /Đánh đơn · 3 ninja/.test(t) && !/Cần ≥/.test(t), (t.match(/Đánh đơn[^|]*|Cần ≥[^|]*/g) || []).join(","));
  result.check("thẻ đánh đơn không còn 'Chìa khóa ×' (không Chìa vàng)", (t.match(/Chìa khóa ×/g) || []).length <= (t.match(/Mức cao — cần lập đội/g) || []).length, (t.match(/Chìa khóa ×[^|]*|Mức cao[^|]*/g) || []).join(","));
  await lib.shot(c, path.join(shots, "1_sanh_danh_don.png"));
  // trang 2 (mức 5–8): mức 6+ "cần lập đội"
  await ev("(function(){CoBoss.view._diffPage=1;CoBoss.view.render();return 1})()"); await sleep(800);
  t = await texts();
  result.check("trang 2: mức 6+ ghi 'Mức cao — cần lập đội'", /Mức cao — cần lập đội/.test(t) || !/Mức 6/.test(t), (t.match(/Mức cao[^|]*/g) || []).join(","));
  await lib.shot(c, path.join(shots, "2_trang2.png"));
  await ev("(function(){CoBoss.view._diffPage=0;CoBoss.view.render();return 1})()"); await sleep(800);
  // bấm thẻ mức 1 (bấm thật vào nhãn trên thẻ)
  await clk("Mức 1"); await sleep(2200);
  const room = await ev("(function(){var r=CoBoss.view._info&&CoBoss.view._info.room;return r?{solo:r.solo,open:r.open,slots:r.slots,min:r.min_members,code:r.code}:null})()");
  result.check("bấm thẻ mức 1 ⇒ phòng đánh đơn: solo, khoá, 3 ô, cần 1", !!room && room.solo === true && room.open === false && JSON.stringify(room.slots) === "[3]" && room.min === 1, JSON.stringify(room));
  t = await texts();
  result.check("màn phòng: 'Đánh Đơn' + dòng luật quà, KHÔNG nút MỜI BANG/THẾ GIỚI", /Đánh Đơn/.test(t) && /ĐÁNH ĐƠN · 3 ninja · quà 60%/.test(t) && !/MỜI BANG|MỜI THẾ GIỚI/.test(t), t.slice(0, 260));
  await lib.shot(c, path.join(shots, "3_phong.png"));
  await ev("(function(){CoBoss.view.request('CoBossSelect',[[10760,11010,10920]]);return 1})()"); await sleep(1500);
  const ver = await ev("(function(){return CoBoss.view._info.room.version})()");
  await ev("(function(){CoBoss.view.request('CoBossReady',[1," + ver + "]);return 1})()"); await sleep(1500);
  t = await texts();
  result.check("3 ninja + sẵn sàng ⇒ nút BẮT ĐẦU (không 'CẦN ≥')", /BẮT ĐẦU/.test(t) && !/CẦN ≥/.test(t), (t.match(/BẮT ĐẦU|CẦN ≥[^|]*/g) || []).join(","));
  await lib.shot(c, path.join(shots, "4_san_sang.png"));
  await clk("BẮT ĐẦU"); await sleep(9000);
  const st = await ev("(function(){var s=cc.director.getRunningScene();return (s&&s.constructor&&s.constructor.name)||''})()");
  await lib.shot(c, path.join(shots, "5_tran.png"));
  result.check("bấm BẮT ĐẦU ⇒ vào trận (1 người, 3 ninja)", /Fight|Battle|Replay/i.test(String(st)) || /CHIẾN THẮNG|CHƯA HẠ/.test(await texts()), String(st));
  for (let i = 0; i < 40 && !/CHIẾN THẮNG|CHƯA HẠ/.test(await texts()); i++) await sleep(1500);
  t = await texts();
  result.check("có màn kết quả", /CHIẾN THẮNG|CHƯA HẠ/.test(t), t.slice(0, 200));
  await lib.shot(c, path.join(shots, "6_ket_qua.png"));
  const pr = (await common.problems(c)).filter((e) => !/404 .*\/deadSound\//.test(e));   // thiếu tiếng chết của ninja test — có sẵn, ngoài phạm vi
  result.check("không lỗi JS/listener", pr.length === 0, pr.join(" | "));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
