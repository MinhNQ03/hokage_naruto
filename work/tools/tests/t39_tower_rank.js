// T39 — Bảng hạng Tháp vô hạn / Tháp mở rộng (NoEndTowerRank) phải có CẢ người chơi đã thoát.
// Lỗi người dùng báo 2026-11-07: người khác đã leo nhưng bấm Xếp hạng chỉ thấy mình (handler cũ chỉ đọc
// S.onlineStates). Luật bảng: NoEndRankView.js:21-53 (ranks[] {player_name, player_lv, icon, layer}).
// Ca: (1) A đã leo 5 tầng rồi thoát, mock khởi động lại ⇒ B thấy A tầng 5 (đường nạp DB lúc Login);
//     (2) độ khó khác (11) không có A; (3) A đăng nhập leo thêm 1 tầng rồi thoát mà B không mở bảng lúc
//     A online ⇒ B thấy A tầng 6 (đường ghi khi thoát). Đối chứng âm: chạy ở 99191182 ⇒ ca 1 + 3 FAIL.
const path = require("path");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T39_SCHEMA || PORTS.schema("t39");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const WSC = require("../ws_client");

const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(86, "T39_MOCK_PORT") });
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
  console.log("== t39_tower_rank: mock " + H.mockPort + " · schema " + SCHEMA + " ==");
  await H.prepare();
  await H.startMock();
  const stamp = Date.now();
  try {
    const mk = async (tag) => {
      const user = "t39_" + tag + "_" + stamp, pass = "pw" + stamp;
      const up = await signup(user, pass);
      const acc = { accountId: Number(up[0]), key: up[1], user, pass };
      const s = await login(acc);
      acc.id = s.playerId;
      await offline(s);
      return acc;
    };
    const A = await mk("a"), B = await mk("b");
    const nameA = "ThapA" + (stamp % 100000), nameB = "ThapB" + (stamp % 100000);
    await sql("UPDATE characters SET name = $2, data = jsonb_set(data, '{misc,noEnd}', $3::jsonb, true) WHERE id = $1",
      [A.id, nameA, JSON.stringify({ 10: { layer: 5, max_layer: 5, chest: 0 } })], SCHEMA);
    await sql("UPDATE characters SET name = $2 WHERE id = $1", [B.id, nameB], SCHEMA);
    await H.stopMock();
    await H.startMock();
    // Phiên đăng nhập nằm trong RAM của mock: khởi động lại ⇒ signin lấy khoá mới (như người chơi mở lại game).
    for (const acc of [A, B]) {
      const r = await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([acc.user, acc.pass]) }).then((x) => x.json());
      acc.accountId = Number(r[0]); acc.key = r[1];
    }

    // (1) + (2): A đã thoát, RAM mới — B vẫn phải thấy A.
    const sb = await login(B);
    const r10 = await sb.ask("NoEndTowerRank", [10]);
    const a10 = rowOf(r10, nameA);
    check(a10 && a10.layer === 5, "(1) B thấy A (đã thoát) ở tầng 5 của tháp độ khó 10", JSON.stringify(D(r10).ranks || []).slice(0, 300));
    check(rowOf(r10, nameB), "(1) B thấy chính mình trong bảng");
    const ia = (D(r10).ranks || []).findIndex((x) => x.player_name === nameA), ib = (D(r10).ranks || []).findIndex((x) => x.player_name === nameB);
    check(ia >= 0 && ia < ib, "(1) A tầng 5 đứng trên B tầng 0");
    const r11 = await sb.ask("NoEndTowerRank", [11]);
    check(!rowOf(r11, nameA), "(2) tháp độ khó 11 (A chưa leo) không có A");

    // (3) A leo thêm 1 tầng lúc B KHÔNG mở bảng, rồi thoát.
    const sa = await login(A);
    await sa.ask("NoEndTowerInfo", [10]);
    const bf = await sa.ask("BeforeNoEndTowerFight", [85006, 10, ""]);
    const af = await sa.ask("AfterNoEndTowerFight", [D(bf).sign, 1]);
    check(D(af).layer === 6, "(3) A thắng tầng kế ⇒ tầng 6", JSON.stringify(af).slice(0, 200));
    await offline(sa);
    const r10b = await sb.ask("NoEndTowerRank", [10]);
    const a10b = rowOf(r10b, nameA);
    check(a10b && a10b.layer === 6, "(3) A thoát xong, B thấy A tầng 6 (mới nhất)", JSON.stringify(a10b));
    sb.close();
  } catch (e) {
    check(false, "ngoại lệ: " + e.message, e.stack);
  } finally {
    await H.finish();
  }
})();
