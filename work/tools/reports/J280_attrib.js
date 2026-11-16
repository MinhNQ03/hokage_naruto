// Do tạm: tách chi phí FPS khi cuộn túi (clipping vs. vẽ lại ô). Không phải test chính thức.
const lib = require("/home/minhnq03/Downloads/ninja-worktrees/j280/work/tools/click/lib.js");
(async () => {
  const c = lib.cfg(9);
  const ev = async (js) => {
    const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js), 60000);
    if (r && r.error) throw new Error(r.error);
    return r.value;
  };
  const drag = async (x1, y1, x2, y2) => {
    await lib.getJson("http://127.0.0.1:" + c.player + "/drag?x1=" + x1 + "&y1=" + y1 + "&x2=" + x2 + "&y2=" + y2, 30000);
  };
  const r = await ev("window.__j280.scrollRect()");
  const cx = Math.round((r.x1 + r.x2) / 2), cy = Math.round((r.y1 + r.y2) / 2);
  const measure = async (label) => {
    await ev("window.__j280.scrollTo(20)");
    await lib.sleep(300);
    await ev("window.__j280.fpsStart()");
    for (let i = 0; i < 3; i++) { await drag(cx, cy + 130, cx, cy - 130); await lib.sleep(150); }
    const f = await ev("window.__j280.fpsStop()");
    console.log(label, JSON.stringify(f));
  };
  await ev("window.__j280.layer.__showCells = window.__j280.layer.showCells");
  await measure("A as-is (clip+refill):");
  await ev("window.__j280.layer.showCells = function(){}");
  await measure("C no refill, clip on:");
  await ev("window.__j280.layer._cells.forEach(function(x){ x.clipper.setVisible(false); })");
  await measure("D no refill, no clip:");
  await ev("window.__j280.layer.showCells = window.__j280.layer.__showCells");
  await measure("B refill on, no clip:");
  await ev("window.__j280.layer._cells.forEach(function(x){ x.clipper.setVisible(true); })");
  process.exit(0);
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
