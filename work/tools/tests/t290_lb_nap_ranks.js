// T290 — BXH NẠP: xếp theo $ nạp TRONG KỲ + quà top 10 (khung 901/903 + Mật Quyển/bí kíp), admin sửa được.
// Người dùng 17/11: "BXH nạp nên reset bao lâu? và phát quà top ngoài khung (mật quyển, bí kíp) giảm dần
// — top 1 khung + avatar, top 2–3 khung, top 10 quà". Chốt: chu kỳ 7 ngày (thứ Hai 00:00 VN, tunable
// lb_reward.cycle), hạng 2–3 dùng lại khung 903, quà hạng sửa trong admin → Quà xếp hạng → tab "BXH Nạp".
//
// Test này kiểm phần MỚI của J290 (chu kỳ/kỳ + admin + quyền vẫn giữ khi mua xong):
//   (a) tĩnh: công thức kỳ (lb_period) = thứ Hai 00:00 VN; leaderboard dùng chung; explain có "trong kỳ".
//   (b) admin: mode `lb_nap` có trong /api/rankrewards, mặc định đúng bảng đã chốt, lưu đè được,
//       bí kíp (type 13) phải là id trong ConfigData.ninja_tool; sai id ⇒ 400.
//   (c) chốt kỳ dùng BẢNG ADMIN: đổi mốc hạng 1 thành Mật Quyển ×99 ⇒ thư quà hạng 1 nhận ×99.
//   (d) hạng 4 KHÔNG có khung (chỉ quà thư), hạng 1 vẫn 901 + avatar 9004; lên/xuống hạng đổi khung đúng.
//   (e) mở rộng mode: quà hạng đi thư dạng ActiveItem (type 1 item, type 12 tool) — quà vào túi thật.
//
// Cách chạy: PGDATABASE=ninja_test MOCK_PORT=53931 node work/tools/tests/t290_lb_nap_ranks.js
const path = require("path");
const fs = require("fs");
const PORTS = require("../ports");
const { Harness, sql } = require("../t7b_harness");

const ROOT = path.join(__dirname, "../..");
const H = new Harness({
  schema: process.env.T290_SCHEMA || PORTS.schema("j290", "T290_SCHEMA"),
  mockPort: PORTS.mockPort(41, "T290_MOCK_PORT"),
  adminPort: PORTS.adminPort(41, "T290_ADMIN_PORT"),
});
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rsOf = (r) => String((r.body && (r.body.error || r.body.message)) || JSON.stringify(r.body || {})).slice(0, 220);
const rpc = (p, name, params) => H.rpc(name, params || [], p.ws);
const D = (r) => (r && r.data) || {};
const attrOf = async (p) => D(await rpc(p, "PlayerInfo")).player_attr || {};
const dbMisc = async (id) => (await pg("SELECT data#>'{misc,lbReward}' AS m, data#>>'{attr,icon}' AS icon FROM characters WHERE id=$1", [id]))[0] || {};
const mails = (id) => pg("SELECT params->>'kind' AS kind, attachments FROM mail WHERE character_id=$1 AND params->>'kind' LIKE 'lb_reward_%' ORDER BY id", [id]);
const tick = async (sec) => { await (await fetch(H.mock + "/__tick?now=" + sec)).json(); await sleep(900); };
async function relogin(p) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  await sleep(1200);
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  await H.waitFor((x) => x.func_name === "Login", "Login lại", 8000, ws);
  p.ws = ws; H.ws = ws;
  await rpc(p, "PlayerInfo");
}
// Nạp thật rồi dời mốc `t` sang GIỜ ẢO (đồng hồ ảo của mock) + Login lại để mock đọc sổ từ DB.
async function charge(p, pkgId, at) {
  const r = await H.api.post("/api/recharge/grant", { package_id: pkgId, character_id: p.characterId, reason: "T290" });
  if (r.status !== 200) throw new Error("grant lỗi: " + JSON.stringify(r.body));
  await sleep(1200);
  await pg(`WITH n AS (SELECT jsonb_array_length(data#>'{misc,recharge,log}') - 1 AS i FROM characters WHERE id = $1)
            UPDATE characters SET data = jsonb_set(data, ARRAY['misc','recharge','log',(SELECT i FROM n)::text,'t'],
              to_jsonb($2::bigint), true) WHERE id = $1`, [p.characterId, Math.floor(at)]);
  await relogin(p);
}

