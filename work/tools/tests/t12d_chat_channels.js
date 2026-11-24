// T12d — MỌI loại chat phải đúng luật client (modules/chat/*):
//   · Bang: tin bang tới ĐÚNG thành viên đang online (push `Chat` send_to -1), lịch sử ChatMessage [-1];
//     người ngoài bang (cùng server) và server khác KHÔNG thấy.
//   · Riêng: người nhận OFFLINE vẫn có tin khi đăng nhập lại (ChatMessage [-2], send_to = id người nhận,
//     player_id = người gửi — đúng hai trường MainScene/ChatView dùng để bật chấm đỏ).
//   · Danh sách đen: dòng BlackList phải có target_id/name/icon/lv (aboard/BlacklistView.js:26,55) VÀ
//     player_id (chat/ChatPrivateView.js:203); bỏ chặn bằng target_id; theo từng nhân vật.
//   · Chia sẻ trận + GetChatFightData / LsvChatReplay: biên bản THẬT của trận vừa đánh; không có thì
//     `history: null` (client hiện câu lỗi của game), KHÔNG giả replay.
//   · Người gửi: tên/cấp/VIP/icon lấy từ nhân vật thật; emoji + nội dung dài (200 ký tự, không đứt emoji).
//   · GetPlayerInfo (bấm tên trong chat) trả group_name của bang người đó.
// Cách chạy: MOCK_PORT=89xx PGDATABASE=ninja_test node work/tools/tests/t12d_chat_channels.js
const path = require("path");
const { spawn, execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));

const SCHEMA = PORTS.schema("t12d_chat_channels", process.env.T12D_SCHEMA);
const MOCK_PORT = PORTS.mockPort(22, "T12D_MOCK_PORT");
const MOCK = "http://127.0.0.1:" + MOCK_PORT;
const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
// PHẢI đặt trước khi require module nào đọc work/server/db/config (console GM dùng chung pool).
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
process.env.PGOPTIONS = PGOPTIONS;

const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
}

function pg() {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: PORTS.testDatabase(), user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
  };
  cfg.options = PGOPTIONS;
  return new PgClient(cfg);
}
async function sql(text, params) {
  const c = pg();
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}
function env(extra) {
  return Object.assign({}, process.env, { PGDATABASE: PORTS.testDatabase(), PGOPTIONS }, extra);
}

async function startMock() {
  const logs = [];
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
    env: env({ MOCK_PORT: String(MOCK_PORT), MOCK_TEST: "1", MOCK_RESET: "0" }), stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => logs.push(String(c)));
  child.stderr.on("data", (c) => logs.push(String(c)));
  for (let i = 0; i < 150; i += 1) {
    await sleep(100);
    try {
      const r = await fetch(MOCK + "/auth?api=get_server_list", { method: "POST", body: "[]" });
      if (r.ok) return { child, logs };
    } catch (e) { /* chưa lên */ }
  }
  throw new Error("mock không lên ở " + MOCK_PORT + ":\n" + logs.join("").slice(-800));
}
async function stopMock(mock) {
  if (!mock) return;
  try { await fetch(MOCK + "/__shutdown"); } catch (e) { /* không cần */ }
  await new Promise((r) => {
    const t = setTimeout(() => { mock.child.kill("SIGKILL"); r(); }, 8000);
    mock.child.on("exit", () => { clearTimeout(t); r(); });
  });
}

function wsConnect(sid) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:" + MOCK_PORT + "/rpc" + (sid ? "?sid=" + sid : ""));
    ws.messages = [];
    ws.on("message", (raw) => { try { ws.messages.push(JSON.parse(raw.toString())); } catch (e) { /* bỏ */ } });
    ws.on("open", () => resolve(ws));
    ws.on("error", reject);
    setTimeout(() => reject(new Error("ws timeout")), 5000);
  });
}
async function waitFor(ws, pred, label, ms) {
  const end = Date.now() + (ms || 6000);
  while (Date.now() < end) {
    const i = ws.messages.findIndex(pred);
    if (i >= 0) return ws.messages.splice(i, 1)[0];
    await sleep(60);
  }
  throw new Error("không nhận được " + label + " trong " + (ms || 6000) + "ms");
}
function rpc(ws, func_name, params) {
  ws.send(JSON.stringify({ func_name, params: params || [] }));
  return waitFor(ws, (p) => p.func_name === func_name, "reply " + func_name, 8000);
}
// Push từ người khác: có thì true, không có trong `ms` thì false (không throw).
const gotPush = (ws, fn, pred, ms) => waitFor(ws, (p) => p.func_name === fn && !p.error && pred(p), "push " + fn, ms || 2000).then(() => true, () => false);

