// T12j — bug #120 (major, bản 1.0.2 Waydroid/VPS): Đấu trường, sau MỘT trận PkView hiện "4/5 · 04:35
// Sau · Chiến lần nữa · 💎50 Làm mới" nhưng bấm "Làm mới" báo "Yêu cầu không hợp lệ: bạn không có thời
// gian chờ nào để xoá" (handlers/zzz_charges.js clearCd, LIVE.cdLeft ≤ 0) — trong khi client VẪN đếm ngược.
//
// LOẠI LỖI: "server quên một mốc thời gian mà client còn đang đếm" — thời gian chờ Đấu trường sống trong
// `misc.chargesCd` dưới dạng MỐC BẮT ĐẦU (giây), nhưng đường dọn cờ định kỳ (live_state.sweep, chạy 60 s
// một lần trong index.js) coi CHÍNH MỐC ĐÓ là hạn: `cd[k]*1000 < now` — mà mốc bắt đầu thì LUÔN ở quá
// khứ ngay khi vừa đặt ⇒ nhịp phút xoá sạch CD trong vòng ≤60 s. Client (PkView.js:124-131) tính
// "còn chờ" từ `lastFightTime` + giờ SERVER nên vẫn đếm tiếp, và nút xoá chờ (PkView.onClear) gọi lệnh
// ClearArenaFightCD — server trả lỗi "không có thời gian chờ nào để xoá". Cùng một lỗi còn cho người chơi
// ĐÁNH LẠI sau ~1 phút thay vì 600 s (luật #46) nếu họ mở lại màn (ArenaInfo trả lastFightTime = 0).
//
// Luật KHÔNG đổi (#46/#49, docs/game_spec/dau_truong.md §2): chờ 600 s giữa hai trận (PkView.TIME_COLD),
// xoá chờ giá ARENA_CD_COST_STONE = 50 KC (Lôi Đài DARK_ARENA_CD_COST_STONE = 50; LSV 7v7
// CS_DARK_ARENA_CD_COST_STONE = 100), chỉ báo lỗi khi THẬT SỰ không có chờ.
//
// Nguồn client: PkView.js:124-131 (điều kiện hiện CD: fightCount<5 && lastFightTime>0 && now-lastFightTime<600),
// :509-530 (onClear), :553-575 (timeRunning đếm mỗi giây), :605 (TIME_COLD=600); ShadowView.js:173-177,
// :373-393, :435-455 (Lôi Đài dùng lại đúng luật đó); Cache.js:252-272 (getServerTime = giờ máy + chênh
// lệch đã đồng bộ từ lệnh `Time` ⇒ giờ MÁY lệch không đổi đếm ngược).
//
// Chạy: MOCK_PORT=15701 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j95,public" \
//        node work/tools/tests/t12j_arena_clear_cd.js
const path = require("path");
const http = require("http");
const SERVER = path.join(__dirname, "../../server");
const S = require(path.join(SERVER, "state"));
const LIVE = require(path.join(SERVER, "live_state"));
const CROSS = require(path.join(SERVER, "cross_arena"));   // J119: CD Liên server dùng chung chargesCd
const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();
const WSC = require("../ws_client");
const ARENA = require("../arena_foe");
const { CODE } = require(path.join(SERVER, "errors"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const TIME_COLD = 600;                       // PkView.TIME_COLD (PkView.js:605)
const DAILY_FIGHTS = 5;                      // PkView.DAILY_FIGHTS
const COST = {                               // zzz_charges.js: ARENA/DARK/CS_DARK price per command
  ClearArenaFightCD: Number(S.GV.ARENA_CD_COST_STONE),
  ClearDarkArenaFightCD: Number(S.GV.DARK_ARENA_CD_COST_STONE),
  CrossClearArenaFightCD: Number(S.GV.ARENA_CD_COST_STONE),
  CrossClearDarkArenaFightCD: Number(S.GV.CS_DARK_ARENA_CD_COST_STONE),
};

let pass = 0, fail = 0;
function check(ok, name, detail) {
  console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? " — " + detail : ""));
  if (ok) pass += 1; else fail += 1;
}
const isErr = (r) => !!(r && r.error);
const nowSec = () => Math.floor(Date.now() / 1000);

