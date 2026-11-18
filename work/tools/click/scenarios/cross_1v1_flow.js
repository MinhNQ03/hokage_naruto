// T28d (J109) — CLICK THẬT Liên server 1v1: mở màn → "Khiêu chiến" → 3 đối thủ → chọn B (server khác)
// → màn đội hình → vào trận THẬT do CLIENT chạy (nhánh `local_fight` mới) → màn thắng/thua → server áp
// hạng + lịch sử CẢ HAI BÊN (CrossArenaFightHistory của B) + lưu biên bản xem lại.
//
// Trạng thái dựng bằng script (KHÔNG click): 2 tài khoản fixture khác server (A = server Chrome,
// B = server khác), B có 2 đội thủ + 7 đội (cho 7v7); bảng hạng chung đặt A hạng 4 / B hạng 1 để 3 ô
// đối thủ của A có B (thẻ đầu, dải `arena_ladder.rankBand(4) = [1,2,3]`). Bảng hạng phải ghi TRƯỚC khi
// mock đọc (index.js `CROSS.ensureLoaded()` chạy ở MỌI lần Login) ⇒ kịch bản ghi DB trước khi đăng nhập
// Chrome, và mock phải vừa được dựng lại sau bước fixture (xem prep.sh bên dưới).
//
//   bash work/tools/click/scenarios/cross_prep.sh 68          # fixture A+B rồi dựng lại mock
//   PGDATABASE=ninja_test node work/tools/click/scenarios/cross_1v1_flow.js --slot 68 \
//        --acc <shots>/acc.json --acc-b <shots>/acc_b.json --shots work/tools/reports/T28d
const fs = require("fs");
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const WSC = require("../../ws_client");

const HERO_15 = "10010,10020,10030,10040,10050,10060,10070,10080,10090,10100,10110,10120,10130,10140,10150";
const RESULT_EXIT = [981, 506]; // nút mũi tên thoát màn kết quả (nút ảnh, không có chữ)

const teams2 = (ids) => [ids.slice(0, 5).join(","), ids.slice(5, 10).join(",")];
const teams7 = (ids) => ids.slice(0, 7).map((id) => String(id));

