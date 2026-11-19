// J340 — CLICK THẬT thư hạng LSV sau đổi luật (người dùng 19/11):
//   • Thư 7v7 = Chìa bạc (item 10420) + Duel Coin (attr.cs_dark_arena_point, qua bonus_point).
//     Hạng 2 ⇒ 130 chìa + 1800 coin.
//   • Thư 1v1 = CHỈ Hoa Hồng (item 10120). Hạng 1 ⇒ 89 hoa (lv 70, rương theo dải cấp).
// Dựng: tài khoản lv 70 (fixture) ⇒ chèn 2 thư đúng hình `cross_arena.due()` gửi (sendSystem):
//   1v1: message_type 18, box_id 0, attachments [Hoa 89], params {rank 1, kind cross_1v1_<ngày>}
//   7v7: message_type 16, box_id 0, attachments [Chìa 130], params {rank 2, bonus_point 1800, kind cross_7v7_<ngày>}
// Số kỳ vọng lấy từ `cross_arena.mailJob` (đã đối chiếu lúc viết: lv 70 ⇒ 7v7#2 = 130/1800, 1v1#1 = 89).
//   node work/tools/click/scenarios/j340_lsv_mail_click.js --slot 20 --fresh --only --shots <dir>
const path = require("path");
const { execFileSync } = require("child_process");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const fixture = require("../fixture");

const LV = 70;
const CHIA = 10420, HOA = 10120;
const EXP_7V7 = { keys: 130, coin: 1800 };
const EXP_1V1 = { roses: 89 };
const DAY_7V7 = "2026-11-18", DAY_1V1 = "2026-11-19";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const txt = (labs) => labs.join(" | ");

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 20));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  require("fs").mkdirSync(shots, { recursive: true });
  const result = new lib.Result("j340_lsv_mail_click");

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
  mailIns(18, [{ type: 1, item_id: HOA, amount: EXP_1V1.roses }], { rank: 1, kind: "cross_1v1_" + DAY_1V1 });
  mailIns(16, [{ type: 1, item_id: CHIA, amount: EXP_7V7.keys }], { rank: 2, bonus_point: EXP_7V7.coin, kind: "cross_7v7_" + DAY_7V7 });
  const nMail = Number(((lib.dbSql(c, "SELECT count(*)::int AS n FROM mail WHERE character_id = $1 AND claimed_at IS NULL AND source LIKE 'cross_%'", [id]) || [])[0] || {}).n);
  result.check("chèn 2 thư LSV (1v1 + 7v7) vào DB", nMail === 2, "thư chưa nhận = " + nMail);

  // 3) Đăng nhập (click thật).
  const home = await openMod.ensureHome(c, acc, {});
  result.check("đăng nhập vào làng", home.ok, home.why || "");
  if (!home.ok) { return finish(c, result, 1); }

  // Mở Hòm thư, bấm từng dòng "Thông tin hệ thống" (trên xuống) tới khi popup có tiêu đề cần tìm.
  const openRowWith = async (re, tag) => {
    const mail = await openMod.open(c, "mail", {});
    await sleep(1500);
    const rows = (await lib.findNodes(c, "Thông tin hệ thống")).filter((n) => n.type === "label").sort((a, b) => b.y - a.y);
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
  const b0Chia7 = bagQ(CHIA), b0Coin = coinQ(), b0Hoa = bagQ(HOA);
  const m7 = await openRowWith("Liên server 7v7", "thư 7v7");
  result.check("(7v7) bấm thư ⇒ popup 'Liên server 7v7'", m7.ok, m7.ok ? "" : "không thấy tiêu đề");
  const hasKeys = m7.ok && (await lib.findNodes(c, "×130")).length > 0, hasCoin = m7.ok && (await lib.findNodes(c, "×1800")).length > 0;
  result.check("(7v7) popup hiện Chìa bạc ×130 và coin 1800", hasKeys && hasCoin,
    "nhãn: " + (m7.labs || "").slice(0, 300));
  await lib.shot(c, path.join(shots, "7v7_popup.png"));
  console.log("INFO trước nhận 7v7: chìa " + b0Chia7 + " · coin " + b0Coin + " · hoa " + b0Hoa);
  await act.click(c, "Nhận", { wait: 2500 });
  const end7 = Date.now() + 45000;
  let chia7 = bagQ(CHIA), coin7 = coinQ();
  while (Date.now() < end7 && (chia7 - b0Chia7 < EXP_7V7.keys || coin7 - b0Coin < EXP_7V7.coin)) { await sleep(800); chia7 = bagQ(CHIA); coin7 = coinQ(); }
  result.check("(7v7) Nhận ⇒ túi Chìa bạc +130", chia7 - b0Chia7 === EXP_7V7.keys, "trước " + b0Chia7 + " → sau " + chia7);
  result.check("(7v7) Nhận ⇒ Duel Coin +1800", coin7 - b0Coin === EXP_7V7.coin, "trước " + b0Coin + " → sau " + coin7);
  await lib.shot(c, path.join(shots, "7v7_after_claim.png"));

  // 5) THƯ 1v1 — popup + nhận.
  const b1Hoa = bagQ(HOA), b1Chia = bagQ(CHIA), b1Coin = coinQ();
  const m1 = await openRowWith("Liên server 1v1", "thư 1v1");
  result.check("(1v1) bấm thư ⇒ popup 'Liên server 1v1'", m1.ok, m1.ok ? "" : "không thấy tiêu đề");
  const hasRose = m1.ok && (await lib.findNodes(c, "×89")).length > 0;
  result.check("(1v1) popup hiện Hoa Hồng ×89 (không Chìa/coin)", hasRose && !/Chìa|Duel/i.test(m1.labs),
    "nhãn: " + (m1.labs || "").slice(0, 300));
  await lib.shot(c, path.join(shots, "1v1_popup.png"));
  console.log("INFO trước nhận 1v1: hoa " + b1Hoa + " · chìa " + b1Chia + " · coin " + b1Coin);
  await act.click(c, "Nhận", { wait: 2500 });
  const end1 = Date.now() + 45000;
  let hoa1 = bagQ(HOA), chia1 = bagQ(CHIA), coin1 = coinQ();
  while (Date.now() < end1 && hoa1 - b1Hoa < EXP_1V1.roses) { await sleep(800); hoa1 = bagQ(HOA); chia1 = bagQ(CHIA); coin1 = coinQ(); }
  result.check("(1v1) Nhận ⇒ túi Hoa Hồng +89", hoa1 - b1Hoa === EXP_1V1.roses, "trước " + b1Hoa + " → sau " + hoa1);
  result.check("(1v1) Nhận KHÔNG cộng Chìa/Duel Coin", chia1 === b1Chia && coin1 === b1Coin,
    "chìa " + b1Chia + "→" + chia1 + " · coin " + b1Coin + "→" + coin1);
  await lib.shot(c, path.join(shots, "1v1_after_claim.png"));

  const probs = await common.problems(c);
  result.check("không lỗi console/listener", probs.length === 0, probs.slice(0, 5).join(" || "));
  return finish(c, result, result.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });

function finish(c, result, code) {
  const s = result.summary();
  console.log("TỔNG: " + s.pass + " PASS, " + s.fail + " FAIL");
  process.exit(code);
}
