// Gọi lệnh WS tới mock của job (state bằng script). usage:
//   node v1_ws.js <mockPort> <user> <pass> <serverId> <func> [jsonParams]
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../../server/node_modules/ws"));
const [port, user, pass, sid, func, paramsJson] = process.argv.slice(2);
const PORT = Number(port);
const auth = (api, args) => new Promise((res) => {
  const r = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (x) => {
    let d = ""; x.on("data", (c) => (d += c)); x.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
  });
  r.on("error", () => res(null));
  r.end(JSON.stringify(args));
});
(async () => {
  const up = await auth("signin", [user, pass]);
  if (!up || up.error) { console.log("signin lỗi: " + JSON.stringify(up)); process.exit(1); }
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  const ask = (fn, p) => new Promise((res) => {
    const on = (m) => { const x = JSON.parse(m.toString()); if (x.func_name === fn) { ws.off("message", on); res(x); } };
    ws.on("message", on); ws.send(JSON.stringify({ func_name: fn, params: p }));
    setTimeout(() => { ws.off("message", on); res({ timeout: fn }); }, 6000);
  });
  ws.on("open", async () => {
    const lg = await ask("Login", [up[0], up[1], Number(sid)]);
    console.log("Login: " + JSON.stringify(lg.data || lg.error));
    const r = await ask(func, paramsJson ? JSON.parse(paramsJson) : []);
    console.log(func + ": " + JSON.stringify(r.data || r.error));
    ws.close();
    setTimeout(() => process.exit(0), 1500);
  });
})();
