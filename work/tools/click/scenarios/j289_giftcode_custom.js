// J289 — GM tạo GIFTCODE bằng CHỮ TỰ GÕ trong console (không cần độ dài ngẫu nhiên).
// Click thật: Tạo mã → gõ "tet2026" + "SAGA QUA TET" vào ô Mã tự nhập → Tạo mã ⇒ 2 chip mã đúng chữ đã
// gõ (UPPERCASE) + danh sách mã bên dưới; ô Số mã bị khoá khi có mã tự nhập.
//   bash work/tools/click/env.sh up 12
//   node work/tools/click/scenarios/j289_giftcode_custom.js --slot 12 --shots work/tools/reports/T289/shots
const path = require("path");
const lib = require("../lib");
const common = require("./common");
const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;

(async () => {
  const { c, shots, result } = await common.prepare({ name: "j289_giftcode_custom" });
  const st = lib.loadState(c.slot);
  const owner = st.owner || { user: "click_owner", pass: "click-owner-pass" };

  await ev(c, "location.href='http://127.0.0.1:" + c.admin + "/'");
  await lib.sleep(2000);
  // /eval của player.js không chờ Promise ⇒ đăng nhập bằng XHR ĐỒNG BỘ rồi reload (như kịch bản j286).
  const login = await ev(c, "(function(){try{var x=new XMLHttpRequest();x.open('POST','/api/login',false);" +
    "x.setRequestHeader('content-type','application/json');x.send(" +
    JSON.stringify(JSON.stringify({ username: owner.user, password: owner.pass })) + ");return x.status}catch(e){return -1}})()");
  result.check("console: đăng nhập owner", Number(login) === 200, "status=" + login);
  await ev(c, "location.reload()");
  await lib.sleep(2500);
  await ev(c, "location.hash='#/giftcode'");
  await lib.sleep(1800);

  const hasField = await ev(c, "!!document.querySelector('#gcCodes')");
  result.check("form có ô 'Mã tự nhập' (#gcCodes)", hasField === true, String(hasField));

  const typed = await ev(c, `(function(){
    var ta=document.querySelector('#gcCodes'); if(!ta) return 'no-field';
    ta.value="tet2026\\nSAGA QUA TET";
    ta.dispatchEvent(new Event('input',{bubbles:true}));
    var amt=document.querySelector('.rw-amount'); if(amt){ amt.value=1000; amt.dispatchEvent(new Event('input',{bubbles:true})); }
    var rs=document.querySelector('#gcReason'); if(rs){ rs.value='J289 click: mã tự gõ'; }
    return JSON.stringify({hint:(document.querySelector('#gcCodesHint')||{}).textContent||'', countDisabled:!!(document.querySelector('#gcCount')||{}).disabled});
  })()`);
  const info = JSON.parse(typed);
  result.check("gợi ý hiện 'Sẽ tạo ĐÚNG 2 mã tự nhập' + khoá ô Số mã",
    /2 mã tự nhập/.test(info.hint) && info.countDisabled === true, typed);

  await ev(c, "(function(){document.querySelector('#gcCreate').click();return 1})()");
  await lib.sleep(2500);
  const out = JSON.parse(await ev(c, `(function(){
    var chips=[].slice.call(document.querySelectorAll('#gcCreated .chip')).map(function(b){return b.textContent.trim()});
    return JSON.stringify({chips:chips, msg:(document.querySelector('#gcMsg')||{}).textContent||'',
      inList:[].slice.call(document.querySelectorAll('#gcList .chip, #gcList code, #gcList td')).map(function(x){return x.textContent.trim()}).filter(function(t){return /TET2026|SAGA QUA TET/.test(t)}).length});
  })()`));
  result.check("tạo được 2 mã ĐÚNG CHỮ GM GÕ (TET2026, SAGA QUA TET)",
    JSON.stringify(out.chips) === JSON.stringify(["TET2026", "SAGA QUA TET"]), JSON.stringify(out.chips));
  result.check("thông báo lưu + danh sách mã có 2 mã vừa tạo",
    /Đã tạo 2 mã/.test(out.msg) && out.inList >= 2, JSON.stringify({ msg: out.msg, inList: out.inList }));
  await lib.shot(c, path.join(shots, "tao_ma_tu_go.png"));
  result.summary();
  process.exit(0);
})().catch((e) => { console.log("FAIL  exception: " + e.stack); process.exit(1); });
