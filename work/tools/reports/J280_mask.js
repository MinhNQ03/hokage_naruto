// Do tạm: xem mask cắt và ảnh đáy của ô hồn/mảnh (kích thước + alpha) để biết có cách vẽ rẻ hơn mà GIỐNG HỆT.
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
    for (var i = 0; i < L._cellUsed; i++) {
      var cc0 = L._cells[i];
      if (!cc0.clip.isVisible()) continue;
      var st = cc0.clipper.getStencil ? cc0.clipper.getStencil() : cc0.clipper._stencil;
      var b = cc0.clipBottom, tr = st.getTextureRect(), br = b.getTextureRect();
      out.push({mask:[st.width, st.height], maskRect:[tr.x, tr.y, tr.width, tr.height],
                bottom:[b.width, b.height], bottomRect:[br.x, br.y, br.width, br.height],
                clipW:[cc0.clipper.width, cc0.clipper.height], clipPos:[cc0.clipper.x, cc0.clipper.y]});
      if (out.length >= 3) break;
    }
    return out;
  }catch(e){ return {err:String(e)}; } })()`;
  const info = await ev(JS);
  console.log("cells:", JSON.stringify(info));

  // Đọc alpha của mask trong atlas: vẽ đúng vùng rect ra canvas rồi soi 4 góc + viền.
  const ALPHA = `(function(){ try{
    var L = window.__j280.layer, cc0 = null;
    for (var i = 0; i < L._cellUsed; i++) { if (L._cells[i].clip.isVisible()) { cc0 = L._cells[i]; break; } }
    if (!cc0) return {err:"khong co o cat"};
    var st = cc0.clipper.getStencil ? cc0.clipper.getStencil() : cc0.clipper._stencil;
    var t = st.getTexture(), el = t.getHtmlElementObj ? t.getHtmlElementObj() : t._htmlElement;
    var tr = st.getTextureRect();
    var w = Math.round(tr.width), h = Math.round(tr.height);
    var cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    var cx = cv.getContext("2d");
    cx.drawImage(el, Math.round(tr.x), Math.round(tr.y), w, h, 0, 0, w, h);
    var d = cx.getImageData(0, 0, w, h).data;
    function A(x, y){ return d[(y * w + x) * 4 + 3]; }
    var minA = 255, transp = 0;
    for (var k = 3; k < d.length; k += 4) { if (d[k] < minA) minA = d[k]; if (d[k] === 0) transp++; }
    return {w:w, h:h, minA:minA, transp:transp, total:w*h, c00:A(0,0), c11:A(1,1),
            c22:A(2,2), center:A(w>>1, h>>1), topMid:A(w>>1, 1), leftMid:A(1, h>>1)};
  }catch(e){ return {err:String(e)}; } })()`;
  console.log("mask alpha:", JSON.stringify(await ev(ALPHA)));
  process.exit(0);
})().catch((e) => { console.error("ERR", e.message); process.exit(1); });
