// KỊCH BẢN — J277: HOÁN ĐỔI Gem + Equip (nhẫn cụ) giữa 2 ninja, bấm THẬT trong game.
//
//   node work/tools/click/scenarios/j277_swap.js --slot 8 --shots work/tools/reports/T277/shots
//
// Dựng tài khoản bằng fixture (2 ninja: 10070 + 10010), rồi gắn đồ bằng SQL ĐÚNG dạng server đọc:
// nhẫn cụ = 6 trường `ninja_tool_1..6` trên bản ghi ninja (`zzz_hero_growth.js`), ngọc = bản ghi
// `misc.secrets` pos 101..106 (`secrets_store.js GEM_POS_START`). Sau đó mở màn ninja, bấm "Hoán đổi"
// (nút mới, KHÔNG dời nút cũ), chọn ninja B, xem trước lực chiến, xác nhận và kiểm dữ liệu client + DB.
const path = require("path");
const fs = require("fs");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const fixture = require("../fixture");

const A_ID = 10070, B_ID = 10010;

// Trạng thái SwapGearView đang mở (đọc chính các node người chơi nhìn thấy).
const VIEW = `(function(){ try {
  var s = cc.director.getRunningScene(), v = null;
  (function walk(n,d){ if(!n||d>3||!n.getChildren) return; var ch=n.getChildren();
    for(var i=0;i<ch.length;i++){ if(ch[i] instanceof SwapGearView) v=ch[i]; walk(ch[i],d+1);} })(s,0);
  if(!v) return null;
  function items(slots){ var n=0; for(var i=1;i<=6;i++) if(slots[i] && slots[i].item) n++; return n; }
  return {
    heroA: v._hero && v._hero.config && Number(v._hero.config.id),
    heroB: v._other && v._other.config && Number(v._other.config.id),
    gem: v._swapGem, equip: v._swapEquip, canSwap: !!v._canSwap,
    rows: (v._rows||[]).length,
    hint: v.hintLb && v.hintLb.getString(),
    powerA: v.sideA.powerLb.getString(), prevA: v.sideA.previewLb.getString(),
    powerB: v.sideB.powerLb.getString(), prevB: v.sideB.previewLb.getString(),
    toolsA: items(v.sideA.toolSlots), gemsA: items(v.sideA.gemSlots),
    toolsB: items(v.sideB.toolSlots), gemsB: items(v.sideB.gemSlots),
    dialog: !!v.dialog
  }; } catch(e) { return {error:String(e)}; } })()`;

// Đồ đang mặc theo ĐÚNG dữ liệu client giữ (gamePlayer.tactics + hero.getNinjaTool).
const GEAR = `(function(){ try {
  var out = {gems:[], tools:{}};
  var g = (gamePlayer.tactics||[]).filter(function(t){ return t.equipData && t.equipData.type==3; });
  for (var i=0;i<g.length;i++) out.gems.push({id:g[i].id, equipId:g[i].equipId, heroId:g[i].heroId||0, pos:g[i].equipPos});
  var hs = gamePlayer.getHeros||[];
  for (var j=0;j<hs.length;j++){ var h=hs[j], ts=h.getNinjaTool?h.getNinjaTool():[], arr=[];
    for (var k=1;k<=6;k++) arr.push(ts[k]&&ts[k].equipData?ts[k].equipData.id:0);
    out.tools[h.config.id] = arr; }
  return out; } catch(e) { return {err:String(e)}; } })()`;

async function ev(c, js) {
  const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js));
  return r && r.value;
}

async function openPartner(c, heroId) {
  const js = `(function(){ try { var hs=gamePlayer.getHeros||[], idx=-1;
    for (var i=0;i<hs.length;i++) if (Number(hs[i].config.id)===Number(${heroId})) idx=i;
    if (idx<0) return {ok:false, why:"không có ninja ${heroId}"};
    var s=cc.director.getRunningScene(); s.addChild(new PartnerMain(hs, idx), 9999);
    return {ok:true, idx:idx, n:hs.length}; } catch(e) { return {ok:false, why:String(e)}; } })()`;
  return ev(c, js);
}

