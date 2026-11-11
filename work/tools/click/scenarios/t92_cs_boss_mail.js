// T92 — thư thưởng BOSS THẾ GIỚI liên server (loại 19, box_id ở params): thư hiện đính kèm, nhận, túi tăng đúng số hiện.
// Seed bằng CHÍNH hàm server (mail_store.sendSystem — cùng lời gọi cs_boss.dailyMail), hạng 1 tầng 70 = box 81951.
//   CLICK_SLOT=14 node work/tools/click/scenarios/t92_cs_boss_mail.js --slot 14 --shots <dir>
const path = require("path");
const { execFileSync } = require("child_process");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const fixture = require("../fixture");

const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BOX = 81951;
const WANT = { item: 89, stone: 890, gold: 890000 };   // box_drop[81951]: item 10120 ×89, KC ×890, vàng ×890000
const BAG = `(function(){ var it=0,L=gamePlayer.items||[]; for(var i=0;i<L.length;i++){ if(Number(L[i].id)===10120) it=Number(L[i].amount); }
  return {gold:Number(gamePlayer.gold), stone:Number(gamePlayer.stone), item:it}; })()`;

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 14));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  require("fs").mkdirSync(shots, { recursive: true });
  const result = new lib.Result("t92_cs_boss_mail");
  const acc = await fixture.build({ slot: c.slot, out: path.join(shots, "acc.json"), lv: 60, gold: 1000, stone: 100, vip: 3, guide: "done" });
  const id = acc.character_id;
  for (let i = 0; i < 80; i += 1) { const r = (lib.dbSql(c, "SELECT online_at FROM characters WHERE id=$1", [id]) || [])[0] || {}; if (r.online_at == null) break; await sleep(200); }
  await sleep(500);
  execFileSync(process.execPath, ["-e", `const M=require('./mail_store');M.sendSystem(${id},{message_type:19,box_id:${BOX},params:{rank:1,kind:'cs_boss_daily_t92click',level:70},title:'',body:'',send_name:'Hệ thống',source:'cs_boss_rank'}).then(x=>{console.log('mail',x);process.exit(0)})`],
    { cwd: path.join(lib.WORK, "server"), encoding: "utf8", env: Object.assign({}, process.env, { PGDATABASE: "ninja_test", PGOPTIONS: "-c search_path=c" + c.slot + ",public" }) });
  const row = (lib.dbSql(c, "SELECT id, message_type, box_id, params FROM mail WHERE character_id=$1 AND message_type=19", [id]) || [])[0];
  result.check("thư loại 19 đã seed (box_id cột " + BOX + ")", !!row && Number(row.box_id) === BOX, JSON.stringify(row));

  const home = await openMod.ensureHome(c, acc, {});
  result.check("đăng nhập vào làng", home.ok, home.why || "");
  if (!home.ok) { result.summary(); process.exit(1); }
  await openMod.open(c, "home", {});   // đóng popup lạ (nạp/VIP…) nếu có
  const before = await ev(c, BAG);
  const mail = await ev(c, `(function(){ var m=null; (function w(n,d){ if(m||!n||d>4)return; if(typeof n.goEmail==='function'){m=n;return;}
    var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) w(ch[i],d+1); })(cc.director.getRunningScene(),0); if(!m) return {ok:false}; m.goEmail(); return {ok:true}; })()`);
  result.check("mở Hòm thư (goEmail của màn làng)", !!(mail && mail.ok), JSON.stringify(mail));
  await sleep(1500);
  console.log("INFO list labels: " + (await lib.labels(c)).join(" | ").slice(0, 400));
  await lib.shot(c, path.join(shots, "1_list.png"));
  // Danh sách thư chỉ vẽ tiêu đề cố định theo loại (có thể "Thông tin hệ thống"): thử từng dòng tới khi thấy chi tiết thư boss.
  let labs = [];
  for (let t = 0; t < 3 && !/Đính kèm/.test(labs.join(" ")); t += 1) {
    const rows = (await lib.findNodes(c, "")).filter((n) => n.type === "label" && /Thông tin hệ thống|Xếp hạng hàng ngày/.test(n.text)).sort((x, y) => (/Xếp hạng/.test(y.text) - /Xếp hạng/.test(x.text)) || x.y - y.y);
    for (const r of rows) {
      await act.click(c, "", { at: [r.x, r.y], label: "thư", wait: 1500 });
      labs = (await lib.labels(c)).map((x) => String(x || "").trim()).filter(Boolean);
      if (/Đính kèm/.test(labs.join(" "))) break;
      await act.click(c, "OK", { wait: 800 });   // thư khác (Chào mừng): đọc xong đóng rồi thử dòng kế
    }
    if (!/Đính kèm/.test(labs.join(" "))) await sleep(1500);
  }
  result.check("mở được chi tiết thư World Boss (có 'Đính kèm')", /Xếp hạng hàng ngày World Boss/.test(labs.join(" ")) && /Đính kèm/.test(labs.join(" ")), labs.slice(-8).join(" | "));
  await lib.shot(c, path.join(shots, "2_detail.png"));
  const shown = labs.filter((t) => /^×\d+$/.test(t)).map((t) => Number(t.slice(1)));
  result.check("đính kèm hiện đủ 3 dòng ×89 ×890 ×890000 (không 'đính kèm trống')",
    [WANT.item, WANT.stone, WANT.gold].every((v) => shown.includes(v)), "hiện " + shown.join(","));
  const claim = await act.click(c, "Nhận", { wait: 2500 });
  result.check("bấm 'Nhận'", !!claim.ok, claim.why || "");
  await lib.shot(c, path.join(shots, "3_claimed.png"));
  let after = await ev(c, BAG);
  for (let i = 0; i < 10 && after.gold === before.gold; i += 1) { await sleep(500); after = await ev(c, BAG); }
  result.check("túi tăng đúng số hiện: vàng/KC/vật phẩm 10120",
    after.gold - before.gold === WANT.gold && after.stone - before.stone === WANT.stone && after.item - before.item === WANT.item,
    "vàng +" + (after.gold - before.gold) + " KC +" + (after.stone - before.stone) + " item +" + (after.item - before.item));
  const probs = await common.problems(c);
  result.check("không lỗi console/listener", probs.length === 0, probs.slice(0, 5).join(" || "));
  const sm = result.summary(); console.log("TỔNG: " + sm.pass + " PASS, " + sm.fail + " FAIL · lỗi console " + probs.length);
  process.exit(result.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
