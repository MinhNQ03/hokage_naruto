// J121 — 2 lỗi nhỏ chỉ server (KHÔNG sửa client):
//
// (A) BXH Lôi Đài bấm vào CHÍNH MÌNH báo `errors.js:273` darkArenaFoe. Gốc: work/server/dark_arena.js
//     `foeRow` trả null khi `id === myPid()` (dòng ~395), ném ở `foe()` (~420) qua handler
//     `handlers/zzz_dark_arena.js:27` (PlayerDarkArenaInfo). Sửa: xem chi tiết chính mình trả đúng dữ
//     liệu của mình như người khác (đội thủ, lực chiến, hạng). Khiêu chiến chính mình VẪN từ chối.
//
// (B) VIP kẹt: vip 9 exp 2440/1500 không lên VIP10. Quy ước chuẩn = client: `vip_level[N].upg_vip_exp`
//     = exp cần để RỜI cấp N (ShopStone.js:701-708 mẫu số, :1014-1020 getAllVipExp). Server
//     work/server/state.js addVipExp cũ dùng VIP_ROW[vip_lv+1] ⇒ lệch 1 hàng. Sửa: VIP_ROW[vip_lv],
//     lên nhiều cấp, dư exp chuyển sang cấp sau, dừng ở cấp tối đa; tài khoản đã kẹt tự sửa lúc Login.
//
// Chạy tay:
//   MOCK_PORT=53721 PGDATABASE=ninja_test T69_SCHEMA=j121 node work/tools/tests/t69_self_vip.js
const path = require("path");
const PORTS = require("../ports");
const { Harness, SERVER, sql } = require("../t7b_harness");

