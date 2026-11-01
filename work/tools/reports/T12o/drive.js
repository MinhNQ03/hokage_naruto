// J40B — điều khiển Chrome 9348 bằng bộ điều hướng có sẵn (work/tools/screen_nav.js):
// click thật, đọc /ui, đóng màn, mở toà nhà trong làng. Không gọi JS của game để HÀNH ĐỘNG.
//   node drive.js home | open <nhãn toà nhà> | click <nhãn> | ui [lọc] | shot <file> | log | wait <ms>
const path = require("path");
const { makeNav, openFromHome, wait } = require("../../screen_nav");

const PORT = Number(process.env.T12O_PLAYER_PORT || 9348);
const DIR = path.join(__dirname, "logs");
const nav = makeNav(PORT, DIR);
const [cmd, ...rest] = process.argv.slice(2);

(async () => {
  if (cmd === "home") {
    console.log("home:", await nav.backHome());
  } else if (cmd === "open") {
    console.log("open:", JSON.stringify(await openFromHome(nav, rest[0])));
  } else if (cmd === "click") {
    const nodes = await nav.ui(rest[0]);
    const hit = nodes.find((n) => n.type === "label" && (n.text || "").trim() === rest[0]) || nodes[0];
    if (!hit) { console.log("không thấy nhãn " + rest[0]); process.exit(2); }
    const dy = Number(rest[1] || 0);
    await nav.click(hit.x, hit.y + dy);
    console.log("clicked " + hit.text + " @ " + hit.x + "," + (hit.y + dy));
  } else if (cmd === "clickat") {
    await nav.click(Number(rest[0]), Number(rest[1]));
    console.log("clicked " + rest[0] + "," + rest[1]);
  } else if (cmd === "ui") {
    const nodes = await nav.ui(rest[0] || "");
    for (const n of nodes) {
      const t = n.text || "";
      if (t.trim() && (n.type === "label" || n.type === "button" || n.type === "editbox")) {
        console.log(n.type + " | " + t + " | " + n.x + "," + n.y + " | " + n.w + "x" + n.h);
      }
    }
  } else if (cmd === "where") {
    console.log("where:", await nav.where());
  } else if (cmd === "shot") {
    await nav.get("/shot?path=" + encodeURIComponent(path.resolve(rest[0])));
    console.log("shot " + rest[0]);
  } else if (cmd === "log") {
    console.log(await nav.get("/log"));
  } else if (cmd === "wait") {
    await wait(Number(rest[0] || 1000));
  } else {
    console.log("lệnh lạ: " + cmd);
  }
  process.exit(0);
})().catch((e) => { console.error("LỖI", e.message); process.exit(1); });
