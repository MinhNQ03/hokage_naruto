// T96/T98 — Tháp THƯỜNG (không phải Tháp Thất Lạc): vào tầng 1 → giữa trận có 5 ninja địch, HAI bên cùng ra đòn
// (máu đổi) → thắng → mở rương tầng: đúng 1 món (popup "Nhận thưởng"), túi tăng đúng món đó.
//   CLICK_SLOT=14 node work/tools/click/scenarios/t96_tower_flow.js --slot 14 --shots <dir>
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const fixture = require("../fixture");

const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const GO_TOWER = `(function(){ var m=null; (function w(n,d){ if(m||!n||d>4)return; if(typeof n.goCommonTower==='function'){m=n;return;}
  var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0); if(!m) return {ok:false}; m.goCommonTower(); return {ok:true}; })()`;
// Máu hai bên trong trận (BattleManager.battleModle: attackGroup = ta, defenceGroup = đội thủ tháp).
const BATTLE = `(function(){ try{ var m=BattleManager.shared().battleModle; if(!m) return null;
  function s(g){ var hp=0,mx=0; (g||[]).forEach(function(u){ hp+=Number(u.getHp())||0; mx+=Number(u.getMaxHp())||0; }); return {n:(g||[]).length,hp:hp,max:mx}; }
  return {a:s(m.attackGroup), d:s(m.defenceGroup)}; }catch(e){ return null; } })()`;
const BAG = `(function(){ var o={gold:Number(gamePlayer.gold), stone:Number(gamePlayer.stone)};
  (gamePlayer.items||[]).forEach(function(i){ o['item:'+i.id]=Number(i.amount); });
  (gamePlayer.equips||[]).forEach(function(i){ o['equip:'+i.id]=Number(i.amount); });
  (gamePlayer.ninjaTools||[]).forEach(function(i){ o['tool:'+i.id]=Number(i.amount); }); return o; })()`;
