// T13a — HỢP ĐỒNG của client WebSocket dùng chung (work/tools/ws_client.js).
//
// LOẠI LỖI (T3q5, "báo lỗi sai"; chỉ đỏ khi máy tải nặng): test/tool khớp reply theo THỨ TỰ (một slot
// `pending` cho lệnh đang chờ) nên reply tới muộn của lệnh TRƯỚC bị lệnh SAU nhận nhầm, và push của
// server (PlayerAttr/Item/Goods2Crit…) chiếm luôn slot. Loại lỗi này KHÔNG tái hiện được khi máy rảnh
// ⇒ phải kiểm HỢP ĐỒNG của client bằng một server WebSocket giả ở trong tiến trình (không cần mock):
//   1. reply khớp theo `func_name`, không phải "gói kế tiếp";
//   2. push (không ai chờ tên đó) bị BỎ QUA, không giao cho lệnh nào;
//   3. hai lệnh CÙNG tên đang bay: mỗi lệnh nhận reply của mình (hàng đợi FIFO theo tên);
//   4. timeout trả `{timeout:true, func_name}` rõ ràng, và reply MUỘN của lệnh đã timeout bị LOẠI —
//      không rơi vào lệnh cùng tên gửi sau;
//   5. `packets`/`pushes` giữ lại gói để test đọc push.
// ĐỐI CHỨNG ÂM: cùng kịch bản (4) chạy bằng một client "kiểu cũ" (một slot pending) viết ngay trong
// test này ⇒ nó PHẢI nhận nhầm; nếu nó không nhận nhầm thì phép kiểm (4) là vô nghĩa.
//
// Cổng: listen(0) = cổng trống do hệ điều hành cấp (không đụng dải cổng của job khác).
const path = require("path");
const { WebSocketServer } = require(path.join(__dirname, "../../server/node_modules/ws"));
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const WSC = require("../ws_client");

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Server giả: mỗi lệnh trả lời SAU `delay` ms (params[1]) để dựng cảnh "reply tới sai thứ tự".
function startServer() {
  const wss = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  wss.on("connection", (ws) => {
    ws.on("message", (raw) => {
      const pkg = JSON.parse(raw.toString());
      const name = pkg.func_name;
      const mark = pkg.params && pkg.params[0];
      const delay = Number((pkg.params && pkg.params[1]) || 0);
      if (name === "Pushy") {
        // Server đẩy push TRƯỚC reply (đúng thứ tự client game cần, vd Goods2Crit trước BuyGoods2).
        ws.send(JSON.stringify({ func_name: "PlayerAttr", data: { gold: 1 } }));
        setTimeout(() => ws.send(JSON.stringify({ func_name: "Pushy", data: { mark } })), 5);
        return;
      }
      setTimeout(() => ws.send(JSON.stringify({ func_name: name, data: { mark } })), delay);
    });
  });
  return new Promise((resolve) => wss.on("listening", () => resolve(wss)));
}

// Client "kiểu cũ" — ĐỐI CHỨNG ÂM: một slot, khớp theo thứ tự (đúng mẫu đã gây lỗi ở t3q5_error_text).
function oldStyleClient(url) {
  const ws = new WebSocket(url);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  ws.on("error", () => {});
  return new Promise((res) => ws.on("open", () => res({
    ws,
    ask: (fn, params, ms) => new Promise((res2) => {
      const t = setTimeout(() => { pending = null; res2({ timeout: true, func_name: fn }); }, ms || 4000);
      pending = (pkg) => { clearTimeout(t); res2(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params: params === undefined ? [] : params }));
    }),
  })));
}

