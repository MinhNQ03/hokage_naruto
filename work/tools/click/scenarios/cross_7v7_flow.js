// T28d (J109) — CLICK THẬT Liên server 7v7 (modules/crossShadow): mở màn → "Khiêu chiến" → chọn B
// (server khác) → màn đội hình 7 đội (nạp sẵn từ `rank.atk_heros_1..7`) → "Bắt đầu"/"Đồng ý" → 7 ván
// THẬT do CLIENT chạy (nhánh `local_fight`, dừng khi một bên đủ 4 ván — vn.json `CS_ShadowExplain_rule`
// điều 4) → màn kết quả → server áp hạng + lịch sử CẢ HAI BÊN + lưu biên bản.
//
// Chạy sau bước prep (fixture 2 tài khoản + mock dựng lại, xem cross_1v1_flow.js):
//   PGDATABASE=ninja_test node work/tools/click/scenarios/cross_7v7_flow.js --slot 68 \
//        --acc <shots>/acc.json --acc-b <shots>/acc_b.json --shots work/tools/reports/T28d
const fs = require("fs");
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const WSC = require("../../ws_client");

const HERO_15 = "10010,10020,10030,10040,10050,10060,10070,10080,10090,10100,10110,10120,10130,10140,10150";
const RESULT_EXIT = [981, 506]; // nút mũi tên "ván kế tiếp" của màn kết quả (nút ảnh, không có chữ)