const TILES = [[250, 130], [384, 130], [517, 130], [651, 130], [785, 130]];   // màn đội hình tháp (5 ninja đầu)

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 14));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  require("fs").mkdirSync(shots, { recursive: true });
  const result = new lib.Result("t96_tower_flow");
  const acc = await fixture.build({ slot: c.slot, out: path.join(shots, "acc.json"), lv: 60, gold: 1000000, stone: 10000, vip: 3,
    guide: "done", heroes: "10010,10020,10030,10040,10250", heroLv: 28 });
  const home = await openMod.ensureHome(c, acc, {});
  result.check("đăng nhập vào làng", home.ok, home.why || "");
  if (!home.ok) { result.summary(); process.exit(1); }

  const go = await ev(c, GO_TOWER);
  result.check("mở Tháp thường (goCommonTower)", !!(go && go.ok), JSON.stringify(go));
  await sleep(2500);
  const labs0 = (await lib.labels(c)).join(" | ");
  result.check("màn Tháp tầng 1 + đội thủ", /Tầng 1/.test(labs0) && /Thủ Tháp 1/.test(labs0), "Tầng 1 / Thủ Tháp 1");
  await act.click(c, "Khiêu chiến", { wait: 2500 });
  for (const t of TILES) await act.click(c, "", { at: t, label: "chọn ninja", wait: 400 });
  await lib.shot(c, path.join(shots, "1_embattle.png"));
  await act.click(c, "", { at: [1003, 556], label: "vào trận", wait: 400 });

  // Giữa trận: lấy mẫu máu hai bên tới khi trận kết thúc (hoặc 40 s).
  const samples = []; let shotTaken = false;
  const end = Date.now() + 40000;
  while (Date.now() < end) {
    const b = await ev(c, BATTLE);
    if (b) {
      samples.push(b);
      if (!shotTaken && samples.length >= 3) { await lib.shot(c, path.join(shots, "2_mid_battle.png")); shotTaken = true; }
    }
    if (/Dữ liệu/.test((await lib.labels(c)).join(" | "))) break;
    await sleep(500);
  }
  const first = samples[0], last = samples[samples.length - 1];
  const minA = Math.min(...samples.map((s) => s.a.hp)), minD = Math.min(...samples.map((s) => s.d.hp));
  console.log("INFO mẫu=" + samples.length + " đầu=" + JSON.stringify(first) + " cuối=" + JSON.stringify(last));
  result.check("giữa trận: 5 ninja địch (+5 ta)", !!first && first.d.n === 5 && first.a.n === 5, JSON.stringify(first && { ta: first.a.n, dich: first.d.n }));
  result.check("hai bên cùng ra đòn: máu địch VÀ máu ta đều giảm", !!first && minD < first.d.hp && minA < first.a.hp,
    "địch " + (first && first.d.hp) + "→" + minD + " · ta " + (first && first.a.hp) + "→" + minA);
  const won = /Dữ liệu/.test((await lib.labels(c)).join(" | "));
  result.check("trận kết thúc có màn kết quả", won, won ? "có 'Dữ liệu'" : "hết 40 s chưa có kết quả");
  await lib.shot(c, path.join(shots, "3_result.png"));

  // Ra khỏi kết quả → màn tháp → bấm rương 1 (chọn) → bấm lại để mở.
  await sleep(3000);
  let labs1 = "";
  for (let i = 0; i < 4 && !/Tầng kế/.test(labs1); i += 1) {
    await act.click(c, "", { at: [980, 500], label: "tiếp", wait: 3000 });
    labs1 = (await lib.labels(c)).join(" | ");
  }
  result.check("về màn Tháp sau trận thắng (có nút 'Tầng kế')", /Tầng kế/.test(labs1), "");
  const before = await ev(c, BAG);
  await lib.hookReplies(c); await lib.repliesTake(c);
  await act.click(c, "", { at: [318, 450], label: "chọn rương", wait: 2500 });
  await act.click(c, "", { at: [318, 430], label: "mở rương 1", wait: 3000 });
  await lib.shot(c, path.join(shots, "4_box.png"));
  const rs = (await lib.repliesTake(c)).filter((r) => /OpenTowerBox/.test(JSON.stringify(r).slice(0, 160)));
  const body = rs[0] && ((rs[0].data && rs[0].data.data) || rs[0].data || rs[0]);
  const item = body && body.item;
  console.log("INFO OpenTowerBox reply: " + JSON.stringify(rs[0] || null).slice(0, 300));
  result.check("OpenTowerBox trả đúng 1 món (không mảng)", !!item && !Array.isArray(item), JSON.stringify(item));
  // Popup = các nhãn SAU nhãn "Nhận thưởng" (hàng "Đổi được: ×10…" của màn tháp nằm trước, không tính).
  const all = (await lib.labels(c)).map((x) => String(x || "").trim()).filter(Boolean);
  const popupLines = all.filter((x) => /\S\s×\d+$/.test(x));   // "Tên món ×N" (nhãn ×10 trơn là của hàng "Đổi được")
  result.check("popup 'Nhận thưởng' hiện đúng 1 món", popupLines.length === 1 && popupLines[0].endsWith("×" + (item && item.amount)), popupLines.join(" ; ") || "không thấy popup");
  await sleep(1000);
  const after = await ev(c, BAG);
  const changed = Object.keys(Object.assign({}, before, after)).filter((k) => (after[k] || 0) !== (before[k] || 0));
  result.check("túi tăng đúng 1 mục (+" + (item && item.amount) + ")", changed.length === 1 && (after[changed[0]] || 0) - (before[changed[0]] || 0) === Number(item && item.amount),
    changed.map((k) => k + " " + (before[k] || 0) + "→" + (after[k] || 0)).join(", "));
  const probs = await common.problems(c);
  result.check("không lỗi console/listener", probs.length === 0, probs.slice(0, 5).join(" || "));
  const sm = result.summary(); console.log("TỔNG: " + sm.pass + " PASS, " + sm.fail + " FAIL · lỗi console " + probs.length);
  process.exit(result.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