async function signin(c, user, pass) {
  const r = await fetch("http://127.0.0.1:" + c.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([user, pass]) });
  const j = await r.json();
  if (!Array.isArray(j) || j.length < 2) throw new Error("signin lỗi: " + JSON.stringify(j));
  return { id: Number(j[0]), key: j[1] };
}
async function wsLogin(c, acc) {
  const a = await signin(c, acc.user, acc.pass);
  // ?sid=<server> quyết định NHÂN VẬT của server đó (không có sid ⇒ Login tạo nhân vật mới ở server 1).
  const s = await WSC.connect("ws://127.0.0.1:" + c.mock + "/rpc?sid=" + Number(acc.server || 1), { defaultTimeoutMs: 15000 });
  const r = await s.ask("Login", [a.id, a.key, 0]);
  if (!Number(((r && r.data) || {}).player_id)) throw new Error("Login lỗi: " + JSON.stringify(r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  return s;
}
// Nút "Khiêu chiến" của THẺ đối thủ có TÊN B: tên thẻ là nhãn, nút nằm ngay DƯỚI cùng cột x.
async function pressFoeCard(c, nav, name) {
  const labels = await lib.findNodes(c, name);
  const tag = (labels || []).find((n) => n.type === "label" && String(n.text || "").trim() === name);
  if (!tag) return { ok: false, why: "không thấy thẻ tên '" + name + "'" };
  // Nút "Khiêu chiến" của thẻ là NÚT NHỎ (129x66) cùng cột x với tên; nút to 222x172 cùng cột là
  // vùng bấm xem chi tiết đối thủ (CrossPKChallengeItemRender foe_frame) — KHÔNG bấm nhầm.
  const bs = (await nav.buttons()).filter((b) => b.enabled !== false && Math.abs(b.x - tag.x) < 40 &&
    b.w < 170 && b.h < 90);
  const btn = bs.sort((a, b) => Math.abs(a.x - tag.x) - Math.abs(b.x - tag.x))[0];
  if (!btn) return { ok: false, why: "không thấy nút của thẻ '" + name + "'" };
  const r = await nav.press({ x: btn.x, y: btn.y }, { wait: 3500 });
  return { ok: true, reaction: r.reaction, x: Math.round(btn.x), y: Math.round(btn.y) };
}

// Nút XEM CHI TIẾT đối thủ = vùng bấm TO (222x172, `foe_frame`) cùng cột x với tên trên thẻ.
async function pressFoeDetail(c, nav, name) {
  const labels = await lib.findNodes(c, name);
  const tag = (labels || []).find((n) => n.type === "label" && String(n.text || "").trim() === name);
  if (!tag) return { ok: false, why: "không thấy thẻ tên '" + name + "'" };
  const bs = (await nav.buttons()).filter((b) => b.enabled !== false && Math.abs(b.x - tag.x) < 40 &&
    b.w >= 170);
  const btn = bs.sort((a, b) => Math.abs(a.x - tag.x) - Math.abs(b.x - tag.x))[0];
  if (!btn) return { ok: false, why: "không thấy vùng xem chi tiết của thẻ '" + name + "'" };
  const r = await nav.press({ x: btn.x, y: btn.y }, { wait: 2500 });
  return { ok: true, reaction: r.reaction, x: Math.round(btn.x), y: Math.round(btn.y) };
}

// J304c: HÌNH HỌC THẬT của từng hàng (rect trong toạ độ thế giới, đọc từ node ĐANG VẼ) — kiểm nhãn
// không đè đầu ninja/viền/nút và không tràn khung bằng SỐ, không đoán từ ảnh.
const geoScript = (mode) => `(function(){ try {
  var scene = cc.director.getRunningScene();
  function R(n){ var s=n.getContentSize(), p=n.convertToWorldSpace(cc.p(0,0));
    return {x:Math.round(p.x),y:Math.round(p.y),w:Math.round(s.width*n.getScaleX()),h:Math.round(s.height*n.getScaleY())}; }
  function T(n){ var t=''; try{ if(typeof n.getString==='function') t=String(n.getString()||''); }catch(e){} return t; }
  // THU TU QUAN TRONG: cc.LabelTTF extends cc.Sprite -> phai hoi getString TRUOC, khong thi moi nhan
  // bi xep nham thanh 'sprite' va check nhan luon truot.
  function C(n){ if(typeof n.getString==='function') return 'label';
    try{ if(window.cc){ if(cc.LayerColor && n instanceof cc.LayerColor) return 'layer';
      if(cc.Sprite && n instanceof cc.Sprite) return 'sprite'; } }catch(e){}
    return 'node'; }
  function find(pred){ var f=null; (function w(n,d){ if(!n||f||(d||0)>18)return;
      try{ if(pred(n)){f=n;return;} }catch(e){}
      var k=n._children||[]; for(var i=0;i<k.length;i++) w(k[i],(d||0)+1); })(scene,0); return f; }
  // PHAI dung getChildren(): build nay giu con o mang khac _children (kiem: _children thay 305 node/
  // 0 hang, getChildren thay 701 node/2 hang).
  function kids(n){ try{ return n.getChildren ? n.getChildren() : (n._children||[]); }catch(e){ return n._children||[]; } }
  function dump(row,out,depth){ var k=kids(row);
    for(var i=0;i<k.length;i++){ var ch=k[i]; if(!ch) continue;
      if(ch.isVisible && !ch.isVisible()) continue;
      out.push({type:C(ch), text:T(ch), d:depth, box:R(ch)});
      if(depth<2) dump(ch,out,depth+1); } }
  // Hang = node co co _isBan (man chinh) HOAC 2 con cua khung cuon chua nhan hang CAM (popup chi tiet).
  // KHONG so khop chu tieng Viet trong script inject (chu co dau gui qua /ev bi doi ma).
  var rows=[], hosts=[], diag={nodes:0,isBan:0,labs:[]};
  (function w(n,d){ if(!n||(d||0)>40) return; diag.nodes++;
    try{ if(n._isBan !== undefined){ diag.isBan++; if(hosts.indexOf(n)<0) hosts.push(n); } }catch(e){}
    var t2=T(n); if(t2 && diag.labs.length<6) diag.labs.push(t2.slice(0,24));
    var k=kids(n); for(var i=0;i<k.length;i++) w(k[i],(d||0)+1); })(scene,0);
  if(!hosts.length){
    var banLab=null;
    (function w(n,d){ if(!n||banLab||(d||0)>40) return;
      var t=T(n); if(t.indexOf("Ninja b")===0){ banLab=n; return; }
      var k=kids(n); for(var i=0;i<k.length;i++) w(k[i],(d||0)+1); })(scene,0);
    if(!banLab) return {ok:false, why:'khong thay hang CAM tren man ${mode}', diag:diag};
    var row=banLab.getParent(), cont=row.getParent(), sib=[];
    (function w(n,d){ if(!n||(d||0)>40) return; var t=T(n);
      if(t && t.indexOf("Ninja b")!==0 && n.getParent && n.getParent()!==row){ var p=n.getParent();
        var kk=p._children||[]; if(n.getParent()!==row && (p===cont || (p.getParent&&p.getParent()===cont))) sib.push(p); }
      var k=kids(n); for(var i=0;i<k.length;i++) w(k[i],(d||0)+1); })(scene,0);
    hosts=[row]; for(var i=0;i<sib.length;i++) if(hosts.indexOf(sib[i])<0) hosts.push(sib[i]);
  }
  for(var i=0;i<hosts.length;i++){ var nodes=[]; dump(hosts[i],nodes,1);
    var bx=R(hosts[i]), dup=false;
    for(var j=0;j<rows.length;j++){ var o=rows[j].box; if(Math.abs(o.x-bx.x)<4 && Math.abs(o.y-bx.y)<4) dup=true; }
    if(!dup) rows.push({box:bx, nodes:nodes}); }
  rows.sort(function(a,b){ return b.box.y - a.box.y; });
  return {ok:true, mode:'${mode}', rows:rows, diag:diag};
} catch(e){ return {ok:false, why:'geo: ' + (e && e.message)}; } })()`;

// Kiểm nhãn/khung của từng hàng: nhãn NẰM TRONG khung (không tràn), KHÔNG đè đầu ninja / icon đội /
// nhãn khác; hàng CẤM phải có khung đỏ phủ đúng hàng.
function geoCheck(result, geo) {
  const inside = (a, b) => a.x >= b.x - 2 && a.y >= b.y - 2 && a.x + a.w <= b.x + b.w + 2 && a.y + a.h <= b.y + b.h + 2;
  const hit = (a, b) => !(a.x + a.w <= b.x + 2 || b.x + b.w <= a.x + 2 || a.y + a.h <= b.y + 2 || b.y + b.h <= a.y + 2);
  (geo.rows || []).forEach((r, i) => {
    const lab = r.nodes.find((n) => n.type === "label" && /^(Ninja bị cấm|Đội thủ)/.test(n.text));
    const frame = r.nodes.find((n) => n.type === "layer");
    const ban = i > 0;
    const rng = "hàng " + (i + 1) + (ban ? " (CẤM)" : " (đội thủ)");
    result.check(rng + ": có nhãn đúng chữ", !!lab, lab ? lab.text : "(không thấy nhãn)");
    if (!lab) return;
    const host = frame || r.box;
    result.check(rng + ": nhãn KHÔNG tràn khung", inside(lab.box, host),
      "nhãn " + JSON.stringify(lab.box) + " khung " + JSON.stringify(host));
    const near = r.nodes.filter((n) => n !== lab && n.type !== "layer" && n.box.w > 2 && n.box.h > 2);
    const over = near.filter((n) => hit(n.box, lab.box));
    result.check(rng + ": nhãn KHÔNG đè đầu ninja/viền/icon", over.length === 0,
      over.map((n) => n.type + ":" + (n.text || "") + JSON.stringify(n.box)).join(" | ") || "không đè node nào");
    if (ban) {
      result.check(rng + ": có khung đỏ phủ đúng hàng", !!frame && inside(r.box, frame) && inside(frame, r.box),
        frame ? "khung " + JSON.stringify(frame.box) + " hàng " + JSON.stringify(r.box) : "KHÔNG có khung đỏ");
    } else {
      result.check(rng + ": hàng đội thủ KHÔNG sơn khung đỏ", !frame, frame ? JSON.stringify(frame.box) : "không có khung");
    }
  });
}

async function waitGeo(nav, mode) {
  let last = null;
  for (let i = 0; i < 30; i++) {
    last = await nav.ev(geoScript(mode));
    if (last && last.ok && last.rows && last.rows.length === 2) return last;
    await lib.sleep(500);
  }
  return last;
}

(async () => {
  const { opt } = common.args();
  const acc = JSON.parse(fs.readFileSync(path.resolve(opt("acc")), "utf8"));
  const b = JSON.parse(fs.readFileSync(path.resolve(opt("acc-b")), "utf8"));
  const slot = Number(opt("slot", process.env.CLICK_SLOT || 1));
  const c = lib.cfg(slot);
  // J304c: --only <main|detail|embattle|all> = dừng NGAY sau màn đó (soi hình từng màn, khỏi đánh trận).
  const onlyArg = opt("only", "all");
  const only = onlyArg === true ? "all" : String(onlyArg);
  if (["all", "main", "detail", "embattle"].indexOf(only) < 0)
    throw new Error("--only phải là all | main | detail | embattle (thấy '" + only + "')");

  // 1. Bảng hạng CHUNG: A hạng 4, B hạng 1 — TRƯỚC mọi lần Login (ensureLoaded một lần/tiến trình).
  const board = (kind) => ({ [kind]: { 70: { byRank: { 1: b.character_id, 4: acc.character_id }, cards: {} } } });
  const row = { boards: Object.assign({}, board("1v1"), board("7v7")), defNotes: {} };
  lib.dbSql(c, "INSERT INTO server_state (server_id, name, data, updated_at) VALUES (0, 'crossArena', $1, now()) " +
    "ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()", [JSON.stringify(row)]);
  // Xoá CD 10 phút của lần chạy trước (server đặt lastFight khi nhận ArenaFightReport) — trạng thái dựng
  // bằng script, còn thao tác trong màn là click thật.
  for (const who of [acc, b]) {
    lib.dbSql(c, "UPDATE characters SET data = jsonb_set(data, '{misc,crossArena,lastFight}', '0'::jsonb, true) WHERE id = "
      + Number(who.character_id));
  }

  // J304b: ninja bị CẤM phải ĐÃ THỨC TỈNH (quality ≥ 12 — cross_arena.setLineup kiểm quality > 11,
  // client CrossPKSetView.js:496 chặn quality <= Hero.QUALITY_LIUDAO) ⇒ nâng phẩm chất trong DB TRƯỚC
  // lần Login đầu tiên của Chrome (bước 2 đọc state từ DB).
  lib.dbSql(c, "UPDATE character_heroes SET data = jsonb_set(COALESCE(data,'{}'::jsonb),'{quality}','13'::jsonb) "
    + "WHERE character_id = $1 AND hero_id = 10020", [Number(b.character_id)]);
  lib.dbSql(c, "UPDATE character_heroes SET data = jsonb_set(COALESCE(data,'{}'::jsonb),'{quality}','13'::jsonb) "
    + "WHERE character_id = $1 AND hero_id IN (10140,10150)", [Number(acc.character_id)]);

  // Dựng lại mock xong Chrome có thể còn scene đăng nhập cũ ⇒ tải lại trang rồi mới đăng nhập
  // (ensureHome tự chọn server của hồ sơ).
  const nav0 = lib.nav(c);
  await nav0.get("/reload");
  await lib.sleep(5000);
  const S = await common.prepare({ name: "cross_1v1_flow" });
  const { shots, result } = S;
  const nav = lib.nav(c);
  // Kết thúc SỚM khi chỉ soi MỘT màn (--only): vẫn kiểm lỗi JS/listener tích luỹ trước khi thoát.
  const finish = async (tag) => {
    const badNow = await common.problems(c);
    result.check("không lỗi JS/listener (" + tag + ")", badNow.length === 0, badNow.slice(0, 3).join(" | "));
    const sum = result.summary();
    process.exit(sum.fail ? 1 : 0);
  };
  // Dọn hết màn cũ (open.js chỉ dọn tối đa 6 lớp; các lần chạy trước có thể còn CrossPkView xếp lớp).
  await openMod.closeAll(c, { max: 12 });
  result.check("2 tài khoản KHÁC server, đúng dải cấp 70 (A=S" + acc.server + ", B=S" + b.server + ")",
    Number(acc.server) !== Number(b.server), "A=" + acc.character_id + " B=" + b.character_id);

  // 2. Đặt đội cho CẢ HAI (thẻ đội thủ của B để A đánh được NGƯỜI THẬT; atk_heros_1..7 cho màn 7v7).
  const idsA = HERO_15.split(",").map(Number);
  const names = { [acc.character_id]: "LienSV1", [b.character_id]: "LienSV2" };
  for (const who of [acc, b]) {
    const s = await wsLogin(c, who);
    // fixture để tên làng rỗng khi CreateRole lúc dựng tài khoản lỗi ⇒ đặt tên TẠI ĐÂY (thẻ đối thủ
    // hiện đúng tên, lịch sử ghi đúng def_name).
    await s.ask("CreateRole", [names[who.character_id]]);
    // J304b: cột 2 của CrossSetArenaLineup là hàng CẤM (KHÔNG phải đội 2) — 1v1 chỉ có 1 đội thủ.
    if (who === b) {
      // B: 1 đội thủ YẾU (1 ninja, A chắc thắng) + CẤM 10020 ⇒ màn đội hình của A phải LÀM MỜ 10020.
      await s.ask("CrossSetArenaLineup", [2, "10010", "10020", ""]);
    } else {
      // A: đội thủ 5 ninja + cấm 2 ninja (10140,10150) ⇒ màn chính của A có hàng CẤM thật để soi.
      await s.ask("CrossSetArenaLineup", [2, teams2(idsA)[0], "10140,10150", ""]);
    }
    const t7 = who === b ? ["10010", "10020", "10030", "10040", "10050", "10060", "10070"] : teams7(idsA);
    await s.ask("CrossSetDarkArenaLineup", [2].concat(t7));
    s.close();
  }

  // 3. Mở màn Liên server 1v1 (CrossPkView) — mock trả CrossServerStatus enabled=false ⇒ mở bằng hàm
  // dựng màn của client (đường cổng LSV của làng bị chặn trong mock).
  const open1 = await openMod.open(c, "cross", {});
  result.check("mở được màn Liên server 1v1", open1.ok, open1.how + (open1.why ? " — " + open1.why : ""));
  if (!open1.ok) { result.summary(); process.exit(1); }
  await lib.shot(c, path.join(shots, "j304b_01_mo_man_hang_cam.png"));
  // J304b: hàng 1 = "Đội thủ", hàng 2 = hàng CẤM (khung đỏ) — KHÔNG được là "đội 2".
  const lbMain = await common.labels(c);
  result.check("màn chính: hàng 1 'Đội thủ' + hàng 2 'Ninja bị cấm (đối thủ không được dùng)'",
    lbMain.some((t) => t === "Đội thủ") && lbMain.some((t) => /^Ninja bị cấm/.test(t)),
    lbMain.filter((t) => /Đội thủ|bị cấm/.test(t)).join(" / ") || "(không có nhãn nào)");
  // Hàng được vẽ SAU khi server trả `def_heros_2` -> phải CHỜ, không đọc 1 lần (đã gặp: đọc sớm ra 0 hàng).
  const geoMain = await waitGeo(nav, "main");
  result.check("màn chính: đọc được hình học 2 hàng", !!(geoMain && geoMain.ok) && geoMain.rows.length === 2,
    geoMain && geoMain.ok ? geoMain.rows.length + " hàng" : JSON.stringify(geoMain).slice(0, 700));
  if (geoMain && geoMain.ok) geoCheck(result, geoMain);
  if (only === "main") await finish("main");

  // 4. "Khiêu chiến" → 3 đối thủ, thẻ đầu là B (hạng 1).
  const khieu = await act.click(c, "Khiêu chiến", { wait: 3000, shot: path.join(shots, "j109_02_doi_thu.png") });
  result.check("bấm 'Khiêu chiến' mở danh sách đối thủ", khieu.ok && khieu.reaction !== "dead", khieu.reaction || khieu.why);
  const lb0 = await common.labels(c);
  const bName = "LienSV2";
  result.check("3 ô đối thủ có ĐỘI BẠN B (tên làng B trên thẻ)", lb0.some((t) => t === bName),
    lb0.filter((t) => /LienSV/.test(t)).join(" / "));

  // 4c. J304b: bấm vùng XEM CHI TIẾT của thẻ B ⇒ popup CrossPKFoeDetial cũng phải ghi rõ 2 hàng
  // "Đội thủ" (đội thủ thật của B) và "Ninja bị cấm" (B cấm 10020), không vẽ như 2 đội.
  const det = await pressFoeDetail(c, nav, bName);
  result.check("bấm vùng xem chi tiết thẻ B mở popup", det.ok && det.reaction !== "dead", det.why || det.reaction);
  await lib.sleep(1500);
  await lib.shot(c, path.join(shots, "j304b_02_chi_tiet_doi_thu.png"));
  const lbDet = await common.labels(c);
  result.check("popup chi tiết: hàng 1 'Đội thủ' + hàng 2 'Ninja bị cấm…'",
    lbDet.some((t) => t === "Đội thủ") && lbDet.some((t) => /^Ninja bị cấm/.test(t)),
    lbDet.filter((t) => /Đội thủ|bị cấm/.test(t)).join(" / ") || "(không có nhãn nào)");
  const geoDet = await waitGeo(nav, "detail");
  result.check("popup chi tiết: đọc được hình học 2 hàng", !!(geoDet && geoDet.ok) && geoDet.rows.length === 2,
    geoDet && geoDet.ok ? geoDet.rows.length + " hàng" : JSON.stringify(geoDet).slice(0, 700));
  if (geoDet && geoDet.ok) geoCheck(result, geoDet);
  if (only === "detail") await finish("detail");
  await openMod.closeAll(c, { max: 12 });

  const card = await pressFoeCard(c, nav, bName);
  result.check("bấm 'Khiêu chiến' ở THẺ của B", card.ok, card.why || "x=" + card.x + " y=" + card.y);
  await lib.sleep(2500);
  await lib.shot(c, path.join(shots, "j109_03_doi_hinh.png"));

  if (only === "embattle") {
    // J304c: ô ninja bị ĐỐI THỦ cấm phải MỜ + bấm ra toast (trước đây bấm im lặng như treo).
    const dim = await nav.ev(`(function(){ try{ var s=cc.director.getRunningScene(), out=[];
      (function w(n,d){ if(!n||(d||0)>18) return;
        try{ if(n._hero && n._grey && n._hero.isLimited) out.push({dim: !!(n._grey.isVisible && n._grey.isVisible()),
          op: n._grey.getOpacity ? n._grey.getOpacity() : 0}); }catch(e){}
        var k=n._children||[]; for(var i=0;i<k.length;i++) w(k[i],(d||0)+1); })(s,0);
      return {seen:out.length, list:out}; }catch(e){ return {err:String(e&&e.message)}; } })()`);
    result.check("màn chọn đội: ô ninja bị cấm được LÀM MỜ",
      !!(dim && dim.seen >= 1 && dim.list.filter((x) => x.dim && x.op >= 60).length >= 1), JSON.stringify(dim && dim.list));
    const locked = (await lib.findNodes(c, "Khóa")).filter((n) => n.type === "label" && String(n.text).trim() === "Khóa");
    result.check("màn chọn đội: ô bị cấm có nhãn 'Khóa'", locked.length >= 1, locked.length + " ô");
    await lib.shot(c, path.join(shots, "j304c_03_chon_doi_ninja_cam.png"));
    if (locked.length) {
      await lib.log(c); // xả toast cũ để biết toast nào do cú bấm này sinh ra
      const pr = await nav.press({ x: locked[0].x, y: locked[0].y }, { wait: 1500 });
      const toast = await lib.waitFor(async () => {
        const v = await lib.log(c);
        return (v.toasts || []).find((t) => /bị đối thủ cấm/.test(String(t))) || null;
      }, "toast", 4000, 400);
      result.check("bấm ô bị cấm ra TOAST giải thích (không im lặng)", !!toast, String(toast || pr.reaction || "không có toast"));
      await lib.shot(c, path.join(shots, "j304c_04_toast_ninja_cam.png"));
    }
    await finish("embattle");
  }

  // 5. Dựng đội CÔNG (trạng thái, không click): 2 đội 5 ninja lấy từ chính tài khoản.
  const fill = await nav.ev(`(function(){ try {
    var s = cc.director.getRunningScene(), found = null;
    function walk(n, d) { if (!n || found || (d || 0) > 12) return;
      try { if (n.army_arr_1 && n.army_arr_2 && typeof n.onNextStep === "function") { found = n; return; } } catch (e) {}
      var ch = n._children || []; for (var i = 0; i < ch.length; i++) walk(ch[i], (d || 0) + 1); }
    walk(s, 0);
    if (!found) return { ok: false, why: "no-embattle" };
    var hs = gamePlayer.getHeros;
    found.army_arr_1 = hs.slice(0, 5); found.army_arr_2 = hs.slice(5, 10);
    found.army_index_1 = found.army_arr_1.length; found.army_index_2 = found.army_arr_2.length;
    found.updateArmy();
    return { ok: true, a1: found.army_arr_1.length, a2: found.army_arr_2.length, teams: found._teamNum };
  } catch (e) { return { ok: false, why: String(e) }; } })()`);
  result.check("màn đội hình nhận đủ 2 đội công (5+5 ninja)", fill && fill.ok && fill.a1 === 5 && fill.a2 === 5, JSON.stringify(fill));

  // Nút "Bắt đầu" của màn đội hình (CrossPKEmbattleView.js:458-461, LANSTR.UnionWarView_kaishi):
  // mỗi lần bấm chuyển sang đội kế, bấm ở đội CUỐI thì gửi CrossSetArenaLineup + CrossArenaFight.
  const starts = [];
  for (let i = 0; i < 7; i += 1) {
    const lb = await common.labels(c);
    // Đội giữa: nhãn "Bắt đầu"; tới đội CUỐI nhãn đổi thành "Đồng ý" (onNextStep đặt
    // LANSTR.ShadowSetView_sure) — bấm đúng nhãn đang hiện.
    const btn = lb.find((t) => t === "Đồng ý") || lb.find((t) => /^\s*Bắt đầu$/.test(t));
    if (!btn) break;
    starts.push(await act.click(c, btn.trim(), { wait: 2500, shot: i === 0 ? path.join(shots, "j109_04_chon_doi.png") : undefined }));
    if (/FightScene/.test(String(await nav.where()))) break;
  }
  result.check("bấm nút 'Bắt đầu'/'Đồng ý' qua các đội rồi vào trận", starts.length >= 1 && starts.every((r) => r.ok && r.reaction !== "dead"),
    starts.map((r) => r.reaction).join(" / "));

  // 6. Trận THẬT do client chạy (nhánh local_fight) — tăng tốc đồng hồ (verify mode).
  const inFight = await lib.waitFor(async () => (/FightScene/.test(String(await nav.where())) ? "FightScene" : null), "FightScene", 25000, 400);
  result.check("vào cảnh trận THẬT (FightScene, không phải phát lại)", !!inFight, String(inFight || "").slice(0, 40));
  await act.setTimeScale(c, 12);
  await lib.shot(c, path.join(shots, "j109_05_trong_tran.png"));
  const ended = await lib.waitFor(async () => (await common.labels(c)).some((t) => /Dữ liệu/i.test(t)), "kết quả", 120000, 500);
  result.check("trận kết thúc, có màn thắng/thua", !!ended, (await common.labels(c)).slice(0, 6).join(" / "));
  await act.setTimeScale(c, 1);
  await lib.shot(c, path.join(shots, "j109_06_ket_qua.png"));
  await nav.press({ x: RESULT_EXIT[0], y: RESULT_EXIT[1] }, { wait: 3000 });
  await openMod.closeAll(c);

  // 7. Server đã áp kết quả: hạng A đổi (thắng B hạng 1) + Lịch sử CẢ HAI BÊN.
  const sa = await wsLogin(c, acc);
  const infoA = ((await sa.ask("CrossArenaInfo", [])).data || {});
  const rankA = Number((infoA.rank || {}).rank) || 0;
  const histA = ((await sa.ask("CrossArenaFightHistory", [])).data || {}).history || [];
  sa.close();
  result.check("hạng A đổi sang hạng của B (4 → 1) khi thắng", rankA === 1, "rank=" + rankA + " (trước=4, B=1)");
  result.check("lịch sử BÊN CÔNG có dòng trận vừa đánh (tên B, thắng)", histA.length >= 1 && String(histA[0].def_name) === bName && Number(histA[0].is_atk_win) === 1,
    JSON.stringify(histA[0] || {}).slice(0, 140));

  const sb = await wsLogin(c, b);
  const histB = ((await sb.ask("CrossArenaFightHistory", [])).data || {}).history || [];
  sb.close();
  result.check("lịch sử BÊN THỦ (server khác) có dòng BỊ ĐÁNH", histB.length >= 1 && Number(histB[0].viewer_is_attacker) === 0,
    JSON.stringify(histB[0] || {}).slice(0, 140));

  const bad = await common.problems(c);
  result.check("không lỗi JS/listener trong suốt lượt click", bad.length === 0, bad.slice(0, 3).join(" | "));

  const sum = result.summary();
  process.exit(sum.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + ((e && e.stack) || e)); process.exit(1); });
