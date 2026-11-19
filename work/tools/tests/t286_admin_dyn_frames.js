// T286 — GM chọn & tặng KHUNG ĐỘNG (901/902/903) và AVATAR ĐỘNG (9001..9004) từ console admin.
//   · ô chọn "vật phẩm" của console phải có các id ẢO này (không nằm trong ConfigData.item);
//   · tặng id động = mở QUYỀN SỞ HỮU VĨNH VIỄN: khung -> misc.framesOwned, avatar -> misc.headsOwned,
//     KHÔNG vào túi (client không có Config.item[id] nên không có icon/số lượng); số lượng >1 = 1;
//     tặng lại người đã có = no-op;
//   · thư/giftcode CHẶN id động kèm lời rõ (client MailReward.js đọc Config.item[id].icon_id không guard);
//   · tên lấy từ MỘT nguồn: work/server/lb_ids.js (khớp client LbReward.CFG ở Player.js).
// Cách chạy: PGDATABASE=ninja_test node work/tools/tests/t286_admin_dyn_frames.js
const path = require("path");
const fs = require("fs");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const ROOT = path.join(__dirname, "../..");
const H = new Harness({
  schema: process.env.T286_SCHEMA || PORTS.schema("j286", "T286_SCHEMA"),
  mockPort: PORTS.mockPort(11, "T286_MOCK_PORT"),
  adminPort: PORTS.adminPort(11, "T286_ADMIN_PORT"),
});
const SCHEMA = H.schema;
const check = (n, c, d) => H.check(n, c, d);
const reason = "T286 tặng khung/avatar động";

async function waitSql(text, params, pred, ms) {
  const end = Date.now() + (ms || 12000);
  let rows = [];
  while (Date.now() < end) {
    rows = await sql(text, params, SCHEMA);
    if (pred(rows)) return rows;
    await H.sleep(150);
  }
  return rows;
}
const owned = async (charId, key) => {
  const r = await sql("SELECT data->'misc'->$2 AS l FROM characters WHERE id = $1", [charId, key], SCHEMA);
  const l = (r[0] && r[0].l) || [];
  return Array.isArray(l) ? l.map(Number) : [];
};