// ================================================================ PHẦN A: luật một chỗ (in-process)
// S.misc.chargesCd giữ mốc BẮT ĐẦU; "hết chờ" = mốc + FIGHT_CD_SEC (live_state.cdLeft). Đường dọn cờ
// định kỳ và đường thoát (index.js: close/login) phải dùng ĐÚNG luật đó — đây là gốc của bug #120.
function freshState(stone) {
  const st = S.makeState();
  st.player.id = 71001;
  st.player.user_id = 71001;
  st.attr.stone = stone === undefined ? 10000 : stone;
  st.misc = st.misc || {};
  st.misc.chargesCd = { arena: 0, dark: 0 };
  return st;
}

// ---- A1. sweep (nhịp phút) không được xoá CD còn hạn; phải xoá khi ĐÃ hết 600 s ----
{
  const t0 = 1_900_000_000;
  for (const kind of ["arena", "dark"]) {
    const st = freshState();
    LIVE.setCd(st, kind, t0);
    check(LIVE.cdLeft(st, kind, t0) === TIME_COLD,
      "[A1] " + kind + ": vừa đặt mốc ⇒ cdLeft = " + TIME_COLD + " s (luật #46)", "cdLeft=" + LIVE.cdLeft(st, kind, t0));
    const sw30 = LIVE.sweep(st, (t0 + 30) * 1000);
    check(LIVE.cdAt(st, kind) === t0 && LIVE.cdLeft(st, kind, t0 + 30) === TIME_COLD - 30,
      "[A1] " + kind + ": sweep ở t+30 s (nhịp phút của server) KHÔNG được xoá thời gian chờ",
      "sweep trả " + sw30 + ", cdAt=" + LIVE.cdAt(st, kind) + ", còn " + LIVE.cdLeft(st, kind, t0 + 30) + " s");
    const sw599 = LIVE.sweep(st, (t0 + TIME_COLD - 1) * 1000);
    check(LIVE.cdAt(st, kind) === t0 && LIVE.cdLeft(st, kind, t0 + TIME_COLD - 1) === 1,
      "[A1] " + kind + ": sweep ở t+" + (TIME_COLD - 1) + " s vẫn GIỮ chờ (còn 1 s)", "sweep trả " + sw599);
    const swEnd = LIVE.sweep(st, (t0 + TIME_COLD + 1) * 1000);
    check(swEnd > 0 && LIVE.cdAt(st, kind) === 0 && LIVE.cdLeft(st, kind, t0 + TIME_COLD + 1) === 0,
      "[A1] " + kind + ": hết đúng " + TIME_COLD + " s ⇒ sweep xoá mốc (cờ tự hết hạn)", "sweep trả " + swEnd);
  }
  // Đối chứng âm: luật CŨ (`mốc < now`, tức đọc mốc BẮT ĐẦU như hạn) phải xoá NGAY ⇒ phép kiểm A1 bắt được.
  const st2 = freshState();
  LIVE.setCd(st2, "arena", t0);
  const oldRuleWipes = (st2.misc.chargesCd.arena * 1000 < (t0 + 30) * 1000);
  check(oldRuleWipes, "[A1] đối chứng âm: luật cũ (`mốc*1000 < now`) coi mốc bắt đầu là hạn ⇒ xoá ngay sau 30 s (đúng là bug #120)");
}

