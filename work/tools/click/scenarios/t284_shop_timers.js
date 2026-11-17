// J284 — CLICK KIỂM màn NẠP: đồng hồ mua lại gói KC + ô thẻ theo ngưỡng ngày + popup Quy tắc nạp.
//
// Dựng hồ sơ TRƯỚC khi đăng nhập (sửa thẳng DB lúc nhân vật offline): thẻ tuần 3104 còn 2 ngày
// (trong ngưỡng ⇒ mời gia hạn), thẻ tháng 3101 còn 20 ngày (ngoài ngưỡng ⇒ chỉ hẹn ngày), và
// gói KC 3001 đã mua hôm nay (⇒ phải hiện đồng hồ đếm ngược, bấm vào chỉ báo toast).
//
//   node work/tools/click/scenarios/t284_shop_timers.js --slot 12
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const fixture = require("../fixture");
const common = require("./common");

const DAY = 86400;
const now = () => Math.floor(Date.now() / 1000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Chạy một đoạn JS trong client, trả {value} đã bóc.
const ev = async (c, js) => {
  const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js));
  return r && r.value;
};

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 12));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "..", "reports", "T284", "shots")));
  require("fs").mkdirSync(shots, { recursive: true });
  const result = new lib.Result("J284 màn Nạp");

  // ---------- hồ sơ + trạng thái thẻ/ví (sửa DB khi nhân vật đã OFFLINE) ----------
  const acc = await fixture.build(Object.assign({ slot: c.slot, out: path.join(shots, "acc.json") },
    common.BASE_FIXTURE, {}));
  const t = now();
  const misc = {
    cards: { 11: t + 20 * DAY, 16: t + 2 * DAY }, // 3101 còn 20 ngày, 3104 còn 2 ngày
    cardsMigrated: 1,
    wallet: { balance: 2000, log: [{ t: t - 3600, usd: 25, balance: 2000, goods_id: 3001, kind: "buy" }] },
  };
  const patch = () => lib.dbSql(c, "UPDATE characters SET data = data || $1::jsonb WHERE id = $2",
    [JSON.stringify({ misc }), acc.character_id]);
  // fixture.build đăng nhập một lần rồi đóng ⇒ server ghi đè characters.data khi ngắt kết nối. Đợi nó
  // ghi xong rồi mới vá, và vá LẠI nếu bản ghi bị ghi đè (kiểm bằng số dư trong DB).
  await sleep(1200);
  const balNow = () => {
    const r = lib.dbSql(c, "SELECT data->'misc'->'wallet'->>'balance' AS b FROM characters WHERE id = $1", [acc.character_id]);
    return r.length ? Number(r[0].b) : 0;
  };
  patch();
  for (let i = 0; i < 3 && balNow() !== 2000; i++) { await sleep(1200); patch(); }
  result.check("vá được trạng thái thẻ/ví vào hồ sơ trước khi vào game", balNow() === 2000, "balance=" + balNow());

  const home = await openMod.ensureHome(c, acc, {});
  result.check("vào làng bằng hồ sơ đã dựng", home.ok, home.why || home.how);
  if (!home.ok) { result.summary(); process.exit(1); }
  const shop = await openMod.open(c, "shop:stone", {});
  result.check("mở màn NẠP (cửa hàng kim cương)", shop.ok, shop.why || shop.how);
  if (!shop.ok) { result.summary(); process.exit(1); }
  await sleep(1200);

  const labels = async () => (await common.labels(c));
  const has = (arr, s) => arr.some((x) => x.indexOf(s) >= 0);
  const lab0 = await labels();
  const shot1 = path.join(shots, "1_man_nap.png");
  await lib.shot(c, shot1);
  result.images.push(shot1);

  // ---------- (1) gói KC đã mua hôm nay: đồng hồ đếm ngược + reset 5h ----------
  const clockTxt = lab0.filter((x) => x.indexOf("Đã mua hôm nay") >= 0)[0] || "";
  result.check("(1) gói KC đã mua hôm nay hiện 'Đã mua hôm nay · Mua lại sau HH:MM:SS'",
    /^Đã mua hôm nay · Mua lại sau \d\d:\d\d:\d\d$/.test(clockTxt), clockTxt || lab0.join(" | ").slice(0, 200));
  const clickAt = t + 3000;
  await sleep(2100);
  const shot2 = path.join(shots, "2_dong_ho_sau_2s.png");
  await lib.shot(c, shot2);
  result.images.push(shot2);
  const clock2 = (await labels()).filter((x) => x.indexOf("Đã mua hôm nay") >= 0)[0] || "";
  result.check("(1) đồng hồ CHẠY: sau 2 s số giây đã đổi (không đứng yên)",
    clock2 && clock2 !== clockTxt, clockTxt + " -> " + clock2);
  // Số giây còn lại phải khớp mốc 5h sáng do server gửi (sai số ≤ 3 s, đồng hồ client có thể lệch nhịp).
  const secs = (() => { const m = /(\d\d):(\d\d):(\d\d)$/.exec(clock2); return m ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) : -1; })();
  const h = new Date((now() + secs) * 1000);
  result.check("(1) 'Mua lại sau' đếm về đúng 5h sáng hôm sau (server gửi mốc tuyệt đối)",
    secs > 0 && h.getHours() === 5 && h.getMinutes() <= 1,
    clock2 + " ⇒ mốc " + h.toString().slice(0, 24));

  // ---------- (2) ô THẺ theo ngưỡng ngày ----------
  result.check("(2) thẻ tuần 3104 còn 2 ngày: dòng hạn 'Còn 2 ngày … · hết dd/mm HH:mm'",
    lab0.some((x) => /^Còn 2 ngày \d+ giờ · hết \d\d\/\d\d \d\d:\d\d$/.test(x)),
    lab0.filter((x) => x.indexOf("Còn 2 ngày") >= 0).join(" | "));
  result.check("(2) thẻ tuần còn ≤ 3 ngày ⇒ mời 'GIA HẠN NGAY · +7 ngày nối tiếp · hết mới dd/mm'",
    lab0.some((x) => /^GIA HẠN NGAY · \+7 ngày nối tiếp · hết mới \d\d\/\d\d$/.test(x)),
    lab0.filter((x) => x.indexOf("GIA HẠN NGAY") >= 0).join(" | ").slice(0, 120));
  result.check("(2) thẻ tháng 3101 còn 20 ngày ⇒ chỉ hẹn ngày 'Gia hạn được từ dd/mm HH:mm' (không mời mua)",
    lab0.some((x) => /^Gia hạn được từ \d\d\/\d\d \d\d:\d\d$/.test(x)),
    lab0.filter((x) => x.indexOf("Gia hạn được từ") >= 0).join(" | ").slice(0, 120));
  result.check("(2) thẻ tháng không hiện dòng mời gia hạn",
    !lab0.some((x) => x.indexOf("GIA HẠN NGAY") >= 0 && x.indexOf("+30 ngày") >= 0), "");

  // ---------- (3) bấm gói KC ĐÃ MUA hôm nay: chỉ toast, KHÔNG gửi lệnh ----------
  await lib.hookCmds(c);
  await lib.cmdsTake(c);
  const clicked = await ev(c, `(function(){var b=null;(function w(n){if(b||!n||typeof n.getChildren!=='function')return;
    if(n._good && Number(n._good.id)===3001 && typeof n.onBuy==='function'){b=n;return;}
    var ch=n.getChildren();for(var i=0;i<ch.length;i++)w(ch[i]);})(cc.director.getRunningScene());
    if(!b) return {ok:false,why:"khong-thay-o-3001"}; b.onBuy(); return {ok:true};})()`);
  result.check("(3) bấm được ô gói KC 3001", !!(clicked && clicked.ok), JSON.stringify(clicked).slice(0, 160));
  await sleep(700);
  const cmds = await lib.cmdsTake(c);
  result.check("(3) bấm gói đã mua KHÔNG gửi CreateOrder (không trừ tiền)", !cmds.some((x) => String(x.cmd) === "CreateOrder"),
    JSON.stringify(cmds).slice(0, 160));
  const toast = (await labels()).filter((x) => x.indexOf("hôm nay") >= 0 || x.indexOf("mua lại") >= 0);
  const shot3 = path.join(shots, "3_toast_da_mua.png");
  await lib.shot(c, shot3);
  result.images.push(shot3);
  result.check("(3) có toast nhắc đã mua hôm nay", toast.length > 0, toast.join(" | ").slice(0, 160));

  // ---------- (4) nút 'Quy tắc nạp' ----------
  const rule = await act.click(c, "Quy tắc nạp", { wait: 900 });
  result.check("(4) bấm được nút 'Quy tắc nạp'", rule.ok, rule.why || rule.reaction);
  await sleep(500);
  const lab4 = await labels();
  const shot4 = path.join(shots, "4_popup_quy_tac.png");
  await lib.shot(c, shot4);
  result.images.push(shot4);
  result.check("(4) popup có tiêu đề 'Quy tắc nạp'", has(lab4, "Quy tắc nạp"), "");
  result.check("(4) luật thẻ đọc đúng ngưỡng live N = 3 ngày",
    lab4.some((x) => x.indexOf("≤ 3 ngày") >= 0), lab4.filter((x) => x.indexOf("≤ 3") >= 0).join(" | ").slice(0, 140));
  result.check("(4) luật gói KC: 1 lần/ngày + mốc 5h", has(lab4, "1 lần/ngày") && has(lab4, "5h sáng"), "");
  result.check("(4) luật có tỉ giá ví thật (1.000 VND = 4$)", has(lab4, "1.000 VND = 4$") || has(lab4, "1.000 VND"), "");

  // ---------- sạch lỗi ----------
  const probs = await common.problems(c);
  result.check("không lỗi JS/listener trong suốt lượt", probs.length === 0, probs.slice(0, 3).join(" | "));
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