let seq = 0; // bộ đếm tên trong một lần chạy
async function newPlayer(tag, serverId) {
  const user = "t12dc_" + tag + "_" + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  const pass = "pw_t12d_1234";
  const up = await (await fetch(MOCK + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) })).json();
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const ws = await wsConnect(serverId);
  ws.send(JSON.stringify({ func_name: "Login", params: [Number(up[0]), up[1], 0] }));
  const login = await waitFor(ws, (p) => p.func_name === "Login", "reply Login");
  if (login.error) throw new Error("Login: " + JSON.stringify(login.error));
  await rpc(ws, "PlayerInfo", []);
  // Tên duy nhất trong MỘT lần chạy (đếm tăng dần): 4 tài khoản, tên ngắn ≤ 12 ký tự theo client.
  seq += 1;
  const name = "C" + tag + serverId + seq;
  const cr = await rpc(ws, "CreateRole", [name]);
  if (cr.error) throw new Error("CreateRole: " + JSON.stringify(cr.error));
  const p = { ws, id: Number(login.data.player_id), name, user, pass, serverId };
  ws.messages.length = 0;
  return p;
}
async function relogin(p) {
  const re = await (await fetch(MOCK + "/auth?api=signin", { method: "POST", body: JSON.stringify([p.user, p.pass]) })).json();
  if (!Array.isArray(re)) throw new Error("signin lỗi: " + JSON.stringify(re));
  const ws = await wsConnect(p.serverId);
  ws.send(JSON.stringify({ func_name: "Login", params: [Number(re[0]), re[1], 0] }));
  const login = await waitFor(ws, (p2) => p2.func_name === "Login", "reply Login");
  if (login.error) throw new Error("Login lại: " + JSON.stringify(login.error));
  await rpc(ws, "PlayerInfo", []);
  ws.messages.length = 0;
  p.ws = ws;
  p.id = Number(login.data.player_id);
  return p;
}

// GM: console "Tiền & Thể lực" (work/admin/api/adjust.js) — dựng cấp đội 30 để mở bang hội.
let adminId = 0;
async function gmLevel(p, delta) {
  const adjust = require(path.join(ADMIN_DIR, "api/adjust"));
  const out = await adjust.adjust({
    params: [p.id], body: { level: delta, reason: "T12d: dựng cấp đội để kiểm kênh chat Bang (Lv30)" },
    admin: { id: adminId }, ip: "127.0.0.1",
  });
  const want = Number((out.character || {}).level);
  if (out.mode === "queued") {
    try { await waitFor(p.ws, (q) => q.func_name === "PlayerAttr" && Number(q.data && q.data.team_lv) === want, "PlayerAttr cấp " + want, 8000); } catch (e) { /* kiểm bên dưới */ }
  }
  const attr = (await rpc(p.ws, "PlayerInfo", [])).data.player_attr || {};
  return Number(attr.team_lv);
}
const texts = (rows) => (rows || []).map((c) => c.msg);

