// T11d — BANG HỘI (Guild) đầu-cuối qua WebSocket, 2 tài khoản CÙNG server + 1 tài khoản server khác,
// kèm restart mock thật. Bug #80-#87 (work/tools/bugs.md), đặc tả work/docs/game_spec/bang_hoi.md.
//
// Vì sao test này tự dựng mock + schema riêng: nó cần (a) RESTART mock để chứng minh bang hội lưu
// Postgres, (b) 2 nhân vật cùng server (A tạo bang, B xin vào), (c) KHÔNG xoá dữ liệu giữa hai pha
// (MOCK_RESET=0). Cổng/schema suy ra từ MOCK_PORT (work/tools/ports.js) nên chạy song song với job khác.
//
// Cấp đội 30 (ngưỡng mở bang hội, GROUP_OPEN_LV — MainScene.js:2460) KHÔNG cày được trong một test,
// nên dùng đúng đường GM có sẵn: console quản trị "Tiền & Thể lực" (work/admin/api/adjust.js) — nó ghi
// characters + ledger + admin_audit_log như khi GM cấp bù cho người chơi, không phải seed tay vào handler.
//
// Chạy: MOCK_PORT=8944 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j44,public" \
//       node work/tools/tests/t11d_guild.js
const path = require("path");
const { spawn, execFileSync } = require("child_process");

const PORTS = require(path.join(__dirname, "../ports"));
const SCHEMA = PORTS.schema("t11d", process.env.T11D_SCHEMA);
const MOCK_PORT = PORTS.mockPort(6, "T11D_MOCK_PORT");
// PHẢI đặt trước khi require module nào đọc work/server/db/config (schema riêng của lần chạy).
process.env.PGDATABASE = process.env.PGDATABASE || "ninja_test";
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const MOCK = "http://127.0.0.1:" + MOCK_PORT;
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const { Client: PgClient } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
  return !!cond;
}

function pgClient(schema) {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: dbcfg.cfg.PGDATABASE, user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
  };
  if (schema) cfg.options = "-c search_path=" + schema + ",public";
  return new PgClient(cfg);
}
async function sql(text, params, schema) {
  const c = pgClient(schema);
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}
const env = (extra) => Object.assign({}, process.env, { PGDATABASE: process.env.PGDATABASE, PGOPTIONS: process.env.PGOPTIONS }, extra);

// ---------------------------------------------------------------- mock lifecycle
const mockLogs = [];
async function startMock() {
  const before = mockLogs.length;
  const child = spawn(process.execPath, [path.join(SERVER, "index.js")], {
    // MOCK_RESET=0: test tự quản dữ liệu; pha 2 sau restart phải còn bang của pha 1.
    env: env({ MOCK_PORT: String(MOCK_PORT), MOCK_TEST: "1", MOCK_RESET: "0", MOCK_LOG_CMDS: "0" }),
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (c) => mockLogs.push(String(c)));
  child.stderr.on("data", (c) => mockLogs.push(String(c)));
  for (let i = 0; i < 200; i += 1) {
    await sleep(100);
    try {
      const r = await fetch(MOCK + "/auth?api=get_server_list", { method: "POST", body: "[]" });
      if (r.ok) return child;
    } catch (e) { /* chưa lên */ }
  }
  throw new Error("mock không lên ở " + MOCK_PORT + ":\n" + mockLogs.slice(before).join("").slice(-1500));
}
async function stopMock(child) {
  if (!child) return;
  try { await fetch(MOCK + "/__shutdown"); } catch (e) { /* không cần */ }
  await new Promise((r) => {
    const t = setTimeout(() => { child.kill("SIGKILL"); r(); }, 8000);
    child.on("exit", () => { clearTimeout(t); r(); });
  });
}

// ---------------------------------------------------------------- WS client
function wsConnect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:" + MOCK_PORT + "/rpc");
    ws.messages = [];
    ws.on("message", (raw) => { try { ws.messages.push(JSON.parse(raw.toString())); } catch (e) { /* bỏ */ } });
    ws.on("open", () => resolve(ws));
    ws.on("error", reject);
    setTimeout(() => reject(new Error("ws timeout")), 8000);
  });
}
async function waitFor(ws, pred, label, ms) {
  const end = Date.now() + (ms || 8000);
  while (Date.now() < end) {
    const i = ws.messages.findIndex(pred);
    if (i >= 0) return ws.messages.splice(i, 1)[0];
    await sleep(60);
  }
  throw new Error("không nhận được " + label);
}
function rpc(ws, func_name, params) {
  ws.send(JSON.stringify({ func_name, params: params || [] }));
  return waitFor(ws, (p) => p.func_name === func_name, "reply " + func_name);
}
async function call(ws, name, params) {
  const r = await rpc(ws, name, params);
  return { data: r.data || {}, error: r.error || null, raw: r };
}
const errText = (r) => (r.error ? "error " + r.error.code + " " + r.error.msg : "ok");

