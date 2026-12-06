// J462 — Đấu Hạng Nhẫn Giả: hai người chơi thật trên mock (engine thật), kiểm đủ vòng chơi.
// Chạy: node work/tools/tests/t462_ranked.js
const path = require("path");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T462_SCHEMA || PORTS.schema("t462");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(462, "T462_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const check = (ok, msg, detail) => H.check(msg, !!ok, detail === undefined ? "" : String(detail));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });

async function signup(user, pass) { return (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) })).json(); }
async function login(acc) {
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 60000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 1]);
  s.playerId = Number(D(r).player_id) || 0;
  if (!s.playerId) throw new Error("Login lỗi " + JSON.stringify(r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  s.acc = acc;
  return s;
}
async function offline(s) {
  s.close();
  for (let i = 0; i < 60; i += 1) {
    const r = await sql("SELECT online_at FROM characters WHERE id = $1", [s.playerId], SCHEMA);
    if (!r.length || r[0].online_at === null) return true;
    await sleep(100);
  }
  return false;
}
async function makePlayer(tag, aid, adjust, heroes) {
  const stamp = Date.now() + tag;
  const up = await signup("t462" + tag + stamp, "pw" + stamp);
  const acc = { accountId: Number(up[0]), key: up[1], user: "t462" + tag + stamp, pass: "pw" + stamp };
  let s = await login(acc);
  const id = s.playerId;
  await offline(s);
  await adjust.adjust(actx(aid, [id], { level: 40, stone: 50000, reason: "T462" }));
  if (heroes) await adjust.grantBag(actx(aid, [id], { reason: "T462 kho", items: heroes.map((h) => ({ kind: "hero", ref_id: h, delta: 1 })) }));
  for (let i = 0; i < 80; i += 1) {
    const rows = await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id], SCHEMA);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) break;
    await sleep(150);
  }
  s = await login(acc);
  s.acc = acc;
  return s;
}
const info = async (s) => D(await s.ask("RankedInfo", []));
const foes = async (s, refresh) => D(await s.ask("RankedOpponents", [refresh ? 1 : 0])).fighters || [];
const fight = (s, f, force) => s.ask("RankedFight", [f.fighter_id, f.slot, force || ""]);

