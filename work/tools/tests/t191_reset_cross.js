// T191 — reset server phải gỡ dòng của server đó khỏi kho CHUNG server_id = 0 (chat Liên SV, BXH liên server,
// BXH boss ngày); cấu hình id 0 giữ; khởi động lại với dữ liệu mồ côi (kiểu cũ) thì quét lúc khởi động gỡ đúng.
// Chạy: MOCK_PORT=62000 PGDATABASE=ninja_test node work/tools/tests/t191_reset_cross.js
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));
const H = new Harness({
  schema: PORTS.schema("t191", process.env.T191_SCHEMA),
  mockPort: PORTS.mockPort(0, "T191_MOCK_PORT"),
  adminPort: PORTS.adminPort(0, "T191_ADMIN_PORT"),
});
const pg = (t, p) => sql(t, p, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rowOf = async (name) => ((await pg("SELECT data FROM server_state WHERE server_id = 0 AND name = $1", [name]))[0] || {}).data;
const setRow = (name, data) => pg(`INSERT INTO server_state (server_id, name, data) VALUES (0, $1, $2)
  ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data`, [name, JSON.stringify(data)]);
const txt = (r) => ((r.data && r.data.chats) || []).map((c) => c.msg || c.content);

async function relogin(p, sid) {
  const r = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([p.username, p.password]) })).json();
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [Number(r[0]), r[1], sid] }));
  await H.waitFor((x) => x.func_name === "Login", "Login", 10000, ws);
  return ws;
}
const boss = (a, b) => ({ day: new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10), prev: null, tiers: { "70": [
  { pid: a.characterId, name: "A", server_id: 1, damage: 5, at: Math.floor(Date.now() / 1000) + 5 }, { pid: b.characterId, name: "B", server_id: 2, damage: 4, at: Math.floor(Date.now() / 1000) + 5 }] } });
const arena = (a, b) => ({ boards: { "1v1": { "70": { byRank: { 100: a.characterId, 101: b.characterId },
  cards: { [a.characterId]: { server_id: 1 }, [b.characterId]: { server_id: 2 } } } }, "7v7": {} }, defNotes: {} });