async function main() {
  // ===== (1) TĨNH: danh mục + nguồn tên + chặn thư (không cần DB/cổng) =====
  const LB_IDS = require(path.join(ROOT, "server/lb_ids"));
  const cat = require(path.join(ROOT, "admin/lib/catalog"));
  const R = require(path.join(ROOT, "admin/lib/rewards"));
  const f903 = cat.findRef("item", 903);
  check("ô chọn vật phẩm của console có #903 Khung động TOP NẠP",
    !!f903 && f903.name === "Khung động TOP NẠP" && f903.label === "Khung avatar động", JSON.stringify(f903));
  check("có #901/#902 (khung động BXH)",
    (cat.findRef("item", 901) || {}).name === "Khung động TOP NẠP SERVER" && (cat.findRef("item", 902) || {}).name === "Khung động TOP LỰC CHIẾN",
    JSON.stringify([cat.findRef("item", 901), cat.findRef("item", 902)]));
  const f9004 = cat.findRef("item", 9004);
  check("có #9004 Avatar động Naruto Cửu Vĩ",
    !!f9004 && f9004.name === "Avatar động Naruto Cửu Vĩ" && f9004.label === "Avatar động", JSON.stringify(f9004));
  check("có đủ 9001..9003", [9001, 9002, 9003].every((id) => cat.findRef("item", id)), JSON.stringify(LB_IDS.LIST));
  // Bộ lọc "Loại" của picker đọc itemTypes: id động phải nằm trong nhóm khung avatar / avatar.
  check("id động lọc được theo Loại (khung 10 / avatar 11)",
    cat.query("item", { type: 10, limit: 1000 }).rows.some((r) => r.id === 903) &&
    cat.query("item", { type: 11, limit: 1000 }).rows.some((r) => r.id === 9004));
  check("tìm theo chữ trong ô chọn ra #903", cat.query("item", { q: "TOP NẠP", limit: 50 }).rows.some((r) => r.id === 903));
  // MỘT nguồn tên: mọi tên trong bảng chung đều là chuỗi client vẽ (Player.js LbReward.CFG).
  const playerJs = fs.readFileSync(path.join(ROOT, "client/src/baseModel/Player.js"), "utf8");
  const missing = LB_IDS.LIST.filter((id) => !playerJs.includes('"' + LB_IDS.CFG[id].name + '"'));
  check("tên lấy từ MỘT nguồn, khớp client Player.js LbReward.CFG", missing.length === 0, "thiếu: " + missing.join(","));
  const mail903 = R.normalize([{ type: 1, item_id: 903, amount: 1 }]);
  check("thư/giftcode CHẶN #903 kèm lời rõ ràng",
    !!mail903.error && /#903/.test(mail903.error) && /không đính vào thư/.test(mail903.error) && /Tài khoản/.test(mail903.error),
    String(mail903.error).slice(0, 120));
  const mail9004 = R.normalize([{ type: 1, item_id: 9004, amount: 1 }]);
  check("thư/giftcode CHẶN cả #9004", !!mail9004.error && /#9004/.test(mail9004.error), String(mail9004.error).slice(0, 100));
  const okItem = R.normalize([{ type: 1, item_id: 10010, amount: 3 }]);
  check("vật phẩm THƯỜNG vẫn qua rewards.normalize như cũ", !okItem.error && okItem.rewards.length === 1, JSON.stringify(okItem).slice(0, 120));

  // ===== (2) THẬT: console -> game =====
  await H.prepare();
  await H.startMock();
  await H.startAdmin();
  try {
    await H.loginAdmin();
    const api = H.api;
    const catApi = await api.get("/api/catalog?kind=item&q=TOP%20N%E1%BA%A0P");
    check("console API: tìm 'TOP NẠP' ra #903", catApi.status === 200 && catApi.body.rows.some((r) => r.id === 903), JSON.stringify(catApi.body).slice(0, 140));

    const p = await H.playAs(1, "t286");
    const charId = p.characterId;
    check("nhân vật MỚI chưa có misc.framesOwned/headsOwned (hồ sơ cũ)",
      (await owned(charId, "framesOwned")).length === 0 && (await owned(charId, "headsOwned")).length === 0);

    // -- vật phẩm THƯỜNG: đường cũ không đổi --
    p.ws.messages.length = 0;
    const add = await api.post("/api/characters/" + charId + "/bag", { kind: "item", ref_id: 10010, delta: 5, reason });
    const push = await H.waitFor((x) => x.func_name === "Item" && x.data && x.data.item && x.data.item.item_id === 10010, "push Item 10010", 8000, p.ws).catch(() => null);
    const rowsItem = await waitSql("SELECT amount FROM character_items WHERE character_id=$1 AND item_id=10010", [charId], (r) => r[0] && Number(r[0].amount) >= 5);
    check("vật phẩm thường vẫn tặng như cũ (200 + push Item + DB)",
      add.status === 200 && !!push && rowsItem[0] && Number(rowsItem[0].amount) >= 5, JSON.stringify(add.body).slice(0, 120));

    // -- #903 cho người ONLINE: xếp hàng -> game áp -> quyền vĩnh viễn, KHÔNG vào túi --
    const g903 = await api.post("/api/characters/" + charId + "/bag", { kind: "item", ref_id: 903, delta: 1, reason });
    check("GM tặng #903 (online) -> 200, mode=queued", g903.status === 200 && g903.body.mode === "queued", JSON.stringify(g903.body).slice(0, 160));
    const pend = await waitSql("SELECT status FROM admin_pending_changes WHERE id=$1", [g903.body.change.pending_id], (r) => r[0] && r[0].status === "applied");
    check("hàng đợi #903 = applied", pend[0] && pend[0].status === "applied", JSON.stringify(pend[0]));
    check("misc.framesOwned có 903", (await owned(charId, "framesOwned")).indexOf(903) >= 0, JSON.stringify(await owned(charId, "framesOwned")));
    check("túi KHÔNG có id 903 (không phải vật phẩm)",
      (await sql("SELECT amount FROM character_items WHERE character_id=$1 AND item_id=903", [charId], SCHEMA)).length === 0);
    const frame = await H.rpc("ChangeFrame", [903], p.ws).catch((e) => ({ error: e.message }));
    check("trong game đổi được khung #903 (owns đọc quyền vĩnh viễn)", !frame.error, JSON.stringify(frame).slice(0, 140));

    // -- tặng LẠI #903: no-op, không trùng --
    const again = await api.post("/api/characters/" + charId + "/bag", { kind: "item", ref_id: 903, delta: 1, reason });
    const own = await owned(charId, "framesOwned");
    check("tặng lại #903 không trùng (1 lần) + báo đã có",
      again.status === 200 && own.filter((x) => x === 903).length === 1 && !!again.body.change.already, "owned=" + JSON.stringify(own));

    // -- số lượng âm / >1 cho id động --
    const neg = await api.post("/api/characters/" + charId + "/bag", { kind: "item", ref_id: 903, delta: -1, reason });
    check("bớt id động bị TỪ CHỐI (400, 'chỉ TẶNG')", neg.status === 400 && /chỉ TẶNG/.test(String(neg.body.error || neg.body.message || "")), JSON.stringify(neg.body).slice(0, 120));

    // -- #9004 cho người OFFLINE: ghi thẳng misc.headsOwned, đăng nhập lại là dùng được --
    try { p.ws.close(); } catch (e) { /* đã đóng */ }
    await waitSql("SELECT online_at FROM characters WHERE id=$1", [charId], (r) => r[0] && !r[0].online_at, 8000);
    const g9004 = await api.post("/api/characters/" + charId + "/bag", { items: [{ kind: "item", ref_id: 9004, delta: 3 }], reason });
    check("GM tặng #9004 (offline, số lượng 3) -> 200, ghi thẳng, delta=1",
      g9004.status === 200 && g9004.body.mode === "on-login" && g9004.body.change.delta === 1 && !g9004.body.change.pending_id,
      JSON.stringify(g9004.body).slice(0, 160));
    // T303: người chơi thật có hero Naruto 10020 ⇒ lệnh tự động ChangeIcon(10020) của client gốc được server cũ CHẤP NHẬN.
    const gHero = await api.post("/api/characters/" + charId + "/bag", { items: [{ kind: "hero", ref_id: 10020, delta: 1 }], reason });
    check("[T303] tặng hero Naruto 10020 (như người chơi thật)", gHero.status === 200, JSON.stringify(gHero.body).slice(0, 120));
    const miscRow = await sql("SELECT data->'misc' AS m FROM characters WHERE id=$1", [charId], SCHEMA);
    check("misc.headsOwned có 9004 (ghi thẳng khi offline)", (await owned(charId, "headsOwned")).indexOf(9004) >= 0,
      JSON.stringify(((miscRow[0] || {}).m || {}).headsOwned) + " body=" + JSON.stringify(g9004.body.changes));
    check("túi KHÔNG có id 9004",
      (await sql("SELECT amount FROM character_items WHERE character_id=$1 AND item_id=9004", [charId], SCHEMA)).length === 0);
    const signin = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([p.username, p.password]) })).json();
    p.ws = await H.connect();
    p.ws.send(JSON.stringify({ func_name: "Login", params: [Number(signin[0]), signin[1], 1] }));
    const login2 = await H.waitFor((x) => x.func_name === "Login", "reply Login 2", 8000, p.ws);
    check("đăng nhập lại sau khi được tặng id động KHÔNG lỗi", !!(login2.data && login2.data.player_id), JSON.stringify(login2.error || "").slice(0, 100));
    const head = await H.rpc("ChangeIcon", [9004], p.ws).catch((e) => ({ error: e.message }));
    check("trong game đổi được avatar động #9004", !head.error, JSON.stringify(head).slice(0, 140));
    check("sau khi đăng nhập lại, quyền #9004 vẫn còn trong DB", (await owned(charId, "headsOwned")).indexOf(9004) >= 0,
      JSON.stringify(await owned(charId, "headsOwned")));
    // T303 (19/11, người chơi báo): đang MANG avatar động tặng vĩnh viễn, thoát game vào lại ⇒ bị trả về avatar hero đầu.
    // T303: client gốc (MainScene.checkPlayerHead) gửi ChangeIcon(10020) mỗi lần vào làng ⇒ server phải bỏ qua khi
    // đang mang avatar động còn quyền; người chơi TỰ CHỌN (tham số 2 = 1, màn Đổi avatar) thì vẫn đổi.
    await H.rpc("ChangeIcon", [10020], p.ws).catch(() => null);      // đúng lệnh tự động của client gốc
    // Lần 1 (sau ChangeIcon) + 2 lần thoát/vào lại: mỗi lần OFFLINE (đã lưu DB) icon phải còn 9004.
    for (let round = 1; round <= 3; round += 1) {
      try { p.ws.close(); } catch (e) { /* đã đóng */ }
      await waitSql("SELECT online_at FROM characters WHERE id=$1", [charId], (r) => r[0] && !r[0].online_at, 8000);
      const dbIcon = Number(((await sql("SELECT data->'attr'->>'icon' AS i FROM characters WHERE id=$1", [charId], SCHEMA))[0] || {}).i);
      check("[T303] thoát game lần " + round + ": DB vẫn mang avatar động #9004 (icon " + dbIcon + ")", dbIcon % 100000 === 9004);
      if (round === 3) break;
      const si = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([p.username, p.password]) })).json();
      p.ws = await H.connect();
      p.ws.send(JSON.stringify({ func_name: "Login", params: [Number(si[0]), si[1], 1] }));
      await H.waitFor((x) => x.func_name === "Login", "reply Login lần " + (round + 1), 8000, p.ws);
      await new Promise((r) => setTimeout(r, 2000));      // side_effects.due (lb_reward.due) chạy sau Login
    }
    {
      const si = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([p.username, p.password]) })).json();
      p.ws = await H.connect();
      p.ws.send(JSON.stringify({ func_name: "Login", params: [Number(si[0]), si[1], 1] }));
      await H.waitFor((x) => x.func_name === "Login", "reply Login (tự chọn)", 8000, p.ws);
      const pick = await H.rpc("ChangeIcon", [10020, 1], p.ws).catch((e) => ({ error: e.message }));
      try { p.ws.close(); } catch (e) { /* đã đóng */ }
      await waitSql("SELECT online_at FROM characters WHERE id=$1", [charId], (r) => r[0] && !r[0].online_at, 8000);
      const ic = Number(((await sql("SELECT data->'attr'->>'icon' AS i FROM characters WHERE id=$1", [charId], SCHEMA))[0] || {}).i);
      check("[T303] người chơi TỰ CHỌN Naruto 10020 ở màn Đổi avatar (tham số 1) vẫn đổi được — icon " + ic, !pick.error && ic % 100000 === 10020, JSON.stringify(pick).slice(0, 100));
    }
  } finally {
    await H.finish();
  }
}

main().catch((e) => { console.error("LỖI TEST: " + (e && e.stack ? e.stack : e)); process.exit(1); });