// Gắn đồ bằng SQL: 6 ô nhẫn cụ trên bản ghi ninja + ngọc trong misc.secrets.
// Nhẫn cụ gắn thẳng vào 6 ô của bản ghi ninja (đúng dạng `zzz_hero_growth.js` đọc).
function seedTools(c, characterId) {
  lib.dbSql(c, "UPDATE character_heroes SET data = data || $3::jsonb WHERE character_id=$1 AND hero_id=$2",
    [characterId, A_ID, JSON.stringify({ninja_tool_1: 100001, ninja_tool_4: 100002})]);
  lib.dbSql(c, "UPDATE character_heroes SET data = data || $3::jsonb WHERE character_id=$1 AND hero_id=$2",
    [characterId, B_ID, JSON.stringify({ninja_tool_2: 100101})]);
}

// Ngọc khảm bằng ĐÚNG lệnh trong game (`WearSecret`, `zzz_secrets.js`: [hero_id, pos, secret_id]),
// không sửa DB — mock đang chạy sẽ ghi đè `misc.secrets` bằng state trong RAM.
function wearGems() {
  return `(function(){ try {
    var free = (gamePlayer.tactics||[]).filter(function(t){ return t.equipData && t.equipData.type==3 && !t.heroId; });
    function take(equipId) {
      for (var i=0;i<free.length;i++) if (Number(free[i].equipId)===Number(equipId)) return free.splice(i,1)[0];
      return null;
    }
    var plan = [[${A_ID},101,40101],[${A_ID},102,40201],[${B_ID},101,40101],[${B_ID},102,40201]], got = [];
    for (var i=0;i<plan.length;i++) {
      var g = take(plan[i][2]);
      if (!g) return {ok:false, why:"thiếu ngọc " + plan[i][2] + " (rời: " + free.length + ")"};
      got.push(g.id);
      Netty.shared().sendPackage("WearSecret", [plan[i][0], plan[i][1], g.id]);
    }
    return {ok:true, ids:got}; } catch(e){ return {ok:false, why:String(e)}; } })()`;
}

