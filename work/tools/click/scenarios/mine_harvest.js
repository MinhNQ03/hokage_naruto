// KỊCH BẢN — CỨ ĐIỂM: thu hoạch 3 mỏ (T27 #163/#164).
//
// Người chơi thấy: mở Cứ Điểm → mỗi mỏ có 3 nút ẢNH (tài nguyên chính / kim cương / Kẹo) → bấm thu
// hoạch → số hiện ra trên màn phải bằng số server trao và bằng thưởng về túi.
// Kiểm bằng ba nguồn ĐỘC LẬP:
//   1. SỐ TRÊN MÀN (3 cột client vẽ sau cú bấm — MineralItemRender.js:441-476);
//   2. REPLY `ReviceTreasure` server trả (lib.hookReplies, server/handlers/zz_modes.js:584-608);
//   3. DELTA TÚI trong DB `c<slot>` (characters.gold/stone + data.items) sau cả 3 mỏ.
// Công thức kỳ vọng lấy từ client: 5*floor(times*res/20), times = floor(allTime/180), status 2 (đã bị
// cướp) chia đôi (MineralItemRender.js:427-470; PlunderVo.js:103-127); Thẻ 40010 = floor(Kẹo/2)
// (server/mineral_state.js:59).
//
//   node work/tools/click/scenarios/mine_harvest.js --slot 62 --shots work/tools/reports/T27/shots
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const PRIMARY_ITEM = { 2: 10020, 3: 60010 };   // mineral_state.js PRIMARY_ITEM (icon_id ≠ item id)
const CANDY = 10210, TICKET = 40010;

// Tìm node đang hiện của trang cứ điểm (MineralItemRender có getReward) + chuyển trang bằng API của
// client (PageView.scrollToPage — KHÔNG phải hành vi cần kiểm; hành vi kiểm là cú bấm thu hoạch).
const VIEW = "var sc=cc.director.getRunningScene(),V=null;(function w(n){if(V||!n||typeof n.getChildren!=='function')return;" +
  "if(n.pageView&&n.allData&&typeof n.updatePage==='function'){V=n;return;}var ch=n.getChildren();for(var i=0;i<ch.length;i++)w(ch[i]);})(sc);";
const PAGE_JS = (i) => `(function(){${VIEW} if(!V) return {ok:false,why:'không thấy MineralView'};` +
  ` if(${i}>=V.allData.length) return {ok:false,why:'hết trang',pages:V.allData.length};` +
  ` V.page_now=${i}; V.pageView.scrollToPage(${i}); V.updatePage(); return {ok:true,pages:V.allData.length}; })()`;
const MINE_JS = `(function(){ var sc=cc.director.getRunningScene(),R=null;
  var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY();
  function toS(p){var x=p.x*sx+vp.x,y=cv.height-(p.y*sy+vp.y);return {x:r.left+x*r.width/cv.width,y:r.top+y*r.height/cv.height};}
  function vis(n){for(var c=n;c;c=c.getParent())if(c.isVisible&&!c.isVisible())return false;return true;}
  (function w(n){ if(R||!n||typeof n.getChildren!=='function')return;
    if(typeof n.getReward==='function'&&n._data&&n._data.id&&vis(n)){
      var s=n.getContentSize(),c=toS(n.convertToWorldSpace(cc.p(s.width/2,s.height/2)));
      if(c.x>=0&&c.y>=0&&c.x<=window.innerWidth&&c.y<=window.innerHeight){R=n;return;} }
    var ch=n.getChildren(); for(var i=0;i<ch.length;i++)w(ch[i]); })(sc);
  if(!R) return null;
  return {id:R._data.id,types:R._data.types,status:R._data.status,lv:R._data.player_lv,create_time:R._data.create_time,
    now:Cache.getServerTime(),mulit:(window.MineralData&&MineralData.mulit)||1,tg_num:(window.MineralData&&MineralData.tg_num)||0}; })()`;

// Lấy mẫu NHÃN SỐ 3 cột sau cú bấm: rewardFun vẽ nhãn vào 3 ảnh rồi cho bay lên ~1 s và trang tự vẽ
// lại, nên phải lấy mẫu trong trang 50 ms/lần (đọc từ ngoài sẽ trượt).
const REC_START = `(function(){ window.__mn={samples:[],timer:0};
  var cv=document.getElementById('gameCanvas'),r=cv.getBoundingClientRect(),vp=cc.view.getViewPortRect(),sx=cc.view.getScaleX(),sy=cc.view.getScaleY();
  function toS(p){var x=p.x*sx+vp.x,y=cv.height-(p.y*sy+vp.y);return {x:r.left+x*r.width/cv.width,y:r.top+y*r.height/cv.height};}
  function vis(n){for(var c=n;c;c=c.getParent())if(c.isVisible&&!c.isVisible())return false;return true;}
  function sample(){
    var sc=cc.director.getRunningScene(),R=null;
    (function w(n){ if(R||!n||typeof n.getChildren!=='function')return;
      if(typeof n.getReward==='function'&&typeof n.onHold==='function'&&n._btn_gold&&vis(n)){
        var c=toS(n.convertToWorldSpace(cc.p(n.width/2,n.height/2)));
        if(c.x>=0&&c.y>=0&&c.x<=window.innerWidth&&c.y<=window.innerHeight){R=n;return;} }
      var ch=n.getChildren(); for(var i=0;i<ch.length;i++)w(ch[i]); })(sc);
    if(!R) return;
    var out=[],kids=R.getChildren();
    for(var i=0;i<kids.length;i++){ var k=kids[i]; if(!k||typeof k.getChildren!=='function'||!vis(k)) continue;
      (function w2(n){ var ch=n.getChildren?n.getChildren():[];
        for(var j=0;j<ch.length;j++){ var c=ch[j];
          if(typeof c.getString==='function'){ var t=String(c.getString()||'');
            if(/^[0-9]+$/.test(t)){ var s=c.getContentSize(); var p=toS(c.convertToWorldSpace(cc.p(s.width/2,s.height/2)));
              out.push({x:Math.round(p.x),y:Math.round(p.y),t:t}); } }
          w2(c); } })(k);
    }
    if(out.length) window.__mn.samples.push(out);
  }
  window.__mn.timer=setInterval(sample,50); return {on:1}; })()`;
