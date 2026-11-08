// T58 — hồ sơ người chơi OFFLINE (chat thế giới → nhắn riêng) + bang hội cập nhật cấp/giờ hoạt động lúc vào/thoát.
// Ca: (1) GetPlayerInfo người offline OK + group_name; (2) nhắn riêng người offline → ChatMessage[-2] khi họ vào;
// (3) id lạ ⇒ lỗi rõ; (4) bang thấy cấp mới + last_signin_time≈now lúc đăng nhập, = lúc thoát khi thoát; (5) online ≈ now.
const path = require("path");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T58_SCHEMA || PORTS.schema("t58");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const WSC = require("../ws_client");

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(88, "T58_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const check = (ok, msg, detail) => H.check(msg, !!ok, detail);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function signup(user, pass) {
  const r = await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) });
  return r.json();
}
async function login(acc) {
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 1]);
  s.playerId = Number(D(r).player_id) || 0;
  if (!s.playerId) throw new Error("Login lỗi: " + JSON.stringify(r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  return s;
}
async function offline(s) {
  s.close();
  for (let i = 0; i < 60; i += 1) {
    const r = await sql("SELECT online_at FROM characters WHERE id = $1", [s.playerId], SCHEMA);
    if (!r.length || r[0].online_at === null) return true;
    await sleep(100);
  }
  return false;
}
const rowOf = (r, name) => (D(r).ranks || []).find((x) => x.player_name === name);


(async () => {
  console.log("== t58_offline_social: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  await H.prepare();
  await H.startMock();
  const stamp = Date.now();
  const members = async (s, gid) => (D(await s.ask("GroupMembers", [gid])).members || []);
  try {
    const mk = async (tag) => {
      const user = "t58_" + tag + "_" + stamp, pass = "pw" + stamp;
      const up = await signup(user, pass);
      const acc = { accountId: Number(up[0]), key: up[1], user, pass };
      const s = await login(acc);
      acc.id = s.playerId;
      await offline(s);
      return acc;
    };
    const A = await mk("a"), B = await mk("b");
    const nameA = "OffA" + (stamp % 100000), nameB = "OffB" + (stamp % 100000);
    const lvSet = (id, name, lv, icon) => sql(
      "UPDATE characters SET name = $2, level = $3, data = jsonb_set(jsonb_set(jsonb_set(data, '{attr,team_name}', to_jsonb($2::text)), '{attr,team_lv}', to_jsonb($3::int)), '{attr,icon}', to_jsonb($4::int)) WHERE id = $1",
      [id, name, lv, icon], SCHEMA);
    await lvSet(A.id, nameA, 30, 11); await lvSet(B.id, nameB, 30, 12);
    await H.stopMock(); await H.startMock();
    for (const acc of [A, B]) {
      const r = await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([acc.user, acc.pass]) }).then((x) => x.json());
      acc.accountId = Number(r[0]); acc.key = r[1];
    }
    // Bang: A chủ, B vào; cả hai rồi offline.
    let sa = await login(A), sb = await login(B);
    await sa.ask("CreateGroup", ["T58" + (stamp % 10000), 20806]);
    const gid = Number((D(await sa.ask("PlayerGroupInfo", [])).playerGroup || {}).group_id);
    await sb.ask("ApplyGroup", [gid]);
    const app = (D(await sa.ask("GroupApplyLogList", [gid])).logs || [])[0];
    if (app) await sa.ask("AduitGroupApplyLog", [Number(app.player_id), 1]);
    check(gid > 0 && app, "dựng bang 2 thành viên", "gid=" + gid);
    // (5) người online thấy last_signin_time ≈ now (A online, B xem)
    const nowS = () => Math.floor(Date.now() / 1000);
    let rowA = (await members(sb, gid)).find((m) => m.player_id === A.id);
    check(rowA && Math.abs(rowA.last_signin_time - nowS()) <= 3, "(5) A online ⇒ last_signin_time ≈ now", JSON.stringify(rowA));
    await sleep(3500); // quá 3 s sau thao tác bang cuối: code cũ (chỉ refreshMe khi thao tác) sẽ lệch
    await offline(sa);
    const tExit = nowS();
    await sleep(2500);
    rowA = (await members(sb, gid)).find((m) => m.player_id === A.id);
    check(rowA && rowA.last_signin_time >= tExit - 2 && rowA.last_signin_time <= tExit + 3, "(4) A thoát ⇒ last_signin_time = lúc thoát", JSON.stringify(rowA) + " tExit=" + tExit);
    check(rowA && rowA.team_lv === 30, "(4) cấp giữ đúng lúc thoát (30)");

    // (1) B xem hồ sơ A (offline)
    const gi = await sb.ask("GetPlayerInfo", [A.id]);
    const pa = D(gi).player || {};
    check(!gi.error && pa.team_name === nameA && pa.team_lv === 30 && pa.icon === 11 && D(gi).group_name,
      "(1) GetPlayerInfo A offline ⇒ đúng tên/cấp/icon + group_name", JSON.stringify(gi).slice(0, 300));
    // (3) id lạ
    const bad = await sb.ask("GetPlayerInfo", [987654321]);
    check(bad.error && /Không tìm thấy/.test(JSON.stringify(bad.error)), "(3) id không tồn tại ⇒ lỗi rõ", JSON.stringify(bad).slice(0, 200));
    // (2) nhắn riêng người offline
    const msg = "pm-offline-" + stamp;
    const pr = await sb.ask("Chat", [-2, nameA, A.id, msg, 0]);
    check(!pr.error, "(2) B nhắn riêng A (offline) gửi được", JSON.stringify(pr.error || {}));

    // A lên cấp khi offline (DB), rồi đăng nhập ⇒ B thấy cấp mới + last_signin ≈ now
    await H.stopMock(); await H.startMock();
    for (const acc of [A, B]) {
      const r = await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([acc.user, acc.pass]) }).then((x) => x.json());
      acc.accountId = Number(r[0]); acc.key = r[1];
    }
    sb.close(); await offline(sb);
    await lvSet(A.id, nameA, 41, 11);
    sb = await login(B);
    const stale = (await members(sb, gid)).find((m) => m.player_id === A.id);
    sa = await login(A);
    const hb = await sa.ask("ChatMessage", [-2]);
    check((D(hb).chats || []).some((c) => c.msg === msg), "(2) A đăng nhập ⇒ ChatMessage[-2] có tin nhắn riêng");
    const fresh = (await members(sb, gid)).find((m) => m.player_id === A.id);
    check(fresh && fresh.team_lv === 41 && Math.abs(fresh.last_signin_time - nowS()) <= 3,
      "(4) A đăng nhập ⇒ bang thấy cấp 41 + last_signin ≈ now", JSON.stringify(fresh) + " stale=" + JSON.stringify(stale));
    sa.close(); sb.close();
  } catch (e) {
    check(false, "ngoại lệ: " + e.message, e.stack);
  } finally {
    await H.finish();
  }
})();