(async () => {
  try {
    await H.prepare(); await H.startMock(); await H.startAdmin(); await H.loginAdmin();
    let A = await H.playAs(1, "t191a"), B = await H.playAs(2, "t191b");
    H.check("A gửi LSV", !(await H.rpc("LsvChatSend", ["MSG-A", 0], A.ws)).error);
    H.check("B gửi LSV", !(await H.rpc("LsvChatSend", ["MSG-B", 0], B.ws)).error);
    await sleep(500);
    // Tắt mock, gieo BXH liên server + boss + cấu hình, khởi động lại (quét lúc khởi động KHÔNG gỡ dòng hợp lệ).
    try { A.ws.close(); B.ws.close(); } catch (e) { /* */ }
    await H.stopMock();
    await setRow("crossArena", arena(A, B)); await setRow("csBossBoard", boss(A, B));
    await setRow("limitedArenaCfg", { keep: 1 }); await setRow("rankRewards", { keep: 2 });
    await H.startMock();
    const A2 = await relogin(A, 1), B2 = await relogin(B, 2);
    const h0 = await H.rpc("LsvChatHistory", [], B2);
    H.check("trước reset: LSV có cả MSG-A và MSG-B (quét khởi động giữ dòng hợp lệ)", txt(h0).includes("MSG-A") && txt(h0).includes("MSG-B"), JSON.stringify(txt(h0)));
    H.check("trước reset: BXH còn cả A và B", (await rowOf("crossArena")).boards["1v1"]["70"].byRank[100] === A.characterId);

    // reset server 1
    const s1 = (await pg("SELECT name FROM servers WHERE id = 1"))[0].name;
    const cl = await H.api.post("/api/servers/1/status", { status: "closed", notice: "Đóng để reset dữ liệu", reason: "reset như mới mở" });
    H.check("đóng server 1", cl.status === 200, JSON.stringify(cl.body));
    const res = await H.api.post("/api/servers/1/reset", { confirm: s1, reason: "t191 reset" });
    H.check("reset 200 + đếm dòng chung", res.status === 200 && res.body.deleted.cross_shared >= 3, JSON.stringify(res.body.deleted || res.body));
    await sleep(800);
    // B gửi thêm tin: RAM của mock không được ghi lại tin cũ của A
    await H.rpc("LsvChatSend", ["MSG-B2", 0], B2);
    await sleep(500);
    const h1 = await H.rpc("LsvChatHistory", [], B2);
    H.check("sau reset: LsvChatHistory hết tin A, còn tin B", !txt(h1).includes("MSG-A") && txt(h1).includes("MSG-B") && txt(h1).includes("MSG-B2"), JSON.stringify(txt(h1)));
    const dbChat = JSON.stringify(await rowOf("chat"));
    H.check("DB chat: không còn tin A, còn B", !dbChat.includes("MSG-A") && dbChat.includes("MSG-B"), dbChat.slice(0, 200));
    const ca = await rowOf("crossArena"), bb = await rowOf("csBossBoard");
    const b70 = ca.boards["1v1"]["70"];
    H.check("BXH liên server: không còn A, còn B", !Object.values(b70.byRank).includes(A.characterId) && Object.values(b70.byRank).includes(B.characterId) && !b70.cards[A.characterId] && !!b70.cards[B.characterId], JSON.stringify(b70));
    H.check("BXH boss: không còn A, còn B", bb.tiers["70"].length === 1 && bb.tiers["70"][0].pid === B.characterId, JSON.stringify(bb.tiers));
    H.check("cấu hình admin id 0 còn nguyên", (await rowOf("limitedArenaCfg")).keep === 1 && (await rowOf("rankRewards")).keep === 2);

    // dữ liệu mồ côi kiểu CŨ (id không tồn tại; id có thật nhưng dòng tạo TRƯỚC khi nhân vật được tạo)
    try { A2.close(); B2.close(); } catch (e) { /* */ }
    await H.stopMock();
    const old = Math.floor(Date.now() / 1000) - 86400 * 30;
    await setRow("chat", { seq: 9, world: [
      { id: 1, player_id: 999999, source_server: 1, create_time: old, msg: "ORPHAN-GHOST" },
      { id: 2, player_id: B.characterId, source_server: 2, create_time: old, msg: "ORPHAN-REUSED" },
      { id: 3, player_id: B.characterId, source_server: 2, create_time: Math.floor(Date.now() / 1000) + 5, msg: "KEEP-B" }], guild: {}, private: {}, fights: {} });
    await setRow("csBossBoard", { day: boss(A, B).day, prev: null, tiers: { "70": [{ pid: 999998, server_id: 1, damage: 1, at: 1 }, { pid: B.characterId, server_id: 2, damage: 1, at: Math.floor(Date.now() / 1000) + 5 }] } });
    await H.startMock();
    await sleep(500);
    const c2 = JSON.stringify(await rowOf("chat")), b2 = await rowOf("csBossBoard");
    H.check("quét khởi động: gỡ mồ côi + id dùng lại, giữ dòng hợp lệ", !c2.includes("ORPHAN-GHOST") && !c2.includes("ORPHAN-REUSED") && c2.includes("KEEP-B"), c2.slice(0, 250));
    H.check("quét khởi động: BXH boss gỡ pid không tồn tại", b2.tiers["70"].length === 1 && b2.tiers["70"][0].pid === B.characterId, JSON.stringify(b2.tiers));
    H.check("quét khởi động: cấu hình id 0 còn nguyên", (await rowOf("limitedArenaCfg")).keep === 1);
  } catch (e) { console.log("LỖI TEST: " + (e && e.stack ? e.stack : e)); process.exitCode = 1; }
  finally { await H.finish(); }
})();