(async () => {
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000 });
  const adminUser = "t12dc_owner";
  execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), adminUser, "owner"], {
    env: env({ ADMIN_PASSWORD: "t12dc-owner-pass" }), encoding: "utf8", timeout: 60000,
  });
  adminId = Number((await sql("SELECT id FROM admin_users WHERE username = $1", [adminUser]))[0].id);

  const mock = await startMock();
  const tag = Date.now().toString(36).slice(-4);
  const open = [];
  try {
    const A = await newPlayer(tag, 1); open.push(A.ws);   // chủ bang
    const B = await newPlayer(tag, 1); open.push(B.ws);   // thành viên bang
    const D = await newPlayer(tag, 1); open.push(D.ws);   // cùng server, KHÔNG vào bang
    const C = await newPlayer(tag, 2); open.push(C.ws);   // server khác

    // ---------------------------------------------------------------- Bang hội
    check("GM dựng cấp đội A = 30, B = 30", (await gmLevel(A, 29)) === 30 && (await gmLevel(B, 29)) === 30);
    const created = await rpc(A.ws, "CreateGroup", ["CG" + tag, 20806]);
    const gInfo = (await rpc(A.ws, "PlayerGroupInfo", [])).data;
    const gid = Number((gInfo.playerGroup || {}).group_id);
    const apply = await rpc(B.ws, "ApplyGroup", [gid]);
    const logs = await rpc(A.ws, "GroupApplyLogList", [gid]);
    const app = ((logs.data && logs.data.logs) || [])[0];
    const accept = app ? await rpc(A.ws, "AduitGroupApplyLog", [Number(app.player_id), 1]) : { error: "no apply" };
    check("bang CG" + tag + " có 2 thành viên (A chủ bang + B)", !created.error && gid > 0 && !accept.error,
      "gid=" + gid + " apply=" + JSON.stringify(apply.error || {}).slice(0, 60));

    const gmsg = "bang-noi-bo " + tag;
    B.ws.messages.length = 0; D.ws.messages.length = 0; C.ws.messages.length = 0;
    const gs = await rpc(A.ws, "Chat", [-1, "", 0, gmsg, 0]);
    check("A gửi chat Bang: reply send_to = -1 (client vẽ ở tab Bang)", !gs.error && Number(gs.data.chat.send_to) === -1,
      JSON.stringify(gs.error || gs.data.chat).slice(0, 120));
    check("thành viên B nhận push Chat send_to -1 ngay (không phải chờ mở tab)",
      await gotPush(B.ws, "Chat", (p) => p.data.chat.msg === gmsg && Number(p.data.chat.send_to) === -1));
    check("D (cùng server, NGOÀI bang) KHÔNG nhận tin bang", !(await gotPush(D.ws, "Chat", (p) => p.data.chat.msg === gmsg, 900)));
    check("C (server khác) KHÔNG nhận tin bang", !(await gotPush(C.ws, "Chat", (p) => p.data.chat.msg === gmsg, 900)));
    const hb = await rpc(B.ws, "ChatMessage", [-1]);
    const hd = await rpc(D.ws, "ChatMessage", [-1]);
    check("ChatMessage [-1] của B có tin bang, mới nhất trước", texts(hb.data.chats)[0] === gmsg, JSON.stringify(texts(hb.data.chats).slice(0, 2)));
    check("ChatMessage [-1] của D rỗng (ngoài bang không đọc được)", (hd.data.chats || []).length === 0, "n=" + (hd.data.chats || []).length);
    check("tin bang không lọt sang kênh Thế giới", !texts((await rpc(B.ws, "ChatMessage", [0])).data.chats).includes(gmsg));

    // ---------------------------------------------------------------- Người gửi: tên/cấp/VIP/icon
    const wmsg = "the-gioi " + tag;
    D.ws.messages.length = 0; C.ws.messages.length = 0;
    const attrA = (await rpc(A.ws, "PlayerInfo", [])).data.player_attr || {};
    const w = await rpc(A.ws, "Chat", [0, "", 0, wmsg, 0]);
    const wr = (w.data && w.data.chat) || {};
    check("dòng chat mang TÊN/CẤP/VIP/ICON của CHÍNH người gửi (không phải hồ sơ bịa)",
      wr.player_name === A.name && Number(wr.player_lv) === Number(attrA.team_lv)
      && Number(wr.player_vip) === Number(attrA.vip_lv) && Number(wr.player_icon) === Number(attrA.icon),
      "name=" + wr.player_name + " lv=" + wr.player_lv + "/" + attrA.team_lv + " vip=" + wr.player_vip + "/" + attrA.vip_lv
      + " icon=" + wr.player_icon + "/" + attrA.icon);
    check("dòng chat có create_time (giây) + id > 0 (client vẽ giờ HH:MM)", Number(wr.create_time) > 1600000000 && Number(wr.id) > 0,
      "t=" + wr.create_time + " id=" + wr.id);
    check("người cùng server (D) nhận push Chat thế giới ngay", await gotPush(D.ws, "Chat", (p) => p.data.chat.msg === wmsg));
    check("kênh Thế giới là THEO SERVER: C (server khác) KHÔNG nhận", !(await gotPush(C.ws, "Chat", (p) => p.data.chat.msg === wmsg, 900)));

    // ---------------------------------------------------------------- Emoji + nội dung dài
    const emoji = "chào 😀🎉 ninja " + tag;
    const we = await rpc(A.ws, "Chat", [0, "", 0, emoji, 0]);
    const he = await rpc(D.ws, "ChatMessage", [0]);
    const rowE = (he.data.chats || []).find((c) => c.msg && c.msg.indexOf("😀") >= 0);
    check("emoji đi qua server nguyên vẹn (không thành �)", !we.error && !!rowE && rowE.msg === emoji, JSON.stringify((rowE || {}).msg));
    const longMsg = "x".repeat(150) + "😀".repeat(80); // 310 ký tự, cắt ở 200 phải không đứt đôi emoji
    const wl = await rpc(A.ws, "Chat", [0, "", 0, longMsg, 0]);
    const cut = (wl.data && wl.data.chat && wl.data.chat.msg) || "";
    const lastCode = cut.charCodeAt(cut.length - 1);
    check("nội dung quá dài cắt đúng 200 ký tự, KHÔNG đứt đôi emoji (surrogate)",
      !wl.error && cut.length <= 200 && cut.length >= 198 && !(lastCode >= 0xd800 && lastCode <= 0xdbff),
      "len=" + cut.length + " last=" + lastCode);
    check("tin rỗng bị từ chối bằng lời Việt", !!((await rpc(A.ws, "Chat", [0, "", 0, "   ", 0])).error));
    // `type` lạ (vd -4 = hằng TYPE_LSV, client KHÔNG gửi lên) không được rơi vào kênh Thế giới.
    const badType = await rpc(A.ws, "Chat", [-4, "", 0, "kênh lạ " + tag, 0]);
    check("type -4 (TYPE_LSV của tab Liên SV) bị TỪ CHỐI, không lọt vào kênh Thế giới",
      !!badType.error && !texts((await rpc(D.ws, "ChatMessage", [0])).data.chats).includes("kênh lạ " + tag),
      JSON.stringify(badType.error || {}).slice(0, 100));
    check("type 7 bị TỪ CHỐI (không có kênh nào khác ngoài 0/-1/-2)", !!((await rpc(A.ws, "Chat", [7, "", 0, "x", 0])).error));

    // ---------------------------------------------------------------- Nhắn riêng cho người OFFLINE
    const pmsg = "rieng-offline " + tag;
    const bid = B.id;
    B.ws.close(); B.ws = null;
    await sleep(400);
    const pr = await rpc(A.ws, "Chat", [-2, B.name, bid, pmsg, 0]);
    check("A nhắn riêng B khi B OFFLINE: vẫn gửi được", !pr.error && Number(pr.data.chat.send_to) === bid, JSON.stringify(pr.error || pr.data.chat).slice(0, 120));
    await relogin(B); open.push(B.ws);
    const hbp = await rpc(B.ws, "ChatMessage", [-2]);
    const rowP = (hbp.data.chats || []).find((c) => c.msg === pmsg);
    check("B đăng nhập lại: tin riêng CÒN trong ChatMessage [-2]", !!rowP, JSON.stringify(texts(hbp.data.chats).slice(0, 2)));
    check("dòng tin riêng đúng 2 trường chấm đỏ MainScene dùng: send_to = id B, player_id = id A (khác B)",
      !!rowP && Number(rowP.send_to) === Number(B.id) && Number(rowP.player_id) === Number(A.id) && Number(rowP.create_time) > 1600000000,
      JSON.stringify(rowP && { send_to: rowP.send_to, player_id: rowP.player_id, t: rowP.create_time }));
    check("A (người gửi) cũng thấy tin riêng trong ChatMessage [-2] của mình", !!(await rpc(A.ws, "ChatMessage", [-2])).data.chats.find((c) => c.msg === pmsg));
    check("D không thấy tin riêng của A→B", !texts((await rpc(D.ws, "ChatMessage", [-2])).data.chats).includes(pmsg));

    // ------------------------------------------- Nhắn riêng NGƯỜI Ở SERVER KHÁC (bấm tên trong tab Liên SV)
    // Dòng Liên SV mang player_id của người nói ở server khác (ChatContentItemRender → ChatHeroPopup →
    // "Nhắn tin"). Trước đây tin được nhét vào kho Riêng của server MÌNH ⇒ người nhận không bao giờ thấy.
    const lsvSay2 = "LSV cua C " + tag;
    await rpc(C.ws, "LsvChatSend", [lsvSay2, 0]);
    const hA = await rpc(A.ws, "LsvChatHistory", []);
    const rowC = (hA.data.chats || []).find((c) => c.msg === lsvSay2);
    check("A (server 1) thấy tin Liên SV của C (server 2), dòng mang player_id của C",
      !!rowC && Number(rowC.player_id) === Number(C.id), JSON.stringify(rowC && { pid: rowC.player_id, src: rowC.source_server }));
    const xmsg = "rieng-xuyen-server " + tag;
    const xr = await rpc(A.ws, "Chat", [-2, rowC.player_name || C.name, C.id, xmsg, 0]);
    check("A nhắn riêng cho người ở SERVER KHÁC: gửi được", !xr.error && Number(xr.data.chat.send_to) === Number(C.id),
      JSON.stringify(xr.error || {}).slice(0, 120));
    const cx = await rpc(C.ws, "ChatMessage", [-2]);
    const cRow = (cx.data.chats || []).find((c) => c.msg === xmsg);
    check("C (server khác) ĐỌC ĐƯỢC tin riêng đó (ChatMessage [-2] nằm ở kho Riêng của server C)",
      !!cRow && Number(cRow.player_id) === Number(A.id) && Number(cRow.send_to) === Number(C.id),
      JSON.stringify(cRow && { pid: cRow.player_id, to: cRow.send_to }));
    check("A (người gửi) cũng thấy tin riêng đó trong kho Riêng của mình",
      !!(await rpc(A.ws, "ChatMessage", [-2])).data.chats.find((c) => c.msg === xmsg));

    // ---------------------------------------------------------------- Danh sách đen
    const add = await rpc(A.ws, "AddBlack", [B.id, 10010, 30, B.name]);
    const blacks = (await rpc(A.ws, "BlackList", [])).data.blacks || [];
    const e0 = blacks[0] || {};
    check("AddBlack: thành công", !add.error, JSON.stringify(add.error || {}));
    check("dòng BlackList có ĐỦ trường client đọc: target_id / name / icon / lv (BlacklistView+ItemRedener)",
      Number(e0.target_id) === Number(B.id) && e0.name === B.name && Number(e0.icon) > 0 && Number(e0.lv) === 30,
      JSON.stringify(e0).slice(0, 160));
    check("dòng BlackList cũng có player_id (ChatPrivateView chặn gửi tin cho người đã chặn)",
      Number(e0.player_id) === Number(B.id), "player_id=" + e0.player_id);
    const blacksD = (await rpc(D.ws, "BlackList", [])).data.blacks || [];
    check("danh sách đen theo TỪNG nhân vật (D không thấy người A chặn)", blacksD.length === 0, "n=" + blacksD.length);
    const rm = await rpc(A.ws, "RemoveFromBlack", [Number(e0.target_id)]);
    check("RemoveFromBlack [target_id] (đúng id BlacklistItemRedener gửi) bỏ được",
      !rm.error && ((await rpc(A.ws, "BlackList", [])).data.blacks || []).length === 0, JSON.stringify(rm.error || {}));

    // ---------------------------------------------------------------- Chia sẻ trận + replay
    const mf = (await rpc(A.ws, "MatchFighters", [])).data || {};
    const foe = mf[Object.keys(mf)[0]] || {};
    const foeId = Number(foe.fighter_id);
    const fight = await rpc(A.ws, "ArenaFight", [foeId, "FIGHT_SCENE", "", 2, 1]);
    const report = { error: null }; // T45: server mô phỏng + chốt ngay ở ArenaFight, không còn ArenaFightReport
    // T58b: hybrid (T45d, như VPS) — ArenaFight trả local_fight/server_settle, server chốt NỀN; dòng lịch sử
    // (id biên bản) xuất hiện sau ít giây ⇒ chờ ArenaFightHistory (chế độ BATTLE_SYNC_REPLY=1 vẫn đúng).
    let hist = [];
    for (let i = 0; i < 50 && !hist.length; i += 1) {
      hist = (await rpc(A.ws, "ArenaFightHistory", [])).data.history || [];
      if (!hist.length) await sleep(200);
    }
    const recId = Number((hist[0] || {}).id);
    const fd = fight.data || {};
    check("A đánh một trận đấu trường thật, có dòng lịch sử để chia sẻ", !fight.error && (fd.settled === true || fd.server_settle === 1) && recId > 0,
      "foe=" + foeId + " rec=" + recId + " err=" + JSON.stringify(fight.error || report.error || {}).slice(0, 80));

    // LsvChatSend ["", id] — đúng dạng pk/PkSharePopup.js:76 (nội dung rỗng + id biên bản).
    const share = await rpc(A.ws, "LsvChatSend", ["", recId]);
    const srow = (share.data && share.data.chat) || {};
    let sjson = null;
    try { sjson = JSON.parse(srow.msg); } catch (e) { /* bỏ */ }
    check("LsvChatSend [\"\", fightId]: chia sẻ trận thành công, nội dung là JSON share client vẽ",
      !share.error && Number(srow.fight_record_id) === recId && !!sjson && typeof sjson.titl === "string" && /VS/.test(sjson.titl),
      JSON.stringify(share.error || srow).slice(0, 160));
    const lh = await rpc(C.ws, "LsvChatHistory", []);
    const lrow = (lh.data.chats || []).find((c) => Number(c.fight_record_id) === recId);
    check("server KHÁC thấy dòng chia sẻ trong LsvChatHistory", !!lrow, JSON.stringify((lh.data.chats || []).slice(0, 2).map((c) => c.fight_record_id)));
    // LsvChatReplay (ChatContentItemRender.showFightArray): người ở server KHÁC mở dòng chia sẻ ⇒ nhận
    // đúng bản chụp trận (24/11 prod: thiếu handler ⇒ "Không thể mở replay này"). Id không có ⇒ "".
    const lrep = await rpc(C.ws, "LsvChatReplay", [recId]);
    check("LsvChatReplay: server khác mở được bản chụp trận đã chia sẻ",
      !lrep.error && !!(lrep.data && lrep.data.history) && Number(lrep.data.history.id) === recId, JSON.stringify(lrep.data).slice(0, 120));
    const lmiss = await rpc(C.ws, "LsvChatReplay", [987654]);
    check("LsvChatReplay id không có: history rỗng, không giả replay", !lmiss.error && !(lmiss.data && lmiss.data.history));
    const gfd = await rpc(D.ws, "GetChatFightData", [recId]);
    check("GetChatFightData của người khác đọc được biên bản đã chia sẻ", !gfd.error && !!gfd.data.history && Number(gfd.data.history.id) === recId);
    const missing = await rpc(D.ws, "GetChatFightData", [987654]);
    check("GetChatFightData id không có: history RỖNG (falsy) ⇒ client hiện 'Không tìm thấy dữ liệu trận đấu', không giả replay",
      !missing.error && !missing.data.history && missing.data.history !== undefined, JSON.stringify(missing.data));

    // ---------------------------------------------------------------- Bấm tên trong chat → hồ sơ có bang
    const info = await rpc(B.ws, "GetPlayerInfo", [A.id]);
    check("GetPlayerInfo (bấm tên người nói trong chat) trả group_name = tên bang của người đó",
      !info.error && info.data.group_name === "CG" + tag, JSON.stringify(info.data && info.data.group_name) + " err=" + JSON.stringify(info.error || {}));
    const infoD = await rpc(B.ws, "GetPlayerInfo", [D.id]);
    check("người KHÔNG ở bang: group_name rỗng (popup hiện 'Chưa gia nhập Bang Hội')",
      !infoD.error && String(infoD.data.group_name) === "", JSON.stringify(infoD.data.group_name) + " err=" + JSON.stringify(infoD.error || {}));
  } catch (e) {
    check("test chạy hết (không throw)", false, e.message);
    console.log("---- 1500 ký tự cuối log mock (để chẩn đoán) ----\n" + mock.logs.join("").slice(-1500));
  } finally {
    for (const w of open) { try { if (w) w.close(); } catch (e) { /* ignore */ } }
    await stopMock(mock);
    await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  }
  console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
  process.exit(fail ? 1 : 0);
})();
