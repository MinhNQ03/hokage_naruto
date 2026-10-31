// So sánh trạng thái khởi đầu của 3 tài khoản mới liên tiếp với oracle.newAccountState()
// (TJ bước 1): phải GIỐNG HỆT nhau và khớp đặc tả work/docs/game_spec/account.md.
//   MOCK_PORT=8899 node work/tools/journey/account_start_compare.js
// Exit 0 = 3 tài khoản giống nhau và khớp spec.
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const oracle = require(path.join(__dirname, "../spec/oracle.js"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const PASSWORD = "123456";
const stamp = String(Date.now()).slice(-6);
const ACCOUNTS = [1, 2, 3].map((i) => `tj2_cmp_${i}_${stamp}`);

const auth = (api, body) =>
  fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then((r) => r.json());

async function snapshot(account) {
  const [uid, sess] = await auth("signup", [account, PASSWORD]);
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/rpc`);
  const got = {};
  let notify = null;
  ws.on("message", (raw) => {
    const pkg = JSON.parse(raw.toString());
    got[pkg.func_name] = pkg;
    if (notify) notify(pkg.func_name);
  });
  const once = (name) =>
    new Promise((res) => {
      if (got[name]) return res(got[name]);
      const t = setTimeout(() => res(null), 5000);
      notify = (n) => {
        if (n === name) {
          clearTimeout(t);
          res(got[name]);
        }
      };
    });
  const send = (name, params = []) => {
    ws.send(JSON.stringify({ func_name: name, params }));
    return once(name);
  };
  await new Promise((r) => ws.on("open", r));
  await send("Login", [uid, sess, 0]);
  const pi = (await send("PlayerInfo", [])) || {};
  const bag = (await send("BagInfo", [])) || {};
  const heros = (await send("GetHeros", [])) || {};
  const guide = (await send("GetLastGuide", [])) || {};
  const attr = (pi.data || {}).player_attr || {};
  const bagData = bag.data || {};
  const equips = {};
  for (const k of Object.keys(bagData.equip || {})) {
    const r = bagData.equip[k];
    equips[r.equip_id] = (equips[r.equip_id] || 0) + (Number(r.amount) || 0);
  }
  const items = {};
  for (const k of Object.keys(bagData.items || {})) {
    const r = bagData.items[k];
    items[r.item_id] = (items[r.item_id] || 0) + (Number(r.amount) || 0);
  }
  const state = {
    team_name: attr.team_name,
    team_lv: attr.team_lv,
    team_exp: attr.team_exp,
    vip_lv: attr.vip_lv,
    gold: attr.gold,
    stone: attr.stone,
    sp: attr.sp,
    heroes: Object.keys((heros.data || {}).heros || {}).map(Number).sort((a, b) => a - b),
    equips,
    items,
    guide: (guide.data || {}).lastGuideId,
  };
  ws.close();
  return state;
}

(async () => {
  const states = [];
  for (const acc of ACCOUNTS) states.push({ acc, state: await snapshot(acc) });
  console.log("# Trạng thái khởi đầu của 3 tài khoản mới liên tiếp (ws://127.0.0.1:" + PORT + ")");
  for (const s of states) console.log(`\n${s.acc}\n  ${JSON.stringify(s.state)}`);

  const base = JSON.stringify(states[0].state);
  let identical = true;
  for (const s of states.slice(1)) if (JSON.stringify(s.state) !== base) identical = false;

  const spec = oracle.newAccountState();
  const expect = {
    team_lv: spec.team_lv,
    team_exp: spec.team_exp,
    vip_lv: spec.vip_lv,
    gold: spec.gold,
    stone: spec.stone,
    sp: spec.sp,
    heroes: spec.heroes,
    equips: spec.equips,
    items: spec.items,
    guide: 0,
  };
  const actual = {};
  for (const k of Object.keys(expect)) actual[k] = states[0].state[k];
  const matchSpec = JSON.stringify(expect) === JSON.stringify(actual);

  console.log("\n# Kết quả");
  console.log(`${identical ? "PASS" : "FAIL"} 3 tài khoản giống hệt nhau`);
  console.log(`${matchSpec ? "PASS" : "FAIL"} khớp oracle.newAccountState() + account.md`);
  if (!matchSpec) {
    for (const k of Object.keys(expect)) {
      if (JSON.stringify(expect[k]) !== JSON.stringify(actual[k]))
        console.log(`     lệch ${k}: kỳ vọng ${JSON.stringify(expect[k])} / thực tế ${JSON.stringify(actual[k])}`);
    }
  }
  const note =
    "team_name: đặc tả account.md mục 2 muốn tên RỖNG cho tài khoản mới (client mở hộp đặt tên miễn phí); " +
    "đây không so vì giá trị do server đặt.";
  console.log("# Ghi chú: " + note);
  process.exit(identical && matchSpec ? 0 : 1);
})().catch((e) => {
  console.error("LỖI CHẠY:", (e && e.stack) || e);
  process.exit(2);
});
