// Smoke test of the login chain against the local mock backend:
// HTTP /auth signup -> WS Login -> GetLastGuide -> PlayerInfo -> Time. Prints OK/FAIL per step.
// usage: MOCK_PORT=8898 node ws_login_test.js
const path = require("path");
const WebSocket = require(path.join(__dirname, "../server/node_modules/ws"));

const PORT = process.env.MOCK_PORT || 8899;
const account = "smoke_" + Date.now();
const password = "secret123";

function post(api, params) {
  return fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(params),
  }).then((r) => r.json());
}

function fail(msg) { console.log("ERR " + msg); process.exit(1); }

(async () => {
  const up = await post("signup", [account, password]);
  if (!Array.isArray(up) || up.length !== 2) return fail("signup " + JSON.stringify(up));
  const [userId, session] = up;

  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/rpc`);
  const chain = ["Login", "GetLastGuide", "PlayerInfo", "Time"];
  let done = 0;
  const step = (name, params) => new Promise((resolve) => {
    const onMsg = (raw) => {
      const pkg = JSON.parse(raw.toString());
      if (pkg.func_name !== name) return; // skip pushes (Hero/Item/...) sent before the reply
      ws.removeListener("message", onMsg);
      const ok = !pkg.error && pkg.data !== undefined;
      console.log((ok ? "OK   " : "FAIL ") + name + " " + JSON.stringify(pkg.data).slice(0, 90));
      resolve(ok);
    };
    ws.on("message", onMsg);
    ws.send(JSON.stringify({ func_name: name, params }));
  });
  ws.on("open", async () => {
    try {
      for (const [name, params] of [["Login", [userId, session, 1]], ["GetLastGuide", []], ["PlayerInfo", []], ["Time", []]]) {
        await step(name, params);
      }
      console.log("chain complete");
      process.exit(0);
    } catch (e) { fail(e.message); }
  });
  ws.on("error", (e) => fail(e.message));
  setTimeout(() => fail("timeout at " + chain[done]), 6000);
})();