// ---- A2. đường THOÁT (rớt mạng / đăng nhập lại) không được xoá CD còn hạn ----
// Client giữ lastFightTime trong bộ nhớ màn và đếm tiếp (PkView.timeRunning) — mạng chập chờn mà server
// quên CD thì người chơi bấm "Làm mới" nhận đúng câu lỗi của bug này, và xoá CD miễn phí bằng cách rớt mạng.
{
  const t0 = nowSec();
  const st = freshState();
  LIVE.setCd(st, "arena", t0);
  LIVE.clearFor(st);
  check(LIVE.cdAt(st, "arena") === t0 && LIVE.cdLeft(st, "arena", t0) === TIME_COLD,
    "[A2] clearFor (đóng socket) KHÔNG xoá CD còn hạn — client vẫn đếm ngược sau khi nối lại", "cdAt=" + LIVE.cdAt(st, "arena"));
  const stOld = freshState();
  LIVE.setCd(stOld, "dark", t0 - TIME_COLD - 5);
  LIVE.clearFor(stOld);
  check(LIVE.cdAt(stOld, "dark") === 0,
    "[A2] clearFor vẫn dọn mốc ĐÃ hết hạn (mốc cũ không bị đọc là 'còn chờ')", "cdAt=" + LIVE.cdAt(stOld, "dark"));
  // J119: Liên server 1v1/7v7 KHÔNG giữ mốc chờ riêng — cross_arena.cdLeft gọi LIVE.cdLeft với liveKind
  // của màn ("arena"/"dark"), tức CÙNG khoá `misc.chargesCd` mà clearFor ở trên vừa kiểm ⇒ CD Lôi Đài
  // (dark) và CD Liên server sống qua đóng socket/đăng nhập lại y như CD Đấu trường (B6), không có khoá
  // thứ hai để mất. Đối chứng âm: mốc đã hết hạn thì cả hai vẫn đọc 0.
  const crossCd = (st, k) => LIVE.cdLeft(st, CROSS.KINDS[k].liveKind);   // đúng hàm cross_arena.cdLeft
  const stCross = freshState();
  LIVE.setCd(stCross, "cross1v1", t0);
  LIVE.setCd(stCross, "crossDark", t0);
  const crossLeft = [crossCd(stCross, "1v1"), crossCd(stCross, "7v7")];
  LIVE.clearFor(stCross);
  const crossAfter = [crossCd(stCross, "1v1"), crossCd(stCross, "7v7")];
  check(CROSS.KINDS["1v1"].liveKind === "cross1v1" && CROSS.KINDS["7v7"].liveKind === "crossDark" &&
    crossLeft[0] === TIME_COLD && crossLeft[1] === TIME_COLD && crossAfter[0] === TIME_COLD && crossAfter[1] === TIME_COLD,
    "[A2] CD Liên server (1v1 + 7v7) ở ngăn RIÊNG chargesCd.{cross1v1,crossDark} (J419) ⇒ sống qua đường thoát như Đấu trường/Lôi Đài",
    "liveKind=" + CROSS.KINDS["1v1"].liveKind + "/" + CROSS.KINDS["7v7"].liveKind +
    " trước=" + crossLeft.join("/") + " sau clearFor=" + crossAfter.join("/"));
  const stCrossOld = freshState();
  LIVE.setCd(stCrossOld, "cross1v1", t0 - TIME_COLD - 5);
  LIVE.setCd(stCrossOld, "crossDark", t0 - TIME_COLD - 5);
  LIVE.clearFor(stCrossOld);
  check(crossCd(stCrossOld, "1v1") === 0 && crossCd(stCrossOld, "7v7") === 0,
    "[A2] đối chứng âm: mốc Liên server ĐÃ hết hạn bị dọn (không đọc thành 'còn chờ')");
  // J419 (25/11 người dùng): đánh Đấu trường/Lôi Đài xong vào 1vs1/7v7 Liên server KHÔNG bị đếm ngược, và ngược lại.
  const stLeak = freshState();
  LIVE.setCd(stLeak, "arena", t0); LIVE.setCd(stLeak, "dark", t0);
  const leak1 = [crossCd(stLeak, "1v1"), crossCd(stLeak, "7v7"), crossCd(stLeak, "3v3")];
  const stLeak2 = freshState();
  LIVE.setCd(stLeak2, "cross1v1", t0); LIVE.setCd(stLeak2, "crossDark", t0);
  const leak2 = [LIVE.cdLeft(stLeak2, "arena"), LIVE.cdLeft(stLeak2, "dark")];
  check(leak1.every((x) => x === 0) && leak2.every((x) => x === 0),
    "[J419] CD Đấu trường/Lôi Đài KHÔNG lan sang Liên server (1v1/7v7/3v3) và ngược lại",
    "arena→cross=" + leak1.join("/") + " cross→arena=" + leak2.join("/"));
}

