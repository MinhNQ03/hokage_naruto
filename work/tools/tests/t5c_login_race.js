// T5c hồi quy: người chơi RỚT MẠNG rồi vào lại ngay không được thấy state CŨ.
//
// Lỗi gốc (bắt được khi chạy tải 90 bot): mỗi nhân vật có hàng đợi ghi riêng, nhưng Login lại đọc
// Postgres ngay. Phiên trước vừa trả lời "dùng 1 sách EXP" (state trong RAM đã đổi, ghi còn đang
// chạy) → socket đóng đột ngột → Login mới đọc DB (chưa có bản ghi) → trả lại túi CŨ. Hậu quả: ví/túi
// của người chơi và ledger lệch nhau (ledger nói đã dùng 2 sách, túi chỉ mất 1).
// Sửa: index.js handleLogin chờ persist.idleFor(characterId) trước khi nạp nhân vật.
//
// Test: nhiều đợt, mỗi đợt vài bot cùng lúc — bot gửi lệnh đổi túi, nhận trả lời, ĐÓNG SOCKET ĐỘT NGỘT
// rồi Login lại NGAY (dùng lại session, không qua /auth) và so túi với thứ nó vừa được trả lời.
// In PASS/FAIL, exit code ≠ 0 khi còn lệch.
const path = require("path");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const ROUNDS = Number(process.env.T5C_ROUNDS || 12);
const PER_ROUND = Number(process.env.T5C_BOTS || 4);
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}

// Một kết nối: gửi lệnh tuần tự, trả về lời đáp của lệnh vừa gửi.
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT + "/rpc");
  let pending = null;
  ws.on("message", (raw) => {
    const pkg = JSON.parse(raw.toString());
    if (["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool"].includes(pkg.func_name)) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  ws.on("error", () => {});
  const ask = (fn, params) => new Promise((res) => {
    const t = setTimeout(() => { pending = null; res({ timeout: true }); }, 8000);
    pending = (pkg) => { clearTimeout(t); res(pkg); };
    ws.send(JSON.stringify({ func_name: fn, params }));
  });
  return new Promise((r) => ws.on("open", () => r({ ws, ask })));
}

// Túi dưới dạng {itemId: amount} từ reply BagInfo.
function bagOf(reply) {
  const out = {};
  const items = (reply && reply.data && reply.data.items) || {};
  for (const v of Object.values(items)) if (v && v.amount !== undefined) out[Number(v.item_id)] = Number(v.amount);
  return out;
}

(async () => {
  const stamp = Date.now();
  const pw = "pw" + stamp;
  // Tài khoản + session dùng cho cả vòng (Login lại dùng lại session → nhanh, đúng lúc ghi còn đang chạy).
  const accs = [];
  for (let i = 0; i < PER_ROUND; i++) accs.push(await auth("signup", ["t5crace_" + stamp + "_" + i, pw]));
  check(accs.every((a) => Array.isArray(a) && a.length === 2), "tạo " + PER_ROUND + " tài khoản");

  let mismatches = 0, rounds = 0;
  for (let round = 0; round < ROUNDS; round++) {
    rounds += 1;
    const socks = [];
    for (const a of accs) {
      const s = await connect();
      const login = await s.ask("Login", [a[0], a[1], 1]);
      if (!login.data || !login.data.player_id) { s.ws.close(); continue; }
      socks.push({ sock: s, acc: a, id: Number(login.data.player_id) });
    }
    if (!socks.length) continue;

    // Mỗi bot đổi túi bằng lệnh thật rồi ghi lại đúng thứ server vừa trả lời.
    const expected = [];
    for (const b of socks) {
      const bag0 = bagOf(await b.sock.ask("BagInfo", []));
      // Rương Thiên Đường (gold) luôn cho vật phẩm; BuyBox là lệnh ghi state.
      const bought = await b.sock.ask("BuyBox", [1, 1]);
      const useBook = Object.keys(bag0).find((id) => Number(id) === 10010 || Number(id) === 10020);
      let used = null;
      if (useBook) used = await b.sock.ask("UseItem", [Number(useBook), 10020, 1]);
      // Chốt kỳ vọng: túi của lời đáp BagInfo + vật phẩm rương vừa nhận − sách vừa dùng.
      const want = Object.assign({}, bag0);
      // Reply của rương trộn loại phần thưởng; state.grant() xếp 1/6/7 = VẬT PHẨM, 2 = trang bị,
      // 3 = ninja, 4/5 = vàng/KC... Túi BagInfo chỉ có vật phẩm, nên chỉ cộng 1/6/7.
      for (const it of ((bought.data && bought.data.items) || [])) {
        if (!it || !it.item_id || [1, 6, 7].indexOf(Number(it.type)) < 0) continue;
        want[Number(it.item_id)] = (want[Number(it.item_id)] || 0) + Number(it.amount || 1);
      }
      if (used && used.data && used.data.item) want[Number(used.data.item.item_id)] = Number(used.data.item.amount);
      expected.push({ b, want, bag0, bought, used, got: null });
    }

    // Đóng ĐỘT NGỘT ngay sau khi trả lời, rồi Login lại NGAY (không chờ ghi xong).
    for (const b of socks) b.sock.ws.terminate();
    const back = [];
    for (const e of expected) {
      const s = await connect();
      const login = await s.ask("Login", [e.b.acc[0], e.b.acc[1], 1]);
      if (!login.data || !login.data.player_id) { s.ws.close(); continue; }
      const bag = bagOf(await s.ask("BagInfo", []));
      const got = {};
      for (const [k, v] of Object.entries(bag)) if (v) got[k] = v;
      const want = {};
      for (const [k, v] of Object.entries(e.want)) if (v) want[k] = v;
      const ids = new Set(Object.keys(want).concat(Object.keys(got)));
      const bad = Array.from(ids).filter((id) => (want[id] || 0) !== (got[id] || 0));
      if (bad.length) {
        mismatches += 1;
        console.log("FAIL  round " + round + " nhân vật " + e.b.id + ": túi sau khi vào lại khác lời đáp — " +
          bad.slice(0, 4).map((id) => "item " + id + " chờ " + (want[id] || 0) + " thấy " + (got[id] || 0)).join(", "));
        console.log("      bag0=" + JSON.stringify(e.bag0) + " bought=" + JSON.stringify(e.bought).slice(0, 220) +
          " used=" + JSON.stringify(e.used).slice(0, 160) + " got=" + JSON.stringify(got));
      }
      back.push(s);
      s.ws.close();
    }
    await sleep(120);
  }

  check(mismatches === 0, "không mất dữ liệu đã trả lời thành công sau " + rounds + " đợt rớt mạng/đăng nhập lại (" + mismatches + " lệch)");
  console.log(fails ? "T5C LOGIN RACE: FAIL (" + fails + ")" : "T5C LOGIN RACE: PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("CRASH " + (e && e.stack || e)); process.exit(2); });
