// T4c: Tranh Bá "đánh lại" — GetNinjaPassData phải nói ĐÚNG độ khó nào đã thông quan.
// Trước T4c `g2.js` trả `{}` ⇒ client đọc `data["1"] == 0` (ExpeditionAgainView.js:71-84) ra `undefined == 0`
// = false ⇒ tài khoản MỚI chọn được cả độ khó 3 "Tra tấn" dù chưa qua độ khó nào (tranh_ba.md:190).
// Nay: tài khoản mới = {"1":0,"2":0}; thắng đủ 15 đợt (MAX_WAVE) của độ khó 1 → {"1":1,"2":0}.
//   MOCK_PORT=8910 node work/tools/tests/t4c_ninja_pass.js
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const MAX_WAVE = 15; // zz_modes.js MAX_WAVE
const ACC = "t4c_pass_" + String(Date.now()).slice(-7);
const PASSWORD = "123456";

function auth(api, body) {
  return fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }).then((r) => r.json());
}

(async () => {
  const [uid, sess] = await auth("signup", [ACC, PASSWORD]);
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/rpc`);
  const waiting = {};
  ws.on("message", (raw) => {
    const pkg = JSON.parse(raw.toString());
    if (pkg.push) return;
    if (waiting[pkg.func_name]) { const fn = waiting[pkg.func_name]; delete waiting[pkg.func_name]; fn(pkg); }
  });
  await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); });
  const send = (name, params = []) => new Promise((res) => {
    const t = setTimeout(() => { delete waiting[name]; res({ func_name: name, timeout: true }); }, 8000);
    waiting[name] = (p) => { clearTimeout(t); res(p); };
    ws.send(JSON.stringify({ func_name: name, params }));
  });
  const data = async (name, params = []) => {
    const r = await send(name, params);
    if (r.timeout || r.error) throw new Error(name + ": " + (r.timeout ? "timeout" : JSON.stringify(r.error)));
    return r.data || {};
  };
  const fails = [];
  const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails.push(msg); };

  const login = await send("Login", [uid, sess, 0]);
  check(!login.error, "Login tài khoản mới");

  // 1. Tài khoản mới: chưa thông quan độ khó nào → cả 2 khoá = 0 (client chặn độ khó 2/3).
  let pass = await data("GetNinjaPassData", []);
  check(Number(pass["1"]) === 0 && Number(pass["2"]) === 0,
    "tài khoản mới GetNinjaPassData = " + JSON.stringify(pass) + " (kỳ vọng {\"1\":0,\"2\":0})");
  check("1" in pass && "2" in pass, "reply có đủ 2 khoá số (client đọc data[\"1\"], data[\"2\"])");

  // 2. Thắng đủ MAX_WAVE đợt của độ khó 1 → thông quan độ khó 1.
  let info = await data("NinjaFightInfo", []);
  check(Number(info.ninjaFight.difficult) === 1, "độ khó hiện tại = 1 (" + info.ninjaFight.difficult + ")");
  // Client gửi ĐÚNG 2 tham số: `[{heroId: {...}}, hire_key]` (ExpeditionEmbattleView.js:718-724). Tham số
  // thứ hai là `hire_key` lính bang hội (#135, J62); test cũ gửi [60001, 1, ""] nên `1` bị hiểu là hire_key
  // ⇒ server từ chối 43003 "không có trong trại lính". Không thuê lính thì gửi "" như client.
  const heroMap = (await data("GetHeros", [])).heros || {};
  const heroId = Number(Object.keys(heroMap)[0]) || 10070;
  const army = {};
  army[heroId] = { id: heroId, hp: 100000, power: 1000 };
  for (let wave = 1; wave <= MAX_WAVE; wave++) {
    const bf = await data("BeforeNinjaFight", [army, ""]);
    if (!bf.sign) { check(false, "BeforeNinjaFight đợt " + wave + " không trả sign"); break; }
    await data("AfterNinjaFight", [bf.sign, 1]);
  }
  pass = await data("GetNinjaPassData", []);
  check(Number(pass["1"]) === 1, "thắng 15 đợt độ khó 1 → data[\"1\"] = " + pass["1"] + " (kỳ vọng 1)");
  check(Number(pass["2"]) === 0, "chưa qua độ khó 2 → data[\"2\"] = " + pass["2"] + " (kỳ vọng 0)");

  // 3. Sang độ khó 2. J167: SetNinjaFightDifficult chỉ được GIẢM (1 ≤ d < đang chơi) — client chỉ gọi nó ở
  // nút "giảm độ khó" (ExpeditionMain.js:683 toLowerDifficulty gửi độ khó-1); TĂNG độ khó phải đi qua
  // "Bắt đầu lại" (ExpeditionAgainView.js:71-84 gửi ResetNinjaFight[độ khó đích]) và tốn 1 lượt/ngày.
  info = await data("ResetNinjaFight", [2]);
  check(Number(info.ninjaFight.difficult) === 2, "ResetNinjaFight [2] → độ khó 2 (" + info.ninjaFight.difficult + ")");
  pass = await data("GetNinjaPassData", []);
  check(Number(pass["1"]) === 1 && Number(pass["2"]) === 0,
    "đang ở độ khó 2: " + JSON.stringify(pass) + " (kỳ vọng {\"1\":1,\"2\":0})");

  ws.close();
  console.log(fails.length ? "KẾT QUẢ: FAIL " + fails.length : "KẾT QUẢ: PASS");
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error("t4c_ninja_pass lỗi: " + ((e && e.message) || e)); process.exit(1); });