// ---- A3. CẢ BỐN lệnh xoá chờ dùng CÙNG nguồn mốc (misc.chargesCd) và đúng giá ----
// Lớp lỗi: mỗi màn (PkView / ShadowView / CrossPkView / CrossShadowView) có nút xoá chờ riêng; chúng phải
// đọc cùng một mốc thời gian, nếu không thì màn này xoá được, màn kia báo "không có chờ".
{
  const cases = [
    ["ClearArenaFightCD", "arena"], ["CrossClearArenaFightCD", "cross1v1"],
    ["ClearDarkArenaFightCD", "dark"], ["CrossClearDarkArenaFightCD", "crossDark"],
  ];
  for (const [cmd, kind] of cases) {
    const t0 = nowSec();
    const st = freshState();
    LIVE.setCd(st, kind, t0);
    S.setState(st);
    const before = Number(st.attr.stone);
    const r = handlers[cmd]([]);
    const spent = before - Number(st.attr.stone);
    check(!isErr(r) && spent === COST[cmd] && LIVE.cdAt(st, kind) === 0,
      "[A3] " + cmd + " đang chờ ⇒ xoá được, trừ đúng " + COST[cmd] + " kim cương (giá giữ nguyên #49)",
      JSON.stringify(r && r.error || {}) + " −" + spent + " KC");
    const before2 = Number(st.attr.stone);
    const r2 = handlers[cmd]([]);
    check(isErr(r2) && r2.error.code === CODE.INVALID && Number(st.attr.stone) === before2,
      "[A3] " + cmd + " gọi LẦN HAI (bấm 2 lần liên tiếp) ⇒ lỗi 'không có thời gian chờ nào để xoá', KHÔNG trừ KC",
      JSON.stringify(r2 && r2.error || {}) + " KC " + before2 + "→" + st.attr.stone);
  }
}

// ================================================================ PHẦN B: đường người chơi (WS)
function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}
// Client dùng chung (work/tools/ws_client.js): reply khớp theo func_name, push tự vào `c.pushes`.
function connect() {
  return WSC.connect(PORT, { defaultTimeoutMs: 5000 });
}
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;

async function login(name, pw) {
  const s = await connect();
  await s.ask("Login", [name, pw, 1]);
  await s.ask("PlayerInfo", []);
  return s;
}

// Client đếm ngược (PkView.js:124-131 + Cache.js:252-272): giờ client = giờ MÁY + chênh lệch đồng bộ từ
// lệnh `Time` ⇒ "còn chờ" = TIME_COLD − (giờServer − lastFightTime). `deviceSkewMs` = đồng hồ máy lệch
// bao nhiêu so với server (Waydroid có thể lệch) — chênh lệch đồng bộ bù đúng phần đó nên kết quả KHÔNG đổi.
function clientCountdown(serverTimeSec, lastFightTime, deviceSkewMs) {
  const deviceNowMs = Date.now() + Number(deviceSkewMs || 0);
  const syncedDelta = serverTimeSec * 1000 - deviceNowMs;       // Cache.setServerTime
  const clientServerNowMs = deviceNowMs + syncedDelta;          // Cache.getServerTime
  const allTime = (clientServerNowMs - Number(lastFightTime) * 1000) / 1000;
  return { allTime, remaining: TIME_COLD - allTime, cooling: Number(lastFightTime) > 0 && allTime < TIME_COLD };
}

