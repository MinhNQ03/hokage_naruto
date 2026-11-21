// J365 check 2: shop Lục Đạo — đã làm mới 50 lần (WS), bấm thật "Làm mới" ⇒ hộp xác nhận 250 (lần 51) rồi 255 (lần 52), KC trừ đúng; lần 101 bị từ chối.
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "logs", String(c.slot))));
  const result = new lib.Result("j365_liudao_refresh");
  const acc = await require("../fixture").build({ slot: c.slot, out: path.join(shots, "acc_ld.json"), lv: 60, gold: 1000000, stone: 500000, vip: 8, guide: "done" });
  const L = await lib.wsLogin(c, acc);
  const ask = (fn, p) => L.conn.ask(fn, p);
  const stone = async () => Number((await ask("PlayerInfo", [])).data.player_attr.stone);
  const s0 = await stone(); let bad = 0;
  for (let i = 0; i < 50; i++) { const r = await ask("BuyGoods2", [6001]); if (r.error || r.timeout) { bad++; console.log("buy " + i + " " + JSON.stringify(r.error || r).slice(0, 120)); break; } }
  const s50 = await stone();
  console.log("50 buys: stone " + s0 + " -> " + s50 + " (spent " + (s0 - s50) + ")");
  result.check("50 lần mua WS không lỗi", bad === 0);
  L.conn.close();
  const home = await openMod.ensureHome(c, acc, {});
  result.check("vào làng", home.ok, home.why);
  const r = await openMod.open(c, "shop:ninja", {});
  result.check("mở shop", r.ok, r.how);
  await lib.sleep(1500);
  const t = await act.click(c, "Lục Đạo", { byLabel: true, wait: 2500 });
  console.log("tab: " + t.ok + " " + (t.toasts || []).join("/"));
  await lib.hookReplies(c);
  const hud = async () => common.hudNumber(c, ...common.HUD_STONE);
  const run = async (expectPrice, tag) => {
    const h0 = await hud();
    const b = await act.click(c, "Làm mới", { wait: 1500, shot: path.join(shots, "j365_ld_" + tag + ".jpg") });
    const lb = await common.labels(c);
    const dlg = lb.filter((x) => /KC|Kim|kim|tốn|Tốn|Làm mới|\d{3}/.test(x) && x.length > 6);
    console.log("DIALOG[" + tag + "] " + dlg.join(" | ").slice(0, 300));
    result.check("hộp xác nhận (" + tag + ") có giá " + expectPrice, dlg.some((x) => new RegExp("\\b" + expectPrice + "\\b").test(x)), dlg.join(" | ").slice(0, 160));
    const ok = await act.click(c, "OK", { wait: 2500 });
    const rep = JSON.stringify(await lib.repliesTake(c));
    await lib.sleep(800);
    const h1 = await hud();
    console.log("HUD KC " + h0 + " -> " + h1 + " | replies " + rep.slice(0, 160));
    result.check("KC giảm " + expectPrice + " (" + tag + ")", h0 !== null && h1 !== null && h0 - h1 === expectPrice, h0 + "->" + h1);
  };
  await run(250, "51st");
  await run(255, "52nd");
  const probs = await common.problems(c);
  result.check("không lỗi JS", probs.length === 0, probs.slice(0, 3).join(" | "));
  await openMod.closeAll(c);
  // 101st: đưa về 100 lần bằng WS rồi thử thêm
  const L2 = await lib.wsLogin(c, acc);
  const ask2 = (fn, p) => L2.conn.ask(fn, p);
  let n = 52, last = null;
  for (; n < 101; n++) { last = await ask2("BuyGoods2", [6001]); if (last.error) break; }
  console.log("stopped at buy #" + (n + 1) + " err=" + JSON.stringify(last && last.error));
  result.check("lần mua thứ 101 bị từ chối (sau 100 lần OK)", n === 100 && !!(last && last.error), "n=" + n + " " + JSON.stringify(last && last.error));
  L2.conn.close();
  const s = result.summary(); process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
