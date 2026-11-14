// T208 (J208) — chẩn đoán khung động từ client thật: WS thật tới mock, gửi ClientDiag 21 lần
// ⇒ cả 21 lần KHÔNG lỗi (client cũ/đang lỗi không bị ảnh hưởng), server chỉ ghi log "[diag] " 20 lần/giờ/người,
// lần thứ 21 bị bỏ im lặng; dòng log có pid + đủ payload; KHÔNG ghi DB.
// Chạy: PGDATABASE=ninja_test node work/tools/tests/t208_client_diag.js
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T208_SCHEMA || PORTS.schema("t208diag");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness } = require("../t7b_harness");
const WSC = require("../ws_client");

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(83, "T208_MOCK_PORT") });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await H.prepare();
  await H.startMock();
  const user = "t208_" + Date.now().toString(36);
  const pass = "t208-test-1234";
  const reg = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) })).json();
  const ws = await WSC.connect("ws://127.0.0.1:" + H.mockPort + "/rpc?sid=0", { defaultTimeoutMs: 20000 });
  const login = await ws.ask("Login", [Number(reg[0]), reg[1], 0]);
  H.check("đăng nhập được", !!(login.data && login.data.player_id), JSON.stringify(login.error || {}).slice(0, 90));

  const params = { k: "lb", native: true, tagged: 3, active: 2, pending: 1, running_frames: 2, errs: ["Invalid Native Object"], ver: "1.0.7" };
  let ok = 0, bad = 0;
  for (let i = 0; i < 21; i += 1) {
    const r = await ws.ask("ClientDiag", params, 8000);
    if (!r.error && !r.timeout) ok += 1; else bad += 1;
  }
  H.check("cả 21 lần gửi đều có reply ok (lần 21 bị bỏ vẫn trả {})", ok === 21, "ok=" + ok + " lỗi/timeout=" + bad);
  await sleep(700);
  const logs = H.mockSvc ? H.mockSvc.logs.join("") : "";
  const n = logs.split("[diag]").length - 1;
  H.check("chỉ ghi [diag] đúng 20 lần trong 1 giờ (lần 21 bỏ im lặng)", n === 20, "số dòng=" + n);
  const line = logs.split("\n").filter((l) => l.indexOf("[diag]") >= 0)[0] || "";
  H.check("dòng log có pid + k + running_frames đúng tầng",
    line.indexOf('{"pid":') > 0 && line.indexOf('"k":"lb"') > 0 && line.indexOf('"running_frames":2') > 0 && line.indexOf('"0":') < 0,
    line.slice(0, 150));
  ws.close();
  await H.stopMock();
  console.log(H.fail ? "KẾT QUẢ: " + H.fail + " FAIL" : "KẾT QUẢ: tất cả PASS (" + H.pass + ")");
  process.exit(H.fail ? 1 : 0);
})().catch(async (e) => {
  console.log("FAIL  ngoại lệ: " + (e && e.message ? e.message : e));
  try { await H.stopMock(); } catch (e2) { /* đã tắt */ }
  process.exit(1);
});
