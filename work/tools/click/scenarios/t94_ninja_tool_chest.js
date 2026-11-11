// T94 — rương Nhẫn cụ mở qua túi (UI) "Dùng x10": 10 kết quả, đúng bể phẩm chất.
//   11030 "huyền thoại" (bể 52003 = toàn tím)  ·  11020 "cao cấp" (bể 52002 xanh nhiều/tím ít + lượt 10 bể bảo đảm 52005).
// Phẩm chất đọc từ ConfigData client (Config.ninja_tool[id].quality): 3 = xanh lá, 4 = tím (khung ảnh túi).
//   CLICK_SLOT=14 node work/tools/click/scenarios/t94_ninja_tool_chest.js --slot 14 --shots <dir>
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const fixture = require("../fixture");

const ev = async (c, js) => (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js))).value;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const QUAL = (ids) => `(function(){ return ${JSON.stringify(ids)}.map(function(i){ var t=Config.ninja_tool&&Config.ninja_tool[i]; return t?Number(t.quality):-1; }); })()`;

async function openChest(c, result, shots, tag, tileXY, titleRe) {
  const home = await openMod.open(c, "bag", {});
  result.check(tag + ": mở túi", home.ok, home.why || "");
  await sleep(1200);
  await act.click(c, "", { at: tileXY, label: "ô rương " + tag, wait: 1500 });
  const labs = (await lib.labels(c)).map((x) => String(x || "").trim()).filter(Boolean);
  result.check(tag + ": popup đúng rương", titleRe.test(labs.join(" ")), labs.filter((x) => /Rương|Có \d+/.test(x)).join(" | "));
  await lib.hookReplies(c); await lib.repliesTake(c);
  const b = await act.click(c, "Dùng x10", { wait: 3000 });
  result.check(tag + ": bấm 'Dùng x10'", !!b.ok, b.why || "");
  await lib.shot(c, path.join(shots, "result_" + tag + ".png"));
  const rs = (await lib.repliesTake(c)).filter((r) => /UseItem/.test(JSON.stringify(r).slice(0, 120)));
  const items = ((rs[0] && ((rs[0].data && rs[0].data.data) || rs[0].data || rs[0]).items) || []);
  return items;
}

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 14));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  require("fs").mkdirSync(shots, { recursive: true });
  const result = new lib.Result("t94_ninja_tool_chest");
  const acc = await fixture.build({ slot: c.slot, out: path.join(shots, "acc.json"), lv: 60, gold: 1000000, stone: 10000, vip: 3,
    guide: "done", items: "11020:10,11030:10" });
  const home = await openMod.ensureHome(c, acc, {});
  result.check("đăng nhập vào làng", home.ok, home.why || "");
  if (!home.ok) { result.summary(); process.exit(1); }

  for (const t of [
    { tag: "11030", xy: [578, 190], re: /huyền thoại/i, all4: true },
    { tag: "11020", xy: [578, 190], re: /cao cấp/i, all4: false },
  ]) {
    const items = await openChest(c, result, shots, t.tag, t.xy, t.re);
    console.log("INFO " + t.tag + " reply items: " + JSON.stringify(items).slice(0, 400));
    result.check(t.tag + ": đúng 10 kết quả", items.length === 10, "n=" + items.length);
    const q = await ev(c, QUAL(items.map((x) => Number(x.item_id))));
    const green = q.filter((x) => x === 3).length, purple = q.filter((x) => x === 4).length;
    if (t.all4) result.check(t.tag + ": toàn tím", purple === 10, "xanh " + green + " · tím " + purple + " · phẩm " + q.join(","));
    else result.check(t.tag + ": có cả xanh và tím", green >= 1 && purple >= 1 && green + purple === 10, "xanh " + green + " · tím " + purple + " · phẩm " + q.join(","));
    await openMod.open(c, "home", {});
  }
  const probs = await common.problems(c);
  result.check("không lỗi console/listener", probs.length === 0, probs.slice(0, 5).join(" || "));
  const sm = result.summary(); console.log("TỔNG: " + sm.pass + " PASS, " + sm.fail + " FAIL · lỗi console " + probs.length);
  process.exit(result.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