(async () => {
  const wss = await startServer();
  const url = "ws://127.0.0.1:" + wss.address().port + "/rpc";
  const c = await WSC.connect(url, { defaultTimeoutMs: 3000 });

  // 1. push không phải reply
  const pushy = await c.ask("Pushy", [7]);
  check(pushy && pushy.func_name === "Pushy" && (pushy.data || {}).mark === 7,
    "lệnh có push đứng trước: ask() nhận ĐÚNG reply của lệnh (không nhận push PlayerAttr)");
  check(c.pushes.some((p) => p.func_name === "PlayerAttr"), "push PlayerAttr được ghi vào pushes, không giao cho lệnh nào");

  // 2. thứ tự đảo: lệnh chậm gửi trước, lệnh nhanh gửi sau
  const slowP = c.ask("Slow", [1, 150]);
  const fastP = c.ask("Echo", [2, 0]);
  const [slow, fast] = await Promise.all([slowP, fastP]);
  check((slow.data || {}).mark === 1 && slow.func_name === "Slow", "lệnh chậm nhận đúng reply của nó (mark=1)");
  check((fast.data || {}).mark === 2 && fast.func_name === "Echo", "lệnh gửi sau nhưng trả lời trước vẫn nhận đúng reply của nó (mark=2)");

  // 3. hai lệnh CÙNG tên đang bay: giao thức không có mã lệnh nên reply cùng tên KHÔNG thể phân biệt
  //    (server trả {func_name,data}); hợp đồng là hàng đợi FIFO THEO TÊN — cả hai lệnh đều được trả
  //    lời, không lệnh nào nuốt mất reply của lệnh kia, không có reply nào bị bỏ rơi.
  const [s1, s2] = await Promise.all([c.ask("Echo", [11, 60]), c.ask("Echo", [12, 10])]);
  const marks = [(s1.data || {}).mark, (s2.data || {}).mark].sort((a, b) => a - b);
  check(JSON.stringify(marks) === JSON.stringify([11, 12]) && !s1.timeout && !s2.timeout,
    "hai lệnh cùng tên đang bay: cả hai đều có reply (mark=" + marks.join("/") + "), không lệnh nào bị nuốt");

  // 4. timeout rõ ràng + reply muộn BỊ LOẠI (không rơi vào lệnh cùng tên gửi sau)
  const late1 = await c.ask("Late", [21, 200], 100);
  check(late1.timeout === true && late1.func_name === "Late", "quá hạn trả {timeout:true, func_name:'Late'} rõ ràng");
  const late2P = c.ask("Late", [22, 300], 3000);   // gửi lúc +100ms; reply của lượt 1 (mark=21) tới trước
  const late2 = await late2P;
  check((late2.data || {}).mark === 22,
    "reply muộn của lượt đã timeout bị LOẠI: lượt sau nhận mark=22 (thực tế " + JSON.stringify((late2.data || {}).mark) + ")");
  check(c.stats.lateDropped >= 1, "có đếm stats.lateDropped=" + c.stats.lateDropped + " (bằng chứng đã loại reply muộn)");

  // 5. packets giữ mọi gói; không lẫn dữ liệu của lệnh khác
  check(c.packets.length >= 8 && c.packets.every((p) => !!p.func_name), "packets giữ mọi gói nhận được (" + c.packets.length + ")");
  c.close();

  // 6. ĐỐI CHỨNG ÂM: client kiểu cũ PHẢI nhận nhầm trong đúng kịch bản (4).
  const old = await oldStyleClient(url);
  const o1 = await old.ask("Late", [31, 200], 100);
  const o2 = await old.ask("Late", [32, 300], 3000);
  const oldWrong = (o2.data || {}).mark === 31;
  check(o1.timeout === true && oldWrong,
    "đối chứng âm: client pending-theo-thứ tự nhận nhầm reply muộn (mark=31 thay vì 32) ⇒ phép kiểm 4 bắt được loại lỗi");
  old.ws.close();
  await sleep(50);
  wss.close();

  console.log(fails ? "FAIL (" + fails + " kiểm tra hỏng)" : "PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL " + ((e && e.stack) || e)); process.exit(1); });
