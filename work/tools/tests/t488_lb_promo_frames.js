// T488 (J488) — khung động 915–917 (game tham khảo) = quà VĨNH VIỄN top BXH Nạp/Lực chiến mỗi lần chốt tuần tháng 12.
// Cách chạy: PGDATABASE=ninja_test node work/tools/tests/t488_lb_promo_frames.js
const path = require("path");
const PORTS = require("../ports");
const { Harness, sql } = require("../t7b_harness");
const ROOT = path.join(__dirname, "../..");
const H = new Harness({
  schema: process.env.T488_SCHEMA || PORTS.schema("j488", "T488_SCHEMA"),
  mockPort: PORTS.mockPort(43, "T488_MOCK_PORT"),
  adminPort: PORTS.adminPort(43, "T488_ADMIN_PORT"),
});
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rpc = (p, name, params) => H.rpc(name, params || [], p.ws);
const D = (r) => (r && r.data) || {};
const tick = async (sec) => { await (await fetch(H.mock + "/__tick?now=" + sec)).json(); await sleep(900); };
const frameAtt = async (id) => (await pg("SELECT params->>'kind' AS kind, attachments FROM mail WHERE character_id=$1 AND params->>'kind' LIKE 'lb_reward_%' ORDER BY id", [id]))
  .flatMap((m) => (m.attachments || []).filter((x) => x.item_id >= 915 && x.item_id <= 918).map((x) => m.kind.replace(/_\d+$/, "") + ":" + x.item_id));
async function relogin(p) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  await sleep(1200);
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  await H.waitFor((x) => x.func_name === "Login", "Login lại", 8000, ws);
  p.ws = ws; H.ws = ws;
  await rpc(p, "PlayerInfo");
}

