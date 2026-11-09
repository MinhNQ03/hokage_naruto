// T57 — hạng 1 Đấu Trường / Lôi Đài lúc CHỐT kỳ nhận khung avatar Quán quân (ConfigData item 30 / 40,
// item_type 10, quality 2). Nguồn: client SelectFrameView.js (frame_tip_30 = Đấu trường 20h, frame_tip_40 =
// Lôi Đài 21h), zzz_profile.js ChangeFrame (quality 2 cần S.items[frame] > 0), thu.md (thư hạng).
// Chạy: MOCK_PORT=8957 PGDATABASE=ninja_test node work/tools/tests/t57_champion_frame.js
const path = require("path");
const http = require("http");
const WSC = require("../ws_client");
const { Harness, sql } = require("../t7b_harness");
const PORTS = require("../ports");
const SCHEMA = "t57";
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(57, "T57_MOCK_PORT") });
const check = (ok, msg, d) => H.check(msg, !!ok, d);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const D = (r) => (r && r.data) || {};
const get = (p) => new Promise((res) => http.get({ host: "127.0.0.1", port: H.mockPort, path: p }, (r) => {
  let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => res(r.statusCode));
}).on("error", () => res(0)));
const tick = async (e) => { const c = await get("/__tick?now=" + Math.floor(e)); await sleep(500); return c; };
const kindOf = (m) => { try { return String(JSON.parse(m.params || "{}").kind || ""); } catch (e) { return ""; } };
const mails = async (s) => D(await s.ask("MessageInfo", [])).messages || [];
const champ = async (s, pre) => (await mails(s)).filter((m) => kindOf(m).startsWith("champion_frame_" + pre));
const itemN = async (s, id) => { const raw = D(await s.ask("BagInfo", [])).items || []; const it = Array.isArray(raw) ? raw : Object.values(raw); const r = it.find((x) => Number(x.item_id) === id); return r ? Number(r.amount || r.count || r.num) : 0; };

async function newPlayer(tag) {
  const u = "t57" + tag + Date.now() % 1e7, pw = "pw" + u;
  const reg = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, pw]) })).json();
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
  const r = await s.ask("Login", [reg[0], reg[1], 1]);
  s.pid = Number(D(r).player_id); s.reg = reg; s.u = u; s.pw = pw;
  await s.ask("PlayerInfo", []);
  return s;
}
async function reach(s, wantRank) {
  const rows = D(await s.ask("ArenaRank", [])).ranks || [];
  const row = rows.find((x) => Number(x.rank) === wantRank);
  if (!row) throw new Error("bảng không có hạng " + wantRank);
  const f = await s.ask("ArenaFight", [Number(row.fighter_id), "FIGHT_SCENE", "", 2, 1, "WIN"]);
  if (f.error) throw new Error("ArenaFight " + JSON.stringify(f.error));
  return Number((D(await s.ask("ArenaInfo", [])).rank || {}).rank) || 0;
}
async function claim(s, m) { return s.ask("ReadMessage", [Number(m.id)]); }

