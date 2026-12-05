// J462 — Đấu Hạng: luật thuần (bậc, Elo, sàn) + chốt mùa/phát thư (DB + thư giả lập, không cần mock).
// Chạy: node work/tools/tests/t462_ranked_unit.js
process.env.MOCK_TEST = "1";
const path = require("path");
const SRV = path.join(__dirname, "../../server");
const TUNE = require(SRV + "/tunables");
const tv = { "ranked.season_start": 20261201, "ranked.season_days": 14 };
const realGet = TUNE.get;
TUNE.get = (k) => (k in tv ? tv[k] : realGet(k));
const dbcfg = require(SRV + "/db/config");
let stored = null;
// DB giả: server_state (meta) + ranked_entries (mỗi người một dòng). dbFail = giả lỗi nạp.
const rowsDb = new Map();
let rwOver = null; const bots = new Set([33]);   // 33 = bot (không nhận ví $)
let dbFail = false, ins = 0;
dbcfg.pool = { query: async (q, args) => {
  if (dbFail) throw new Error("db sập (giả)");
  if (/^CREATE /.test(q)) return { rows: [] };
  if (args && args[1] === "rankedRewards") { if (/^INSERT/.test(q)) { rwOver = JSON.parse(args[2]); return { rows: [] }; } return { rows: rwOver ? [{ data: rwOver }] : [] }; }
  if (/is_bot/.test(q)) return { rows: [{ is_bot: bots.has(Number(args[0])) }] };
  if (/ranked_cup_rec|ranked_log/.test(q) || (args && args[0] === "ranked_cup")) return { rows: [] };   // Giải + nhật ký: không đụng bảng Đấu Hạng giả
  if (/^SELECT pid, data FROM ranked_entries/.test(q)) return { rows: [...rowsDb].map(([pid, d]) => ({ pid, data: JSON.parse(d) })) };
  if (/^SELECT/.test(q)) return { rows: stored ? [{ data: JSON.parse(stored) }] : [] };
  if (/INSERT INTO ranked_entries/.test(q)) { ins += args[0].length; args[0].forEach((p, i) => rowsDb.set(Number(p), args[2][i])); return { rows: [] }; }
  if (/DELETE FROM ranked_entries/.test(q)) { args[0].forEach((p) => rowsDb.delete(Number(p))); return { rows: [] }; }
  stored = args[1]; return { rows: [] };
} };
const mail = require(SRV + "/mail_store");
const sent = [];
mail.sendSystem = async (pid, m) => { sent.push({ pid, m }); return 1; };
const PEND = require(SRV + "/pending_edits"), pend = [];
PEND.push = (pid, e) => { pend.push({ pid, e }); return null; };   // ví $ đi pending_edits ⇒ ghi lại để kiểm
const AN = require(SRV + "/admin_notify"), pings = [];
AN.onMailNew = async (ev) => { pings.push(Number(ev.character_id)); return 1; };   // người online: nạp lại hòm thư sau mỗi thư Đấu Hạng
const RW = require(SRV + "/ranked_rewards");
const R = require(SRV + "/ranked");
let pass = 0, fail = 0;
const ck = (c, n, d) => { (c ? pass++ : fail++); console.log((c ? "PASS " : "FAIL ") + n + (d !== undefined ? " — " + d : "")); };
const ms = (y, m, d) => new Date(y, m - 1, d).getTime();