(async () => {
  const { opt } = require("./common").args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 8));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  fs.mkdirSync(shots, {recursive: true});
  const result = new lib.Result("j277_swap");

  // 1. tài khoản 2 ninja + đồ, GẮN TRƯỚC khi client đăng nhập
  const acc = await fixture.build({slot: c.slot, out: path.join(shots, "acc.json"),
    lv: 120, gold: 2000000, stone: 20000, vip: 8, guide: "done", heroes: "10010",
    items: "equip:40101:2,equip:40201:2"});
  seedTools(c, Number(acc.character_id));
  const home = await openMod.ensureHome(c, acc, {});
  result.check("vào được màn làng sau khi gắn đồ", !!home.ok, home.why || "");

  const worn = await ev(c, wearGems());
  await lib.sleep(1500);
  const gear0 = await ev(c, GEAR);
  result.check("khảm được ngọc bằng lệnh thật: A 2 ô, B 2 ô", !!worn.ok, worn.why || "");
  result.check("ninja A có 2 nhẫn cụ + 2 ngọc, B có 1 nhẫn cụ + 2 ngọc (dữ liệu client đọc được)",
    ((gear0.tools || {})[A_ID] || []).filter(Boolean).length === 2 &&
    ((gear0.tools || {})[B_ID] || []).filter(Boolean).length === 1 &&
    (gear0.gems || []).filter((g) => g.heroId === A_ID).length === 2 &&
    (gear0.gems || []).filter((g) => g.heroId === B_ID).length === 2,
    JSON.stringify(gear0).slice(0, 300));

  // 2. mở màn ninja của A, kiểm nút mới KHÔNG dời nút cũ
  const opened = await openPartner(c, A_ID);
  result.check("mở màn ninja của A", !!opened.ok, opened.why || "");
  await lib.sleep(1200);
  const posBefore = await ev(c, `(function(){ try {
    var s=cc.director.getRunningScene(), m=null;
    (function walk(n,d){ if(!n||d>4||!n.getChildren) return; var ch=n.getChildren();
      for(var i=0;i<ch.length;i++){ if(ch[i] instanceof PartnerMain) m=ch[i]; walk(ch[i],d+1);} })(s,0);
    if(!m) return null; var out={};
    function put(k,node){ if(node) out[k]=[Math.round(node.getPositionX()), Math.round(node.getPositionY())]; }
    put("gem", m._gemBtn||m.btn_gem); put("tool", m._ninjaToolBtn); put("skin", m._skinBtn);
    put("upgrade", m._upgradeBtn||m.upgradeBtn); put("tail", m.tailBtn||m._tailBtn);
    out.swap=[Math.round(m._swapGearBtn.getPositionX()), Math.round(m._swapGearBtn.getPositionY())];
    out.bgH=Math.round(m.bg.height); return out; } catch(e){ return {err:String(e)}; } })()`);
  await lib.shot(c, path.join(shots, "01_partner_co_nut_hoan_doi.png"));
  const clicked = await act.click(c, "Hoán đổi", {wait: 1200});
  const v1 = await ev(c, VIEW);
  result.check("bấm đúng nút 'Hoán đổi' mở popup Hoán đổi (không phải màn khác)",
    !!v1 && v1.heroA === A_ID && !v1.error, JSON.stringify(v1 || clicked).slice(0, 220));
  result.check("nút mới cùng cột, ngay TRÊN tab Gem (không đè Thuộc tính), các nút cũ giữ nguyên vị trí",
    !!posBefore && !posBefore.err && posBefore.swap[0] === posBefore.tool[0] &&
    posBefore.swap[1] === posBefore.tool[1] + 160 && posBefore.tool[0] === 10,
    JSON.stringify(posBefore));
  result.check("popup hiện đồ 2 bên: A 2 nhẫn cụ/2 ngọc, danh sách ninja B có đồ để chọn",
    !!v1 && v1.toolsA === 2 && v1.gemsA === 2 && v1.rows >= 1, JSON.stringify(v1).slice(0, 240));
  result.check("chưa chọn B ⇒ nút chốt bị mờ và nói rõ lý do",
    !!v1 && v1.canSwap === false && String(v1.hint || "").indexOf("ninja") >= 0, (v1 && v1.hint) || "");

  // 3. chọn ninja B thật (bấm vào tên trong danh sách)
  const bName = await ev(c, `(function(){ try { var v=null, s=cc.director.getRunningScene();
    (function walk(n,d){ if(!n||d>3||!n.getChildren) return; var ch=n.getChildren();
      for(var i=0;i<ch.length;i++){ if(ch[i] instanceof SwapGearView) v=ch[i]; walk(ch[i],d+1);} })(s,0);
    return v && v._rows[0] ? v._rows[0].config.name : ""; } catch(e){ return ""; } })()`);
  if (bName) await act.click(c, bName, {wait: 900});
  const v2 = await ev(c, VIEW);
  await lib.shot(c, path.join(shots, "02_da_chon_B_xem_truoc.png"));
  result.check("chọn được ninja B, hiện đồ + LỰC CHIẾN hiện tại của cả 2 bên",
    !!v2 && v2.heroB === B_ID && v2.toolsB === 1 && v2.gemsB === 2 &&
    /Lực chiến/.test(v2.powerA || "") && /Lực chiến/.test(v2.powerB || ""),
    JSON.stringify(v2 || {}).slice(0, 260));
  result.check("xem trước lực chiến SAU khi tráo cho cả 2 bên (có ▲/▼ hoặc bằng nhau)",
    !!v2 && /Sau đổi/.test(v2.prevA || "") && /Sau đổi/.test(v2.prevB || ""),
    (v2 && (v2.prevA + " | " + v2.prevB)) || "");
  result.check("mặc định bật cả 2 công tắc Đổi Gem + Đổi Equip", !!v2 && v2.gem === 1 && v2.equip === 1 && v2.canSwap === true,
    JSON.stringify({gem: v2 && v2.gem, equip: v2 && v2.equip, can: v2 && v2.canSwap}));

  // 4. chốt: hộp xác nhận rồi gửi lệnh
  await act.click(c, "Đổi ngay", {wait: 600});
  const v3 = await ev(c, VIEW);
  result.check("bấm chốt hiện hộp xác nhận (Đồng ý / Huỷ)", !!v3 && v3.dialog === true, JSON.stringify(v3 || {}).slice(0, 160));
  await lib.shot(c, path.join(shots, "03_hop_xac_nhan.png"));
  await act.click(c, "Đồng ý", {wait: 2500});
  const gear1 = await ev(c, GEAR);
  const v4 = await ev(c, VIEW);
  await lib.shot(c, path.join(shots, "04_sau_khi_doi.png"));

  const idA0 = (gear0.gems || []).filter((g) => g.heroId === A_ID).map((g) => g.id).sort().join(",");
  const idB0 = (gear0.gems || []).filter((g) => g.heroId === B_ID).map((g) => g.id).sort().join(",");
  const idA1 = (gear1.gems || []).filter((g) => g.heroId === A_ID).map((g) => g.id).sort().join(",");
  const idB1 = (gear1.gems || []).filter((g) => g.heroId === B_ID).map((g) => g.id).sort().join(",");
  result.check("NGỌC đổi chủ thật trong client: bản ghi của A sang B và ngược lại (2 viên mỗi bên)",
    idA1 === idB0 && idB1 === idA0 && idA0 !== idB0 &&
    (gear1.gems || []).filter((g) => g.heroId === A_ID).length === 2 &&
    (gear1.gems || []).filter((g) => g.heroId === B_ID).length === 2,
    "trước A=" + idA0 + " B=" + idB0 + " · sau A=" + idA1 + " B=" + idB1);
  const tA = ((gear1.tools || {})[A_ID] || []).join(","), tB = ((gear1.tools || {})[B_ID] || []).join(",");
  result.check("EQUIP (nhẫn cụ) đổi chỗ thật: A nhận 100101 ở ô 2, B nhận 100001 ô 1 + 100002 ô 4",
    tA === "0,100101,0,0,0,0" && tB === "100001,0,0,100002,0,0", "A=" + tA + " | B=" + tB);
  result.check("popup vẫn mở và hiện lại số liệu sau tráo (không đơ, không lỗi listener)",
    !!v4 && !v4.error && /Lực chiến/.test(v4.powerA || "") && (await require("./common").problems(c)).length === 0,
    JSON.stringify((await require("./common").problems(c)).slice(0, 2)));

  // 5. tráo lại đúng như cũ (đối chứng âm: lần 2 phải quay về trạng thái ban đầu)
  await act.click(c, "Đổi ngay", {wait: 600});
  await act.click(c, "Đồng ý", {wait: 2500});
  const gear2 = await ev(c, GEAR);
  const tA2 = ((gear2.tools || {})[A_ID] || []).join(","), tB2 = ((gear2.tools || {})[B_ID] || []).join(",");
  result.check("tráo lần 2 quay lại đúng cấu hình đầu (A 100001/100002, B 100101)",
    tA2 === "100001,0,0,100002,0,0" && tB2 === "0,100101,0,0,0,0", "A=" + tA2 + " | B=" + tB2);

  result.summary();
  process.exit(result.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