const REC_TAKE = `(function(){ if(window.__mn&&window.__mn.timer) clearInterval(window.__mn.timer);
  var s=(window.__mn&&window.__mn.samples)||[]; window.__mn=null;
  var best=[]; for(var i=0;i<s.length;i++) if(s[i].length>=best.length) best=s[i];
  best.sort(function(a,b){return a.x-b.x;}); return best; })()`;

// Công thức client (MineralItemRender.js:427-470 + PlunderVo.js:103-127).
function expected(mine) {
  const lv = Math.min(40, Math.max(1, Number(mine.lv) || 1));
  const res = Number(mine.types) === 1 ? (3000 + lv * 100) * Number(mine.mulit || 1)
    : (1 + Math.floor(lv / 10)) * Number(mine.mulit || 1);
  const allTime = Math.floor((Number(mine.now) - Number(mine.create_time) * 1000) / 1000);
  let times = Math.floor(allTime / 180);
  if (Number(mine.status) === 2) times = times / 2;          // REWARD_LITTLE ⇒ chia đôi
  return { primary: 5 * Math.floor(times * res / 20), stone: 5 * Math.floor(times * 3 / 20), candy: 5 * Math.floor(times / 20) };
}

// Túi trong DB test: tiền ở cột characters.gold/stone, vật phẩm ở bảng character_items
// (server/db/persist.js:20 BAG + :145 UPDATE characters; KHÔNG phải characters.data.items).
const snap = (c, id) => {
  const rows = lib.dbSql(c, "SELECT gold, stone FROM characters WHERE id = $1", [id]);
  const d = rows[0] || {};
  const items = {};
  lib.dbSql(c, "SELECT item_id, amount FROM character_items WHERE character_id = $1", [id])
    .forEach((r) => { items[Number(r.item_id)] = Number(r.amount || 0); });
  return { gold: Number(d.gold || 0), stone: Number(d.stone || 0), items };
};