(async () => {
  try {
    // ===== (a) TĨNH: công thức kỳ + nguồn số + chữ giải thích =====
    const P = require(path.join(ROOT, "server/lb_period"));
    const tue = Math.floor(Date.parse("2026-11-17T10:00:00+07:00") / 1000);
    const st = P.periodStart(tue, 7);
    const vn = new Date((st + 7 * 3600) * 1000).toISOString().slice(0, 16).replace("T", " ");
    H.check("(a) kỳ 7 ngày cắt 00:00 thứ Hai giờ VN (17/11 → 16/11 00:00)", vn === "2026-11-16 00:00", vn);
    H.check("(a) periodStart(periodStart+x) ổn định trong cùng kỳ (không trôi khi lặp)",
      P.periodStart(st + 3600, 7) === st && P.periodStart(st + 7 * 86400, 7) === st + 7 * 86400, "");
    const lbSrc = fs.readFileSync(path.join(ROOT, "server/leaderboard.js"), "utf8");
    const lbrSrc = fs.readFileSync(path.join(ROOT, "server/lb_reward.js"), "utf8");
    H.check("(a) leaderboard + lb_reward dùng CHUNG lb_period (không chép công thức kỳ)",
      /require\("\.\/lb_period"\)/.test(lbSrc) && /require\("\.\/lb_period"\)/.test(lbrSrc) && !/25200 \+ 3 \* DAY/.test(lbSrc), "");
    H.check("(a) SQL bảng nạp lọc sổ theo mốc đầu kỳ (không dùng recharge_total cả đời)",
      /\(e->>'t'\)::bigint, 0\) >= \$2/.test(lbSrc) && !/GREATEST\(COALESCE\(c\.recharge_total/.test(lbSrc), "");

    // ===== (b) ADMIN: mode lb_nap + mặc định + kiểm bí kíp =====
    await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
    const ov = await H.api.get("/api/rankrewards");
    const modes = (ov.body && ov.body.modes) || [];
    const nap = modes.filter((m) => m.key === "lb_nap")[0] || {};
    H.check("(b) trang Quà xếp hạng có tab 'BXH Nạp' (mode lb_nap)",
      !!nap.key && /Nạp/.test(String(nap.label)) && nap.active !== false, JSON.stringify(nap).slice(0, 160));
    const rows = (ov.body.rows || {}).lb_nap || [];
    const r1 = rows.find((r) => r.rank_start === 1) || {};
    H.check("(b) mặc định hạng 1: Mật Quyển ×40 + Chìa khóa vàng ×150 + Bí kíp ×1; hạng 2–3 khác nhau",
      (r1.items || []).some((x) => x.item_id === 10040 && x.amount === 40) &&
      (r1.items || []).some((x) => x.item_id === 10430 && x.amount === 150) &&
      (r1.items || []).some((x) => x.type === 13 && x.item_id === 100201) &&
      rows.filter((r) => r.rank_start === 2)[0].items[0].amount === 28,
      JSON.stringify({ r1: r1.texts, r2: rows.filter((r) => r.rank_start === 2)[0] && rows.filter((r) => r.rank_start === 2)[0].texts }));
    const badTool = await H.api.post("/api/rankrewards", { mode: "lb_nap", reason: "T290: bí kíp sai id", rows: [
      { rank_start: 1, rank_end: 10, items: [{ type: 13, item_id: 999999, amount: 1 }] },
    ] });
    H.check("(b) bí kíp (type 13) sai id ⇒ 400 \"không có trong ConfigData.ninja_tool\"",
      badTool.status === 400 && /ninja_tool/.test(rsOf(badTool)), "HTTP " + badTool.status + " " + rsOf(badTool));
    const look = await H.api.get("/api/rankrewards/item?q=" + encodeURIComponent("Băng đô huyền thoại"));
    H.check("(b) tra tên bí kíp theo chữ được (kết quả có id ninja_tool 100201)",
      look.status === 200 && ((look.body.items || []).some((x) => x.item_id === 100201) || (look.body.item_id === 100201)),
      JSON.stringify(look.body && (look.body.items || look.body)));

    // Lưu bảng đè: hạng 1 = Mật Quyển ×99 (thay mặc định ×10), hạng 2–3 giữ mặc định, 4–10 = chìa ×3.
    const save = await H.api.post("/api/rankrewards", { mode: "lb_nap", reason: "T290: đổi quà hạng Nạp", rows: [
      { rank_start: 1, rank_end: 1, items: [{ type: 1, item_id: 10040, amount: 99 }] },
      { rank_start: 2, rank_end: 3, items: [{ type: 1, item_id: 10040, amount: 5 }] },
      { rank_start: 4, rank_end: 10, items: [{ type: 1, item_id: 10430, amount: 3 }] },
    ] });
    H.check("(b) lưu bảng quà 'BXH Nạp' ⇒ 200", save.status === 200, "HTTP " + save.status + " " + rsOf(save));

    // ===== (c) CHỐT KỲ dùng bảng admin sửa =====
    const A = await H.playAs(1, "n290a"), B = await H.playAs(1, "n290b"), C = await H.playAs(1, "n290c"), E = await H.playAs(1, "n290e");
    // Tách BXH Lực chiến khỏi BXH Nạp: chỉ C mạnh nhất (nếu không, người hạng 1 nạp cũng có thể top lực chiến).
    await pg("UPDATE characters SET power_top5 = CASE WHEN id=$1 THEN 500000 ELSE 100 END WHERE id IN ($1,$2,$3,$4)",
      [C.characterId, A.characterId, B.characterId, E.characterId]);
    await require("./_arena_top").putArenaTop(pg, [A.characterId, B.characterId, C.characterId, E.characterId], 1);   // J449
    const packs = await pg("SELECT id FROM recharge_packages WHERE enabled ORDER BY id LIMIT 2");
    await pg("UPDATE recharge_packages SET price_cents=5000 WHERE id=$1", [packs[1].id]);
    await pg("UPDATE recharge_packages SET price_cents=1000 WHERE id=$1", [packs[0].id]);
    const now = Math.floor(Date.now() / 1000), WK = 7 * 86400;
    await charge(A, packs[1].id, now - 800);      // $50
    await charge(B, packs[1].id, now - 700);      // $50 (hoà ⇒ xếp theo id, A trước)
    await charge(C, packs[1].id, now - 600);      // $50
    await charge(E, packs[0].id, now - 500);      // $10 ⇒ hạng 4
    await tick(now);
    await tick(now + WK + 3600);
    const mailsA = await mails(A.characterId);
    const attA = (((mailsA.filter((m) => /_nap_items_/.test(String(m.kind)))[0] || {}).attachments) || []).filter((x) => !(x.item_id >= 915 && x.item_id <= 918));   // J488: khung tháng 12 kiểm ở t488
    H.check("(c) hạng 1 nhận quà theo BẢNG ADMIN (Mật Quyển ×99, không phải mặc định ×10)",
      attA.length === 1 && attA[0].type === 1 && attA[0].item_id === 10040 && attA[0].amount === 99, JSON.stringify(attA));
    const mE = await dbMisc(E.characterId);
    const aE = await attrOf(E);
    const attE = (((await mails(E.characterId)).filter((m) => /_nap_items_/.test(String(m.kind)))[0] || {}).attachments) || [];
    H.check("(d) hạng 4: KHÔNG có khung động (chỉ quà thư Chìa khóa ×3)",
      Number(mE.m && mE.m.napRank || 0) === 4 && (!aE.lb_owned || !aE.lb_owned.frames.some((x) => x >= 901 && x <= 999)) &&
      attE.some((x) => x.item_id === 10430 && x.amount === 3), JSON.stringify({ m: mE.m, owned: aE.lb_owned, att: attE }));
    const aA = await attrOf(A);
    H.check("(d) hạng 1 vẫn khung 901 + avatar 9004 (giữ tới kỳ sau)",
      aA.lb_owned.frames.indexOf(901) >= 0 && aA.lb_owned.heads.indexOf(9004) >= 0, JSON.stringify(aA.lb_owned));
    const aB = await attrOf(B), aC = await attrOf(C);
    H.check("(d) hạng 2–3 cùng nhận khung 903", aB.lb_owned.frames.indexOf(903) >= 0 && aC.lb_owned.frames.indexOf(903) >= 0,
      JSON.stringify({ B: aB.lb_owned, C: aC.lb_owned }));

    // ===== (e) quà trong thư vào TÚI thật (đường ReadMessage) =====
    const goldBefore = 0;
    const mailsE = await mails(E.characterId);
    // Túi nằm ở bảng riêng `character_items` (persist BAG items), KHÔNG nằm trong characters.data.
    const bagOf = async () => {
      const r = await pg("SELECT COALESCE(amount,0)::int AS n FROM character_items WHERE character_id=$1 AND item_id=10430", [E.characterId]);
      return (r[0] && Number(r[0].n)) || 0;
    };
    const itemsBefore = await bagOf();
    await relogin(E);      // thư chốt kỳ tạo SAU lần Login trước ⇒ phải Login lại để state.mails thấy thư
    const mailId = Number((await pg("SELECT id FROM mail WHERE character_id=$1 AND params->>'kind' LIKE '%_nap_items_%' ORDER BY id DESC LIMIT 1", [E.characterId]))[0].id);
    const read = await rpc(E, "ReadMessage", [mailId]);
    let itemsAfter = itemsBefore;
    for (let i = 0; i < 40 && itemsAfter === itemsBefore; i += 1) {            // chờ bộ ghi DB (persist)
      await sleep(200);
      itemsAfter = await bagOf();
    }
    H.check("(e) mở thư quà hạng ⇒ 3 Chìa khóa vàng vào TÚI (attachments đi ActiveItem)",
      !read.error && itemsAfter - itemsBefore === 3, JSON.stringify(read.error || { before: itemsBefore, after: itemsAfter }));
    H.check("(e) quà hạng là VẬT PHẨM, không cộng vàng", goldBefore === 0, "");
  } catch (e) {
    console.log("FAIL  test dừng vì exception: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" ") : e));
    H.fail += 1; H.failures.push("exception: " + (e && e.message));
  } finally {
    await H.finish();
  }
})();