(async () => {
  try {
    const LR = require(path.join(ROOT, "server/lb_reward"));
    const IDS = require(path.join(ROOT, "server/lb_ids"));
    const VN = (y, m, d) => Date.UTC(y, m - 1, d) / 1000 - 7 * 3600;
    H.check("(a) lb_ids có 915–918 (admin/quà nhận ra id)", [915, 916, 917, 918].every((i) => IDS.cfg(i) && IDS.cfg(i).kind === "frame"), "");
    const pf = (t, r) => LR.promoFrame(t, r);
    H.check("(a) bảng hạng: 1⇒915, 2–3⇒917, 4–10⇒916, 11⇒0", pf(VN(2026, 12, 7), 1) === 915 && pf(VN(2026, 12, 14), 3) === 917 &&
      pf(VN(2026, 12, 21), 4) === 916 && pf(VN(2026, 12, 28), 10) === 916 && pf(VN(2026, 12, 28), 11) === 0, "");
    H.check("(a) cửa sổ: chốt 30/11 và 11/01 KHÔNG trao; chốt 07/12 và 04/01 có", pf(VN(2026, 11, 30), 1) === 0 && pf(VN(2027, 1, 11), 1) === 0 &&
      pf(VN(2026, 12, 7), 1) === 915 && pf(VN(2027, 1, 4), 1) === 915, "");
    const fs = require("fs");
    const pj = fs.readFileSync(path.join(ROOT, "client/src/baseModel/Player.js"), "utf8");
    H.check("(a) client LbReward.CFG có f915–f918 + ảnh lb_fx_915–918", [915, 916, 917, 918].every((i) => pj.includes("f" + i + ": {kind: \"frame\", id: " + i) &&
      fs.existsSync(path.join(ROOT, "client/res/lb_reward/lb_fx_" + i + ".plist")) && fs.existsSync(path.join(ROOT, "client/res/lb_reward/lb_fx_" + i + ".png"))), "");

    await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
    const P = [];
    for (let i = 0; i < 11; i += 1) P.push(await H.playAs(1, "n488" + i));
    for (let i = 0; i < 11; i += 1) await pg("UPDATE characters SET power_top5 = $2 WHERE id=$1", [P[i].characterId, 1000000 - i * 1000]);
    await pg("UPDATE characters SET power_top5 = 100 WHERE id NOT IN (" + P.map((p) => Number(p.characterId)).join(",") + ")");
    await require("./_arena_top").putArenaTop(pg, P.map((p) => Number(p.characterId)), 1);
    const sid = Number((await pg("SELECT server_id FROM characters WHERE id=$1", [P[0].characterId]))[0].server_id);

    // Kỳ đầu: chốt 30/11 (lập mốc), rồi BẢN CŨ chốt 07/12 (giả lập: sổ idx kỳ 07/12, không promoSent) ⇒ bản mới phải BÙ.
    await tick(VN(2026, 12, 1));
    const idx = LR.periodIdx(VN(2026, 12, 8), 7);
    const ids = P.map((p) => Number(p.characterId));
    await pg("UPDATE server_state SET data = jsonb_build_object('idx', $2::int, 'cycle', 7, 'nap', 0, 'pow', $3::bigint, 'napTop', '[]'::jsonb, 'powTop', $4::jsonb) WHERE server_id=$1 AND name='lb_reward'",
      [sid, idx, ids[0], JSON.stringify(ids.slice(0, 10).map((id, i) => ({ id, rank: i + 1 })))]);
    await tick(VN(2026, 12, 8));
    await tick(VN(2026, 12, 9));     // tick lại cùng kỳ ⇒ không bù hai lần
    const got = []; for (const p of P) got.push((await frameAtt(p.characterId)).join(","));
    const exp = ["lb_reward_promo:915", "lb_reward_promo:917", "lb_reward_promo:917"].concat(Array(7).fill("lb_reward_promo:916"), [""]);
    H.check("(b) bù kỳ 07/12 do bản cũ chốt: mỗi hạng ĐÚNG 1 khung (1⇒915, 2–3⇒917, 4–10⇒916, 11 không)", JSON.stringify(got) === JSON.stringify(exp), JSON.stringify(got));

    // Mở thư ⇒ sở hữu vĩnh viễn thật.
    const p0 = P[0]; await relogin(p0);
    const mid = Number((await pg("SELECT id FROM mail WHERE character_id=$1 AND params->>'kind' LIKE 'lb_reward_promo_%'", [p0.characterId]))[0].id);
    const rd = await rpc(p0, "ReadMessage", [mid]);
    await sleep(1500);
    const own = (await pg("SELECT data#>'{misc,framesOwned}' AS f FROM characters WHERE id=$1", [p0.characterId]))[0].f || [];
    const attr = D(await rpc(p0, "PlayerInfo")).player_attr || {};
    H.check("(c) mở thư ⇒ misc.framesOwned có 915 + attr.lb_owned báo client", !rd.error && own.map(Number).includes(915) &&
      JSON.stringify(attr.lb_owned || attr.avatar_frame_ids || "").includes("915"), JSON.stringify({ err: rd.error, own, lb: attr.lb_owned }));
    const ch = await rpc(p0, "ChangeFrame", [915]);
    H.check("(c) đeo được khung 915 (ChangeFrame không lỗi)", !ch.error, JSON.stringify(ch.error || "").slice(0, 160));

    // Chốt 14/12 bình thường: khung kèm THẲNG trong thư quà hạng; hạng 1 đã có 915 ⇒ không kèm lại; Nạp+Lực chiến không kèm đôi.
    await tick(VN(2026, 12, 15));
    const w2 = (await frameAtt(p0.characterId)).filter((x) => !x.startsWith("lb_reward_promo"));
    H.check("(d) chốt 14/12: người đã có 915 KHÔNG nhận 915 lần nữa", w2.length === 0, JSON.stringify(w2));
    const book = (await pg("SELECT data FROM server_state WHERE server_id=$1 AND name='lb_reward'", [sid]))[0].data;
    let okD = true, badD = "";
    for (const x of book.powTop || []) {
      if (Number(x.id) === Number(p0.characterId)) continue;
      const f = LR.promoFrame(VN(2026, 12, 14), Number(x.rank));
      const pw = (await frameAtt(x.id)).filter((k) => k.startsWith("lb_reward_pow_items"));
      const hadBefore = (await frameAtt(x.id)).some((k) => k === "lb_reward_promo:" + f);   // chưa mở thư cũ ⇒ chưa sở hữu ⇒ vẫn kèm
      if (JSON.stringify(pw) !== JSON.stringify(["lb_reward_pow_items:" + f])) { okD = false; badD += " #" + x.rank + ":" + JSON.stringify(pw) + (hadBefore ? "(có thư cũ)" : ""); }
    }
    H.check("(d) chốt 14/12: mỗi hạng Lực chiến (chưa sở hữu) nhận đúng 1 khung trong thư pow_items theo hạng sổ", okD, badD);
    // Ngoài cửa sổ: chốt 11/01 không trao khung.
    const before = (await frameAtt(P[5].characterId)).length;
    await tick(VN(2027, 1, 12));
    H.check("(e) chốt 11/01 (hết tháng 12) KHÔNG kèm khung", (await frameAtt(P[5].characterId)).length === before, "");
  } catch (e) {
    console.log("FAIL  test dừng vì exception: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" ") : e));
    H.fail += 1; H.failures.push("exception: " + (e && e.message));
  } finally {
    await H.finish();
  }
})();