(async () => {
  console.log("== t57_champion_frame: mock " + H.mockPort + " · schema " + SCHEMA);
  await H.prepare();
  await H.startMock();
  try {
    const now = Date.now() / 1000;
    const B = await newPlayer("b"), A = await newPlayer("a");
    const rb = await reach(B, 2), ra = await reach(A, 1);
    check(rb === 2 && ra === 1, "dựng hạng: B hạng 2, A hạng 1", rb + "/" + ra);
    check((await mails(A)).filter((m) => Number(m.message_type) === 2).length === 0, "chưa tới mốc: chưa có thư hạng");
    await tick(now + 86400);
    // (a)
    let ca = await champ(A, "arena_");
    check(ca.length === 1, "(a) hạng 1 qua 20:00: đúng 1 thư khung Quán quân Đấu Trường", ca.length);
    check(ca[0] && Number(ca[0].message_type) === 3, "(a) thư loại 3 (TYPE_SYS)");
    let ints = ca[0] ? JSON.parse(ca[0].params || "{}") : {};
    check(/Quán quân Đấu Trường/.test(ints.intro || "") && (ints.items || []).some((i) => Number(i.item_id) === 30), "(a) intro + quà item 30", JSON.stringify(ints));
    // (f) thư hạng thường vẫn phát
    check((await mails(A)).filter((m) => Number(m.message_type) === 2).length === 1, "(f) thư thưởng hạng thường (loại 2) vẫn phát cho A");
    check((await mails(B)).filter((m) => Number(m.message_type) === 2).length === 1, "(f) và cho B");
    // (b)
    check((await champ(B, "arena_")).length === 0, "(b) hạng 2: KHÔNG có thư khung");
    // (d) kỳ kế, chưa nhận thư cũ
    await tick(now + 2 * 86400);
    check((await champ(A, "arena_")).length === 1, "(d) 2 kỳ liền, chưa nhận: vẫn đúng 1 thư khung");
    // nhận + ChangeFrame
    const rr = await claim(A, ca[0]);
    check(!rr.error, "nhận thư khung", JSON.stringify(rr.error || ""));
    check((await itemN(A, 30)) === 1, "(a) nhận ⇒ túi có item 30 ×1", await itemN(A, 30));
    const cf = await A.ask("ChangeFrame", [30]);
    check(!cf.error, "(a) ChangeFrame [30] thành công", JSON.stringify(cf.error || ""));
    const cfB = await B.ask("ChangeFrame", [30]);
    check(!!cfB.error, "đối chứng: B chưa có khung ⇒ ChangeFrame [30] bị từ chối");
    // (c) đã có item
    await tick(now + 3 * 86400);
    check((await champ(A, "arena_")).filter((m) => kindOf(m) !== kindOf(ca[0])).length === 0, "(c) đã có item 30: không thư mới (vẫn 1 thư cũ)");

    // (e) Lôi Đài: người LẦN ĐẦU vào Lôi Đài (ghi mốc kỳ lúc có hạng), rồi hạng 1 qua 21:00
    const E = await newPlayer("e");
    const di = await E.ask("DarkArenaInfo", []);
    check(!di.error, "E mở Lôi Đài lần đầu", JSON.stringify(di.error || ""));
    const mk = await sql("SELECT data->'misc'->'sideDark'->>'mailDay' AS d FROM characters WHERE id=$1", [E.pid], SCHEMA);
    E.ws && 0;
    E.close();
    for (let i = 0; i < 40; i += 1) { const r = await sql("SELECT online_at FROM characters WHERE id=$1", [E.pid], SCHEMA); if (!r[0] || r[0].online_at === null) break; await sleep(200); }
    const row = (await sql("SELECT data->'misc'->'sideDark' AS sd, data->'misc'->'darkArena'->>'rank' AS rk FROM characters WHERE id=$1", [E.pid], SCHEMA))[0] || {};
    check(row.sd && row.sd.mailDay && Number(row.rk) > 0, "(e) mốc kỳ sideDark.mailDay ghi NGAY lúc có hạng", JSON.stringify(row));
    // T63: hạng Lôi Đài là bảng CHUNG ⇒ đặt qua hook test (không sửa bản sao trong DB).
    await get("/__dark_rank?pid=" + E.pid + "&rank=1&sid=1");
    const E2 = await WSC.connect(H.mockPort, { defaultTimeoutMs: 10000 });
    await E2.ask("Login", [E.reg[0], E.reg[1], 1]); await E2.ask("PlayerInfo", []);
    await tick(now + 86400);
    const ce = await champ(E2, "dark_");
    check(ce.length === 1, "(e) Lôi Đài hạng 1 qua 21:00 (người lần đầu): có thư khung 40", ce.length);
    check((await mails(E2)).filter((m) => Number(m.message_type) === 15).length === 1, "(f) thư hạng Lôi Đài (loại 15) vẫn phát");
    if (ce[0]) await claim(E2, ce[0]);
    check((await itemN(E2, 40)) === 1, "(e) nhận ⇒ item 40 ×1", await itemN(E2, 40));
    const cf2 = await E2.ask("ChangeFrame", [40]);
    check(!cf2.error, "(e) ChangeFrame [40] thành công", JSON.stringify(cf2.error || ""));
    await tick(now + 2 * 86400);
    check((await champ(E2, "dark_")).filter((m) => kindOf(m) !== kindOf(ce[0])).length === 0, "(c) Lôi Đài đã có item 40: không thư mới");
  } catch (e) {
    check(false, "lỗi test: " + (e && e.stack || e));
  }
  await H.finish();
})();
