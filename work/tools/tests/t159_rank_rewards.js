// T159 — QUÀ XẾP HẠNG 8 CHẾ ĐỘ sửa được từ web admin (thay vì bám bảng `*_rank_box` của ConfigData).
//
// Người dùng: console phải sửa được quà theo MỐC HẠNG cho Đấu trường, Lôi đài, Đấu trường cấm chọn,
// Liên server 1vs1, Liên server 7vs7, Boss liên server, Guild chiến, Guild chiến liên server.
//
// Một nguồn dữ liệu: `server_state` (server_id 0, name 'rankRewards'), hình dạng do server/rank_rewards.js
// giữ; console ghi qua admin/api/rankrewards.js rồi NOTIFY `rank_rewards` để tiến trình game nạp lại và
// đẩy lệnh `RankRewardOverride` cho người đang online (server/admin_notify.js), gửi cả lúc Login
// (server/index.js) để client vẽ lại PkExplain.
//
// LUẬT CỨNG: KHÔNG sửa rương `box_drop` dùng chung — 80001 là rương hạng 1 của CẢ Đấu trường và Guild
// chiến, 81951 của CẢ Liên server 1v1 và Boss liên server. Vì vậy quà tự đặt đi bằng `attachments` của
// thư, không nhét vào rương.
//
// Kiểm:
//   (1) mặc định: chưa có dòng server_state, 8 chế độ đọc được, Đấu trường hạng 1 vẫn = rương ConfigData,
//       không có gói RankRewardOverride lúc Login, thư ngày vẫn mang ĐÚNG box_id cũ (đường cũ nguyên vẹn).
//   (2) admin đặt Đấu trường hạng 1 = [KC 777] ⇒ thư hạng 1 mang đúng 777 KC (không mang box_id),
//       ReadMessage trao ĐÚNG 777 KC; hạng 2 KHÔNG đổi (vẫn rương cũ); Guild chiến hạng 1 vẫn là 80001.
//   (3) chế độ ĐIỂM (Liên server 7vs7): sửa point ⇒ lệnh CrossDarkArenaInfo trả hour_point mới.
//   (4) Login nhận gói RankRewardOverride đúng dữ liệu; lưu khi đang online thì người chơi nhận push.
//   (5) "Về mặc định" ⇒ thư ngày quay lại rương ConfigData, gói Login không còn.
//   (6) viewer đọc được/ghi 403; mọi lần ghi có nhật ký admin; chồng mốc bị từ chối.
//   (7) dây nối tĩnh: client Config.applyRankRewardOverride + Netty, trang admin + route + menu.
//
// Cách chạy tay: PGDATABASE=ninja_test MOCK_PORT=9159 node work/tools/tests/t159_rank_rewards.js
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");
const { Harness, Api, sql, ADMIN_DIR } = require("../t7b_harness");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const H = new Harness({
  schema: PORTS.schema("t159", process.env.T159_SCHEMA),
  mockPort: PORTS.mockPort(0, "T159_MOCK_PORT"),
  adminPort: PORTS.adminPort(0, "T159_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ROOT = path.join(__dirname, "../../..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

// ---------- dữ liệu ConfigData dùng để đối chiếu ----------
const boxRow = (table, rank) => (CONF[table] || [])
  .find((r) => rank >= Number(r.rank_start) && rank <= Number(r.rank_end)) || {};
const boxOf = (table, rank) => Number(boxRow(table, rank).box_id) || 0;
const pointOf = (table, rank) => Number(boxRow(table, rank).point) || 0;
const ARENA_BOX1 = boxOf("arena_rank_box", 1);
const ARENA_BOX2 = boxOf("arena_rank_box", 2);
const WAR_BOX1 = boxOf("war_rank_box", 1);

const attrOf = async (ws) => (await H.rpc("PlayerInfo", [], ws)).data.player_attr || {};
const mailsOf = async (ws) => ((await H.rpc("MessageInfo", [], ws)).data || {}).messages || [];
const stateRow = async () => (await pg(
  "SELECT data FROM server_state WHERE server_id = 0 AND name = 'rankRewards'"))[0] || null;
// Thư thưởng hạng Đấu trường MỚI NHẤT (kỳ lớn nhất) — mỗi kỳ một thư, `params.kind = arena_daily_<ngày>`.
// `params` của MessageInfo là CHUỖI JSON (client tự parse) — chấp nhận cả object cho chắc.
const paramsOf = (m) => {
  const p = m && m.params;
  if (!p) return {};
  if (typeof p === "object") return p;
  try { return JSON.parse(p) || {}; } catch (e) { return {}; }
};
const arenaMails = (list) => list
  .filter((m) => Number(m.message_type) === 2 && String(paramsOf(m).kind || "").indexOf("arena_daily_") === 0)
  .sort((a, b) => String(paramsOf(a).kind).localeCompare(String(paramsOf(b).kind)));
const lastArena = (list) => { const a = arenaMails(list); return a.length ? a[a.length - 1] : null; };
// Dòng thư hạng Đấu trường MỚI NHẤT trong bảng `mail` (đọc được cột `attachments` mà MessageInfo bỏ qua).
const mailRow = async (cid) => (await pg(
  "SELECT id, box_id, attachments, params FROM mail WHERE character_id = $1 AND message_type = 2" +
  " AND params->>'kind' LIKE 'arena_daily_%' ORDER BY params->>'kind' DESC LIMIT 1", [cid]))[0];
const changed = (custom) => Object.keys(custom || {}).filter((k) => custom[k]);

// Đổi hạng Đấu trường của một nhân vật: state.arena.rank được nạp lại từ characters.data lúc Login
// (arena_ladder chưa có hạng cho tài khoản mới nên `arenaRank` rơi về bản sao này).
async function setArenaRank(p, rank) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  await sleep(1600);   // chờ persist flush xong rồi mới ghi DB, không thì bị ghi đè
  await pg("UPDATE characters SET data = jsonb_set(data, '{arena,rank}', $2::jsonb) WHERE id = $1",
    [p.characterId, String(rank)]);
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  const login = await H.waitFor((x) => x.func_name === "Login", "Login lại", 8000, ws);
  if (!login.data || !login.data.player_id) throw new Error("Login lại lỗi: " + JSON.stringify(login.error || login));
  p.ws = ws;
  H.ws = ws;
  await H.rpc("PlayerInfo", [], ws);
  return p;
}

// Đồng hồ test: đẩy /__tick để phát thư hạng ngày mà không phải chờ (cùng cách t3q4_arena_mail.js).
const tick = async (when) => (await fetch(H.mock + "/__tick?now=" + Math.floor(when))).json();
const DAY = 86400;

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();

    const p1 = await H.playAs(1, "t159_r1");
    const p2 = await H.playAs(1, "t159_r2");
    await setArenaRank(p1, 1);
    await setArenaRank(p2, 2);
    const now = Math.floor(Date.now() / 1000);
    // Hai nhịp đầu: nhân vật mới ghi mốc kỳ hiện tại rồi mới bắt đầu nhận thư ở kỳ sau.
    await tick(now + DAY);
    await tick(now + 2 * DAY);
    const before1 = await mailsOf(p1.ws);
    const before2 = await mailsOf(p2.ws);

    // ============ (1) MẶC ĐỊNH ============
    const ov0 = await H.api.get("/api/rankrewards");
    ov0.body = ov0.body || {};   // chưa có route (bản cũ) ⇒ body null, vẫn phải in ra FAIL chứ không crash
    H.check("(1) trang admin đọc được 8 chế độ + types quà", ov0.status === 200 &&
      Array.isArray(ov0.body.modes) && ov0.body.modes.length === 8 &&
      Array.isArray(ov0.body.types) && ov0.body.types.length === 5 && ov0.body.types.some((t) => t.type === 9) && ov0.body.types.some((t) => t.type === 11),
      "status=" + ov0.status + " " + JSON.stringify((ov0.body.modes || []).map((m) => m.key)));
    H.check("(1) mặc định: chưa chế độ nào bị sửa (custom rỗng) và CHƯA có dòng server_state 'rankRewards'",
      changed(ov0.body.custom).length === 0 && !(await stateRow()),
      "custom=" + JSON.stringify(ov0.body.custom) + " row=" + JSON.stringify(await stateRow()));
    const dArena1 = ((ov0.body.rows || {}).arena || [])[0] || {};
    const dWar1 = ((ov0.body.rows || {}).guild_war || [])[0] || {};
    H.check("(1) quà mặc định đọc ĐÚNG bảng config (Đấu trường hạng 1 = rương " + ARENA_BOX1 +
      ", Guild chiến hạng 1 = rương " + WAR_BOX1 + ")",
      Number(dArena1.rank_start) === 1 && Number((dArena1.items || [])[0] && dArena1.items[0].amount) >= 0 &&
      Number(dWar1.rank_start) === 1 && WAR_BOX1 === 80001,
      JSON.stringify({ arena: dArena1, war: dWar1 }));
    H.check("(1) chưa sửa gì ⇒ Login KHÔNG gửi gói RankRewardOverride (client giữ nguyên)",
      !p1.ws.messages.some((x) => x.func_name === "RankRewardOverride"),
      JSON.stringify(p1.ws.messages.map((x) => x.func_name)));
    const m1a = lastArena(before1);
    const m2a = lastArena(before2);
    H.check("(1) thư hạng Đấu trường ngày vẫn mang ĐÚNG rương ConfigData (hạng 1 = " + ARENA_BOX1 +
      ", hạng 2 = " + ARENA_BOX2 + ", không có attachments)",
      !!m1a && Number(m1a.box_id) === ARENA_BOX1 && !(m1a.attachments || []).length &&
      !!m2a && Number(m2a.box_id) === ARENA_BOX2 && !(m2a.attachments || []).length,
      JSON.stringify({ r1: m1a && { box: m1a.box_id, att: m1a.attachments }, r2: m2a && { box: m2a.box_id, att: m2a.attachments } }));

    // ============ (2) ADMIN ĐẶT QUÀ HẠNG 1 = [KC 777] ============
    const save1 = await H.api.post("/api/rankrewards", {
      mode: "arena", reason: "T159: hạng 1 Đấu trường thưởng 777 kim cương",
      rows: [{ rank_start: 1, rank_end: 1, level: 0, items: [{ type: 5, item_id: 0, amount: 777 }] }],
    });
    const rowAfter = await stateRow();
    H.check("(2) lưu chế độ Đấu trường vào server_state 'rankRewards' đúng khoá arena",
      save1.status === 200 && !!rowAfter && Array.isArray(rowAfter.data.arena) &&
      Number(rowAfter.data.arena[0].items[0].amount) === 777,
      "status=" + save1.status + " " + JSON.stringify(save1.body.error || rowAfter && rowAfter.data));
    H.check("(2) mốc hạng hở bị CẢNH BÁO (không phải lỗi): hạng 2 trở đi dùng quà ConfigData",
      save1.status === 200 && (save1.body.warnings || []).length >= 1,
      JSON.stringify(save1.body.warnings));

    const stone0 = Number((await attrOf(p1.ws)).stone) || 0;
    await tick(now + 3 * DAY);
    const after1 = await mailsOf(p1.ws);
    const after2 = await mailsOf(p2.ws);
    const mA = lastArena(after1);
    const mB = lastArena(after2);
    // Quà tự đặt đi bằng `attachments` của thư (MessageInfo không trả cột này ⇒ đọc thẳng bảng `mail`).
    const rowA = await mailRow(p1.characterId);
    const rowB = await mailRow(p2.characterId);
    H.check("(2) thư hạng 1 mang ĐÚNG [KC 777] trong attachments và KHÔNG mang rương dùng chung",
      !!rowA && Number(rowA.box_id) === 0 && (rowA.attachments || []).length === 1 &&
      Number(rowA.attachments[0].type) === 4 &&  // 4 = kim cương trong mã box_drop/mail (admin dùng 5)
       Number(rowA.attachments[0].amount) === 777 && !!mA,
      JSON.stringify(rowA && { box: rowA.box_id, att: rowA.attachments }) + " mail=" + (mA && mA.id));
    H.check("(2) hạng 2 KHÔNG đổi: vẫn rương ConfigData " + ARENA_BOX2 + ", không attachments",
      !!rowB && Number(rowB.box_id) === ARENA_BOX2 && !(rowB.attachments || []).length,
      JSON.stringify(rowB && { box: rowB.box_id, att: rowB.attachments }));
    const ov1 = await H.api.get("/api/rankrewards");
    ov1.body = ov1.body || {};
    H.check("(2) đúng MỘT chế độ bị sửa (arena); Guild chiến hạng 1 vẫn nguyên rương 80001 dùng chung",
      ov1.body.custom.arena === true && changed(ov1.body.custom).length === 1 &&
      Number((((ov1.body.rows || {}).guild_war || [])[0] || {}).rank_start) === 1 &&
      JSON.stringify((ov1.body.rows || {}).guild_war) === JSON.stringify((ov1.body.defaults || {}).guild_war),
      "custom=" + JSON.stringify(ov1.body.custom));

    const read1 = await H.rpc("ReadMessage", [mA.id], p1.ws);
    const stone1 = Number((await attrOf(p1.ws)).stone) || 0;
    H.check("(2) ReadMessage trao ĐÚNG 777 kim cương (không thêm quà rương cũ)",
      !read1.error && stone1 - stone0 === 777,
      JSON.stringify(read1.error) + " KC " + stone0 + "→" + stone1);

    // ============ (3) CHẾ ĐỘ ĐIỂM: LIÊN SERVER 7vs7 ============
    const info0 = await H.rpc("CrossDarkArenaInfo", [], p1.ws);
    const rank77 = Number((info0.data || {}).rank && info0.data.rank.rank) || 0;
    H.check("(3) 7vs7 mặc định: hour_point = point của bảng cs_arenateam_rank_box theo hạng",
      !info0.error && rank77 > 0 && Number(info0.data.hour_point) === pointOf("cs_arenateam_rank_box", rank77),
      JSON.stringify(info0.error || { rank: rank77, hour: info0.data && info0.data.hour_point, expect: pointOf("cs_arenateam_rank_box", rank77) }));
    const saveP = await H.api.post("/api/rankrewards", {
      mode: "cross_7v7", reason: "T159: mọi hạng 7vs7 nhận 777 điểm/giờ",
      rows: [{ rank_start: 1, rank_end: 100000, level: 0, point: 777 }],
    });
    const info1 = await H.rpc("CrossDarkArenaInfo", [], p1.ws);
    H.check("(3) sửa điểm 7vs7 ⇒ server trả hour_point MỚI (777), không đọc bảng config nữa",
      saveP.status === 200 && Number(info1.data && info1.data.hour_point) === 777,
      "status=" + saveP.status + " hour=" + (info1.data && info1.data.hour_point) + " " + JSON.stringify(saveP.body.error));
    H.check("(3) 7vs7 là chế độ ĐIỂM: mặc định của nó có point và không có items",
      (((ov1.body.defaults || {}).cross_7v7 || [])[0] || {}).point !== undefined &&
      !(((ov1.body.defaults || {}).cross_7v7 || [])[0] || {}).items.length,
      JSON.stringify((ov1.body.defaults || {}).cross_7v7 || []).slice(0, 160));

    // ============ (4) GÓI LÚC LOGIN + PUSH KHI ĐANG ONLINE ============
    const p3 = await H.playAs(1, "t159_login");
    const pk = p3.ws.messages.find((x) => x.func_name === "RankRewardOverride");
    H.check("(4) Login nhận gói RankRewardOverride đúng dữ liệu đã sửa (arena hạng 1 = 777 KC)",
      !!pk && !!pk.data && !!pk.data.modes && Array.isArray(pk.data.modes.arena) &&
      Number((pk.data.modes.arena[0].items || [])[0] && pk.data.modes.arena[0].items[0].amount) === 777,
      JSON.stringify(pk && pk.data && { k: Object.keys(pk.data.modes || {}), a: pk.data.modes.arena }));
    H.check("(4) gói Login KHÔNG chứa chế độ chưa sửa (Guild chiến) — client chỉ vá cái đã đổi",
      !!pk && !(pk.data.modes || {}).guild_war, JSON.stringify(pk && Object.keys(pk.data.modes || {})));
    p3.ws.messages.length = 0;
    const savePush = await H.api.post("/api/rankrewards", {
      mode: "arena", reason: "T159: đẩy cho người đang online",
      rows: [{ rank_start: 1, rank_end: 1, level: 0, items: [{ type: 5, item_id: 0, amount: 888 }] }],
    });
    const pushed = await H.waitFor((x) => x.func_name === "RankRewardOverride", "push RankRewardOverride", 6000, p3.ws)
      .catch((e) => ({ err: e.message }));
    H.check("(4) admin LƯU khi người chơi đang online ⇒ server đẩy ngay gói mới (888)",
      savePush.status === 200 && !!pushed && !!pushed.data &&
      Number((pushed.data.modes.arena[0].items || [])[0].amount) === 888,
      JSON.stringify(pushed && pushed.err) + " " + JSON.stringify(pushed && pushed.data && pushed.data.modes));

    // ============ (5) VỀ MẶC ĐỊNH ============
    const resetA = await H.api.post("/api/rankrewards/reset", { mode: "arena", reason: "T159: trả Đấu trường về config" });
    const resetP = await H.api.post("/api/rankrewards/reset", { mode: "cross_7v7", reason: "T159: trả 7vs7 về config" });
    const ov2 = await H.api.get("/api/rankrewards");
    ov2.body = ov2.body || {};
    H.check("(5) 'Về mặc định' xoá khoá khỏi server_state (custom rỗng), dữ liệu khác không bị đụng",
      resetA.status === 200 && resetP.status === 200 && changed(ov2.body.custom).length === 0,
      "custom=" + JSON.stringify(ov2.body.custom) + " " + JSON.stringify(resetA.body.error || resetP.body.error));
    const stone2 = Number((await attrOf(p1.ws)).stone) || 0;
    await tick(now + 4 * DAY);
    const back1 = lastArena(await mailsOf(p1.ws));
    H.check("(5) sau khi về mặc định: thư hạng 1 lại mang rương ConfigData " + ARENA_BOX1 + " (không attachments)",
      !!back1 && Number(back1.box_id) === ARENA_BOX1 && !(back1.attachments || []).length,
      JSON.stringify(back1 && { box: back1.box_id, att: back1.attachments }));
    H.check("(5) thư mặc định KHÔNG tự trao kim cương của bản sửa (KC không đổi khi vừa nhận thư)",
      (Number((await attrOf(p1.ws)).stone) || 0) === stone2, "KC " + stone2 + " → " + (await attrOf(p1.ws)).stone);
    const p4 = await H.playAs(1, "t159_login2");
    H.check("(5) sau khi về mặc định: Login KHÔNG còn gói RankRewardOverride",
      !p4.ws.messages.some((x) => x.func_name === "RankRewardOverride"),
      JSON.stringify(p4.ws.messages.map((x) => x.func_name)));

    // ============ (6) KIỂM TRA DỮ LIỆU + QUYỀN + NHẬT KÝ ============
    const bad = async (body) => (await H.api.post("/api/rankrewards", body)).status;
    const sOverlap = await bad({
      mode: "guild_war", reason: "T159: chồng mốc",
      rows: [{ rank_start: 1, rank_end: 2, items: [{ type: 4, item_id: 0, amount: 1 }] },
        { rank_start: 2, rank_end: 3, items: [{ type: 4, item_id: 0, amount: 1 }] }],
    });
    const sReason = await bad({ mode: "guild_war", reason: "x", rows: [{ rank_start: 1, rank_end: 1, items: [{ type: 4, item_id: 0, amount: 1 }] }] });
    const sItem = await bad({ mode: "guild_war", reason: "T159: vật phẩm lạ", rows: [{ rank_start: 1, rank_end: 1, items: [{ type: 1, item_id: 99999999, amount: 1 }] }] });
    const sNoRw = await bad({ mode: "guild_war", reason: "T159: mốc rỗng", rows: [{ rank_start: 1, rank_end: 1, items: [] }] });
    H.check("(6) chặn dữ liệu sai: chồng mốc / lý do < 3 ký tự / vật phẩm lạ / mốc không có quà",
      sOverlap === 400 && sReason === 400 && sItem === 400 && sNoRw === 400,
      [sOverlap, sReason, sItem, sNoRw].join("/"));
    H.check("(6) không có dòng rác nào được ghi sau các lần bị từ chối",
      !(await stateRow()) || Object.keys((await stateRow()).data).length === 0,
      JSON.stringify(await stateRow()));

    const audits = await pg("SELECT action, target_type, target_id, reason FROM admin_audit_log WHERE action LIKE 'rankrewards%' ORDER BY id");
    H.check("(6) mọi lần lưu/khôi phục đều có nhật ký admin kèm lý do và đúng chế độ",
      audits.length >= 4 && audits.every((r) => r.target_type === "rank_rewards" && String(r.reason || "").length >= 3) &&
      audits.some((r) => r.action === "rankrewards.save" && String(r.reason).indexOf("[arena]") >= 0) &&
      audits.some((r) => r.action === "rankrewards.reset" && String(r.reason).indexOf("[cross_7v7]") >= 0),
      "rows=" + audits.length + " " + JSON.stringify(audits.slice(0, 4)));

    const vUser = "t159_viewer";
    const vPass = "t159-viewer-pw";
    execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), vUser, "viewer"],
      { env: H.env({ ADMIN_PASSWORD: vPass }), encoding: "utf8", timeout: 60000 });
    const vApi = new Api(H.adminBase);
    const vLogin = await vApi.post("/api/login", { username: vUser, password: vPass });
    const vRead = await vApi.get("/api/rankrewards");
    const vWrite = await vApi.post("/api/rankrewards", { mode: "arena", reason: "viewer thử ghi", rows: [{ rank_start: 1, rank_end: 1, items: [{ type: 4, item_id: 0, amount: 1 }] }] });
    H.check("(6) tài khoản chỉ xem (viewer): đọc được (200) nhưng GHI bị 403",
      vLogin.status === 200 && vRead.status === 200 && vWrite.status === 403,
      "login=" + vLogin.status + " get=" + vRead.status + " post=" + vWrite.status);

    // ============ (7) DÂY NỐI TĨNH ============
    const cfgJs = read("work/client/src/mainCtrl/Config.js");
    const netty = read("work/client/src/netWork/Netty.js");
    const page = read("work/admin/public/rankrewards.js");
    const html = read("work/admin/public/index.html");
    const app = read("work/admin/public/app.js");
    const srv = read("work/admin/server.js");
    const rrmod = read("work/server/rank_rewards.js");
    H.check("(7) client có Config.applyRankRewardOverride (vá Config.pkReward/box_drop) + nhánh Netty",
      cfgJs.indexOf("applyRankRewardOverride") >= 0 && netty.indexOf("RankRewardOverride") >= 0 &&
      netty.indexOf("applyRankRewardOverride") >= 0,
      "config=" + (cfgJs.indexOf("applyRankRewardOverride") >= 0) + " netty=" + (netty.indexOf("RankRewardOverride") >= 0));
    H.check("(7) trang admin có đủ 8 nút chế độ + nút Lưu/Về mặc định, đã nạp script + menu",
      page.indexOf("T7B_PAGES.rankrewards") >= 0 && page.indexOf("rr-save") >= 0 && page.indexOf("rr-reset") >= 0 &&
      html.indexOf("rankrewards.js") >= 0 && app.indexOf("rankrewards") >= 0,
      "page=" + (page.indexOf("T7B_PAGES.rankrewards") >= 0));
    H.check("(7) route API + STATIC có mặt, và module server gọi rewardFor cho cả 8 chế độ",
      srv.indexOf("/api/rankrewards") >= 0 && srv.indexOf('"/rankrewards.js"') >= 0 &&
      (rrmod.match(/key: "/g) || []).length === 8 &&
      read("work/server/side_effects.js").indexOf('rewardFor("arena"') >= 0 &&
      read("work/server/limited_arena.js").indexOf('rewardFor("limited_arena"') >= 0 &&
      read("work/server/cross_arena.js").indexOf('rewardFor("cross_7v7"') >= 0 &&
      read("work/server/cs_boss.js").indexOf('rewardFor("cs_boss"') >= 0,
      "route=" + (srv.indexOf("/api/rankrewards") >= 0) + " modes=" + (rrmod.match(/key: "/g) || []).length);
    H.check("(7) TUYỆT ĐỐI không sửa rương dùng chung: box 80001 vẫn là của CẢ Đấu trường hạng 1 và Guild chiến hạng 1",
      ARENA_BOX1 === 80001 && WAR_BOX1 === 80001 &&
      (CONF.box_drop.filter((d) => Number(d.box_id) === 80001).length > 0),
      "arena1=" + ARENA_BOX1 + " war1=" + WAR_BOX1);

    // (8) chế độ chưa hoạt động (guild_war): server chặn lưu/về mặc định, GET báo active=false
    const gwSave = await H.api.post("/api/rankrewards", { mode: "guild_war", rows: [{ rank_start: 1, rank_end: 1, items: [{ type: 4, amount: 5 }], point: null }], reason: "T159: thử lưu guild_war" });
    const gwReset = await H.api.post("/api/rankrewards/reset", { mode: "guild_war", reason: "T159: thử reset guild_war" });
    const ovGw = await H.api.get("/api/rankrewards");
    const gwMode = ((ovGw.body || {}).modes || []).filter((m) => m.key === "guild_war")[0] || {};
    H.check("(8) lưu/về mặc định guild_war bị 400 (chưa kết toán quà), GET modes có guild_war.active === false",
      gwSave.status === 400 && gwReset.status === 400 && gwMode.active === false && !!gwMode.note,
      "save=" + gwSave.status + " reset=" + gwReset.status + " active=" + gwMode.active);

    // (9) tra tên vật phẩm qua query string (ctx.query là URLSearchParams)
    const itm = await H.api.get("/api/rankrewards/item?id=10120");
    H.check("(9) GET /api/rankrewards/item?id=10120 → name === \"Hoa Hồng\"",
      itm.status === 200 && (itm.body || {}).name === "Hoa Hồng",
      "status=" + itm.status + " name=" + ((itm.body || {}).name));

    await H.finish();
  } catch (e) {
    console.error("LỖI TEST: " + (e && e.stack || e));
    try { await H.finish(); } catch (e2) { process.exit(1); }
  }
})();
