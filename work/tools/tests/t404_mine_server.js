// J404 — Tìm/Cướp cứ điểm KHÔNG được vượt server (lỗi nặng 24/11: người chơi server 1 id 21 tìm ra
// cứ điểm của id 152 server 2; prod: id 159 sv2 đã bị id 38 sv1 cướp 3 lần). Nguyên nhân: sổ mỏ chung
// pending_edits.mines là MỘT sổ toàn cục, allMines không lọc server. Các server tách hẳn (chưa có gộp).
// Chạy: MOCK_PORT=… PGDATABASE=ninja_test PGOPTIONS="-c search_path=…" node work/tools/tests/t404_mine_server.js
const path = require("path");
const http = require("http");
const WSC = require("../ws_client");
const PORT = Number(process.env.MOCK_PORT || 8899);
const URL = "ws://127.0.0.1:" + PORT + "/rpc";
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const D = (r) => (r && r.data) || {};
function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}
async function account(tag, sv) {
  const stamp = Date.now() + Math.floor(Math.random() * 1000);
  const up = await auth("signup", ["t404_" + tag + "_" + stamp, "pw" + stamp]);
  const sock = await WSC.connect(URL, { defaultTimeoutMs: 5000 });
  const login = await sock.ask("Login", [up[0], up[1], sv]);
  await sock.ask("PlayerInfo", []);
  const heroes = Object.keys(D(await sock.ask("GetHeros", [])).heros || {}).map(Number).filter(Boolean);
  return { sock, id: Number(D(login).player_id) || 0, heroes };
}
// player_id gốc của mỏ thật / bóng (bóng: -(pid*10+k)).
const ownerOf = (t) => { const p = Number(t.player_id) || 0; return p > 0 ? p : Math.floor(-p / 10); };

(async () => {
  const A = await account("a", 1), C = await account("c", 1), B = await account("b", 2);
  for (const x of [A, B, C]) {
    await x.sock.ask("DailyInfo", []);
    const t = D(await x.sock.ask("DugTreasure", [1, String(x.heroes[0])])).treasure || {};
    check(!!t.id, "nhân vật " + x.id + " chiếm được mỏ");
  }
  const sv1 = new Set([A.id, C.id]), sv2 = new Set([B.id]);
  const scan = async (who, foreign, same) => {
    let cross = 0, hitSame = 0;
    for (let i = 0; i < 30; i += 1) {
      const t = D(await who.sock.ask("SearchTreasure", [])).treasure || {};
      const o = ownerOf(t);
      if (foreign.has(o)) cross += 1;
      if (same.has(o)) hitSame += 1;
    }
    return { cross, hitSame };
  };
  const rB = await scan(B, sv1, new Set());
  check(rB.cross === 0, "server 2 tìm 30 lần: KHÔNG ra mỏ/bóng của server 1 (ra " + rB.cross + ")");
  const rA = await scan(A, sv2, new Set([C.id]));
  check(rA.cross === 0, "server 1 tìm 30 lần: KHÔNG ra mỏ/bóng của server 2 (ra " + rA.cross + ")");
  check(rA.hitSame > 0, "server 1 vẫn tìm ra mỏ người cùng server (" + rA.hitSame + " lần)");
  for (const x of [A, B, C]) x.sock.close();
  console.log(fails ? "t404: " + fails + " FAIL" : "t404: ALL PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  lỗi: " + e.stack); process.exit(1); });