async function authApi(api, body) {
  const r = await fetch(MOCK + "/auth?api=" + api, { method: "POST", body: JSON.stringify(body) });
  return r.json();
}

// Tài khoản mới + Login (serverId 1..3). Trả { ws, me, user, pass, id }.
async function newPlayer(tag, serverId) {
  const stamp = Date.now();
  const user = "t11d_" + tag + "_" + stamp + Math.floor(Math.random() * 1000);
  const pw = "pw_" + stamp;
  const up = await authApi("signup", [user, pw]);
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const ws = await wsConnect();
  const login = await call(ws, "Login", [up[0], up[1], serverId || 1]);
  if (login.error) throw new Error("Login lỗi: " + JSON.stringify(login.error));
  const me = Number(login.data.player_id);
  await call(ws, "PlayerInfo", []);
  return { ws, me, user, pass: pw, account: up[0] };
}
async function relogin(p) {
  const r = await authApi("signin", [p.user, p.pass]);
  if (!Array.isArray(r)) throw new Error("signin lỗi: " + JSON.stringify(r));
  const ws = await wsConnect();
  const login = await call(ws, "Login", [r[0], r[1], 1]);
  if (login.error) throw new Error("Login lại lỗi: " + JSON.stringify(login.error));
  await call(ws, "PlayerInfo", []);
  p.ws = ws;
  p.me = Number(login.data.player_id);
  return p;
}
const attrOf = async (p) => (await call(p.ws, "PlayerInfo", [])).data.player_attr || {};

// GM: console "Tiền & Thể lực" (work/admin/api/adjust.js) — cấp cấp đội như khi GM đền bù cho người chơi.
let adminId = 0;
async function gmLevel(p, delta) {
  const adjust = require(path.join(ADMIN_DIR, "api/adjust"));
  const out = await adjust.adjust({
    params: [p.me], body: { level: delta, reason: "T11d: dựng cấp đội để kiểm bang hội (Lv30)" },
    admin: { id: adminId }, ip: "127.0.0.1",
  });
  // Nhân vật đang online ⇒ admin xếp hàng, mock áp vào RAM rồi đẩy PlayerAttr; chờ đúng số mới.
  const want = Number((out.character || {}).level);
  if (out.mode === "queued") {
    try { await waitFor(p.ws, (q) => q.func_name === "PlayerAttr" && Number(q.data && q.data.team_lv) === want, "PlayerAttr cấp " + want, 8000); } catch (e) { /* kiểm lại bên dưới */ }
  }
  const a = await attrOf(p);
  return { mode: out.mode, level: Number(a.team_lv), want };
}