(async () => {
  const S = await common.prepare({ name: "mine_harvest", fixture: { lv: 30, vip: 12, mines: true } });
  const { c, acc, shots, result } = S;

  // 1. Mở Cứ Điểm (client chặn cấp < 30 ⇒ fixture --lv 30).
  const opened = await openMod.open(c, "mineral", {});
  result.check("mở màn Cứ Điểm", opened.ok, opened.how + (opened.why ? " — " + opened.why : ""));
  if (!opened.ok) { result.summary(); process.exit(1); }
  const before = snap(c, acc.character_id);
  await lib.hookReplies(c);

  const total = { primary: 0, gold: 0, stone: 0, candy: 0, ticket: 0, p2: 0, p3: 0 };
  const pagesAtStart = (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(PAGE_JS(0)))).value || {};
  result.check("có trang mỏ để thu hoạch", pagesAtStart.ok, JSON.stringify(pagesAtStart));
  const nMine = Number(pagesAtStart.pages || 0) - 1;         // trang cuối là "chọn cứ điểm" trống
  result.check("đủ mỏ theo hồ sơ (3)", nMine === 3, nMine + " mỏ");

  for (let i = 0; i < nMine; i += 1) {
    const pg = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(PAGE_JS(0)));
    if (!pg.value || !pg.value.ok) { result.check("chuyển tới mỏ " + (i + 1), false, JSON.stringify(pg.value)); break; }
    await lib.sleep(350);
    const mine = (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(MINE_JS))).value;
    result.check("đọc được mỏ " + (i + 1), !!mine, JSON.stringify(mine));
    if (!mine) break;
    const exp = expected(mine);
    const ticket = Math.floor(exp.candy / 2);                // mineral_state.js:59 ticketsOf
    await lib.repliesTake(c);
    await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(REC_START));

    const click = await act.clickMember(c, "_btn_gold", { wait: 600, shot: path.join(shots, "scn_mine_" + (i + 1) + ".png") });
    result.check("mỏ " + (i + 1) + " (" + mine.types + "/status " + mine.status + "): bấm được nút thu hoạch",
      click.ok && click.reaction !== "dead", click.ok ? click.reaction : click.why);
    const shown = (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(REC_TAKE))).value || [];
    const reps = (await lib.repliesTake(c)).filter((x) => x && x.cmd === "ReviceTreasure");
    const rep = reps.length ? (reps[reps.length - 1].data || {}) : null;
    result.check("mỏ " + (i + 1) + ": có reply ReviceTreasure", !!rep, reps.length + " reply");

    // 3 cột client vẽ: [chính, kim cương, Kẹo]; mỏ đã bị cướp ẩn cột Kẹo khi tg_num = 0
    // (MineralItemRender.js:471-482).
    const want = Number(mine.status) === 2 && !mine.tg_num ? [exp.primary, exp.stone]
      : [exp.primary, exp.stone, mine.tg_num && Number(mine.status) === 2 ? mine.tg_num : exp.candy];
    const got = shown.map((x) => Number(x.t));
    result.check("mỏ " + (i + 1) + ": số 3 cột trên màn == công thức client", got.join("|") === want.join("|"),
      "màn " + JSON.stringify(got) + " · kỳ vọng " + JSON.stringify(want));

    if (rep) {
      const items = rep.items || [];
      const amount = (id) => items.filter((x) => Number(x.item_id) === id && Number(x.type) !== 3)
        .reduce((s, x) => s + Number(x.amount || 0), 0);
      const rPrimary = Number(mine.types) === 1 ? Number(rep.gold || 0) : amount(PRIMARY_ITEM[Number(mine.types)]);
      const rStone = Number(rep.stone || 0);
      const rCandy = amount(CANDY);
      const rTicket = amount(TICKET);
      result.check("mỏ " + (i + 1) + ": reply == công thức",
        rPrimary === exp.primary && rStone === exp.stone && rCandy === exp.candy && rTicket === ticket,
        "reply " + [rPrimary, rStone, rCandy, rTicket].join("|") + " · kỳ vọng " + [exp.primary, exp.stone, exp.candy, ticket].join("|"));
      result.check("mỏ " + (i + 1) + ": số trên màn == reply",
        Number(got[0]) === rPrimary && Number(got[1]) === rStone && (want.length < 3 || Number(got[2]) === rCandy),
        "màn " + JSON.stringify(got) + " · reply " + JSON.stringify([rPrimary, rStone, rCandy]));
      total.gold += Number(mine.types) === 1 ? rPrimary : 0;
      total.stone += rStone;
      total.candy += rCandy;
      total.ticket += rTicket;
      if (Number(mine.types) === 2) total.p2 += rPrimary;
      if (Number(mine.types) === 3) total.p3 += rPrimary;
    }
    // Chờ trang mỏ biến mất (client xoá trang sau khi nhận thưởng) rồi sang mỏ kế.
    await lib.waitFor(async () => {
      const v = (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(PAGE_JS(0)))).value;
      return v && v.ok && Number(v.pages) <= nMine - i ? v : null;
    }, "mỏ biến mất", 8000, 300);
  }

  // 3. Delta TÚI trong DB == tổng số đã trao (persist ghi sau mỗi lệnh — chờ tối đa 10 s).
  const got = await lib.waitFor(async () => {
    const a = snap(c, acc.character_id);
    const d = {
      gold: a.gold - before.gold, stone: a.stone - before.stone,
      candy: Number(a.items[CANDY] || 0) - Number(before.items[CANDY] || 0),
      ticket: Number(a.items[TICKET] || 0) - Number(before.items[TICKET] || 0),
      p2: Number(a.items[PRIMARY_ITEM[2]] || 0) - Number(before.items[PRIMARY_ITEM[2]] || 0),
      p3: Number(a.items[PRIMARY_ITEM[3]] || 0) - Number(before.items[PRIMARY_ITEM[3]] || 0),
    };
    return d.gold === total.gold && d.stone === total.stone && d.candy === total.candy &&
      d.ticket === total.ticket && d.p2 === total.p2 && d.p3 === total.p3 ? d : null;
  }, "túi khớp", 10000, 400);
  const after = snap(c, acc.character_id);
  const delta = {
    gold: after.gold - before.gold, stone: after.stone - before.stone,
    candy: Number(after.items[CANDY] || 0) - Number(before.items[CANDY] || 0),
    ticket: Number(after.items[TICKET] || 0) - Number(before.items[TICKET] || 0),
    p2: Number(after.items[PRIMARY_ITEM[2]] || 0) - Number(before.items[PRIMARY_ITEM[2]] || 0),
    p3: Number(after.items[PRIMARY_ITEM[3]] || 0) - Number(before.items[PRIMARY_ITEM[3]] || 0),
  };
  result.check("delta túi DB == tổng đã trao", !!got,
    "túi " + JSON.stringify(delta) + " · kỳ vọng " + JSON.stringify(total));

  const bad = await common.problems(c);
  result.check("không lỗi JS/listener", bad.length === 0, bad.slice(0, 3).join(" | "));
  await lib.shot(c, path.join(shots, "scn_mine_cuoi.png"));

  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit((e && e.exitCode) || 1); });
