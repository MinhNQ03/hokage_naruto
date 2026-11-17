// J290 — tab "BXH Nạp (quà theo kỳ)" trong admin → Quà xếp hạng: mở được, hiện mặc định
// (Mật Quyển/Chìa khóa/Bí kíp), sửa số lượng + Lưu ⇒ 200.
//   bash work/tools/click/env.sh up 12
//   node work/tools/click/scenarios/j290_lb_nap_admin.js --slot 12 --shots work/tools/reports/T290/shots
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

(async () => {
  const { c, shots, result } = await common.prepare({ name: "j290_lb_nap_admin" });
  const st = lib.loadState(c.slot);
  const owner = st.owner || { user: "click_owner", pass: "click-owner-pass" };
  await ev(c, "location.href='http://127.0.0.1:" + c.admin + "/'");
  await lib.sleep(2000);
  const login = await ev(c, "(function(){try{var x=new XMLHttpRequest();x.open('POST','/api/login',false);" +
    "x.setRequestHeader('content-type','application/json');x.send(" +
    JSON.stringify(JSON.stringify({ username: owner.user, password: owner.pass })) + ");return x.status}catch(e){return -1}})()");
  result.check("console: đăng nhập owner", Number(login) === 200, "status=" + login);
  await ev(c, "location.reload()");
  await lib.sleep(2500);
  await ev(c, "location.hash='#/rankrewards'");
  await lib.sleep(2200);

  const tabs = JSON.parse(await ev(c, "(function(){return JSON.stringify([].slice.call(document.querySelectorAll('[data-rr-mode]')).map(function(b){return {k:b.getAttribute('data-rr-mode'),t:b.textContent.trim()}}))})()"));
  const nap = tabs.filter((t) => t.k === "lb_nap")[0];
  result.check("có tab 'BXH Nạp (quà theo kỳ)'", !!nap && /BXH Nạp/.test(nap.t), JSON.stringify(tabs.map((t) => t.k)));

  const opened = await ev(c, "(function(){var b=document.querySelector('[data-rr-mode=\"lb_nap\"]');if(!b)return 0;b.click();return 1})()");
  await lib.sleep(1200);
  const body = JSON.parse(await ev(c, "(function(){var b=document.querySelector('#rr-body');return JSON.stringify({text:(b&&b.textContent||'').slice(0,400), n:(document.querySelectorAll('[data-rr-row]')||[]).length})})()"));
  result.check("mở tab: hiện đúng 7 mốc hạng (1, 2, 3, 4, 5, 6–7, 8–10) + ghi chú khung 901/903",
    opened === 1 && body.n === 7 && /khung 901/.test(body.text) && /khung 903/.test(body.text),
    JSON.stringify({ n: body.n, text: body.text.slice(0, 200) }));
  await lib.shot(c, path.join(shots, "tab_bxh_nap.png"));

  // Sửa số lượng Mật Quyển của mốc 1 từ 10 → 12 rồi Lưu.
  const saved = JSON.parse(await ev(c, `(function(){
    var rows=document.querySelectorAll('[data-rr-row]');
    var first=rows[0];
    var amt=first.querySelector('[data-rr-amount]');
    amt.value=12; amt.dispatchEvent(new Event('input',{bubbles:true}));
    var rs=document.querySelector('#rr-reason')||document.querySelector('[data-rr-reason]');
    if(rs && !rs.value) rs.value='J290 click: sửa quà hạng nạp';
    var btn=document.querySelector('#rr-save')||document.querySelector('[data-rr-save]');
    if(btn){ btn.click(); return JSON.stringify({clicked:1}); }
    return JSON.stringify({clicked:0, ids:[].slice.call(document.querySelectorAll('button')).map(function(b){return b.id}).filter(Boolean).slice(0,20)});
  })()`));
  await lib.sleep(2500);
  const after = JSON.parse(await ev(c, `(function(){
    var b=document.querySelector('#rr-body');
    var amt=document.querySelector('[data-rr-row] [data-rr-amount]');
    return JSON.stringify({text:(b&&b.textContent||'').slice(0,300), amount: amt ? amt.value : null});
  })()`));
  result.check("sửa + Lưu tab BXH Nạp được (mốc 1 lưu Mật Quyển ×12, trạng thái 'đã sửa')",
    saved.clicked === 1 && String(after.amount) === "12" && /đã sửa/.test(after.text),
    JSON.stringify(saved) + " " + JSON.stringify({ amount: after.amount, text: after.text.slice(0, 100) }));
  result.summary();
  process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