(async () => {
  // Bậc + mốc
  ck(R.tierLabel(0) === "Hạ Nhẫn III" && R.tierLabel(149) === "Hạ Nhẫn I" && R.tierLabel(150) === "Trung Nhẫn III", "bậc quanh 150");
  ck(R.tierLabel(1799) === "Kage I" && R.tierLabel(1800) === "Truyền Thuyết" && R.tierLabel(5000) === "Truyền Thuyết", "Truyền Thuyết không chia bậc nhỏ");
  ck(R.nextMark(0) === 50 && R.nextMark(1625) === 1800 && R.nextMark(1800) === null, "mốc kế tiếp");
  ck(R.floorOf(900) === 825 && R.floorOf(100) === 0, "sàn bảo vệ theo bậc cao nhất");
  // Elo
  ck(R.winGain(500, 500) === 24 && R.winGain(500, 1500) === 40 && R.winGain(1500, 0) === 8, "thắng: 24 cân sức, trần 40, sàn 8");
  ck(R.lossCost(100, 100) === Math.round(24 * 0.4) && R.lossCost(2000, 2000) === 24, "thua: hệ số theo bậc (Hạ 0.4, TT 1.0)");
  ck(R.streakBonus(0) === 0 && R.streakBonus(1) === 4 && R.streakBonus(9) === 12, "thưởng chuỗi trần 12");
  ck(R.banCount(7, 2) === 2 && R.banCount(6, 2) === 1 && R.banCount(5, 2) === 0 && R.banCount(3, 2) === 0, "cấm chỉ khi bên bị cấm còn ≥5");
  ck(R.bountyOf({ streak: 4 }) === 0 && R.bountyOf({ streak: 5 }) === 20 && R.bountyOf({ streak: 15 }) === 40, "truy nã: từ chuỗi 5, 4/chuỗi, trần 40");
  // Trôi dương: 60% thắng cân sức ở Thượng Nhẫn ⇒ RP kỳ vọng dương
  const ev = 0.6 * 24 - 0.4 * R.lossCost(600, 600);
  ck(ev > 5, "kỳ vọng 60% thắng ở Thượng Nhẫn dương", ev.toFixed(1));
  ck(Math.round(R.powerAt(0)) === 4000 && Math.round(R.powerAt(1800)) === 900000 && R.powerAt(9999) === 1800000, "lực Ảnh Phân Thân: 4k → 900k, trần 2·p1");
  // Mùa
  ck(R.seasonAt(ms(2026, 11, 30)) === 0 && R.seasonAt(ms(2026, 12, 1)) === 1 && R.seasonAt(ms(2026, 12, 15)) === 2, "số mùa theo mốc 01/12, 14 ngày");

  // Chốt mùa: bảng mùa 1 có 4 người
  await R.ensureLoaded();
  const b = R.board();
  b.season = 1;
  b.entries = {
    11: { pid: 11, sid: 1, rp: 2100, peak: 2100, w: 50, rw: 9, claimed: [1, 2, 3, 4, 5] },
    22: { pid: 22, sid: 2, rp: 1500, peak: 1700, w: 40, rw: 5, claimed: [1] },
    33: { pid: 33, sid: 1, rp: 1300, peak: 1300, w: 30, rw: 7, claimed: [] },
    77: { pid: 77, sid: 2, rp: 1950, peak: 1950, w: 30, rw: 4, claimed: [1, 2, 3, 4] },   // cày Ảnh Phân Thân: thắng người thật 4 < 5
    44: { pid: 44, sid: 3, rp: 20, peak: 20, w: 3, l: 2, claimed: [] },
    55: { pid: 55, sid: 1, rp: 1900, peak: 1900, w: 2, l: 0, claimed: [] },   // treo: 2 trận, RP cao
  };
  R.rollover(ms(2026, 12, 15) + 60000);
  ck(b.season === 2 && b.payout && b.payout.season === 1 && b.payout.queue.join() === "11,77,55,22,33,44" && b.payout.top.join() === "11,22,33", "sang mùa 2: xếp hàng phát quà mùa 1; top 3 bỏ người thắng người thật < 5 (77)", b.payout.top.join());
  ck(b.entries[11].rp === 825 && b.entries[22].rp === 750 && b.entries[44].rp === 10 && b.entries[11].claimed.join() === "1,2,3" && b.entries[44].claimed.length === 0, "reset mềm: min(825, ½); bậc mang sang coi như đã nhận", b.entries[11].claimed.join());
  R.rollover(ms(2026, 12, 15) + 120000);
  ck(b.payout.queue.length === 6, "gọi lại cùng mùa không chốt lần hai");
  await R.payout();
  ck(sent.length === 5 && !b.payout && !sent.some((x) => x.pid === 55), "phát 5 thư, người treo (<5 trận) không có thư, xoá hàng", sent.length);
  // kỳ vọng tính ĐỘC LẬP từ bảng quà: quà mùa theo bậc ĐỈNH + quà bậc chưa nhận + quà top (đủ bậc tối thiểu theo RP cuối)
  const agg = (rows) => { const m = {}; for (const r of rows) { const k = r[0] + ":" + r[1]; m[k] = (m[k] || 0) + r[2]; } return m; };
  const expect = (peakT, claimed, rank, rpT) => {
    let rows = RW.season(peakT).slice();
    for (let t = 1; t <= peakT; t++) if (claimed.indexOf(t) < 0) rows = rows.concat(RW.up(t));
    const tp = RW.top().find((x) => x.rank === rank);
    if (tp && rpT >= tp.min_tier) rows = rows.concat(tp.reward);
    return agg(rows);
  };
  // khung động: không đi thư mà mở quyền qua pending (một lần) ⇒ so theo "có/không" (số lượng 1)
  const dynCap = (m) => { const o = Object.assign({}, m); Object.keys(o).forEach((k) => { const [t, id] = k.split(":").map(Number); if (t === 1 && id >= 901 && id <= 999) o[k] = 1; }); return o; };
  const got = (pid) => {
    const m = agg(sent.filter((x) => x.pid === pid).flatMap((x) => x.m.attachments.map((a) => [a.type, a.item_id, a.amount])));
    const pe = pend.filter((x) => x.pid === pid && x.e.type === "rankusd");
    const u = pe.reduce((q, x) => q + x.e.cents, 0); if (u) m["99:0"] = u;
    pe.forEach((x) => (x.e.dyn || []).forEach((id) => { m["1:" + id] = 1; }));
    return m;
  };
  const same = (a, b) => JSON.stringify(Object.keys(a).sort().map((k) => [k, a[k]])) === JSON.stringify(Object.keys(b).sort().map((k) => [k, b[k]]));
  const noUsd = (m) => { const o = Object.assign({}, m); delete o["99:0"]; return o; };
  ck(same(got(11), dynCap(expect(5, [1, 2, 3, 4, 5], 1, 5))), "top 1 Truyền Thuyết: quà mùa TT + top 1 (gồm ví $ + ngọc lv10 + khung 913)", JSON.stringify(got(11)));
  ck(same(got(22), dynCap(expect(4, [1], 2, 4))), "top 2 (đỉnh Kage, nay 1500): quà mùa theo ĐỈNH + quà bậc chưa nhận 2,3,4 + top2", JSON.stringify(got(22)));
  ck(same(got(33), dynCap(noUsd(expect(4, [], 3, 4)))), "top 3 là BOT: đủ vật phẩm nhưng KHÔNG nhận ví $", JSON.stringify(got(33)));
  ck(same(got(44), dynCap(expect(0, [], 0, 0))) && sent.every((x) => /^ranked_s1$/.test(x.m.params.kind)), "Hạ Nhẫn quà mùa bậc 0; kind thư ranked_s1 (chống trùng)", JSON.stringify(got(44)));
  ck(sent.every((x) => x.m.attachments.every((a) => a.type !== 99)), "ví $ KHÔNG bao giờ nằm trong thư (client không có loại 99)");
  ck(sent.every((x) => x.m.attachments.every((a) => !(a.type === 1 && a.item_id >= 901 && a.item_id <= 999))), "khung động KHÔNG bao giờ nằm trong thư (MailReward client đọc Config.item[id] ⇒ lỗi màn thư)");
  ck(pend.some((x) => x.pid === 11 && (x.e.dyn || []).includes(RW.top()[0].reward.find((r) => r[0] === 1 && r[1] >= 901 && r[1] <= 999)[1])), "top 1: khung top đi pending (dyn), không đi thư");
  ck(/Đã mở vĩnh viễn: /.test(sent.find((x) => x.pid === 11).m.params.intro), "thư top 1 ghi rõ khung đã mở", sent.find((x) => x.pid === 11).m.params.intro);
  ck([11, 22, 44].every((p) => pings.includes(p)), "chốt mùa: mỗi thư gửi xong ⇒ báo thư mới (người đang online thấy ngay, không phải đăng nhập lại)", JSON.stringify(pings));
  const u11 = pend.filter((x) => x.pid === 11 && x.e.type === "rankusd");
  ck(u11.length === 1 && u11[0].e.key === "s1" && u11[0].e.cents === RW.top()[0].reward.find((r) => r[0] === 99)[2], "top 1 nhận ví $ một lần, khoá s1", JSON.stringify(u11));
  ck(/đã cộng vào Ví/.test(sent.find((x) => x.pid === 11).m.params.intro), "thư top 1 ghi rõ số $ đã cộng ví");
  // áp ví $: một lần theo khoá (gửi lặp khi sập giữa lô không cộng 2 lần)
  const W = require(SRV + "/wallet"), st = { misc: {}, attr: {}, items: {} };
  R.applyUsd(st, u11[0].e); R.applyUsd(st, u11[0].e);
  ck(W.centsOf(st) === u11[0].e.cents && st.misc.wallet.log.length === 1 && st.misc.wallet.log[0].kind === "ranked", "applyUsd cộng ví đúng 1 lần + sổ ví kind 'ranked'", W.centsOf(st));
  const fo = (st.misc.framesOwned || []).filter((x) => (u11[0].e.dyn || []).includes(x));
  ck(u11[0].e.dyn.length > 0 && fo.length === u11[0].e.dyn.length && new Set(st.misc.framesOwned).size === st.misc.framesOwned.length, "applyUsd mở khung động vào misc.framesOwned đúng 1 lần (gọi 2 lần không trùng)", JSON.stringify(st.misc.framesOwned));
  // Lưu bền: hàng phát quà sống qua restart (ghi DB trước khi phát)
  ck(stored && JSON.parse(stored).season === 2, "bảng đã ghi DB sau chốt");
  await R.flush();
  ck(!JSON.parse(stored).entries && rowsDb.size === 6 && JSON.parse(rowsDb.get(11)).rp === 825, "lưu THEO DÒNG: meta không chứa thẻ, 6 dòng ranked_entries", rowsDb.size);
  ck(b.entries[77].rw === 0, "sang mùa: đếm thắng người thật về 0");
  // Mùa không lùi
  R.rollover(ms(2026, 12, 2));
  ck(b.season === 2, "mốc lùi (admin đổi ngày) không đưa mùa lùi lại");
  // Top cần ≥ Kage: top 1 chỉ có 1000 RP ⇒ không nhận quà top
  const fake = { season: 9, top: [7], queue: [7], snap: {} };
  const items = R.seasonItems(fake, 7, { rp: 1000, peak: 1000, claimed: [1, 2, 3], n: 9 });
  ck(same(agg(items.map((a) => [a.type, a.item_id, a.amount])), expect(3, [1, 2, 3], 1, 3)) && !items.some((a) => a.type === 99), "top 1 dưới Kage không nhận quà top (không ví $)", JSON.stringify(items));
  // Bảng quà: kiểm hợp lệ + admin ghi đè (chỉ phần ghi đè, phần khác giữ mặc định)
  ck(RW.validate(RW.defaults()).errors.length === 0, "bảng quà mặc định hợp lệ (mọi id có trong ConfigData/khung động)", RW.validate(RW.defaults()).errors.join("; "));
  const bad = RW.validate({ up: RW.defaults().up.map((l, i) => (i === 1 ? [[1, 99999999, 1], [4, 0, 0], [99, 0, 999999]] : l)), vote: [[[99, 0, 100]], [], [], []], top: [{ rank: 1, min_tier: 9, reward: [] }, { rank: 1, min_tier: 4, reward: [] }] });
  ck(bad.errors.length >= 5, "validate bắt: id lạ, số 0, ví $ quá trần, $ ở dự đoán, top trùng hạng/bậc sai", bad.errors.join(" | "));
  await RW.save({ win_gold: 12345, up: RW.defaults().up.map((l, i) => (i === 1 ? [[1, 10040, 77]] : l)) });
  ck(RW.gold(true) === 12345 && RW.up(1)[0][2] === 77 && RW.season(1).length === RW.defaults().season[1].length, "admin ghi đè: vàng thắng + quà bậc 1 đổi, quà mùa giữ mặc định");
  await RW.save({}); ck(RW.gold(true) === RW.defaults().win_gold, "về mặc định");

  // Ghi chỉ dòng đã đổi: xoá 1 người ⇒ 1 lệnh DELETE, không ghi lại 5 dòng kia
  ins = 0; R.purge(44); await R.flush();
  ck(!rowsDb.has(44) && rowsDb.size === 5 && ins === 0, "xoá 1 người ⇒ chỉ xoá đúng dòng đó, không ghi lại cả bảng", ins);
  // Chuyển dữ liệu kiểu cũ (entries trong server_state) sang bảng dòng
  R._reset(); rowsDb.clear();
  stored = JSON.stringify({ season: 2, entries: { 5: { pid: 5, sid: 1, rp: 300 }, 6: { pid: 6, sid: 2, rp: 40 } }, payout: null });
  await R.ensureLoaded(); await R.flush();
  ck(R.board().entries[5].rp === 300 && rowsDb.size === 2 && !JSON.parse(stored).entries, "dữ liệu cũ tự chuyển sang ranked_entries, meta bỏ entries", rowsDb.size);
  // Nạp lỗi ⇒ KHÔNG dựng bảng rỗng (bảng rỗng ghi đè = mất RP mọi người)
  R._reset(); dbFail = true;
  let threw = false; try { await R.ensureLoaded(); } catch (e) { threw = true; }
  ck(threw && !R.ready(), "DB lỗi lúc nạp ⇒ chưa sẵn sàng, không dùng bảng rỗng");
  dbFail = false; await R.ensureLoaded();
  ck(R.ready() && R.board().entries[6].rp === 40, "DB hồi ⇒ nạp lại đủ");
  // RP khi thắng: Ảnh Phân Thân ×0.75; cùng người trong mùa giảm dần; phục thù không giảm
  const bg = { sw: { 9: 3, 8: 6 } };
  ck(R.gainMul(bg, { real: 0 }) === 0.75 && R.gainMul(bg, { real: 1, fid: 1 }) === 1 && R.gainMul(bg, { real: 1, fid: 9 }) === 0.5 &&
    R.gainMul(bg, { real: 1, fid: 8 }) === 0.25 && R.gainMul(bg, { real: 1, fid: 8, revenge: 5 }) === 1, "hệ số RP thắng: bot 0.75, cùng người 1/0.5/0.25, phục thù 1");
  // Lực Ảnh Phân Thân bám lực người đánh: 0 RP ×0.6, Kage ×0.95; không thấp hơn thang RP
  ck(Math.round(R.phantomWant(0, 1, 100000)) === 60000 && Math.round(R.phantomWant(1200, 1, 2e6)) === 1900000 && Math.round(R.phantomWant(0, 1, 1000)) === 4000,
    "Ảnh Phân Thân = max(thang RP, lực mình × 0.6→0.95)", R.phantomWant(0, 1, 100000));

  // CHIẾN THUẬT 06/12: vòng Hỏa>Phong>Lôi>Thổ>Thủy>Hỏa (Lôi chỉ trong rank), Thể ngoài vòng; duyên; kình địch; trần tổng
  {
    const DD = require(SRV + "/data/ranked.json"), DAYS = DD.tac.days; DD.tac.days = [];   // luật gốc: tắt thể thức ngày
    const H = require(SRV + "/state").CONFIG.hero, RR = R.tacRules();
    const inRiv = (id) => RR.rivals.some((r) => r.a.indexOf(id) >= 0 || r.b.indexOf(id) >= 0);
    const mk0 = (ids) => ids.map((id) => ({ hero_id: id }));
    // ghép tham lam: cùng hệ, không kích hoạt duyên nào, không dính kình địch ⇒ đo đúng phần hệ
    const byEl = (el) => { const o = []; for (const h of (Array.isArray(H) ? H : Object.values(H))) if (h.id < 15000 && R.elOf(h.id) === el && !inRiv(h.id) &&
      !R.bondsOf(mk0(o.concat(h.id)), [], RR).list.length) o.push(h.id); return o; };
    const fire = byEl(3).slice(0, 5), wind = byEl(2).slice(0, 5);
    ck(R.elOf(10050) === 6 && R.elOf(10051) === 6 && R.elOf(10440) === 6 && R.elOf(10070) === 5 && R.elemNet([2], [6]) === 1 && R.elemNet([6], [1]) === 1 &&
      R.elemNet([3], [2]) === 1 && [1, 2, 3, 4, 6].every((x) => R.elemNet([5], [x]) === 0 && R.elemNet([x], [5]) === 0),
      "vòng truyện: Phong>Lôi>Thổ, Kakashi/Raikage = Lôi (cả thức tỉnh), Thể không khắc/không bị khắc");
    const rs = R.resonance([3, 3, 3, 1, 2]), r5 = R.resonance([3, 2, 6, 1, 4]), rt = R.resonance([5, 5, 5, 1, 2]), r5t = R.resonance([1, 2, 3, 4, 5]);
    ck(Math.abs(rs.pct - 0.05) < 1e-9 && !rs.ngu && r5.ngu === 1 && !r5t.ngu && Math.abs(rt.pct - 0.08) < 1e-9, "cộng hưởng 3 +5%, 3 Thể +8%; NGŨ HÀNH cần đủ 5 hệ của vòng (có Lôi)");
    const mk = (ids) => ids.map((id) => ({ hero_id: id, hp: 1000, atk: 100, def: 100, mp: 100, mp_def: 100 }));
    const t = R.tactics(mk(fire), mk(wind), 2, 1);
    const back = t.atk.find((r) => R.posOf(r.hero_id) === 3), front = t.atk.find((r) => R.posOf(r.hero_id) !== 3);
    ck(t.info.net === 25 && t.info.atk.el === 18 && t.info.atk.res === 13 && t.info.win === "atk" && t.info.def.card_mul === 0,
      "5 Hỏa vs 5 Phong: ưu thế +18% (trần), cộng hưởng +13%, Ám Sát thắng Thiết Bích", JSON.stringify(t.info));
    ck(t.atk.every((r) => r.hp === 1310) && (!back || back.atk === 135) && (!front || front.atk === 131) && t.def.every((r) => r.hp === 1130),
      "TRẦN TỔNG 35%: hàng sau 1.31+0.225 ⇒ ×1.35; thủ chỉ cộng hưởng ×1.13", JSON.stringify({ b: back && back.atk, f: front && front.atk, d: t.def[0].hp }));
    const fl = byEl(1).filter((id) => !R.bondsOf(mk0([10120, 10290, id]), [], RR).list.some((x) => x !== "f1006")).slice(0, 3);
    const tb = R.tactics(mk([10120, 10290].concat(fl)), mk(wind.slice(0, 5)), 0, 0);
    const kisa = tb.atk.find((r) => r.hero_id === 10290), filler = tb.atk.find((r) => r.hero_id !== 10290 && r.hero_id !== 10120);
    ck(tb.info.atk.bonds.indexOf("f1006") >= 0 && kisa.mp - filler.mp === 15 && kisa.hp === filler.hp, "duyên gốc Akatsuki (Itachi–Kisame, chỉ số mp): chỉ 2 ninja trong duyên +15% mp (duyên 1 chỉ số ×1.5)", JSON.stringify(tb.info.atk.bonds));
    const tr = R.tactics(mk([10020].concat(fire.slice(0, 4))), mk([10031].concat(fire.slice(0, 4))), 0, 0);
    const na = tr.atk.find((r) => r.hero_id === 10020), sa = tr.def.find((r) => r.hero_id === 10031);
    ck(tr.info.riv.indexOf("ns") >= 0 && na.hp - tr.atk[1].hp === 100 && sa.hp - tr.def[1].hp === 100, "kình địch Naruto ⚔ Sasuke (cả thức tỉnh): CẢ HAI +10%", JSON.stringify({ na: na.hp, sa: sa.hp }));
    // thể thức ngày: Kình Địch ×2; Lôi Đình: ninja Lôi +10% (vẫn dưới trần)
    DD.tac.days = [DAYS.find((x) => x.id === "kinh")];
    const tk = R.tactics(mk([10020].concat(fire.slice(0, 4))), mk([10031].concat(fire.slice(0, 4))), 0, 0);
    DD.tac.days = [DAYS.find((x) => x.id === "loi")];
    const tl = R.tactics(mk([10050].concat(fire.slice(0, 4))), mk(fire.slice(0, 5)), 0, 0);
    DD.tac.days = DAYS;
    ck(tk.atk[0].hp - tk.atk[1].hp === 200 && R.tacRules().day && tl.atk[0].hp - tl.atk[1].hp === 100 && tl.def[0].hp === tl.def[1].hp,
      "thể thức ngày: Kình Địch ×2 (+20%), Lôi Đình: Kakashi (Lôi) +10%; luôn có luật ngày", JSON.stringify({ k: tk.atk[0].hp - tk.atk[1].hp, l: tl.atk[0].hp - tl.atk[1].hp }));
    const c1 = R.dailyCard(7), cs = new Set(); for (let p = 1; p <= 30; p++) cs.add(R.dailyCard(p));
    ck(c1 >= 1 && c1 <= 3 && R.dailyCard(7) === c1 && cs.size === 3, "thủ chưa chọn lá ⇒ lá ẩn theo (người, ngày), đủ 3 loại, ổn định trong ngày");
  }

  // Loạt Bo3/Bo5 (v4 đợt C): bậc → số ván; đội thủ fearless (con nghỉ chỉ trở lại khi thiếu, yếu nhất trước)
  {
    ck(R.serN(0) === 1 && R.serN(1274) === 1 && R.serN(1275) === 3 && R.serN(1799) === 3 && R.serN(1800) === 5 && R.serN(9000) === 5,
      "loạt: dưới Kage Bo1, Kage Bo3, Truyền Thuyết Bo5", [R.serN(1274), R.serN(1275), R.serN(1800)].join());
    {   // hạng O(N) = vị trí trong BXH đã sắp (cách cũ), cả liên server lẫn từng server, cả khi hoà RP
      const bd = R.board(), keep = bd.entries, E0 = {};
      for (let i = 1; i <= 300; i++) E0[i] = { pid: i, sid: 1 + (i % 3), rp: (i * 37) % 120, w: i % 5, l: 0 };
      bd.entries = E0;
      const old = (pid, sid) => Object.values(E0).filter((x) => !sid || x.sid === sid).sort(R.cmpEntry).findIndex((x) => x.pid === pid) + 1;
      let bad = 0;
      for (let i = 1; i <= 300; i++) { if (R._rankOf(i, 0) !== old(i, 0)) bad++; if (R._rankOf(i, E0[i].sid) !== old(i, E0[i].sid)) bad++; }
      ck(bad === 0 && R._rankOf(999, 0) === 0 && R._rankOf(1, 3) === 0, "hạng O(N) khớp hạng sắp cả bảng (300 người, hoà RP, theo server)", bad);
      bd.entries = keep;
    }
    {   // CLIENT: biên bản nén "Z1:" giải bằng đúng code RankedView trong môi trường KHÔNG có atob (như app native JSB)
      const vm = require("vm"), fs = require("fs"), CL = path.join(__dirname, "../../client/src");
      const ctx = { cc: { log: () => {}, sys: {} }, Uint8Array };
      vm.createContext(ctx);
      vm.runInContext(fs.readFileSync(CL + "/utils/pako.min.js", "utf8"), ctx);
      const m = fs.readFileSync(CL + "/modules/ranked/RankedView.js", "utf8").match(/var Ranked = \{[\s\S]*?\n\};/);
      vm.runInContext(m[0].replace("var Ranked", "Ranked"), ctx);
      const REP = require(SRV + "/arena_replay");
      let ok = 0;
      const raws = ["{}", JSON.stringify({ bm: "1,2", n: "Nhẫn Giả ⚔", f: Array.from({ length: 20000 }, (_, i) => i % 97) })];
      for (const raw of raws) { ctx.z = REP.pack(raw); if (vm.runInContext("Ranked.unz(z)", ctx) === raw) ok++; }
      ctx.z = "{\"raw\":1}";
      ck(typeof ctx.atob === "undefined" && ok === raws.length && vm.runInContext("Ranked.unz(z)", ctx) === ctx.z,
        "client: giải biên bản Z1 KHÔNG cần atob (native) + JSON thô đi thẳng", ok);
    }
    {   // 2 giờ cuối mùa chỉ Bo1 (không mở loạt có thể dở lúc chốt mùa)
      const n = R.seasonAt(Date.now()), end = R.seasonEndMs(n), real = Date.now;
      try {
        Date.now = () => end - 3600 * 1000; const a = R.serN(1800);
        Date.now = () => end - 3 * 3600 * 1000; const b = R.serN(1800);
        ck(n > 0 && a === 1 && b === 5, "loạt: 2 giờ cuối mùa chỉ Bo1, trước đó Bo5", [n, a, b].join());
      } finally { Date.now = real; }
    }
    const SNAP = require(SRV + "/hero_snapshot");
    const pool = [1, 2, 3, 4, 5, 6, 7].map((k) => ({ hero_id: 10000 + k * 10, hp: 1000 * k, atk: 100 * k, def: 100 * k, mp: 100 * k, mp_def: 100 * k, lv: 50, quality: 10 }));
    const pw = pool.map((h) => SNAP.heroPower(h));
    const ids = (t) => t.map((h) => h.hero_id).join();
    const t0 = R.foeTeam(pool, [10010, 10020], []);
    const t1 = R.foeTeam(pool, [], [10010, 10020, 10030, 10040, 10050]);
    const t2 = R.foeTeam(pool, [10060, 10070], [10010, 10020, 10030, 10040, 10050]);
    ck(pw[6] > pw[0] && ids(t0) === "10030,10040,10050,10060,10070", "foeTeam không khoá = Bo1 cũ (bỏ cấm, giữ thứ tự)", ids(t0));
    ck(ids(t1) === "10060,10070,10010,10020,10030", "thủ thắng ván trước: 2 con không nghỉ ra trước, 3 con nghỉ YẾU NHẤT trở lại", ids(t1));
    ck(ids(t2) === "10010,10020,10030,10040,10050" && R.foeTeam(pool.slice(0, 3), [], [10010]).length === 3, "cấm hết con không nghỉ ⇒ cả 5 con nghỉ trở lại; kho <5 không vỡ", ids(t2));
  }

  // GIẢI ĐẤU HẠNG (đợt D): hạt giống + suất trống dồn vòng + xếp hạng quà + dự đoán đúng/trật (không cần engine)
  {
    const CUP = require(SRV + "/ranked_cup");
    const bd = R.board(), keep = bd.entries;
    const mkE = (pid, rp) => ({ pid, sid: 1, name: "P" + pid, rp, peak: rp, w: 10, l: 2, rw: 9, def: [{ hero_id: 10020 }], card: 1 });
    bd.entries = { 1: mkE(1, 900), 2: mkE(2, 800), 3: mkE(3, 700), 4: mkE(4, 600), 5: mkE(5, 500), 6: Object.assign(mkE(6, 990), { rw: 0 }) };
    const c = CUP._seed("2026-12-05");
    const m = c.m;
    ck(c.seeds.slice(0, 6).join() === "1,2,3,4,5,0" && !c.snap[6], "giải: hạt giống theo RP, bỏ người không đủ thắng người thật", c.seeds.join());
    {   // người đang DỞ loạt lúc chốt giải xếp bằng RP đã trừ phần thua (không treo loạt để giữ hạt giống)
      const keep2 = bd.entries;
      bd.entries = { 1: mkE(1, 900), 2: Object.assign(mkE(2, 905), { peak: 905, ser: { id: 9, n: 3, w: 0, l: 1, foe: { rp: 900 } } }) };
      const c2 = CUP._seed("2026-12-05", 2);
      ck(c2.seeds[0] === 1 && c2.seeds[1] === 2 && R.safeRp(bd.entries[2]) < 900 && R.safeRp(bd.entries[1]) === 900,
        "giải: dở loạt lúc chốt ⇒ xếp sau người kém 5 RP (RP chắc chắn)", [c2.seeds.slice(0, 2).join(), R.safeRp(bd.entries[2])].join("|"));
      bd.entries = keep2; CUP._set(c);
    }
    ck(m["1-0"].w === "a" && m["1-0"].bye && m["1-1"].w === "-" && m["2-0"].w === "a" && !m["2-1"].w && m["2-1"].a === 5 && m["2-1"].b === 4 &&
      m["3-1"].a === 3 && m["3-1"].b === 2 && !m["3-1"].w && !m["3-0"].b,
      "giải 5 người: suất trống dồn lên mọi vòng ⇒ biết sớm trận thật (tứ kết 5–4, bán kết 3–2)", JSON.stringify({ q1: m["2-1"], s2: m["3-1"] }));
    // kết quả giả: 5 thắng 4, 5 thắng 1, 2 thắng 3, chung kết 5 thắng 2
    Object.assign(m["2-1"], { w: "a", s: [2, 1] }); Object.assign(m["3-0"], { a: 1, b: 5, w: "b", s: [1, 2] });
    Object.assign(m["3-1"], { w: "b", s: [1, 2] }); Object.assign(m["4-0"], { a: 5, b: 2, w: "a", s: [2, 0] });
    c.votes = { "2-1": { 101: "a", 102: "b" }, "4-0": { 101: "a", 103: "b" }, "1-0": { 104: "a" } };
    CUP._queueMail();
    const byPid = (pid, kind) => c.q.find((x) => x.pid === pid && x.kind.endsWith(kind));
    const amt = (x, t) => (x ? x.items.filter((i) => i.type === t).reduce((q, i) => q + i.amount, 0) : 0);
    const P = R.D.cup.prize, V = R.D.cup.vote_reward, sum = (l, t) => l.filter((r) => r[0] === t).reduce((q, r) => q + r[2], 0);
    ck(amt(byPid(5, "_p"), 4) === sum(P.champ, 4) && amt(byPid(2, "_p"), 4) === sum(P.final, 4) && amt(byPid(1, "_p"), 4) === sum(P.sf, 4) &&
      amt(byPid(3, "_p"), 4) === sum(P.sf, 4) && amt(byPid(4, "_p"), 4) === sum(P.qf, 4) && c.q.filter((x) => x.kind.endsWith("_p")).length === 5,
      "giải: quà thứ hạng — vô địch/á quân/top 4 (×2)/top 8, mỗi người đúng 1 thư", c.q.map((x) => x.pid + x.kind.slice(-2)).join());
    const v101 = byPid(101, "_v");
    ck(v101 && amt(v101, 3) === sum(V[1], 3) + sum(V[3], 3) && amt(v101, 4) === sum(V[1], 4) + sum(V[3], 4) && !byPid(102, "_v") && !byPid(103, "_v") && !byPid(104, "_v") && c.paid === 1,
      "dự đoán: đúng 2 trận ⇒ 1 thư gộp quà vòng tứ kết + chung kết; đoán trật ⇒ không; phiếu ở trận đi thẳng không tính", JSON.stringify(v101 && v101.items));
    {   // gửi thật hàng đợi: khung vô địch KHÔNG nằm trong thư (client lỗi màn thư) ⇒ mở qua pending, thư ghi rõ
      const champDyn = P.champ.filter((r) => r[0] === 1 && r[1] >= 901 && r[1] <= 999).map((r) => r[1]);
      const s0 = sent.length, p0 = pend.length;
      await CUP._sendQueue();
      const cs = sent.slice(s0), cp = pend.slice(p0);
      const champMail = cs.find((x) => x.pid === 5 && /_p$/.test(x.m.params.kind));
      ck(cs.length > 0 && cs.every((x) => x.m.attachments.every((a) => !(a.type === 1 && a.item_id >= 901 && a.item_id <= 999))) &&
        champDyn.every((id) => cp.some((x) => x.pid === 5 && (x.e.dyn || []).includes(id))) && champMail && (!champDyn.length || /Đã mở vĩnh viễn/.test(champMail.m.params.intro)),
        "giải: thư không đính khung động; khung vô địch " + champDyn + " đi pending + thư ghi 'Đã mở vĩnh viễn'", JSON.stringify(cp.map((x) => [x.pid, x.e.key, x.e.cents, x.e.dyn])));
      ck(cs.every((x) => pings.includes(x.pid)), "giải: mỗi người nhận thư đều được báo thư mới", JSON.stringify({ sent: cs.map((x) => x.pid), pings }));
    }
    const b0 = { cupS: { w: R.cupWeek(), n: 12 }, cupV: { w: R.cupWeek(), used: 2 } }, tk = CUP.tickets(b0), tkOld = CUP.tickets({ cupS: { w: "2000-01-01", n: 99 } });
    ck(tk.earned === 5 && tk.left === 3 && tkOld.earned === 3 && CUP.tickets({ cupS: { w: R.cupWeek(), n: 999 } }).earned === 8,
      "phiếu: 3 free + 1/5 loạt trong TUẦN GIẢI (tuần cũ không tính), trần 8", JSON.stringify({ tk, tkOld }));
    const sat = R.cupWeek(new Date(2026, 11, 5, 23, 0).getTime()), sun = R.cupWeek(new Date(2026, 11, 6, 1, 0).getTime()), mon = R.cupWeek(new Date(2026, 11, 7, 9, 0).getTime());
    ck(sat === "2026-12-05" && sun === "2026-12-12" && mon === "2026-12-12", "tuần giải: T7 thuộc giải hôm đó, CN sang giải tuần sau", [sat, sun, mon].join());
    bd.entries = keep;
  }

  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log("FAIL ngoại lệ " + e.stack); process.exit(1); });
