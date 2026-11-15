// T262 — ninja tool (Tinh hoa 150001-150012) "dùng rồi không mất": đo túi + ô trang bị trước/sau mọi thao tác.
// Chạy: MOCK_PORT=53729 PGDATABASE=ninja_test node work/tools/tests/t262_tool_consume.js
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));
const WSC = require(path.join(__dirname, "../ws_client"));
const H = new Harness({ schema: PORTS.schema("t262", process.env.T262_SCHEMA), mockPort: PORTS.mockPort(62, "T262_MOCK_PORT"), adminPort: PORTS.adminPort(62, "T262_ADMIN_PORT") });
const pg = (t, p) => sql(t, p, H.schema);
const D = (r) => (r && r.data) || {};
const check = (n, c, d) => H.check(n, c, d);
const ESS = 150007, ESS4 = 150008;
async function bagTools(c) {
  const b = D(await c.ask("BagInfo", [])).ninja_tools;
  const m = {};
  for (const r of Array.isArray(b) ? b : Object.values(b || {})) m[Number(r.ninja_tool_id)] = Number(r.amount) || 0;
  return m;
}
const total = (m) => Object.values(m).reduce((a, b) => a + b, 0);
(async () => {
  console.log("== t262_tool_consume: mock " + H.mockPort + " · schema " + H.schema);
  await H.prepare(); await H.startMock();
  let A;
  try {
    const u = "t262a" + Date.now() % 1e7, pw = "pw" + u;
    const reg = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, pw]) })).json();
    A = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
    await A.ask("Login", [reg[0], reg[1], 1]); A.pid = Number(D(await A.ask("PlayerInfo", [])).player_id || 0);
    const cid = (await pg("SELECT id FROM characters ORDER BY id DESC LIMIT 1"))[0].id;
    await pg("INSERT INTO mail (character_id,title,body,attachments,message_type,send_name,box_id,params,source) VALUES ($1,'t','t',$2::jsonb,3,'x',0,'{}'::jsonb,'t262')",
      [cid, JSON.stringify([{ type: 12, item_id: ESS, amount: 5 }, { type: 12, item_id: ESS4, amount: 3 }])]);
    A.close();
    A = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
    await A.ask("Login", [reg[0], reg[1], 1]); await A.ask("PlayerInfo", []);
    const ms = D(await A.ask("MessageInfo", [])).messages || [];
    for (const m of ms) await A.ask("ReadMessage", [Number(m.id)]);
    const heros = D(await A.ask("GetHeros", [])).heros || {};
    const hid = Number(Object.keys(heros)[0]);
    let b0 = await bagTools(A);
    check("có " + 5 + " Essence + 3 Adv sau thư", b0[ESS] === 5 && b0[ESS4] === 3, JSON.stringify(b0));
    const eq = async () => { const h = D(await A.ask("GetHeros", [])).heros[hid]; return [1,2,3,4,5,6].map((s) => Number(h["ninja_tool_" + s]) || 0); };
    // Wear ESS slot 1 (equipData.type=1)
    const n0 = A.packets.length;
    await A.ask("WearNinjaTool", [hid, 1, ESS]);
    const wp = A.packets.slice(n0).map((x) => x.func_name + (x.func_name === "NinjaTool" ? ":" + x.data.ninja_tool.ninja_tool_id + "=" + x.data.ninja_tool.amount : ""));
    check("Wear đẩy NinjaTool amount mới (Hero trước, NinjaTool sau, reply cuối)", wp.indexOf("NinjaTool:150007=4") > wp.indexOf("Hero") && wp.indexOf("Hero") >= 0 && wp[wp.length - 1] === "WearNinjaTool", JSON.stringify(wp));
    const wr = A.packets[A.packets.length - 1];
    check("Wear reply kèm ninja_tool amount cuối (T263)", wr && wr.func_name === "WearNinjaTool" && wr.data && wr.data.ninja_tool && wr.data.ninja_tool[0] && wr.data.ninja_tool[0].ninja_tool_id === ESS && wr.data.ninja_tool[0].amount === 4, JSON.stringify(wr && wr.data));
    let b1 = await bagTools(A); let e1 = await eq();
    check("Wear: túi -1, ô1=ESS", b1[ESS] === 4 && e1[0] === ESS, JSON.stringify([b1[ESS], e1]));
    // thay bằng ESS4 → trả ESS về
    await A.ask("WearNinjaTool", [hid, 1, ESS4]);
    let b2 = await bagTools(A); e1 = await eq();
    check("Thay: ESS về túi, ESS4 -1", b2[ESS] === 5 && b2[ESS4] === 2 && e1[0] === ESS4, JSON.stringify([b2, e1]));
    // cùng ESS vào nhiều ô -> tổng không đổi
    for (let s = 2; s <= 6; s++) await A.ask("WearNinjaTool", [hid, s, ESS]);
    let b3 = await bagTools(A); e1 = await eq();
    const worn = e1.filter(Boolean).length;
    check("tổng (túi+đang mặc) bất biến sau Wear nhiều ô", total(b3) + worn === 8, JSON.stringify([b3, e1]));
    for (let s = 1; s <= 6; s++) await A.ask("UnWearNinjaTool", [hid, s]);
    await A.ask("UnWearNinjaTool", [hid, 1]); // ô trống: không được cộng
    let b4 = await bagTools(A); e1 = await eq();
    check("UnWear hết: túi=8, ô trống, không cộng khi ô trống", total(b4) === 8 && e1.every((x) => !x), JSON.stringify([b4, e1]));
    // Upgrade tay (kẻ gian)
    for (const p of [[ESS, [ESS]], [ESS, [ESS, ESS]], [ESS, [ESS4]], [ESS, [-1]], [ESS, []], [ESS, "x"], [0, [0]], [ESS, [0, 0]], [ESS4, [ESS4]], [999999, [1]]]) {
      const r = await A.ask("UpgradeNinjaTool", p);
      const b = await bagTools(A);
      check("Upgrade " + JSON.stringify(p) + " không tạo đồ/tiền", total(b) <= 8 && !Object.keys(b).some((k) => ![ESS, ESS4].includes(Number(k)) && b[k] > 0), JSON.stringify([r.error ? "err" : "ok", b]));
    }
    // hero lạ / id lạ / ô lạ
    for (const p of [[99999999, 1, ESS], [hid, 0, ESS], [hid, 7, ESS], [hid, 1, 1], [hid, 1, 0], [hid, "a", ESS], [hid, 1.5, ESS], [hid, NaN, ESS]]) {
      await A.ask("WearNinjaTool", p); await A.ask("UnWearNinjaTool", p.slice(0, 2));
    }
    const b5 = await bagTools(A); e1 = await eq();
    check("Wear/UnWear tham số lạ: tổng bất biến", total(b5) + e1.filter(Boolean).length === 8, JSON.stringify([b5, e1]));
    // song song
    await Promise.all([1, 2, 3, 4, 5, 6].map((s) => A.ask("WearNinjaTool", [hid, 1, ESS])));
    await Promise.all([1, 2, 3].map(() => A.ask("UnWearNinjaTool", [hid, 1])));
    const b6 = await bagTools(A); e1 = await eq();
    check("song song: tổng bất biến", total(b6) + e1.filter(Boolean).length === 8, JSON.stringify([b6, e1]));
    // relogin: DB khớp
    A.close(); A = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
    await A.ask("Login", [reg[0], reg[1], 1]); await A.ask("PlayerInfo", []);
    const b7 = await bagTools(A); e1 = await eq();
    check("relogin: tổng bất biến", total(b7) + e1.filter(Boolean).length === 8, JSON.stringify([b7, e1]));
    // đăng nhập lại NGAY sau lệnh (ghi DB còn xếp hàng): trạng thái đã trừ phải còn nguyên, không bị nạp bản DB cũ
    for (let i = 0; i < 15; i++) {
      await A.ask("WearNinjaTool", [hid, 2, ESS]);
      A.close();
      A = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
      await A.ask("Login", [reg[0], reg[1], 1]); await A.ask("PlayerInfo", []);
      const bq = await bagTools(A); const eqq = await eq();
      if (total(bq) + eqq.filter(Boolean).length !== 8 || (eqq[1] ? bq[ESS] !== 4 : bq[ESS] !== 5)) { check("relogin ngay sau lệnh vòng " + i + ": túi + ô khớp", false, JSON.stringify([bq, eqq])); break; }
      await A.ask("UnWearNinjaTool", [hid, 2]);
      if (i === 14) check("relogin ngay sau lệnh 15 vòng: túi + ô khớp", true, "");
    }
  } catch (e) { check("không ngoại lệ", false, String((e && e.stack) || e)); }
  finally { try { A && A.close(); } catch (e) {} await H.finish(); }
})();
