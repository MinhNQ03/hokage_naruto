// J361 — LSV 7v7: màn luật điều 12 (bảng mới) + thư 22:00 hạng 1 (amount lấy từ cross_arena.mailJob) ⇒ Nhận.
//   node work/tools/click/scenarios/t361_lsv_mail.js --slot 30 --shots work/tools/reports/T361
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const fixture = require("../fixture");
const CA = require(path.join(lib.WORK, "server/cross_arena"));
const LV = 70, CHIA = 10420;
const job = CA.mailJob("7v7", 1, LV);
const EXP_7V7 = { keys: job.items[0].amount, coin: job.bonusPoint };
const DAY_7V7 = "2026-11-21";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 30));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  require("fs").mkdirSync(shots, { recursive: true });
  const result = new lib.Result("t361_lsv_mail");

  // 1) Dựng tài khoản + chờ phiên fixture ghi xong (như t99).
  const acc = await fixture.build({ slot: c.slot, out: path.join(shots, "acc.json"), lv: LV, gold: 100000,
    stone: 1000, vip: 0, guide: "done" });
  const id = acc.character_id;
  for (let i = 0; i < 80; i += 1) {
    const r0 = (lib.dbSql(c, "SELECT online_at FROM characters WHERE id = $1", [id]) || [])[0] || {};
    if (r0.online_at === undefined || r0.online_at === null) break;
    await sleep(200);
  }
  await sleep(500);

  // 2) Chèn 2 thư đúng hình server gửi (1v1 trước ⇒ thư 7v7 mới nhất nằm trên đầu).
  const bagQ = (itemId) => Number(((lib.dbSql(c, "SELECT COALESCE(sum(amount),0)::int AS n FROM character_items WHERE character_id = $1 AND item_id = $2", [id, itemId]) || [])[0] || {}).n) || 0;
  const coinQ = () => Number(((lib.dbSql(c, "SELECT COALESCE((data->'attr'->>'cs_dark_arena_point')::int,0) AS n FROM characters WHERE id = $1", [id]) || [])[0] || {}).n) || 0;
  const mailIns = (msgType, attachments, params) => lib.dbSql(c,
    "INSERT INTO mail (character_id, title, body, attachments, message_type, send_name, box_id, params, source) " +
    "VALUES ($1, '', '', $2::jsonb, $3, 'Hệ thống', 0, $4::jsonb, $5) RETURNING id",
    [id, JSON.stringify(attachments), msgType, JSON.stringify(params), params.kind.indexOf("1v1") >= 0 ? "cross_1v1" : "cross_7v7"]);
  mailIns(16, job.items, { rank: 1, bonus_point: EXP_7V7.coin, kind: "cross_7v7_" + DAY_7V7 });
  const nMail = Number(((lib.dbSql(c, "SELECT count(*)::int AS n FROM mail WHERE character_id = $1 AND claimed_at IS NULL AND source LIKE 'cross_%'", [id]) || [])[0] || {}).n);
  result.check("chèn thư 7v7 hạng 1 (mailJob = " + EXP_7V7.keys + "/" + EXP_7V7.coin + ") vào DB", nMail === 1 && EXP_7V7.keys === 400 && EXP_7V7.coin === 6000, "thư chưa nhận = " + nMail);

  // 3) Đăng nhập (click thật).
  const home = await openMod.ensureHome(c, acc, {});
  result.check("đăng nhập vào làng", home.ok, home.why || "");
  if (!home.ok) { return finish(c, result, 1); }

  // Mở Hòm thư, bấm từng dòng "Thông tin hệ thống" (trên xuống) tới khi popup có tiêu đề cần tìm.
  const openRowWith = async (re, tag) => {
    const mail = await openMod.open(c, "mail", {});
    await sleep(1500);
    const rows = (await lib.findNodes(c, "Thông tin hệ thống")).filter((n) => n.type === "label").sort((a, b) => b.y - a.y);
    await lib.shot(c, path.join(shots, "mail_list.png"));
    console.log("INFO " + tag + " — số dòng thư: " + rows.length);
    for (let i = 0; i < rows.length; i += 1) {
      await act.click(c, "", { at: [rows[i].x, rows[i].y], label: "thư#" + (i + 1), wait: 1500 });
      const hit = (await lib.findNodes(c, re)).map((n) => n.text).join(" | ");
      if (hit) return { ok: true, labs: hit };
      await act.click(c, "OK", { wait: 1000 });
    }
    return { ok: false, labs: "" };
  };

  // 4) THƯ 7v7 — popup + nhận.
  const b0Chia7 = bagQ(CHIA), b0Coin = coinQ();
  const m7 = await openRowWith("Liên server 7v7", "thư 7v7");
  result.check("(7v7) bấm thư ⇒ popup 'Liên server 7v7'", m7.ok, m7.ok ? "" : "không thấy tiêu đề");
  const hasKeys = m7.ok && (await lib.findNodes(c, "×400")).length > 0, hasCoin = m7.ok && (await lib.findNodes(c, "×6000")).length > 0;
  result.check("(7v7) popup hiện Chìa bạc ×400 và coin 6000", hasKeys && hasCoin,
    "nhãn: " + (m7.labs || "").slice(0, 300));
  await lib.shot(c, path.join(shots, "7v7_popup.png"));
  console.log("INFO trước nhận 7v7: chìa " + b0Chia7 + " coin " + b0Coin);
  await act.click(c, "Nhận", { wait: 2500 });
  const end7 = Date.now() + 45000;
  let chia7 = bagQ(CHIA), coin7 = coinQ();
  while (Date.now() < end7 && (chia7 - b0Chia7 < EXP_7V7.keys || coin7 - b0Coin < EXP_7V7.coin)) { await sleep(800); chia7 = bagQ(CHIA); coin7 = coinQ(); }
  result.check("(7v7) Nhận ⇒ túi Chìa bạc +400", chia7 - b0Chia7 === EXP_7V7.keys, "trước " + b0Chia7 + " → sau " + chia7);
  result.check("(7v7) Nhận ⇒ Duel Coin +6000", coin7 - b0Coin === EXP_7V7.coin, "trước " + b0Coin + " → sau " + coin7);
  await lib.shot(c, path.join(shots, "7v7_after_claim.png"));

  // Màn luật trước
  const rl = await openMod.open(c, "crossShadow", { timeout: 20000 });
  result.check("mở màn LSV 7v7", rl.ok, rl.why || "");
  await sleep(1200);
  await act.click(c, "Quy tắc", { wait: 1500 });
  let hit = "";
  for (let i = 0; i < 6 && !hit; i += 1) {
    await lib.getJson("http://127.0.0.1:" + c.player + "/drag?x1=560&y1=520&x2=560&y2=140");
    await sleep(700);
    const ns = await lib.findNodes(c, "12.");
    hit = (ns || []).map((n) => n.text).filter((t) => /Chìa bạc/.test(t)).join(" || ");
  }
  for (let k = 0; k < 3; k += 1) { await lib.getJson("http://127.0.0.1:" + c.player + "/drag?x1=560&y1=520&x2=560&y2=140"); await sleep(600); }
  console.log("RULE12", hit.length);
  await lib.shot(c, path.join(shots, "lsv_rule_12.png"));
  result.check("luật điều 12 có 'hạng 1: 400' + 'hạng 1: 6000'", /hạng 1: 400/.test(hit) && /hạng 1: 6000/.test(hit), hit.slice(0, 400));
  await act.click(c, null, { at: [8, 8], wait: 600 });

  const probs = await common.problems(c);
  result.check("không lỗi console/listener", probs.length === 0, probs.slice(0, 5).join(" || "));
  return finish(c, result, result.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });

function finish(c, result, code) {
  const s = result.summary();
  console.log("TỔNG: " + s.pass + " PASS, " + s.fail + " FAIL");
  process.exit(code);
}