async function signin(c, user, pass) {
  const r = await fetch("http://127.0.0.1:" + c.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([user, pass]) });
  const j = await r.json();
  if (!Array.isArray(j) || j.length < 2) throw new Error("signin lỗi: " + JSON.stringify(j));
  return { id: Number(j[0]), key: j[1] };
}
async function wsLogin(c, acc) {
  const a = await signin(c, acc.user, acc.pass);
  const s = await WSC.connect("ws://127.0.0.1:" + c.mock + "/rpc?sid=" + Number(acc.server || 1), { defaultTimeoutMs: 15000 });
  const r = await s.ask("Login", [a.id, a.key, 0]);
  if (!Number(((r && r.data) || {}).player_id)) throw new Error("Login lỗi: " + JSON.stringify(r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  return s;
}
// Nút "Khiêu chiến" của THẺ đối thủ tên B: nút NHỎ (129x66) cùng cột x với nhãn tên.
async function pressFoeCard(c, nav, name) {
  const labels = await lib.findNodes(c, name);
  const tag = (labels || []).find((n) => n.type === "label" && String(n.text || "").trim() === name);
  if (!tag) return { ok: false, why: "không thấy thẻ tên '" + name + "'" };
  const bs = (await nav.buttons()).filter((b) => b.enabled !== false && Math.abs(b.x - tag.x) < 40 && b.w < 170 && b.h < 90);
  const btn = bs.sort((a, b) => Math.abs(a.x - tag.x) - Math.abs(b.x - tag.x))[0];
  if (!btn) return { ok: false, why: "không thấy nút của thẻ '" + name + "'" };
  const r = await nav.press({ x: btn.x, y: btn.y }, { wait: 3500 });
  return { ok: true, reaction: r.reaction, x: Math.round(btn.x), y: Math.round(btn.y) };
}

(async () => {
  const { opt } = common.args();
  const acc = JSON.parse(fs.readFileSync(path.resolve(opt("acc")), "utf8"));
  const b = JSON.parse(fs.readFileSync(path.resolve(opt("acc-b")), "utf8"));
  const c = lib.cfg(Number(opt("slot", process.env.CLICK_SLOT || 1)));

  // Bảng hạng CHUNG (như 1v1): A hạng 4, B hạng 1 — ghi TRƯỚC mọi lần Login.
  const board = (kind) => ({ [kind]: { 70: { byRank: { 1: b.character_id, 4: acc.character_id }, cards: {} } } });
  const row = { boards: Object.assign({}, board("1v1"), board("7v7")), defNotes: {} };
  lib.dbSql(c, "INSERT INTO server_state (server_id, name, data, updated_at) VALUES (0, 'crossArena', $1, now()) " +
    "ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()", [JSON.stringify(row)]);
  for (const who of [acc, b]) {
    lib.dbSql(c, "UPDATE characters SET data = jsonb_set(data, '{misc,crossDarkArena,lastFight}', '0'::jsonb, true) WHERE id = "
      + Number(who.character_id));
  }

  const nav0 = lib.nav(c);
  await nav0.get("/reload");
  await lib.sleep(5000);
  const S = await common.prepare({ name: "cross_7v7_flow" });
  const { shots, result } = S;
  const nav = lib.nav(c);
  await openMod.closeAll(c, { max: 12 });
  result.check("2 tài khoản KHÁC server, đủ 15 ninja (điều kiện mở 7v7)", Number(acc.server) !== Number(b.server),
    "A=S" + acc.server + " B=S" + b.server);

  // Đội 7v7: A 7 đội × 2 ninja (cấp 90); B 7 đội × 1 ninja yếu (bảo đảm A thắng ≥ 4 ván).
  const ids = HERO_15.split(",").map(Number);
  const a7 = [];
  for (let i = 0; i < 7; i += 1) a7.push(ids.slice(i * 2, i * 2 + 2).join(","));
  const b7 = ids.slice(0, 7).map(String);
  for (const who of [acc, b]) {
    const s = await wsLogin(c, who);
    const t7 = who === b ? b7 : a7;
    await s.ask("CrossSetArenaLineup", [2, who === b ? "10010" : "10010,10020", who === b ? "10020" : "10030,10040", ""]);
    await s.ask("CrossSetDarkArenaLineup", [2].concat(t7));
    s.close();
  }

  { const s0 = await wsLogin(c, acc); await s0.ask("CrossClearDarkArenaFightCD", []); console.log("J461 hạng A TRƯỚC trận: " + Number((((await s0.ask("CrossDarkArenaInfo", [])).data || {}).rank || {}).rank)); s0.close(); }
  // 1. Mở màn Liên server 7v7 (CrossShadowView).
  const open1 = await openMod.open(c, "crossShadow", {});
  result.check("mở được màn Liên server 7v7", open1.ok, open1.how + (open1.why ? " — " + open1.why : ""));
  if (!open1.ok) { result.summary(); process.exit(1); }
  // J461: màn Nạp (ShopStone) có lúc tự bật đè lên màn ngay sau đăng nhập fixture ⇒ gỡ trước khi bấm.
  await lib.sleep(1500);
  const nShop = await nav.ev(`(function(){ var n=0; function walk(x,d){ if(!x||d>6) return; var ch=(x._children||[]).slice();
    for(var i=0;i<ch.length;i++){ if(typeof ShopStone!=="undefined" && ch[i] instanceof ShopStone){ ch[i].removeFromParent(); n++; } else walk(ch[i],d+1); } }
    walk(cc.director.getRunningScene(),0); return n; })()`);
  if (nShop) console.log("gỡ ShopStone đè: " + nShop);
  await lib.shot(c, path.join(shots, "j109_7v7_01_mo_man.png"));

  // 2. "Khiêu chiến" → 3 đối thủ (B hạng 1) → chọn thẻ B.
  const khieu = await act.click(c, "Khiêu chiến", { wait: 3000, shot: path.join(shots, "j109_7v7_02_doi_thu.png") });
  result.check("bấm 'Khiêu chiến' mở danh sách đối thủ", khieu.ok && khieu.reaction !== "dead", khieu.reaction || khieu.why);
  const lb0 = await common.labels(c);
  const bName = "LienSV2";
  result.check("3 ô đối thủ có ĐỘI BẠN B", lb0.some((t) => t === bName), lb0.filter((t) => /LienSV/.test(t)).join(" / "));
  let card = await pressFoeCard(c, nav, bName);
  // J461: mock xếp lại hạng A khi đăng nhập (không thấy B) ⇒ đánh thẻ ĐẦU (hạng cao nhất) để vẫn kiểm được
  // "thắng lên hạng ⇒ quay về màn thấy hạng mới".
  let foeFirst = false;
  if (!card.ok) {
    const ks = ((await lib.findNodes(c, "Khiêu chiến")) || []).filter((n) => n.type === "label").sort((x, y) => x.x - y.x);
    if (ks.length) {
      const r = await nav.press({ x: ks[0].x, y: ks[0].y }, { wait: 3500 });
      card = { ok: true, reaction: r.reaction, x: Math.round(ks[0].x), y: Math.round(ks[0].y), why: "thẻ đầu (không có B)" };
      foeFirst = true;
    }
  }
  result.check("bấm 'Khiêu chiến' ở THẺ của B", card.ok, card.why || "x=" + card.x + " y=" + card.y);
  await lib.sleep(2500);
  await lib.shot(c, path.join(shots, "j109_7v7_03_doi_hinh.png"));

  // 3. Màn đội hình phải NẠP SẴN 7 đội công từ reply (rank.atk_heros_1..7 của server).
  const pre = await nav.ev(`(function(){ try {
    var s = cc.director.getRunningScene(), found = null;
    function walk(n, d) { if (!n || found || (d || 0) > 12) return;
      try { if (n.army_arr_1 && typeof n.onNextStep === "function") { found = n; return; } } catch (e) {}
      var ch = n._children || []; for (var i = 0; i < ch.length; i++) walk(ch[i], (d || 0) + 1); }
    walk(s, 0);
    if (!found) return { ok: false, why: "no-embattle" };
    var lens = []; for (var i = 1; i <= 7; i += 1) lens.push((found["army_arr_" + i] || []).length);
    return { ok: true, teams: found._teamNum, lens: lens };
  } catch (e) { return { ok: false, why: String(e) }; } })()`);
  result.check("màn đội hình 7v7 = 7 đội, NẠP SẴN đủ quân từ server (atk_heros_1..7)", pre && pre.ok && pre.teams === 7 && pre.lens.every((x) => x > 0),
    JSON.stringify(pre));

  // 4. "Bắt đầu"/"Đồng ý" qua 7 đội → ván 1.
  const starts = [];
  for (let i = 0; i < 7; i += 1) {
    const lb = await common.labels(c);
    // 7v7: "Bước tiếp theo" ở các đội giữa, "Đồng ý" ở đội cuối (CrossShadowEmbattleView.js:280,342).
    const btn = lb.find((t) => t === "Đồng ý") || lb.find((t) => t === "Bước tiếp theo") || lb.find((t) => /^\s*Bắt đầu$/.test(t));
    if (!btn) break;
    starts.push(await act.click(c, btn.trim(), { wait: 2200 }));
    if (/FightScene/.test(String(await nav.where()))) break;
  }
  result.check("bấm nút qua đủ 7 đội rồi vào trận", starts.length >= 7 && starts.every((r) => r.ok && r.reaction !== "dead"),
    starts.length + " lần: " + starts.map((r) => r.reaction).join(","));

  // 5. Các ván THẬT: mỗi ván một FightScene, hết ván có màn kết quả + nút mũi tên mở ván kế.
  let rounds = 0, wins = 0;
  const seen = [];
  const READ_M = `(function(){ try { var s=cc.director.getRunningScene(), f=null;
    function walk(n,d){ if(!n||(d||0)>12) return; try{ if(!f && n.bmList && n.bmList[0] && n.bmList[0].crossArenaMatch) f=n.bmList[0].crossArenaMatch; }catch(e){}
      var ch=n._children||[]; for(var i=0;i<ch.length;i++) walk(ch[i],(d||0)+1); }
    walk(s,0);
    return f ? {win:f.wins.join(","),rep:(f.replays||[]).map(function(x){return x?x.length:0;}).join(","),fin:f.finished,reported:f.reported,round:(f.bms||[]).length} : {none:true};
  } catch(e){ return {why:String(e)}; } })()`;
  for (let r = 0; r < 8; r += 1) {
    const inF = await lib.waitFor(async () => (/FightScene/.test(String(await nav.where())) ? "FightScene" : null), "FightScene", 25000, 400);
    if (!inF) break;
    await act.setTimeScale(c, 20);
    if (rounds === 0) await lib.shot(c, path.join(shots, "j109_7v7_04_van1.png"));
    const ended = await lib.waitFor(async () => (await common.labels(c)).some((t) => /Dữ liệu/i.test(t)), "kết quả", 120000, 500);
    if (!ended) break;
    rounds += 1;
    seen.push({ where: String(await nav.where()).slice(0, 20), m: await nav.ev(READ_M) });
    await act.setTimeScale(c, 1);
    const lb = await common.labels(c);
    if (lb.some((t) => /Thắng|WIN|Chiến thắng/i.test(t))) wins += 1;
    await lib.shot(c, path.join(shots, "j109_7v7_05_van" + rounds + "_ket_qua.png"));
    await nav.press({ x: RESULT_EXIT[0], y: RESULT_EXIT[1] }, { wait: 2500 });
    // Màn kết quả phải BIẾN MẤT (ván kế mở ra bằng Loading) trước khi đếm ván tiếp — nếu không, cùng
    // một màn bị đếm nhiều lần và vòng lặp không bao giờ tới ván quyết định (đã gặp: 1 ván đếm 4 lần).
    await lib.waitFor(async () => !(await common.labels(c)).some((t) => /Dữ liệu/i.test(t)), "hết màn kết quả", 20000, 300);
  }
  // Trạng thái trận trong bộ nhớ client ngay sau ván cuối (chẩn đoán: đã gom đủ kết quả + biên bản?).
  const mState = await nav.ev(`(function(){ try {
    var s = cc.director.getRunningScene(), f = null, out = null;
    function walk(n, d) { if (!n || (d || 0) > 12) return;
      try { if (!f && n.bmList && n.bmList[0] && n.bmList[0].crossArenaMatch) f = n.bmList[0].crossArenaMatch; } catch (e) {}
      var ch = n._children || []; for (var i = 0; i < ch.length; i++) walk(ch[i], (d || 0) + 1); }
    walk(s, 0);
    if (f) out = { rounds: f.rounds, wins: f.wins.join(","), replayLen: (f.replays || []).map(function (x) { return x ? x.length : 0; }).join(","), finished: f.finished, reported: f.reported };
    return out || { none: true };
  } catch (e) { return { why: String(e) }; } })()`);
  result.check("chạy đủ các ván THẬT (≥4 ván: đạt 4 trận thắng trước — điều 4)", rounds >= 4,
    "số ván chạy: " + rounds + " · per-round=" + JSON.stringify(seen) + " · match=" + JSON.stringify(mState));
  // J461: thoát màn kết quả ván cuối ⇒ về MainScene, màn Liên SV mở lại NGAY và hỏi CrossDarkArenaAllRankInfo
  // sát sau ArenaFightReport. Ô "hạng của tôi" phải là hạng MỚI (prod 1/12 id157: thắng lên top 2 vẫn hiện top 5).
  const READ_RANK = `(function(){ try { var s=cc.director.getRunningScene(), out=[];
    function walk(n,d){ if(!n||(d||0)>8) return; try{ if(n._myRank!==undefined && n._myRank!==null && n._txt_rank_my) out.push(String(n._myRank)+"|"+n._txt_rank_my.getString()); }catch(e){}
      var ch=n._children||[]; for(var i=0;i<ch.length;i++) walk(ch[i],(d||0)+1); }
    walk(s,0); return out.join(","); } catch(e){ return "ERR "+e; } })()`;
  // Về MainScene ⇒ màn Chọn chế độ (CrossBattleChoose) ⇒ gọi đúng hàm nút 7v7 "Chuyển đến" (choose7v7).
  const FIND_CHOOSE = `(function(){ var f=null; function walk(n,d){ if(!n||f||d>6) return; if(typeof n.choose7v7==="function"){ f=n; return; }
    var ch=n._children||[]; for(var i=0;i<ch.length;i++) walk(ch[i],d+1); } walk(cc.director.getRunningScene(),0); if(f){ f.choose7v7(); return "ok"; } return null; })()`;
  const chose = await lib.waitFor(async () => (await nav.ev(FIND_CHOOSE)) || null, "màn chọn chế độ", 30000, 400);
  console.log("J461 bấm 7v7 ở màn chọn chế độ: " + chose);
  const shown = await lib.waitFor(async () => { const v = String(await nav.ev(READ_RANK) || ""); return v && !/^ERR/.test(v) ? v : null; }, "màn Liên SV có ô hạng", 30000, 500);
  await lib.shot(c, path.join(shots, "j461_7v7_06_ve_man_lsv.png"));
  const sv = await wsLogin(c, acc);
  const svRank = String(Number((((await sv.ask("CrossDarkArenaInfo", [])).data || {}).rank || {}).rank) || 0);
  sv.close();
  result.check("J461: quay về màn Liên SV ⇒ ô 'hạng của tôi' = hạng SERVER sau trận (không phải hạng cũ)",
    !!shown && String(shown).split(",").every((x) => x.split("|")[0] === svRank && x.split("|")[1] === svRank), "ô hạng trên màn: " + shown + " · server: " + svRank + (foeFirst ? " (đánh thẻ đầu)" : ""));
  await openMod.closeAll(c, { max: 12 });

  // 6. Server áp kết quả: hạng A đổi (thắng 4 ván), lịch sử CẢ HAI BÊN, biên bản lưu.
  const sa = await wsLogin(c, acc);
  const infoA = ((await sa.ask("CrossDarkArenaInfo", [])).data || {});
  const rankA = Number((infoA.rank || {}).rank) || 0;
  const histA = ((await sa.ask("CrossDarkArenaFightHistory", [])).data || {}).history || [];
  sa.close();
  result.check("hạng A đổi sang hạng của B (4 → 1) sau khi thắng trận 7v7", rankA === 1, "rank=" + rankA + " (trước=4, B=1)");
  result.check("lịch sử 7v7 BÊN CÔNG có dòng trận vừa đánh (thắng)", histA.length >= 1 && Number(histA[0].is_atk_win) === 1,
    JSON.stringify(histA[0] || {}).slice(0, 140));

  const sb = await wsLogin(c, b);
  const histB = ((await sb.ask("CrossDarkArenaFightHistory", [])).data || {}).history || [];
  sb.close();
  result.check("lịch sử 7v7 BÊN THỦ (server khác) có dòng BỊ ĐÁNH", histB.length >= 1 && Number(histB[0].viewer_is_attacker) === 0,
    JSON.stringify(histB[0] || {}).slice(0, 140));

  const bad = await common.problems(c);
  result.check("không lỗi JS/listener trong suốt lượt click", bad.length === 0, bad.slice(0, 3).join(" | "));

  const sum = result.summary();
  process.exit(sum.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + ((e && e.stack) || e)); process.exit(1); });
