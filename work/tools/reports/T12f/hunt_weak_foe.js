// Buổi chơi thật: bấm "Đổi" như người chơi cho tới khi danh sách hiện đối thủ YẾU đã biết (hạng 1954 =
// tài khoản test còn 1 ninja Lv1), rồi bấm "Khiêu chiến" ô đó và vào trận — để thấy THẮNG ⇒ đổi hạng.
//   node work/tools/reports/T12f/hunt_weak_foe.js <playerPort> <rankMuon> [soLanDoiToiDa]
const P = "http://127.0.0.1:" + Number(process.argv[2] || 9340);
const TARGETS = String(process.argv[3] || "1954").split(",").map(Number);
const MAX = Number(process.argv[4] || 260);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (p) => (await fetch(P + p)).json();
const FOES = '(function(){var out=[];function walk(n,d){ if(!n||d>8) return; try{ if(n._foeData && n._foeData.length){ out.push(n._foeData.map(function(v){return [v.rank, v.fighter_id];})); } }catch(e){} var ch=n.getChildren? n.getChildren():[]; for(var i=0;i<ch.length;i++) walk(ch[i], d+1);} walk(cc.director.getRunningScene(),0); return JSON.stringify(out);})()';
(async () => {
  for (let i = 0; i < MAX; i++) {
    await get("/click?x=204&y=554");
    await sleep(320);
    const r = await get("/eval?js=" + encodeURIComponent(FOES));
    let list = [];
    try { list = JSON.parse(r.value || "[]")[0] || []; } catch (e) { list = []; }
    const idx = list.findIndex((x) => TARGETS.includes(Number(x[0])));
    if (idx >= 0) {
      console.log("lần Đổi #" + (i + 1) + ": thấy hạng " + list[idx][0] + " (fighter_id " + list[idx][1] + ") ở ô " + (idx + 1));
      const ui = await get("/ui?q=");
      const btns = ui.nodes.filter((n) => n.text === "Khiêu chiến").sort((a, b) => a.x - b.x);
      if (!btns[idx]) { console.log("FAIL không thấy nút Khiêu chiến ô " + (idx + 1)); process.exit(1); }
      await get("/click?x=" + Math.round(btns[idx].x) + "&y=" + Math.round(btns[idx].y));
      console.log("đã bấm Khiêu chiến ô " + (idx + 1) + " (" + btns[idx].x + "," + btns[idx].y + ")");
      process.exit(0);
    }
    if (i % 20 === 19) console.log("... đã Đổi " + (i + 1) + " lần, danh sách hiện tại: " + list.map((x) => x[0]).join("/"));
  }
  console.log("FAIL Đổi " + MAX + " lần không thấy hạng nào trong " + TARGETS.join("/"));
  process.exit(1);
})();