(async () => {
  console.log("== t462_ranked: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  await H.prepare();
  await H.startMock();
  let A = null, B = null;
  try {
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    // J490: ghép người thật theo lực (ranked.match_pow_ratio) kiểm riêng ở t490. Bài này cố ý cho người mạnh (C, kho 9) săn người
    // yếu (A) để kiểm truy nã / phục thù ⇒ tắt luật lực cho cả bài.
    await sql("INSERT INTO server_tunables (server_id, key, value) VALUES (0, 'ranked.match_pow_ratio', '0') ON CONFLICT (server_id, key) DO UPDATE SET value = EXCLUDED.value", [], SCHEMA);
    await sql("SELECT pg_notify($1, 'x')", [(process.env.TUNE_CHANNEL_BASE || "ninja_tunables") + "@" + SCHEMA], SCHEMA);
    A = await makePlayer("a", aid, adjust);
    B = await makePlayer("b", aid, adjust);

    // (1) Info: mùa 1 mở, người mới 0 RP Hạ Nhẫn III, 5 lượt, có đội công/thủ mặc định
    const a0 = await info(A);
    check(a0.season >= 1 && a0.enabled === 1 && !a0.locked, "1a: mùa đang mở, không khoá cấp", JSON.stringify({ s: a0.season, l: a0.locked }));
    check(a0.rp === 0 && a0.tier === 0 && a0.tier_name === "Hạ Nhẫn III", "1b: 0 RP = Hạ Nhẫn III", a0.tier_name);
    check(a0.free === 5 && a0.stock_max === 10, "1c: 5 lượt miễn phí, trần tích 10", a0.free);
    check(Array.isArray(a0.atk) && a0.atk.length >= 1 && a0.def.length >= 1 && a0.def_power > 0, "1d: đội công/thủ mặc định + lực thủ", JSON.stringify(a0.atk));
    check(Array.isArray(a0.tiers) && a0.tiers.length === 6, "1e: 6 bậc lớn", a0.tiers && a0.tiers.length);
    await info(B);

    // (2) Đối thủ: 3 ô DỄ/CÂN SỨC/THỬ THÁCH, RP thắng ô khó > ô dễ; B (0 RP) là người thật ở ô CÂN SỨC
    let fs = await foes(A);
    check(fs.length === 1 && fs[0].slot_key === "match", "2a: ghép 1 đối thủ (không còn chọn 3 ô)", fs.map((f) => f.slot_key).join());
    check(fs[0].real === 1 && Number(fs[0].fighter_id) === B.playerId, "2c: ghép đúng B (người thật gần RP nhất)", JSON.stringify(fs[0]).slice(0, 160));
    const dr = D(await A.ask("RankedDraft", [fs[0].fighter_id, fs[0].slot]));
    check(Array.isArray(dr.pool) && dr.pool.length >= 1 && dr.ban_foe === Math.max(0, Math.min(2, dr.pool.length - 5)) && Array.isArray(dr.my_banned) && dr.focus.length === 3,
      "2d: Cấm – Chọn: kho đối thủ + số được cấm + Tâm Điểm 3", JSON.stringify({ n: dr.pool && dr.pool.length, b: dr.ban_foe, mb: dr.my_banned, f: dr.focus }));
    check(fs.every((f) => f.lose_rp === 0), "2e: 0 RP (sàn Hạ Nhẫn) ⇒ thua không mất RP", fs.map((f) => f.lose_rp).join());

    // (3) B thắng 2 trận Ảnh Phân Thân (ô THỬ THÁCH) để có RP
    let fb = await foes(B);
    let r = await fight(B, fb[0], "WIN");
    check(!errOf(r) && D(r).isWin === 1 && D(r).delta > 0 && typeof D(r).fight_data === "string" && D(r).fight_data.length > 100, "3a: B thắng, +RP, có biên bản phát lại", JSON.stringify({ e: errOf(r), d: D(r).delta, n: (D(r).fight_data || "").length }));
    const b1 = D(r).rp_after;
    fb = await foes(B);
    r = await fight(B, fb[0], "WIN");
    check(D(r).streak === 2 && D(r).delta >= 4 + 8, "3b: thắng thứ 2 có thưởng chuỗi", JSON.stringify({ s: D(r).streak, d: D(r).delta }));
    const bRp = D(r).rp_after;
    check(bRp > b1, "3c: RP B tăng tiếp", b1 + "→" + bRp);

    // (4) A đánh B (người thật) và thắng ⇒ B mất ½, nhật ký B có dòng bị đánh + PHỤC THÙ
    fs = await foes(A, true);
    let fB = fs.find((f) => Number(f.fighter_id) === B.playerId);
    check(!!fB, "4a: B (" + bRp + " RP) hiện trong danh sách A", fs.map((f) => f.fighter_id + ":" + f.rp).join(" "));
    if (fB) {
      const aBefore = (await info(A)).rp;
      r = await fight(A, fB, "WIN");
      const d = D(r);
      check(d.isWin === 1 && d.rp_after === aBefore + d.delta && d.def_delta < 0 && d.def_delta >= -Math.ceil(d.delta / 2) - 1, "4b: A thắng, B mất ~½", JSON.stringify({ d: d.delta, dd: d.def_delta }));
      const bi = await info(B);
      check(bi.rp === bRp + d.def_delta, "4c: RP B trong bảng giảm đúng", bi.rp + " vs " + (bRp + d.def_delta));
      check(bi.def_new >= 1, "4d: B có dòng bị đánh chưa xem", bi.def_new);
      const hb = D(await B.ask("RankedHistory", [])).history || [];
      const row = hb.find((h) => h.as_def);
      check(row && row.win === 0 && row.can_revenge === 1 && Number(row.foe.pid) === A.playerId, "4e: dòng bị đánh có nút Phục thù", JSON.stringify(row || {}).slice(0, 200));
      const rp = D(await B.ask("RankedReplay", [row && row.id]));
      check(typeof rp.fight_data === "string" && rp.fight_data.length > 100, "4f: B xem lại được trận bị đánh", (rp.fight_data || "").length);
      // Phục thù: thắng ×1,25; lần hai bị từ chối
      const bBefore = (await info(B)).rp;
      r = await B.ask("RankedRevenge", [row.id, "WIN"]);
      check(!errOf(r) && D(r).isWin === 1 && D(r).rp_after > bBefore, "4g: B phục thù thắng, +RP", JSON.stringify({ e: errOf(r), d: D(r).delta }));
      r = await B.ask("RankedRevenge", [row.id, "WIN"]);
      check(!!errOf(r), "4h: phục thù lần 2 cùng dòng bị từ chối", JSON.stringify(errOf(r)));
    }

    // (5) đánh đối thủ không có trong danh sách ⇒ từ chối, không trừ lượt
    const a5 = await info(A);
    r = await A.ask("RankedFight", [123456789, 1, ""]);
    check(!!errOf(r) && (await info(A)).free === a5.free, "5: đối thủ lạ bị từ chối, giữ lượt", JSON.stringify(errOf(r)));

    // (6) Barrier: RankedFight + RankedInfo gửi cùng lúc ⇒ Info thấy RP SAU trận
    fs = await foes(A);
    const [rf, ri] = await Promise.all([fight(A, fs[0], "WIN"), A.ask("RankedInfo", [])]);
    check(!errOf(rf) && D(ri).rp === D(rf).rp_after, "6: Info sau barrier thấy RP mới", D(ri).rp + " vs " + D(rf).rp_after);

    // (7) Đánh tới hết lượt rồi mua lượt (KC 200 rồi 400)
    let left = (await info(A)).free;
    while (left > 0) { fs = await foes(A); r = await fight(A, fs[0], "WIN"); if (errOf(r)) break; left = (await info(A)).free; }
    r = await fight(A, (await foes(A))[0], "WIN");
    check(!!errOf(r), "7a: hết lượt ⇒ từ chối", JSON.stringify(errOf(r)));
    const kc0 = Number(D(await A.ask("PlayerInfo", [])).stone || (await sql("SELECT stone FROM characters WHERE id=$1", [A.playerId], SCHEMA))[0].stone);
    const i7 = await info(A);
    check(i7.buy_price === 200, "7b: giá mua lượt đầu 200 KC", i7.buy_price);
    const ib = D(await A.ask("RankedBuy", []));
    check(ib.paid === 1 && ib.buy_price === 400, "7c: mua được 1 lượt, giá kế 400", JSON.stringify({ p: ib.paid, n: ib.buy_price }));
    r = await fight(A, (await foes(A))[0], "WIN");
    check(!errOf(r), "7d: đánh bằng lượt đã mua", JSON.stringify(errOf(r)));

    // (8) Quà bậc: A đã ≥150 RP (Trung Nhẫn) ⇒ nhận 1 lần; bậc chưa đạt bị từ chối
    const i8 = await info(A);
    check(i8.peak >= 150 && i8.peak_tier >= 1, "8a: A đạt Trung Nhẫn", i8.peak + " " + i8.tier_name);
    // 8e: CẤP QUÀ THẬT như admin ghi đè (server_state + NOTIFY): ngọc lv9 vào túi NGỌC, khung 911 mở quyền, ví +$5, KC không đổi
    const RWD = require(path.join(SERVER, "ranked_rewards")).defaults();
    const OV = [[2, 40109, 1], [1, 911, 1], [99, 0, 500], [1, 10040, 3]];
    const chan = (await sql("SELECT current_schema() AS s", [], SCHEMA))[0].s;
    const rwNotify = () => sql("SELECT pg_notify($1, $2)", ["ninja_admin@" + chan, JSON.stringify({ type: "ranked_rewards" })], SCHEMA);
    await sql("INSERT INTO server_state (server_id, name, data) VALUES (0, 'rankedRewards', $1::jsonb) ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data",
      [JSON.stringify({ up: RWD.up.map((l, i) => (i === 1 ? OV : l)) })], SCHEMA);
    await rwNotify(); await new Promise((r) => setTimeout(r, 800));
    const i8e = await info(A);
    check(JSON.stringify((i8e.tiers[1] || {}).up) === JSON.stringify(OV) && /Truyền Thuyết/.test((i8e.rw_names || {})["1:911"] || ""), "8e: admin ghi đè ⇒ RankedInfo thấy bảng mới ngay (NOTIFY) + tên khung động", JSON.stringify((i8e.tiers[1] || {}).up));
    const kcDb = async () => Number((await sql("SELECT stone AS s FROM characters WHERE id=$1", [A.playerId], SCHEMA))[0].s);
    await new Promise((r) => setTimeout(r, 1500)); const kcA = await kcDb(), w0 = D(await A.ask("WalletInfo", []));
    const c1 = await A.ask("RankedClaim", [1]);
    const w1 = D(await A.ask("WalletInfo", []));
    check(!errOf(c1) && (D(c1).got || []).map((g) => [g.type, g.item_id, g.amount].join(":")).sort().join() === OV.filter((r) => r[0] !== 99).map((r) => r.join(":")).sort().join() && D(c1).claimed.indexOf(1) >= 0,
      "8b: nhận quà bậc đúng bảng (ví $ không nằm trong danh sách vật phẩm)", JSON.stringify(errOf(c1) || D(c1).got));
    check(Math.round((Number(w1.balance) - Number(w0.balance)) * 100) === 500, "8g: ví +$5 đúng một lần", w0.balance + "→" + w1.balance);
    await A.ask("RankedInfo", []); await new Promise((r) => setTimeout(r, 1500));
    const row = (await sql("SELECT data->'misc'->'secrets' AS sc, data->'misc'->'framesOwned' AS fo, data->'misc'->'rankedUsd' AS ru, data->'items' AS it FROM characters WHERE id=$1", [A.playerId], SCHEMA))[0] || {};
    const kc1 = await kcDb();
    check(kcA > 0 && kc1 === kcA, "8f: KC không đổi (không lẫn bảng mã quà)", kcA + "→" + kc1);
    check((row.sc || []).some((x) => Number(x.equip_id) === 40109), "8h: ngọc lv9 vào túi NGỌC (misc.secrets)", JSON.stringify(row.sc || []).slice(0, 160));
    check(JSON.stringify(row.fo || []).includes("911"), "8i: khung động 911 mở quyền (misc.framesOwned)", JSON.stringify(row.fo));
    check(row.ru && Object.keys(row.ru).length === 1, "8j: sổ chống cộng ví trùng (misc.rankedUsd)", JSON.stringify(row.ru));
    await sql("DELETE FROM server_state WHERE server_id = 0 AND name = 'rankedRewards'", [], SCHEMA);
    await rwNotify(); await new Promise((r) => setTimeout(r, 500));
    check(!!errOf(await A.ask("RankedClaim", [1])), "8c: nhận lần hai bị từ chối");
    check(!!errOf(await A.ask("RankedClaim", [5])), "8d: Truyền Thuyết chưa đạt bị từ chối");

    // (9) BXH liên server + server: có A và B, sắp theo RP
    const bAll = D(await A.ask("RankedBoard", ["all"]));
    const rows = bAll.rows || [];
    check(rows.length >= 2 && rows.every((x, i) => i === 0 || rows[i - 1].rp >= x.rp) && bAll.mine && bAll.mine.pid === A.playerId, "9a: BXH sắp giảm dần + dòng của tôi", rows.map((x) => x.rp).join(","));
    const bSv = D(await A.ask("RankedBoard", ["server"]));
    check(bSv.scope === "server" && (bSv.rows || []).every((x) => x.server_id === 1), "9b: BXH server chỉ server 1");
    const rowB = rows.find((x) => x.pid === B.playerId);
    const pk = D(await A.ask("RankedPeek", [B.playerId]));
    check(rowB && pk.pid === B.playerId && pk.heroes.length >= 1 && pk.heroes.length <= 5 && pk.heroes.every((h) => h.hero_id > 0) && pk.fv === rowB.fv,
      "9c: RankedPeek ⇒ đội thủ ≤5 ninja + lực khớp BXH", JSON.stringify({ n: pk.heroes && pk.heroes.length, fv: pk.fv, row: rowB && rowB.fv }));
    check(!!errOf(await A.ask("RankedPeek", [987654321])), "9d: RankedPeek người không có ⇒ từ chối");

    // (10) Đội hình: lưu đội công 1 ninja; ninja không sở hữu bị lọc
    const one = i8.atk[0];
    const l = D(await A.ask("RankedLineup", ["atk", one + ",999999"]));
    check(l.atk && l.atk.length === 1 && l.atk[0] === one, "10a: lưu đội công, bỏ ninja không sở hữu", JSON.stringify(l.atk));
    check(!!errOf(await A.ask("RankedLineup", ["def", "999999"])), "10b: đội thủ toàn ninja lạ bị từ chối");

    // (11) Đổi đối thủ: 5 lần miễn phí rồi tốn 50 KC
    let ok = true;
    for (let i = 0; i < 5; i++) { const x = D(await A.ask("RankedOpponents", [1])); if (!x.fighters) ok = false; }
    const x6 = D(await A.ask("RankedOpponents", [1]));
    check(ok && x6.refresh_left === 0 && x6.fighters, "11: đổi đối thủ quá 5 lần vẫn được (trả KC)", JSON.stringify({ l: x6.refresh_left }));

    // (12) TRUY NÃ: A thắng liền ≥5 ⇒ bị truy nã, có trong TOP CHUỖI; B hạ A ⇒ +thưởng, chuỗi A về 0
    const a12 = await info(A);
    check(a12.streak >= 5 && a12.bounty === Math.min(40, 4 * a12.streak) && a12.ms >= a12.streak, "12a: chuỗi ≥5 ⇒ bị truy nã + kỷ lục", JSON.stringify({ s: a12.streak, b: a12.bounty, ms: a12.ms }));
    const top = D(await B.ask("RankedBoard", ["streak"]));
    const ra = (top.rows || []).find((x) => Number(x.pid) === A.playerId);
    check(top.scope === "streak" && ra && ra.ms >= 5 && ra.bounty > 0, "12b: TOP CHUỖI có A + dấu truy nã", JSON.stringify(ra || top).slice(0, 160));
    let C = await makePlayer("c", aid, adjust, [10370, 10170, 10290, 10120, 10440, 10630, 10100, 10400, 10090]); await info(C);   // kho ≥8 ⇒ kiểm Ấn Phong Thủ   // B đã đánh A đủ 2 lần/ngày ⇒ người săn mới
    let fA = null;
    for (let k = 0; k < 6 && !fA; k++) { fA = (await foes(C, k > 0)).find((f) => Number(f.fighter_id) === A.playerId); }
    if (fA) {
      check(fA.bounty === a12.bounty && fA.foe_streak === a12.streak, "12c: thẻ đối thủ ghi treo thưởng", JSON.stringify({ b: fA.bounty, s: fA.foe_streak }));
      r = await fight(C, fA, "WIN");
      check(!errOf(r) && D(r).bounty === a12.bounty && D(r).delta >= a12.bounty, "12d: hạ kẻ bị truy nã ⇒ +thưởng", JSON.stringify({ e: errOf(r), b: D(r).bounty, d: D(r).delta }));
      const a12b = await info(A);
      check(a12b.streak === 0 && a12b.bounty === 0 && a12b.ms === a12.ms, "12e: A mất truy nã, giữ kỷ lục", JSON.stringify({ s: a12b.streak, ms: a12b.ms }));
    } else check(false, "12c: C không bốc được A (RP lệch?)", a12.rp);

    // (13) Cấm – Chọn với Ảnh Phân Thân (kho 7): sai số cấm bị từ chối; đúng ⇒ trận ghi lại 2 ninja bị cấm
    await A.ask("RankedBuy", []); await A.ask("RankedBuy", []);
    let ph = null;
    for (let k = 0; k < 8 && !ph; k++) { const f = (await foes(A, k > 0))[0]; if (f && !f.real) ph = f; }
    if (ph) {
      const d13 = D(await A.ask("RankedDraft", [ph.fighter_id, ph.slot]));
      check(d13.pool.length === 7 && d13.ban_foe === 2, "13a: Ảnh Phân Thân có kho 7, được cấm 2", JSON.stringify({ n: d13.pool.length, b: d13.ban_foe }));
      const ids = d13.pool.map((h) => h.hero_id);
      r = await A.ask("RankedFight", [ph.fighter_id, ph.slot, "WIN", String(ids[0]), d13.atk.join(",")]);
      check(!!errOf(r), "13b: cấm 1 thay vì 2 ⇒ từ chối", JSON.stringify(errOf(r)));
      r = await A.ask("RankedFight", [ph.fighter_id, ph.slot, "WIN", ids[0] + "," + ids[1], d13.atk.join(",")]);
      check(!errOf(r) && (D(r).foe.bans || []).join() === ids[0] + "," + ids[1], "13c: cấm đúng 2 ⇒ vào trận, ghi lại ninja bị cấm", JSON.stringify({ e: errOf(r), b: D(r).foe && D(r).foe.bans }));
    } else check(false, "13a: không gặp Ảnh Phân Thân sau 8 lần đổi", "");
    // (14) Đội thủ trên bảng được làm mới lúc ĐĂNG NHẬP (chủ không cần mở màn Đấu Hạng)
    {
      const before = D(await A.ask("RankedPeek", [B.playerId]));
      await offline(B);
      const g = await adjust.grantBag(actx(aid, [B.playerId], { reason: "T462 login", items: [10370, 10170, 10290].map((id) => ({ kind: "hero", ref_id: id, delta: 1 })) }))
        .catch((err) => ({ err: err.message }));
      B = await login(B.acc);
      await sleep(300);
      const after = D(await A.ask("RankedPeek", [B.playerId]));
      check(!g.err && after.fv > before.fv, "14: B nhận ninja mới lúc offline ⇒ đăng nhập là đội thủ trên bảng cập nhật (A thấy lực mới)",
        JSON.stringify({ err: g.err, before: before.fv, after: after.fv }));
    }
    // (16) CHIẾN THUẬT: lá thủ lưu trên thẻ; trận ghi lại Ngũ Hành/Cộng hưởng/Bí Thuật; META + hồ sơ
    {
      const c = D(await A.ask("RankedCard", ["def", 2]));
      check(c.dcard === 2 && !!errOf(await A.ask("RankedCard", ["def", 9])), "16a: đặt lá thủ Ám Sát; lá lạ bị từ chối", JSON.stringify(c));
      let fB = null;
      for (let k = 0; k < 8 && !fB; k++) fB = (await foes(C, k > 0)).find((f) => Number(f.fighter_id) === A.playerId);
      if (fB) {
        const d16 = D(await C.ask("RankedDraft", [fB.fighter_id, fB.slot]));
        check(d16.tac && d16.tac.on === 1 && d16.pool.every((h) => h.el >= 1 && h.el <= 6), "16b: Cấm – Chọn gửi luật chiến thuật + hệ từng ninja", JSON.stringify((d16.pool || []).map((h) => h.el)));
        // 16e: ẤN PHONG THỦ — A cấm sẵn 1 ninja C đang có (không trong 2 con mạnh nhất) ⇒ C thấy seal + bị cấm thêm con đó (nếu còn ≥5)
        const cand = (d16.atk || []).find((id) => d16.my_banned.indexOf(id) < 0);
        const sv = D(await A.ask("RankedSeal", [cand]));
        const bad = errOf(await A.ask("RankedSeal", [99999]));
        const d16s = D(await C.ask("RankedDraft", [fB.fighter_id, fB.slot]));
        const base = (x) => Math.floor(Number(x) / 10) * 10;
        check(!!cand && sv.seal === base(cand) && !!bad && d16s.seal === base(cand) && d16s.my_banned.length === d16.my_banned.length + 1 &&
          d16s.my_banned.some((id) => base(id) === base(cand)), "16e: Ấn Phong Thủ: A cấm sẵn ⇒ C bị cấm thêm đúng con đó; id lạ bị từ chối",
          JSON.stringify({ cand, sv, mb0: d16.my_banned, mb1: d16s.my_banned, seal: d16s.seal }));
        await A.ask("RankedSeal", [0]);
        const ids = d16.pool.map((h) => h.hero_id);
        const nb = d16.ban_foe;
        const r16 = await C.ask("RankedFight", [fB.fighter_id, fB.slot, "WIN", ids.slice(0, nb).join(","), d16.atk.filter((id) => d16.my_banned.indexOf(id) < 0).join(","), 1]);
        const tac = D(r16).foe && D(r16).foe.tac;
        check(!errOf(r16) && tac && tac.atk.card === 1 && tac.def.card === 2 && tac.win === "def" && tac.atk.card_mul === 0 && tac.def.card_mul === 1.5,
          "16c: Thiết Bích gặp Ám Sát ⇒ lá thủ thắng (×1.5), lá công mất tác dụng", JSON.stringify({ e: errOf(r16), tac }));
      } else check(false, "16b: C không bốc được A", "");
      const m = D(await A.ask("RankedMeta", []));
      const ia = await info(A);
      check(m.n >= 3 && m.pick.length >= 1 && m.me.w === ia.w && m.me.fav.length >= 1 && m.titles && m.titles.names[1], "16d: META liên server + hồ sơ (ninja tủ)",
        JSON.stringify({ n: m.n, pick: m.pick.length, ban: m.ban.length, me: m.me }).slice(0, 220));
    }
    // (17) LOẠT Bo3 FEARLESS (v4 đợt C) — hạ bo3_tier về 0 để mọi người đánh loạt Bo3.
    {
      const tune = async (k, v) => {
        if (v === null) await sql("DELETE FROM server_tunables WHERE server_id = 0 AND key = $1", [k], SCHEMA);
        else await sql("INSERT INTO server_tunables (server_id, key, value) VALUES (0, $1, $2) ON CONFLICT (server_id, key) DO UPDATE SET value = EXCLUDED.value", [k, v], SCHEMA);
        await sql("SELECT pg_notify($1, 'x')", [(process.env.TUNE_CHANNEL_BASE || "ninja_tunables") + "@" + SCHEMA], SCHEMA);
      };
      const left = (i) => Number(i.free) + Number(i.paid);
      const hist = async (s) => D(await s.ask("RankedHistory", [])).history || [];
      await tune("ranked.bo3_tier", 0);
      let ci = null;
      for (let k = 0; k < 40; k++) { await sleep(250); ci = await info(C); if (ci.bo === 3) break; }
      check(ci.bo === 3 && !ci.ser, "17a: bo3_tier=0 ⇒ mọi khiêu chiến là Bo3, chưa có loạt", JSON.stringify({ bo: ci.bo, ser: ci.ser }));
      for (let k = 0; k < 6; k++) { await A.ask("RankedBuy", []); await C.ask("RankedBuy", []); }
      // 17b–e: PHỤC THÙ người thật (A phục thù C) = loạt Bo3, thắng trắng 2–0 ⇒ C (thủ) nhận 1 dòng tỉ số 0–2
      const rv = (await hist(A)).find((h) => h.can_revenge && Number(h.foe.pid) === C.playerId);
      if (rv) {
        const ia0 = await info(A), cRp0 = (await info(C)).rp, cHist0 = (await hist(C)).length;
        let g1 = D(await A.ask("RankedRevenge", [rv.id, "WIN"]));
        const ia1 = await info(A);
        check(g1.ser && g1.ser.n === 3 && g1.ser.g === 1 && g1.ser.w === 1 && !g1.ser.done && g1.delta === 0 && g1.rp_after === ia0.rp && left(ia1) === left(ia0) - 1 && ia1.ser && ia1.ser.w === 1,
          "17b: ván 1 thắng ⇒ tỉ số 1–0, CHƯA cộng RP, trừ đúng 1 lượt, Info có loạt đang đánh", JSON.stringify({ ser: g1.ser, d: g1.delta, l0: left(ia0), l1: left(ia1) }));
        const other = errOf(await A.ask("RankedFight", [B.playerId, 0, "WIN"]));
        check(other && /loạt/i.test(JSON.stringify(other)), "17c: đang loạt ⇒ không khiêu chiến người khác được", JSON.stringify(other));
        let g2 = D(await A.ask("RankedRevenge", [rv.id, "WIN"]));
        const ia2 = await info(A), hc = await hist(C), ha = await hist(A);
        const drow = hc.find((h) => h.as_def && Number(h.foe.pid) === A.playerId && h.ser);
        check(g2.ser && g2.ser.done === 1 && g2.ser.win === 1 && g2.ser.sweep === 1 && g2.delta > 0 && g2.rp_after === ia0.rp + g2.delta && left(ia2) === left(ia1) && !ia2.ser,
          "17d: ván 2 thắng ⇒ thắng loạt 2–0 (thắng trắng), cộng RP một lần, không trừ thêm lượt, loạt đóng", JSON.stringify({ ser: g2.ser, d: g2.delta, l: left(ia2) }));
        check(drow && drow.ser.join() === "3,2,0,2" && drow.delta === g2.def_delta && hc.length === cHist0 + 1 && (await info(C)).rp === cRp0 + g2.def_delta &&
          ha[0].ser.join() === "3,2,2,0" && ha[0].delta === g2.delta && ha[1].ser.join() === "3,1,1,0" && ha[1].delta === 0 && ha[0].rec === 1 && ha[1].rec === 1,
          "17e: bên thủ đúng 1 dòng tỉ số 0–2 + RP thủ; bên công mỗi ván 1 dòng có biên bản, RP nằm ở ván chốt", JSON.stringify({ drow, n: hc.length - cHist0, a0: ha[0].ser, a1: ha[1].ser }));
      } else check(false, "17b: A không có dòng phục thù C", "");
      // 17f–j: Ảnh Phân Thân — fearless khoá đội thắng, engine lỗi giữa loạt không trừ lượt, thua → BỎ LOẠT
      // mở loạt với đối thủ BẤT KỲ đang bốc được (người thật hết lượt/ngày ⇒ đổi đối thủ)
      const open = async (s, force) => {
        for (let k = 0; k < 12; k++) {
          const f = (await foes(s, k > 0))[0];
          if (!f) continue;
          const d1 = D(await s.ask("RankedDraft", [f.fighter_id, f.slot]));
          const nb = d1.ban_foe, bans = d1.pool.map((h) => h.hero_id).slice(0, nb).join(",");
          const pick1 = d1.atk.filter((id) => d1.my_banned.indexOf(id) < 0).slice(0, 5);
          const i0 = await info(s);
          const r = await s.ask("RankedFight", [f.fighter_id, f.slot, force, bans, pick1.join(",")]);
          if (!errOf(r)) return { f, d1, nb, bans, pick1, i0, g1: D(r) };
        }
        return null;
      };
      let o = await open(C, "WIN");
      if (o) {
        const { f, d1, bans, pick1, i0, g1 } = o;
        const d2 = D(await C.ask("RankedDraft", [f.fighter_id, f.slot]));
        check(d1.bo === 3 && !d1.ser && g1.ser && g1.ser.w === 1 && d2.ser && d2.ser.g === 1 && d2.ser.lock_me.slice().sort().join() === pick1.slice().sort().join() && d2.ser.reuse.length === 0,
          "17f: thắng ván 1 ⇒ ván 2 cả 5 ninja vừa thắng phải nghỉ (kho đủ ⇒ không ai được trở lại)", JSON.stringify({ lm: d2.ser && d2.ser.lock_me, pick1 }));
        const bad = errOf(await C.ask("RankedFight", [f.fighter_id, f.slot, "WIN", bans, pick1.join(",")]));
        check(bad && /nghỉ/.test(JSON.stringify(bad)), "17g: gửi lại ninja đang nghỉ ⇒ từ chối", JSON.stringify(bad));
        const fl = errOf(await C.ask("RankedFight", [f.fighter_id, f.slot, "FAIL", bans, ""]));
        const i1 = await info(C);
        check(fl && left(i1) === left(i0) - 1 && i1.ser && i1.ser.g === 1 && i1.ser.w === 1, "17h: engine lỗi ở ván 2 ⇒ ván không tính, KHÔNG hoàn thêm lượt, loạt giữ 1–0",
          JSON.stringify({ e: fl, l0: left(i0), l1: left(i1), ser: i1.ser }));
        const g2 = D(await C.ask("RankedFight", [f.fighter_id, f.slot, "LOSE", bans, ""]));
        const d3 = D(await C.ask("RankedDraft", [f.fighter_id, f.slot]));
        const nDef = Math.min(5, d3.pool.length - o.nb);
        check(g2.ser && g2.ser.w === 1 && g2.ser.l === 1 && !g2.ser.done && d3.ser.lock_me.length === 0 && d3.ser.lock_foe.length === nDef && nDef > 0,
          "17i: thua ván 2 ⇒ 1–1, ninja mình hết nghỉ, 5 ninja thủ vừa thắng phải nghỉ", JSON.stringify({ ser: g2.ser, lf: d3.ser && d3.ser.lock_foe }));
        const rp0 = (await info(C)).rp;
        const q = D(await C.ask("RankedSerQuit", []));
        const hc = await hist(C);
        check(q.quit && q.quit.w === 1 && q.quit.l === 2 && q.quit.delta <= 0 && q.rp === rp0 + q.quit.delta && !q.ser && hc[0].ff === 1 && hc[0].ser.join() === "3,3,1,2" && left(q) === left(i1),
          "17j: BỎ LOẠT ⇒ ván còn lại tính thua (1–2), trừ RP như thua 1 trận, dòng 'bỏ loạt', không đụng lượt", JSON.stringify({ q: q.quit, ser: q.ser, h: hc[0] }));
        check(!!errOf(await C.ask("RankedSerQuit", [])), "17k: không có loạt ⇒ Bỏ loạt bị từ chối", "");
      } else check(false, "17f: C không mở được loạt nào", "");
      // 17l: TREO loạt quá ranked.ser_ttl ⇒ lệnh kế tiếp tự chốt thua phần còn lại
      await tune("ranked.ser_ttl", 1);
      o = await open(C, "WIN");
      if (o) {
        await sleep(2300);
        const i2 = await info(C), h2 = (await hist(C))[0];
        check(!i2.ser && h2.ff === 1 && h2.ser.join() === "3,3,1,2" && h2.win === 0, "17l: treo loạt quá hạn ⇒ tự xử thua phần còn lại (1–2)", JSON.stringify({ ser: i2.ser, h2 }));
      } else check(false, "17l: C không mở được loạt nào", "");
      // 17n: TREO loạt rồi THOÁT GAME ⇒ nhịp máy chủ tự xử thua ngay trên BXH (không chờ người đó quay lại)
      o = await open(C, "WIN");
      if (o) {
        const c0 = await info(C), h0 = (await hist(C)).length;
        await offline(C);
        await sleep(2300);
        const sw = D(await A.ask("RankedCupDev", ["sweep"]));
        C = await login(C.acc);
        const c1 = await info(C), hc = await hist(C);
        check(sw.n >= 1 && !c1.ser && c1.l === c0.l + 1 && c1.rp <= c0.rp && hc.length === h0 + 1 && hc[0].ff === 1 && hc[0].ser.join() === "3,3,1,2" &&
          hc[0].delta === c1.rp - c0.rp && left(c1) === left(c0),
          "17n: treo loạt + thoát game ⇒ máy chủ tự xử thua (1–2) khi offline, đăng nhập lại có dòng 'bỏ loạt', RP trừ đúng 1 lần",
          JSON.stringify({ sw, l0: c0.l, l1: c1.l, rp0: c0.rp, rp1: c1.rp, h: hc[0] }));
        const again = D(await A.ask("RankedCupDev", ["sweep"]));
        check(again.n === 0 && (await info(C)).l === c1.l, "17o: quét lại không trừ lần 2", JSON.stringify(again));
      } else check(false, "17n: C không mở được loạt nào", "");
      // 17m (kiểm ở 15f): A mở loạt rồi SANG MÙA giữa loạt ⇒ xử thua phần còn lại TRƯỚC khi chốt BXH, không hoàn lượt
      await tune("ranked.ser_ttl", null);
      for (let k = 0; k < 40; k++) { await sleep(250); if ((await info(C)).ser_ttl === 3600) break; }
      const aSer = await open(A, "WIN");
      var aSerLeft = aSer ? left(await info(A)) : -1;
      check(aSer && (await info(A)).ser && (await info(A)).ser.w === 1, "17m: A đang dở loạt 1–0 trước khi sang mùa", aSerLeft);
      await tune("ranked.bo3_tier", null);
      for (let k = 0; k < 40; k++) { await sleep(250); if ((await info(C)).bo === 1) break; }
    }
    // (18) GIẢI ĐẤU HẠNG CUỐI TUẦN + DỰ ĐOÁN (v4 đợt D) — RankedCupDev (chỉ MOCK) chốt/đánh ngay, phần còn lại qua lệnh thật.
    {
      const tune = async (k, v) => {
        if (v === null) await sql("DELETE FROM server_tunables WHERE server_id = 0 AND key = $1", [k], SCHEMA);
        else await sql("INSERT INTO server_tunables (server_id, key, value) VALUES (0, $1, $2) ON CONFLICT (server_id, key) DO UPDATE SET value = EXCLUDED.value", [k, v], SCHEMA);
        await sql("SELECT pg_notify($1, 'x')", [(process.env.TUNE_CHANNEL_BASE || "ninja_tunables") + "@" + SCHEMA], SCHEMA);
      };
      await tune("ranked.top_min_real", 0); await sleep(1200);
      const v0 = D(await A.ask("RankedCup", []));
      const ids = [A.playerId, B.playerId, C.playerId];
      // Mock tự chốt Giải đúng giờ chốt thứ Bảy (tick thật, cup.lock) ⇒ chạy test sau giờ đó thì giải ĐANG diễn ra (live 1)
      const satLive = v0.now >= v0.lock;
      check(v0.on === 1 && v0.tickets.left === v0.tickets.earned && v0.rounds.length === 4 &&
        (satLive ? v0.live === 1 : v0.live === 0 && (v0.proj || []).length >= 1 && (v0.proj || []).every((p, i, l) => !i || l[i - 1].rp >= p.rp)),
        "18a: " + (satLive ? "chiều/tối T7: giải đã tự chốt (live)" : "trước giờ chốt: danh sách DỰ KIẾN top 16") + " + phiếu + giờ 4 vòng", JSON.stringify({ live: v0.live, proj: (v0.proj || []).map((p) => p.pid), tk: v0.tickets }));
      const sd = D(await A.ask("RankedCupDev", ["seed", 2]));
      const v1 = D(await A.ask("RankedCup", []));
      const M = (v1.cup && v1.cup.m) || {};
      const real = Object.keys(M).filter((k) => M[k].a && M[k].b && !M[k].w);
      const byes = Object.keys(M).filter((k) => M[k].bye);
      const nSeed = sd.seeds ? sd.seeds.filter((x) => x).length : 0;
      check(v1.live === 1 && nSeed >= 2 && nSeed === Object.keys(v1.cup.players).length && v1.cup.players[sd.seeds[0]].team.length >= 1 && byes.length >= 1,
        "18b: chốt: hạt giống theo RP, thẻ người chơi (đội thủ chụp lúc chốt), suất trống đi thẳng", JSON.stringify({ seeds: sd.seeds, real, byes: byes.length }));
      // người chơi KHÔNG trong trận đầu tiên có 2 người ⇒ đoán; người trong trận ⇒ bị từ chối
      const key = real[0] || Object.keys(M).find((k) => M[k].a && M[k].b);
      const x = M[key] || {};
      const who = [A, B, C].find((s) => s.playerId !== x.a && s.playerId !== x.b);
      const inM = [A, B, C].find((s) => s.playerId === x.a);
      if (key && who && inM) {
        const own = errOf(await inM.ask("RankedCupVote", [key, "a"]));
        const t0 = D(await who.ask("RankedCup", [])).tickets.left;
        const vv = D(await who.ask("RankedCupVote", [key, "a"]));
        const again = errOf(await who.ask("RankedCupVote", [key, "b"]));
        const byeErr = byes.length ? errOf(await who.ask("RankedCupVote", [byes[0], "a"])) : { msg: "không có suất trống" };
        check(own && vv.cup && vv.cup.m[key].my === "a" && vv.cup.m[key].vote[0] === 1 && vv.tickets.left === t0 - 1 && again && byeErr,
          "18c: dự đoán: người trong trận bị từ chối; người ngoài tốn 1 phiếu, thấy tỉ lệ đoán; không đoán lại; trận đi thẳng không đoán được",
          JSON.stringify({ own, my: vv.cup && vv.cup.m[key], left: [t0, vv.tickets.left], again, byeErr }));
        for (let r = 1; r <= 4; r++) await A.ask("RankedCupDev", ["play", r]);
        const v2 = D(await who.ask("RankedCup", []));
        const xm = v2.cup.m[key], fin = v2.cup.m["4-0"];
        const rp = D(await who.ask("RankedCupReplay", [key, 0]));
        const late = errOf(await A.ask("RankedCupVote", [key, "b"]));
        check(xm.w && (xm.s[0] === 2 || xm.s[1] === 2) && xm.g.length === xm.s[0] + xm.s[1] && xm.g.every((g, i) => g.atk === (i % 2 ? "b" : "a") && g.ta.length >= 1) &&
          typeof rp.fight_data === "string" && rp.fight_data.length > 100 && late && fin.w,
          "18d: đánh vòng: loạt Bo3 (đổi bên công mỗi ván, có biên bản xem lại), có vô địch; trận xong không đoán được nữa",
          JSON.stringify({ s: xm.s, w: xm.w, g: xm.g.map((g) => g.w + g.atk), rp: (rp.fight_data || "").length, late, fin: fin.w }));
        // fearless trong giải: ván sau, đội thắng ván trước không lặp lại đúng 5 con (trừ khi kho thiếu)
        const g0 = xm.g[0], g1 = xm.g[1];
        const prevWin = g0.w === "a" ? g0.ta : g0.tb, nextSame = g0.w === "a" ? g1.ta : g1.tb;
        check(!g1 || prevWin.join() !== nextSame.join() || prevWin.length < 5, "18e: fearless: đội thắng ván 1 phải đổi người ở ván 2", JSON.stringify({ prevWin, nextSame }));
        await A.ask("RankedCupDev", ["mail"]);
        const m1 = await sql("SELECT character_id, params->>'kind' AS k FROM mail WHERE params->>'kind' LIKE 'rcup_%'", [], SCHEMA);
        await A.ask("RankedCupDev", ["mail"]);
        const m2 = await sql("SELECT count(*)::int AS n FROM mail WHERE params->>'kind' LIKE 'rcup_%'", [], SCHEMA);
        const prizes = m1.filter((m) => /_p$/.test(m.k)), votes = m1.filter((m) => /_v$/.test(m.k));
        const right = xm.w === "a";
        check(prizes.length === nSeed && votes.length === (right ? 1 : 0) && (!right || Number(votes[0].character_id) === who.playerId) && m2[0].n === m1.length,
          "18f: quà: mỗi người trong giải 1 thư thứ hạng; đoán đúng 1 thư dự đoán (sai ⇒ không); gọi lại không gửi trùng",
          JSON.stringify({ prizes: prizes.length, votes: votes.length, right, again: m2[0].n }));
      } else check(false, "18c: không có trận 2 người / người ngoài trận", JSON.stringify({ key, x }));
      await tune("ranked.top_min_real", null);
    }
    // (19) NHẬT KÝ: từ ranked_log dựng lại được RP mọi người (công + thủ) — đủ để tra mọi khiếu nại điểm
    {
      await sleep(3600);   // ranked_log gộp ghi 3 s
      const ev = await sql("SELECT ev, count(*)::int AS n FROM ranked_log GROUP BY ev", [], SCHEMA);
      const cnt = Object.fromEntries(ev.map((r) => [r.ev, r.n]));
      check(cnt.start > 0 && cnt.game > 0 && cnt.settle > 0 && cnt.quit > 0 && cnt.sweep > 0 && cnt.rej > 0 && cnt.refund > 0 && cnt["cup-match"] > 0 && cnt["cup-mail"] > 0,
        "19a: nhật ký có đủ loại sự kiện (vào ván, kết quả, chốt RP, bỏ loạt, quét, từ chối, hoàn lượt, Giải)", JSON.stringify(cnt));
      const rows = await sql("SELECT pid, d FROM ranked_log WHERE ev = 'settle' ORDER BY id", [], SCHEMA);
      const sum = {};
      for (const r of rows) {
        sum[r.pid] = (sum[r.pid] || 0) + Number(r.d.d);
        if (r.d.def) sum[r.d.def.pid] = (sum[r.d.def.pid] || 0) + Number(r.d.def.d);
      }
      const bad = [];
      for (const s of [A, B, C]) { const i = await info(s); if ((sum[s.playerId] || 0) !== i.rp) bad.push(s.playerId + ": log " + (sum[s.playerId] || 0) + " ≠ RP " + i.rp); }
      check(bad.length === 0, "19b: tổng RP trong nhật ký (công + thủ) = RP thật của từng người", bad.join(" | ") || JSON.stringify(sum));
    }
    // (15) CHỐT MÙA trên DB thật: lùi ngày bắt đầu (độ dài mùa mặc định + 1) ngày ⇒ mùa 1→2, quà mùa qua thư
    //      đúng 1 thư/người, khởi động lại server không gửi lại, RP reset mềm. Đọc độ dài từ DEFS ⇒ đổi mặc định không gãy test.
    {
      const a15 = await info(A), b15 = await info(B);
      const seasonDays = require(path.join(__dirname, "../../server/tunables")).DEFS["ranked.season_days"].def;
      const d = new Date(Date.now() - (seasonDays + 1) * 86400000);
      const ymd = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
      await sql("INSERT INTO server_tunables (server_id, key, value) VALUES (0, 'ranked.season_start', $1) ON CONFLICT (server_id, key) DO UPDATE SET value = EXCLUDED.value", [ymd], SCHEMA);
      await sql("SELECT pg_notify($1, 'x')", [(process.env.TUNE_CHANNEL_BASE || "ninja_tunables") + "@" + SCHEMA], SCHEMA);
      let a15b = null;
      for (let k = 0; k < 40; k++) { await sleep(250); a15b = await info(A); if (a15b.season === 2) break; }
      const mails = async () => sql("SELECT character_id, count(*)::int AS n FROM mail WHERE params->>'kind' = 'ranked_s1' GROUP BY character_id", [], SCHEMA);
      let m1 = [];
      for (let k = 0; k < 40; k++) { m1 = await mails(); if (m1.some((r) => Number(r.character_id) === A.playerId)) break; await sleep(250); }
      const nA = (m1.find((r) => Number(r.character_id) === A.playerId) || {}).n;
      const aff = (D(await A.ask("RankedHistory", [])).history || []).find((h) => h.ff === 1 && h.ser) || null;
      const aD = aff ? aff.delta : 0;
      check(a15b && a15b.season === 2 && a15b.rp === Math.min(825, Math.round((a15.rp + aD) * 0.5)) && a15b.streak === 0,
        "15a: sang mùa 2 ⇒ RP = ½ (trần 825), chuỗi về 0", JSON.stringify({ s: a15b && a15b.season, rp0: a15.rp, d: aD, rp: a15b && a15b.rp }));
      check(!a15b.ser && aff && aff.ser.join() === "3,3,1,2" && aD <= 0 && Number(a15b.free) + Number(a15b.paid) === aSerLeft,
        "15f: chốt mùa giữa loạt 1–0 ⇒ xử thua phần còn lại TRƯỚC khi chụp BXH, KHÔNG hoàn lượt (chống treo né thua)",
        JSON.stringify({ ser: a15b.ser, aff, before: aSerLeft, now: Number(a15b.free) + Number(a15b.paid) }));
      check(nA === 1 && m1.every((r) => r.n === 1), "15b: quà mùa 1 qua thư — đúng 1 thư mỗi người", JSON.stringify({ a: nA, rows: m1, bFights: b15.w + b15.l }));
      // 15g: đánh xong rồi DỪNG máy chủ NGAY (trong 1,5 s gộp ghi bảng) ⇒ RP vừa chốt phải còn sau restart
      let rpB = null;
      {
        if (Number((await info(B)).free) + Number((await info(B)).paid) <= 0) await B.ask("RankedCupDev", ["fill"]);
        const fb = (await foes(B, false))[0] || (await foes(B, true))[0];
        const rb = fb ? D(await fight(B, fb, "WIN")) : {};
        rpB = rb.rp_after !== undefined && rb.delta ? rb.rp_after : null;
      }
      // ván 15g có thể đụng A (bên thủ) + thư mùa còn đang gửi ⇒ chụp lại mốc so sánh NGAY trước khi dừng
      await sleep(1500); m1 = await mails(); a15b = await info(A);
      await H.stopMock(); await H.startMock();
      // phiên /auth nằm trong RAM ⇒ sau restart đăng nhập lại bằng mật khẩu như người thật
      const relog = async (acc) => { const r = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([acc.user, acc.pass]) })).json();
        const a2 = { accountId: Number(r[0]), key: r[1], user: acc.user, pass: acc.pass }; const s2 = await login(a2); s2.acc = a2; return s2; };
      A = await relog(A.acc); B = await relog(B.acc);
      { const ib = await info(B); check(rpB !== null && ib.rp === rpB, "15g: thắng xong dừng máy chủ ngay ⇒ RP vừa chốt còn nguyên sau restart (shutdown ghi bảng)", JSON.stringify({ rpB, now: ib.rp })); }
      await info(A); await sleep(1500);
      const m2 = await mails();
      check(JSON.stringify(m2) === JSON.stringify(m1), "15c: khởi động lại server ⇒ không gửi lại thư mùa", JSON.stringify(m2));
      const a15c = await info(A);
      check(a15c.season === 2 && a15c.rp === a15b.rp, "15d: bảng mùa 2 nạp lại đúng sau restart", JSON.stringify({ s: a15c.season, rp: a15c.rp }));
      const m15 = D(await A.ask("RankedMeta", []));
      check(m15.titles.season === 1 && m15.n === (rpB !== null ? 1 : 0) && m15.me.bk === 0, "15e: danh hiệu mùa 1 lưu qua restart, META + thống kê mùa 2 về 0", JSON.stringify(m15.titles).slice(0, 200));
    }
  } catch (e) {
    check(false, "ngoại lệ: " + e.message, e.stack);
  } finally {
    try { A && A.close(); B && B.close(); } catch (e) { /* bỏ */ }
    await H.finish();
  }
})();