const SCHEMA = process.env.T69_SCHEMA || PORTS.schema("t69");
const H = new Harness({ schema: SCHEMA, mockPort: Number(process.env.MOCK_PORT) || PORTS.mockPort(121, "T69_MOCK_PORT") });
const S = require(path.join(SERVER, "state"));
const DA = require(path.join(SERVER, "dark_arena"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const attrOf = async (ws) => (await H.rpc("PlayerInfo", [], ws)).data.player_attr || {};
async function goOffline(p) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  for (let i = 0; i < 100; i += 1) {
    const r = await sql("SELECT online_at FROM " + SCHEMA + ".characters WHERE id = $1", [p.characterId]);
    if (r[0] && !r[0].online_at) return true;
    await sleep(100);
  }
  return false;
}
async function relogin(p) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  const login = await H.waitFor((x) => x.func_name === "Login", "reply Login", 8000, ws);
  if (!login.data || !login.data.player_id) throw new Error("Login lại lỗi: " + JSON.stringify(login.error || login));
  await H.rpc("PlayerInfo", [], ws);
  p.ws = ws;
  return login;
}
// Dựng đúng trạng thái "đã kẹt" trong DB lúc nhân vật OFFLINE (game server là chủ state khi online).
// vip_lv là CỘT của characters (characters.js:94 `attr.vip_lv = row.vip_lv`, KHÔNG nằm trong
// ATTR_EXTRA), vip_exp mới là data.attr — phải ghi cả hai chỗ.
const setVip = (id, lv, exp) => sql(
  "UPDATE " + SCHEMA + ".characters SET vip_lv = $2, data = jsonb_set(COALESCE(data,'{}'::jsonb),"
  + " '{attr,vip_exp}', to_jsonb($3::int)) WHERE id = $1", [id, lv, exp]);

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    const p = await H.playAs(1, "t69");

    // ================= A. LÔI ĐÀI — xem chi tiết CHÍNH MÌNH, khiêu chiến CHÍNH MÌNH =================
    await H.rpc("DarkArenaInfo", [], p.ws);                       // ensureRank: cấp hạng cho nhân vật
    const me = Number(p.characterId);
    const my = await H.rpc("PlayerDarkArenaInfo", [me], p.ws);
    const d = my.data || {};
    H.check("A1 PlayerDarkArenaInfo[id mình] KHÔNG lỗi, trả dòng của chính mình (player_id = id mình)",
      !my.error && Number(d.player_id) === me && Number(d.fighter_id) === me,
      JSON.stringify(my.error || { player_id: d.player_id, fighter_id: d.fighter_id }));
    H.check("A2 dòng của mình có đủ dữ liệu như người khác: hạng > 0, lực chiến, 3 chuỗi đội thủ",
      Number(d.rank) > 0 && typeof Number(d.fight_value) === "number" && isFinite(Number(d.fight_value))
      && typeof d.def_heros_1 === "string" && typeof d.def_heros_2 === "string" && typeof d.def_heros_3 === "string"
      && d.player_name !== undefined && Number(d.player_lv) > 0,
      JSON.stringify({ rank: d.rank, fight_value: d.fight_value, lv: d.player_lv }));
    const m = await H.rpc("MatcDarkhFighters", [], p.ws);
    const one = Object.values(m.data || {})[0] || {};
    // `npc` chỉ dòng NPC mới có (mình là người thật) — bỏ khỏi phép so.
    const missing = Object.keys(one).filter((k) => k !== "npc" && !(k in d));
    H.check("A3 cùng BỘ TRƯỜNG với dòng đối thủ khác (client vẽ cùng một renderer)",
      missing.length === 0, "thiếu: " + (missing.join(",") || "không"));
    const atkMe = await H.rpc("DarkArenaFight", [me], p.ws);
    H.check("A4 DarkArenaFight[id mình] vẫn TỪ CHỐI (có lỗi, không vào trận)",
      !!atkMe.error && !(atkMe.data && atkMe.data.fight_data),
      JSON.stringify(atkMe.error || "KHÔNG lỗi (sai)"));
    // Đơn vị in-process: hàng đội thủ của chính mình vẫn null (đường khiêu chiến), còn foe() đã trả dòng.
    {
      const st = S.makeState();
      S.setState(st);
      S.setPlayerId(77001);
      global.__player = st.attr;
      const selfRow = DA.foe(77001);
      H.check("A5 foeRow(id mình) = null (khiêu chiến vẫn chặn) nhưng foe(id mình) trả dòng dữ liệu",
        DA.foeRow(77001) === null && !!selfRow && Number(selfRow.player_id) === 77001,
        "foeRow=" + DA.foeRow(77001) + ", foe.player_id=" + (selfRow && selfRow.player_id));
    }

    // ================= B. VIP — quy ước upg_vip_exp = mốc RỜI cấp hiện tại =================
    await goOffline(p);
    await setVip(p.characterId, 9, 2440);
    await relogin(p);
    let a = await attrOf(p.ws);
    H.check("B2 (dương) vip 9/2440 → sau Login vip 10, exp 940",
      Number(a.vip_lv) === 10 && Number(a.vip_exp) === 940,
      "vip " + a.vip_lv + ", exp " + a.vip_exp);

    const p2 = await H.playAs(1, "t69b");
    await goOffline(p2);
    await setVip(p2.characterId, 8, 499);
    await relogin(p2);
    a = await attrOf(p2.ws);
    H.check("B3 (đối chứng âm) vip 8/499 → vẫn VIP8, exp 499 (chưa đủ mốc 500)",
      Number(a.vip_lv) === 8 && Number(a.vip_exp) === 499,
      "vip " + a.vip_lv + ", exp " + a.vip_exp);

    {
      const st = S.makeState();
      S.setState(st);
      global.__player = st.attr;
      // Cấp 0..7 có upg_vip_exp = 0 nên không tự nhảy (giữ nguyên hành vi cũ); bắt đầu từ cấp 8:
      // mốc rời 8/9/10 = 500/1500/3000 ⇒ 5100 lên 3 cấp, dư 100.
      st.attr.vip_lv = 8; st.attr.vip_exp = 500 + 1500 + 3000 + 100;
      S.checkVipLevelUp();
      H.check("B4 lên NHIỀU cấp liên tiếp + dư exp chuyển tiếp: vip 8/5100 → vip 11, exp 100",
        Number(st.attr.vip_lv) === 11 && Number(st.attr.vip_exp) === 100,
        "vip " + st.attr.vip_lv + ", exp " + st.attr.vip_exp);
      st.attr.vip_lv = 19; st.attr.vip_exp = 10;
      S.checkVipLevelUp();
      H.check("B5 dừng ở cấp tối đa (19 trong config): vip 19/10 giữ nguyên",
        Number(st.attr.vip_lv) === 19 && Number(st.attr.vip_exp) === 10,
        "vip " + st.attr.vip_lv + ", exp " + st.attr.vip_exp);
    }
    await H.finish();
  } catch (e) {
    console.log("LỖI TEST: " + (e && e.stack || e));
    try { await H.finish(); } catch (e2) { process.exit(1); }
    process.exit(1);
  }
})();
