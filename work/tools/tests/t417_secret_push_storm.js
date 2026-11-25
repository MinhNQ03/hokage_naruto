// J417 — web: ghép ~294 bí kíp ⇒ server đẩy 294 DeleteSecret + Secret liền nhau (25/11 pid 21 Brave: 283 gói ⇒ đứng
// hình dưới Loading rồi trắng màn). Kiểm: (1) CompoundView chỉ làm mới lưới ≤3 lần (trước: mỗi gói 1 lần, ~18 ms/gói)
// và tổng thời gian xử lý gói đồng bộ nhỏ; kết quả cuối đúng (kho, lưới, trang); (2) hộp đen WebMem gửi k:"bb" đúng 1 lần
// khi lần trước chết bất thường, không gửi khi thoát sạch.
// Chạy: (cd work/client && python3 -m http.server 8766) & node work/tools/tests/t417_secret_push_storm.js http://127.0.0.1:8766/
const { spawn } = require("child_process");
const url = process.argv[2] || "http://127.0.0.1:8766/";
const chrome = spawn("/usr/bin/google-chrome", ["--headless=new", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox", "--remote-debugging-pipe", "--window-size=1136,800", "about:blank"],
  { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
const inP = chrome.stdio[3], outP = chrome.stdio[4];
let buf = Buffer.alloc(0), id = 1, sid; const pending = new Map();
const send = (method, params = {}, s = sid) => { const m = { id: id++, method, params }; if (s) m.sessionId = s;
  inP.write(Buffer.concat([Buffer.from(JSON.stringify(m)), Buffer.from([0])])); return new Promise((r) => pending.set(m.id, r)); };
outP.on("data", (c) => { buf = Buffer.concat([buf, c]); let i;
  while ((i = buf.indexOf(0)) !== -1) { const raw = buf.slice(0, i).toString("utf8"); buf = buf.slice(i + 1);
    let o; try { o = JSON.parse(raw); } catch (e) { continue; } if (o.id && pending.has(o.id)) { pending.get(o.id)(o); pending.delete(o.id); } } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  return r.result && r.result.result ? r.result.result.value : r; };
let fail = 0; const ok = (n, c, d) => { console.log((c ? "PASS " : "FAIL ") + n + (c ? "" : "  " + JSON.stringify(d))); if (!c) fail++; };
(async () => {
  try {
    const t = await send("Target.getTargets", {}, undefined);
    sid = (await send("Target.attachToTarget", { targetId: t.result.targetInfos.find((x) => x.type === "page").targetId, flatten: true }, undefined)).result.sessionId;
    await send("Runtime.enable"); await send("Page.navigate", { url }); await sleep(12000);
    const r = await ev(`(async()=>{ try {
      var L=['res_vn/school.plist','res_vn/school.png','res_vn/tactic.plist','res_vn/tactic.png','res_vn/ui.plist','res_vn/ui.png'];
      await new Promise(function(r){cc.loader.load(L,function(){r()})});
      ['res_vn/school.plist','res_vn/tactic.plist','res_vn/ui.plist'].forEach(function(p){cc.spriteFrameCache.addSpriteFrames(p)});
      var list=[{id:1,lv:11,exp:0,pos:1,status:1,hero_id:10670,equip_id:30606}];
      for(var i=0;i<640;i++) list.push({id:1000+i,lv:1,exp:0,pos:0,status:0,hero_id:0,equip_id:[30501,30502,30503,30504][i%4]});
      gamePlayer.setAllTactics(list);
      var sent=[]; var nt=Netty.shared(); nt.sendPackage=function(c,p){sent.push([c,p]);};
      var v=new CompoundView(); cc.director.getRunningScene().addChild(v,9999);
      var n0=0, o=v.refreshInventoryMaterials; v.refreshInventoryMaterials=function(){n0++; return o.apply(this,arguments)};
      EventDispatcher.shared().dispatchEvent(EventConst.chooseTactic, Tactic.getAllTactics().filter(function(t){return t.id==1})[0]);
      for(var p=0;p<14;p++){ v.selectAll(); if(CompoundView.max_level)break; v.onDownPage(); }
      var nUse=CompoundView.use_tactics.length; n0=0; v.toUpgrade();
      var up=sent.filter(function(s){return s[0]=='UpgradeSecret'})[0]; if(!up) return {e:'no UpgradeSecret'};
      var ids=String(up[1][1]).split(',').map(Number);
      var msgs=ids.map(function(i){return {func_name:'DeleteSecret',data:{secret:i}}}).concat([{func_name:'Secret',data:{secret:{id:1,lv:15,exp:0,pos:1,status:1,hero_id:10670,equip_id:30606}}},{func_name:'UpgradeSecret',data:{}}]);
      var sum=0; for(var k=0;k<msgs.length;k++){ if(k%25==0) await new Promise(function(r){setTimeout(r,0)}); var a=performance.now(); nt.nettyDidRecieveData({data:JSON.stringify(msgs[k])}); sum+=performance.now()-a; }
      await new Promise(function(r){setTimeout(r,500)});
      var res={nUse:nUse, refresh:n0, sum:Math.round(sum), left:Tactic.getAllTactics().length, grid:v._curItems.length, page:v._pageTxt.getString(), lv:v._select_tactic.level, loading:false};
      localStorage.setItem('ninja_bb', JSON.stringify({t:Date.now()-50000, pid:21, rx:'UpgradeSecret'}));
      WebMem._bbOn=false; WebMem._bbPrev=null; var bb=[]; nt.sendPackage=function(c,p){if(p&&p.k=='bb')bb.push(p)}; nt.isConnected=function(){return true}; Cache.currentPlayerId=21;
      WebMem.bbStart(); WebMem.bbBeat(); WebMem.bbBeat(); res.bb1=bb.length; res.bbRx=bb[0]&&bb[0].prev.rx;
      window.dispatchEvent(new Event('pagehide')); WebMem._bbOn=false; WebMem._bbPrev=null; WebMem.bbStart(); WebMem.bbBeat(); res.bb2=bb.length;
      return res; } catch(e) { return {e:String(e.stack).slice(0,400)} } })()`);
    console.log(JSON.stringify(r));
    ok("chọn ≥280 vật liệu qua 14 trang", r.nUse >= 280, r);
    ok("lưới làm mới ≤3 lần cho " + (r.nUse + 2) + " gói", r.refresh <= 3, r);
    ok("xử lý gói đồng bộ < 1500 ms", r.sum < 1500, r);
    ok("kho còn đúng 641-" + r.nUse, r.left === 641 - r.nUse, r);
    ok("lưới đủ 21 ô, bí kíp đích lên cấp 15", r.grid === 21 && r.lv === 15, r);
    ok("hộp đen: lần trước chết ⇒ gửi bb đúng 1 lần", r.bb1 === 1 && r.bbRx === "UpgradeSecret", r);
    ok("hộp đen: thoát sạch ⇒ không gửi", r.bb2 === 1, r);
  } catch (e) { console.log("ERR", e); fail++; }
  chrome.kill(); console.log(fail ? "FAIL " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);
})();
