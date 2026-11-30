// J448L (người dùng 30/11) — BXH Lực chiến ghi danh nhân vật ở top N (lb_reward.pow_arena_top) của MỘT TRONG BA bảng
// cùng server: Đấu trường ('arena'), Lôi Đài ('dark_arena'), Đấu Trường Giới Hạn KỲ HIỆN TẠI ('limitedArenaBoard').
// Rớt khỏi top N cả ba ⇒ biến khỏi BXH Lực chiến. CHỈ chạy trên schema test (ghi server_state, khôi phục cuối test).
//   PGOPTIONS="-c search_path=j448" node work/tools/tests/t448L_power_top.js
if (!/search_path=/.test(process.env.PGOPTIONS || "")) { console.log('FAIL cần PGOPTIONS="-c search_path=<schema test>"'); process.exit(2); }
process.chdir(__dirname + "/../../server");
const db = require("../../server/db/config");
const LB = require("../../server/leaderboard");
const LA = require("../../server/limited_arena");
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
(async () => {
  const pool = db.pool || db;
  const q = async (t, p) => (await pool.query(t, p)).rows;
  const sv = (await q("SELECT server_id, count(*)::int n FROM characters WHERE power_top5 > 0 GROUP BY 1 ORDER BY 2 DESC LIMIT 1"))[0];
  if (!sv || sv.n < 5) { console.log("FAIL schema test thiếu nhân vật có lực chiến"); process.exit(1); }
  const sid = Number(sv.server_id);
  const ids = (await q("SELECT id FROM characters WHERE server_id=$1 AND power_top5 > 0 ORDER BY id LIMIT 5", [sid])).map((r) => Number(r.id));
  const [A, B, C, D, E] = ids;
  const NAMES = ["arena", "dark_arena", "limitedArenaBoard"];
  const saved = await q("SELECT name, data FROM server_state WHERE server_id=$1 AND name = ANY($2)", [sid, NAMES]);
  const put = (name, data) => q(`INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1,$2,$3,now())
    ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`, [sid, name, JSON.stringify(data)]);
  try {
    const rev = String(LA.revision());
    await put("arena", { byRank: { 1: A, 60: E } });                                   // A top 1; E hạng 60 (ngoài top 50)
    await put("dark_arena", { byRank: { 3: B, 51: E } });                              // B top 3 Lôi Đài; E hạng 51
    await put("limitedArenaBoard", { revision: rev, seq: 1, byRank: { 5: { pid: C, name: "c" }, 70: { pid: E } } }); // C top 5 Giới Hạn kỳ này
    LB.invalidate && LB.invalidate(sid);
    let ids1 = (await LB.topRanked(sid, "power", 50)).map((r) => Number(r.id));
    check(ids1.includes(A), "top 50 Đấu trường ⇒ có trên BXH Lực chiến");
    check(ids1.includes(B), "top 50 Lôi Đài (ngoài Đấu trường) ⇒ có trên BXH Lực chiến");
    check(ids1.includes(C), "top 50 Giới Hạn kỳ hiện tại ⇒ có trên BXH Lực chiến");
    check(!ids1.includes(D), "không có hạng ở bảng nào ⇒ không có");
    check(!ids1.includes(E), "hạng 60/51/70 (ngoài top 50 cả ba) ⇒ không có");
    await put("limitedArenaBoard", { revision: "kỳ-cũ", seq: 1, byRank: { 5: { pid: C } } });
    LB.invalidate && LB.invalidate(sid);
    ids1 = (await LB.topRanked(sid, "power", 50)).map((r) => Number(r.id));
    check(!ids1.includes(C), "bảng Giới Hạn KỲ CŨ không tính");
  } finally {
    await q("DELETE FROM server_state WHERE server_id=$1 AND name = ANY($2)", [sid, NAMES]);
    for (const r of saved) await put(r.name, r.data);
  }
  console.log(fails ? "CÓ FAIL" : "ALL PASS");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL", e.stack); process.exit(1); });