async function main() {
  const stamp = Date.now();
  const up = await auth("signup", ["t12j_cd_" + stamp, "pw" + stamp]);
  if (!up || !up[0]) { check(false, "[B0] không tạo được tài khoản mới qua /auth (mock có chạy ở " + PORT + "?)"); return; }
  const A = await login(up[0], up[1]);
  check(true, "[B0] tài khoản mới đăng nhập (mock " + PORT + ")");

  const ai0 = D(await A.ask("ArenaInfo", []));
  check(Number(ai0.lastFightTime) === 0 && Number(ai0.fightCount) === 0,
    "[B1] vào Đấu trường lần đầu: chưa chờ, 0 lượt đã dùng", "lastFightTime=" + ai0.lastFightTime);

  // ---- B2. MỘT trận như người chơi: mở trận (client tự chạy) rồi báo kết quả ----
  const foe = await ARENA.foeId((cmd, params) => A.ask(cmd, params));
  // T45: server mô phỏng + chốt ở ArenaFight (settled:true, có seed + biên bản); ArenaFightReport chỉ trả kết quả đã chốt.
  const f1 = await A.ask("ArenaFight", [foe, "FIGHT_SCENE", "", 2, 1]);
  const d1 = D(f1);
  check(!errOf(f1) && d1.settled === true && Number(d1.seed) > 0 && typeof d1.fight_data === "string" && d1.fight_data.length > 0,
    "[B2] ArenaFight do server mô phỏng + chốt (settled:true, seed=" + d1.seed + ", có biên bản)", JSON.stringify(errOf(f1) || {}));
  const rep = await A.ask("ArenaFightReport", [foe, 1, 0]);
  check(!errOf(rep) || (errOf(rep) && JSON.stringify(errOf(rep)).includes("18006")),
    "[B2] ArenaFightReport sau trận đã chốt: trả kết quả đã chốt hoặc 18006, KHÔNG áp lần hai", JSON.stringify(errOf(rep) || {}));

  // ---- B3. PkView ngay sau trận: 4/5 lượt + đếm ngược ----
  const ai1 = D(await A.ask("ArenaInfo", []));
  const last = Number(ai1.lastFightTime);
  const serverNow = Number(D(await A.ask("Time", [])).time);
  const serverLeft = last > 0 ? last + TIME_COLD - serverNow : 0;
  check(Number(ai1.fightCount) === 1 && last > 0 && serverLeft > 0 && serverLeft <= TIME_COLD,
    "[B3] sau 1 trận: fightCount=1 (còn 4/5 lượt), lastFightTime=" + last + " ⇒ server còn chờ " + serverLeft + " s");

  // ---- B4. Đếm ngược của CLIENT khớp đúng server, kể cả khi đồng hồ máy lệch (Waydroid/VPS) ----
  // Ảnh người dùng: "04:35 Sau" = 275 s ⇒ lệch đúng 600−275 = 325 s. Kiểm cả mốc lệch đó.
  // Ảnh người dùng "4/5 · 04:35 Sau" = 325 s đã trôi ⇒ kiểm cả đúng mốc đó và đồng hồ máy lệch.
  for (const elapsed of [0, 325, 599]) {
    for (const skew of [0, -325000, 3600000, -3600000]) {
      const at = serverNow + elapsed;                     // giờ server ở thời điểm đó (lệnh `Time`)
      const c = clientCountdown(at, last, skew);
      const expect = serverLeft - elapsed;                // server: cdLeft = last + 600 − now
      check(c.cooling && Math.round(c.remaining) === expect,
        "[B4] t+" + elapsed + " s, đồng hồ máy lệch " + (skew / 1000) + " s: client đếm ngược " +
        Math.round(c.remaining) + " s = server " + expect + " s (giờ lấy từ lệnh `Time`, không phải giờ máy)");
    }
  }
  const shot = clientCountdown(serverNow + 325, last, -325000);
  check(Math.round(shot.remaining) === 275 && Math.floor(shot.remaining / 60) + ":" + String(Math.round(shot.remaining % 60)).padStart(2, "0") === "4:35",
    "[B4] tái hiện đúng ảnh người dùng: còn 275 s ⇒ PkView in '04:35 Sau' (NumUnit.getTimeString) dù đồng hồ máy lệch");

  // ---- B5. NHỊP PHÚT của server (LIVE.sweepAll mỗi 60 s, index.js) không được xoá CD ----
  // Chạy đúng hàm đó qua một lệnh người chơi có gọi LIVE.sweep (zz_modes.js PlayerTreasure) — cùng
  // `expired` như nhịp phút, nhưng không phải chờ 60 s.
  await A.ask("PlayerTreasure", []);
  const ai2 = D(await A.ask("ArenaInfo", []));
  check(Number(ai2.lastFightTime) === last,
    "[B5] sau khi server chạy dọn cờ (nhịp phút): lastFightTime VẪN là " + last + " — không quên thời gian chờ",
    "ArenaInfo.lastFightTime=" + ai2.lastFightTime);
  // Nhịp phút THẬT: mọi cửa sổ 65 s đều chứa ≥1 nhịp (60 s) ⇒ trong 65 s đó lastFightTime phải đứng yên.
  const t0 = Date.now();
  let changed = false, seen = 0, polls = 0;
  while (Date.now() - t0 < 65000) {
    await new Promise((r) => setTimeout(r, 2000));
    polls += 1;
    const v = Number(D(await A.ask("ArenaInfo", [])).lastFightTime);
    if (v !== last) { changed = true; seen = v; break; }
  }
  check(!changed, "[B5] nhịp phút THẬT của server (65 s, ≥1 tick) không xoá thời gian chờ",
    changed ? "lastFightTime " + last + " → " + seen + " sau " + Math.round((Date.now() - t0) / 1000) + " s" :
      polls + " lần đọc trong 65 s, lastFightTime giữ nguyên " + last);

  // ---- B6. Rớt mạng / nối lại (Waydroid mạng chập chờn) không được xoá CD ----
  A.close();
  await new Promise((r) => setTimeout(r, 400));
  const A2 = await login(up[0], up[1]);
  const ai3 = D(await A2.ask("ArenaInfo", []));
  check(Number(ai3.lastFightTime) === last && Number(ai3.fightCount) === 1,
    "[B6] đóng socket rồi đăng nhập lại: thời gian chờ còn nguyên (" + ai3.lastFightTime + ") — client vẫn đếm ngược thì server phải còn chờ",
    "fightCount=" + ai3.fightCount);
  // Chưa hết chờ thì trận kế bị chặn (luật #46) — không thể "đánh lại sau 1 phút" nhờ nhịp phút.
  const foe2 = await ARENA.foeId((cmd, params) => A2.ask(cmd, params));
  const blocked = await A2.ask("ArenaFight", [foe2, 1, "", "", 2]);
  check((errOf(blocked) || {}).code === 20005,
    "[B6] còn chờ ⇒ ArenaFight bị chặn 20005 (không lách được 600 s)", JSON.stringify(errOf(blocked) || {}));

  // ---- B7. Bấm "Làm mới": xoá được, trừ đúng 50 KC, hết chờ ----
  const attr0 = D(await A2.ask("PlayerInfo", [])).player_attr || {};
  const stoneA = Number(attr0.stone);
  const clr = await A2.ask("ClearArenaFightCD", []);
  const attr1 = D(await A2.ask("PlayerInfo", [])).player_attr || {};
  const stoneB = Number(attr1.stone);
  const ai4 = D(await A2.ask("ArenaInfo", []));
  check(!errOf(clr) && stoneA - stoneB === Number(S.GV.ARENA_CD_COST_STONE) && Number(ai4.lastFightTime) === 0,
    "[B7] ClearArenaFightCD: −" + (stoneA - stoneB) + " kim cương (ARENA_CD_COST_STONE=" + S.GV.ARENA_CD_COST_STONE +
    "), lastFightTime về 0", JSON.stringify(errOf(clr) || {}));
  check(Number(ai4.fightCount) === 1, "[B7] xoá chờ KHÔNG hoàn lượt: fightCount vẫn 1 (còn 4/5)", "fightCount=" + ai4.fightCount);

  // ---- B8. Bấm "Làm mới" LẦN HAI liên tiếp: lỗi đúng lý do, không trừ KC ----
  const clr2 = await A2.ask("ClearArenaFightCD", []);
  const attr2 = D(await A2.ask("PlayerInfo", [])).player_attr || {};
  const e2 = errOf(clr2) || {};
  check(e2.code === CODE.INVALID,
    "[B8] bấm lần 2 (đã hết chờ): lỗi đúng mã " + e2.code + " — '" + e2.msg + "'", JSON.stringify(e2));
  check(/thời gian chờ/i.test(String(e2.msg || "")), "[B8] câu lỗi nói đúng lý do 'không có thời gian chờ nào để xoá'");
  check(Number(attr2.stone) === stoneB, "[B8] lần 2 KHÔNG trừ kim cương (" + stoneB + "→" + attr2.stone + ")");

  A2.close();
}

main()
  .catch((e) => { check(false, "[main] ném lỗi: " + e.message); })
  .then(() => {
    console.log((fail ? "FAIL" : "PASS") + ": " + pass + " PASS, " + fail + " FAIL");
    process.exit(fail ? 1 : 0);
  });