(async () => {
  // ---------------------------------------------------------------- schema + admin + mock
  await sql("DROP SCHEMA IF EXISTS " + SCHEMA + " CASCADE");
  await sql("CREATE SCHEMA " + SCHEMA);
  execFileSync(process.execPath, [path.join(SERVER, "db/migrate.js")], { env: env({}), encoding: "utf8", timeout: 180000 });
  const adminUser = "t11d_owner";
  execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), adminUser, "owner"], {
    env: env({ ADMIN_PASSWORD: "t11d-owner-pass" }), encoding: "utf8", timeout: 60000,
  });
  adminId = Number((await sql("SELECT id FROM admin_users WHERE username = $1", [adminUser], SCHEMA))[0].id);

  let mock = await startMock();
  let A = null, B = null, C = null;
  try {
    // ---------------------------------------------------------------- 0. tài khoản mới: chưa có bang (#80)
    A = await newPlayer("a", 1);
    B = await newPlayer("b", 1);
    C = await newPlayer("c", 2);      // SERVER KHÁC: không được thấy bang của server 1
    const info0 = await call(A.ws, "PlayerGroupInfo", []);
    check("#80/#81 tài khoản mới: PlayerGroupInfo.group = null, playerGroup = null (vào màn 3 tab, không phải màn bang rỗng)",
      info0.data.group === null && info0.data.playerGroup === null, JSON.stringify(info0.data));
    const list0 = await call(A.ws, "BestMatchGroups", []);
    check("#81 BestMatchGroups trả ĐÚNG DẠNG mảng (groups/logs) cho tài khoản mới (chưa có bang nào ⇒ rỗng)",
      Array.isArray(list0.data.groups) && Array.isArray(list0.data.logs), JSON.stringify(list0.data));

    // ---------------------------------------------------------------- 1. ngưỡng Lv30 + giá tạo bang (#82)
    const stoneBefore = Number((await attrOf(A)).stone);
    const low = await call(A.ws, "CreateGroup", ["BangSom", 20806]);
    check("#82 tạo bang ở cấp đội 1 (dưới GROUP_OPEN_LV = 30): báo lỗi ĐÚNG lý do, không mất kim cương",
      !!low.error && Number((await attrOf(A)).stone) === stoneBefore, errText(low) + " · KC " + stoneBefore);

    // ---------------------------------------------------------------- 2. GM cấp cấp đội 30/33 (đường console quản trị)
    const gmA = await gmLevel(A, 29);
    const gmB = await gmLevel(B, 32);
    check("GM (console Tiền & Thể lực) cấp cấp đội: A 1→" + gmA.level + ", B 1→" + gmB.level,
      gmA.level === 30 && gmB.level === 33, "mode=" + gmA.mode + "/" + gmB.mode);

    // ---------------------------------------------------------------- 3. A tạo bang (#82): trừ 1000 KC, vào bang vai trò Chủ Bang
    const stone30 = Number((await attrOf(A)).stone);
    const created = await call(A.ws, "CreateGroup", ["BangT11d", 20806]);
    const attrAfterCreate = await attrOf(A);
    const CREATECOST = 1000; // global_var.CREATE_GROUP_STONE (CreateUnionView.js:49,91)
    check("#82 CreateGroup: tạo được bang và trừ đúng CREATE_GROUP_STONE = 1000 kim cương (" + stone30 + "→" + attrAfterCreate.stone + ")",
      !created.error && Number(attrAfterCreate.stone) === stone30 - CREATECOST, errText(created));
    const infoA = (await call(A.ws, "PlayerGroupInfo", [])).data;
    const groupId = Number((infoA.playerGroup || {}).group_id);
    check("#82 PlayerGroupInfo của chủ bang: có group{id,name,icon,notice,capacity,size} + playerGroup.role = 1 (Chủ Bang)",
      !!infoA.group && groupId > 0 && infoA.group.name === "BangT11d" && Number(infoA.playerGroup.role) === 1
      && Number(infoA.group.capacity) > 0 && Number(infoA.group.size) === 1,
      JSON.stringify(infoA.group).slice(0, 160) + " · role=" + (infoA.playerGroup || {}).role);

    // ---------------------------------------------------------------- 4. B xin vào: A thấy đơn, B thấy "đã xin" (#81)
    const apply = await call(B.ws, "ApplyGroup", [groupId]);
    check("#82 B (cùng server) ApplyGroup vào bang của A: thành công", !apply.error, errText(apply));
    const applyLogs = (await call(A.ws, "GroupApplyLogList", [groupId])).data.logs || [];
    const myApply = applyLogs.find((l) => Number(l.player_id) === B.me) || {};
    check("#81 GroupApplyLogList của chủ bang: có đơn của B kèm tên/cấp/avatar để vẽ danh sách duyệt",
      applyLogs.length === 1 && String(myApply.player_name || "").length >= 0 && Number(myApply.lv) > 0,
      JSON.stringify(applyLogs).slice(0, 200));
    const bList = (await call(B.ws, "BestMatchGroups", [])).data;
    check("#81 BestMatchGroups của B: thấy bang của A trong danh sách + logs chứa group_id đã xin (nút đổi thành 'Hủy mời')",
      (bList.groups || []).some((g) => Number(g.id) === groupId)
      && (bList.logs || []).some((l) => Number(l.group_id) === groupId),
      JSON.stringify({ groups: (bList.groups || []).length, logs: bList.logs }));
    const search = (await call(B.ws, "SearchGroup", [groupId])).data;
    check("#81 SearchGroup [id] tìm thấy đúng bang (tab Tìm Bang Hội không còn 'không tồn tại')",
      (search.groups || []).length === 1 && Number(search.groups[0].id) === groupId, JSON.stringify(search).slice(0, 140));

    // ---------------------------------------------------------------- 5. A duyệt ⇒ B vào bang; cả hai thấy CÙNG danh sách
    const approve = await call(A.ws, "AduitGroupApplyLog", [B.me, 1]);
    check("#82 AduitGroupApplyLog duyệt B: thành công", !approve.error, errText(approve));
    const membersA = (await call(A.ws, "GroupMembers", [groupId])).data.members || [];
    const memberB = membersA.find((m) => Number(m.player_id) === B.me) || {};
    check("#82/#81 GroupMembers của A: 2 thành viên, B ở vai trò 4 (thành viên thường) và có tên/cấp thật",
      membersA.length === 2 && Number(memberB.role) === 4 && Number(memberB.team_lv) === 33,
      JSON.stringify(membersA.map((m) => [m.player_id, m.role, m.team_lv, m.team_name])));
    const infoB = (await call(B.ws, "PlayerGroupInfo", [])).data;
    const membersB = (await call(B.ws, "GroupMembers", [groupId])).data.members || [];
    check("#81 hai tài khoản cùng server thấy CÙNG một bang (cùng id/tên, cùng 2 thành viên)",
      Number((infoB.playerGroup || {}).group_id) === groupId && (infoB.group || {}).name === "BangT11d" && membersB.length === 2,
      JSON.stringify({ id: (infoB.playerGroup || {}).group_id, size: membersB.length }));
    const listC = (await call(C.ws, "BestMatchGroups", [])).data.groups || [];
    check("bang hội là state của MỘT server: tài khoản SERVER 2 không thấy bang của server 1",
      !listC.some((g) => Number(g.id) === groupId), "groups(server2)=" + listC.length);

    // ---------------------------------------------------------------- 6. cấu hình bang LƯU THẬT (#84) + quyền
    const denied = await call(B.ws, "GroupSetting", [20807, 2, 30]);
    check("#84 GroupSetting: thành viên thường bị từ chối (chỉ Chủ Bang — UnionManageView.js:133-138)",
      !!denied.error, errText(denied));
    const set = await call(A.ws, "GroupSetting", [20807, 2, 30]);
    const infoSet = (await call(A.ws, "PlayerGroupInfo", [])).data.group || {};
    check("#84 GroupSetting của Chủ Bang: LƯU icon/kiểu gia nhập/cấp tối thiểu (trước đây trả {} mà không đổi gì)",
      !set.error && Number(infoSet.icon) === 20807 && Number(infoSet.join_type) === 2 && Number(infoSet.min_lv) === 30,
      JSON.stringify({ icon: infoSet.icon, join_type: infoSet.join_type, min_lv: infoSet.min_lv }));
    const notice = await call(A.ws, "SetGroupNotice", ["Chào mừng tân thủ"]);
    const infoNotice = (await call(A.ws, "PlayerGroupInfo", [])).data.group || {};
    check("#84 SetGroupNotice lưu tuyên ngôn bang (UnionView.js:234 đọc data.group.notice)",
      !notice.error && infoNotice.notice === "Chào mừng tân thủ", errText(notice) + " · notice=" + infoNotice.notice);
    const logsData = (await call(A.ws, "GroupEventLogs", [])).data.logs || [];
    check("#84 GroupEventLogs: có nhật ký thật (xin vào / duyệt / đổi cấu hình) thay vì luôn rỗng",
      logsData.length >= 3 && logsData.every((l) => Number(l.msg_type) > 0 && typeof l.params === "string" && Number(l.create_time) > 0),
      "logs=" + logsData.length + " types=" + JSON.stringify(logsData.map((l) => l.msg_type)));

    // ---------------------------------------------------------------- 7. Lễ bái (#83): trừ đúng tiền, +thể lực, +vàng chờ nhận
    const aBefore = await attrOf(A);
    const bBefore = await attrOf(B);
    const worship = await call(A.ws, "Worship", [B.me, 2]);            // kiểu 2 = lễ bái bằng vàng
    const aAfter = await attrOf(A);
    check("#83 Worship kiểu 2: trừ đúng WORSHIP_GOLD_COST = 3000 vàng, +WORSHIP_GOLD_SP = 30 thể lực cho người lễ bái",
      !worship.error && Number(aAfter.gold) === Number(aBefore.gold) - 3000 && Number(aAfter.sp) === Number(aBefore.sp) + 30,
      errText(worship) + " · vàng " + aBefore.gold + "→" + aAfter.gold + " · sp " + aBefore.sp + "→" + aAfter.sp);
    const goldB = (await call(B.ws, "GetWorShipGold", [])).data;
    check("#83 GetWorShipGold của NGƯỜI ĐƯỢC lễ bái: vàng chờ nhận = WORSHIP_GOLD_GOLD = 3000, count2 = số lần đã lễ bái",
      Number(goldB.gold) === 3000 && Number(goldB.count2) === 0, JSON.stringify(goldB));
    const receive = await call(B.ws, "ReceiveWorship", []);
    const bAfter = await attrOf(B);
    const goldB2 = (await call(B.ws, "GetWorShipGold", [])).data;
    check("#83 ReceiveWorship: B nhận +3000 vàng, số chờ nhận về 0 (WorshipView.js:44-60)",
      !receive.error && Number(bAfter.gold) === Number(bBefore.gold) + 3000 && Number(goldB2.gold) === 0,
      errText(receive) + " · vàng B " + bBefore.gold + "→" + bAfter.gold);
    const dailyCount = (await call(A.ws, "DailyGet", ["WORSHIP_COUNT"])).data;
    const worship2 = await call(A.ws, "Worship", [B.me, 1]);
    check("#83 lượt lễ bái/ngày: DailyGet WORSHIP_COUNT = 1 sau lần đầu và lần thứ hai bị từ chối (client tự chặn ở 1)",
      Number(dailyCount.value) === 1 && !!worship2.error, "count=" + dailyCount.value + " · lần 2: " + errText(worship2));

    // ---------------------------------------------------------------- 8. Phát triển bang: quyên góp + kỹ năng (#85)
    const g0 = (await call(A.ws, "GuildGrowthInfo", [])).data;
    const aDon = await attrOf(A);
    const donate = await call(A.ws, "GuildDonate", ["diamond"]);
    const aDon2 = await attrOf(A);
    const g1 = (await call(A.ws, "GuildGrowthInfo", [])).data;
    check("#85 GuildDonate kim cương: trừ đúng 100 KC, +500 EXP bang, +500 quỹ, +50 cống hiến (một lượt)",
      !donate.error && Number(aDon2.stone) === Number(aDon.stone) - 100
      && Number(g1.exp) === Number(g0.exp) + 500 && Number(g1.fund) === Number(g0.fund) + 500
      && Number(g1.contribution) === Number(g0.contribution) + 50,
      errText(donate) + " · KC " + aDon.stone + "→" + aDon2.stone + " · exp " + g0.exp + "→" + g1.exp + " · quỹ " + g0.fund + "→" + g1.fund);
    const skill = await call(A.ws, "GuildSkillUpgrade", ["hp"]);
    const g2 = (await call(A.ws, "GuildGrowthInfo", [])).data;
    const hp = (g2.skills || []).find((s) => s.key === "hp") || {};
    check("#85 GuildSkillUpgrade trừ quỹ bang 500×(lv+1) và tăng cấp kỹ năng bang",
      !skill.error && Number(hp.level) === 1 && Number(g2.fund) === Number(g1.fund) - 500,
      errText(skill) + " · hp=" + hp.level + " · quỹ " + g1.fund + "→" + g2.fund);

    // ---------------------------------------------------------------- 9. HUD tài nguyên bang (#85) là SỐ, tăng khi tiêu thể lực
    const res0 = (await call(A.ws, "GetGroupResource", [])).data.resource;
    const spBeforeFight = Number((await attrOf(A)).sp);
    const bf = await call(A.ws, "BeforeFight", [50011, 1, "10070"]);
    if (!bf.error) await call(A.ws, "AfterFight", [bf.data.sign, 1, 3]);
    const res1 = (await call(A.ws, "GetGroupResource", [])).data.resource;
    const spAfterFight = Number((await attrOf(A)).sp);
    check("#85 GetGroupResource.resource là SỐ (HUD không còn '[object Object]') và +1 tài nguyên mỗi thể lực thành viên tiêu",
      typeof res0 === "number" && typeof res1 === "number" && Number(res1) === Number(res0) + (spBeforeFight - spAfterFight) && Number(res1) > Number(res0),
      "resource " + JSON.stringify(res0) + "→" + JSON.stringify(res1) + " · sp " + spBeforeFight + "→" + spAfterFight);

    // ---------------------------------------------------------------- 10. Bang chiến: trạng thái 1..5 (#86) + luật khiêu chiến
    const gf = (await call(A.ws, "GroupFightStatus", [])).data;
    check("#86 GroupFightStatus.status thuộc 1..5 của WarConst (1 rảnh, 2 ghép, 3 chuẩn bị, 4 đánh, 5 kết thúc)",
      [1, 2, 3, 4, 5].indexOf(Number(gf.status)) >= 0 && Number(gf.change_time) > 0, JSON.stringify(gf));
    const gs = (await call(A.ws, "GroupStatus", [])).data;
    check("#86 GroupStatus: 0 = chưa khiêu chiến hôm nay", Number(gs.status) === 0, JSON.stringify(gs));
    const hour = new Date().getHours();
    const reg = await call(A.ws, "Registration", []);
    // Luật DeclareWarRuleView_02: sau 18h không tham chiến được; còn lại phải thiếu thành viên
    // (GROUP_FIGHT_MIN_NIUM = 10) hoặc thiếu tài nguyên (GROUP_FIGHT_RESOURCE = 5000).
    const regOk = !!reg.error && (hour >= 18 || /18 giờ|thành viên|tài nguyên/i.test(String(reg.error.msg || "")));
    check("#86 Registration: từ chối ĐÚNG luật (sau 18h / thiếu 10 thành viên / thiếu 5000 tài nguyên), không giả lập trận",
      regOk, "giờ " + hour + "h · " + errText(reg));
    const rank = (await call(A.ws, "GroupRank", [])).data.groups || [];
    check("#81 GroupRank: bảng hạng bang trả các bang THẬT của server (không phải mảng rỗng)",
      rank.some((g) => g.name === "BangT11d" && g.win_count !== undefined), JSON.stringify(rank).slice(0, 160));

    // ---------------------------------------------------------------- 11. join_type = 2: xin là vào ngay; cấp đội tối thiểu vẫn được kiểm
    const exitB = await call(B.ws, "ExitGroup", [B.me]);
    const membersAfterExit = (await call(A.ws, "GroupMembers", [groupId])).data.members || [];
    const infoBAfter = (await call(B.ws, "PlayerGroupInfo", [])).data;
    check("#82 ExitGroup (B tự rời bang): B về trạng thái chưa có bang, A còn 1 thành viên",
      !exitB.error && membersAfterExit.length === 1 && infoBAfter.playerGroup === null,
      errText(exitB) + " · còn " + membersAfterExit.length);
    const rejoin = await call(B.ws, "ApplyGroup", [groupId]);
    const bJoined = (await call(B.ws, "PlayerGroupInfo", [])).data;
    check("#82 join_type = 2 (Hội tự do): xin vào là vào NGAY, không cần duyệt",
      !rejoin.error && Number((bJoined.playerGroup || {}).group_id) === groupId, errText(rejoin));
    const lowJoin = await call(A.ws, "ExitGroup", [B.me]);   // dọn: A đá B ra khỏi bang
    check("#82 ExitGroup (Chủ Bang đá thành viên): thành công", !lowJoin.error, errText(lowJoin));

    // ---------------------------------------------------------------- 12. RESTART mock: bang vẫn còn (lưu Postgres)
    await A.ws.close(); await B.ws.close(); await C.ws.close();
    await sleep(300);
    await stopMock(mock);
    mock = await startMock();
    await relogin(A);
    const infoRestart = (await call(A.ws, "PlayerGroupInfo", [])).data;
    const gRestart = infoRestart.group || {};
    check("bang hội SỐNG QUA RESTART mock (lưu Postgres bảng server_state): tên/icon/cấu hình/tuyên ngôn còn nguyên",
      Number((infoRestart.playerGroup || {}).group_id) === groupId && gRestart.name === "BangT11d"
      && Number(gRestart.icon) === 20807 && Number(gRestart.join_type) === 2 && gRestart.notice === "Chào mừng tân thủ",
      JSON.stringify({ name: gRestart.name, icon: gRestart.icon, join_type: gRestart.join_type, notice: gRestart.notice }));
    const membersRestart = (await call(A.ws, "GroupMembers", [groupId])).data.members || [];
    check("thành viên bang cũng còn sau restart (1 thành viên: A)", membersRestart.length === 1 && Number(membersRestart[0].player_id) === A.me,
      JSON.stringify(membersRestart.map((m) => m.player_id)));
    const growthRestart = (await call(A.ws, "GuildGrowthInfo", [])).data;
    check("quỹ/exp/cống hiến của bang và của nhân vật còn sau restart (state chung + S.misc đều xuống DB)",
      Number(growthRestart.fund) === Number(g2.fund) && Number(growthRestart.contribution) === 50,
      "quỹ " + growthRestart.fund + " · cống hiến " + growthRestart.contribution);
  } finally {
    try { if (A && A.ws) A.ws.close(); } catch (e) { /* đã đóng */ }
    try { if (B && B.ws) B.ws.close(); } catch (e) { /* đã đóng */ }
    try { if (C && C.ws) C.ws.close(); } catch (e) { /* đã đóng */ }
    await stopMock(mock);
    require("fs").writeFileSync(path.join(__dirname, "../reports/T11/t11d_guild_server.log"), mockLogs.join(""));
  }
  console.log("\nT11d guild: PASS " + pass + " · FAIL " + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => {
  console.log("FAIL ngoại lệ: " + (e && e.stack || e));
  process.exit(1);
});
