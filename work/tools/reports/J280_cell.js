// Do tạm: soi cấu trúc 1 ô hồn (con của clip/clipper, kích thước từng node).
const lib = require("/home/minhnq03/Downloads/ninja-worktrees/j280/work/tools/click/lib.js");
(async () => {
  const c = lib.cfg(9);
  const ev = async (js) => {
    const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(js), 60000);
    if (r && r.error) throw new Error(r.error);
    return r.value;
  };
  const JS = `(function(){ try{
    var L = window.__j280.layer, out = [];
    for (var i = 0; i < L._cellUsed && out.length < 2; i++) {
      var ce = L._cells[i];
      if (!ce.clip.isVisible()) continue;
      function desc(n){ return {cls: n.constructor && n.constructor.name, w: Math.round(n.width || 0), h: Math.round(n.height || 0),
        x: +n.x.toFixed(1), y: +n.y.toFixed(1), vis: n.isVisible ? n.isVisible() : null, kids: n.getChildren().length}; }
      out.push({root: desc(ce.root), btn: desc(ce.btn), clip: desc(ce.clip),
        clipKids: ce.clip.getChildren().map(desc),
        clipper: desc(ce.clipper), clipperKids: ce.clipper.getChildren().map(desc),
        bottom: desc(ce.clipBottom), top: ce.clipTop ? desc(ce.clipTop) : null,
        badge: desc(ce.badge), label: {text: ce.label.getString()}});
    }
    return out;
  }catch(e){ return {err:String(e)}; } })()`;
  console.log(JSON.stringify(await ev(JS), null, 1));
  process.exit(0);
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
