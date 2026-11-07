// J71 — 3 việc của nhánh task/T18-hide-ledger-refresh:
//   #145 nút "Đổi" ở Lôi Đài (và cùng loại) phải ra danh sách đối thủ KHÁC lần trước;
//   #146 ẩn server khỏi màn chọn server (hàng loạt, từ web admin);
//   #147 bộ dọn ledger phình (admin/purge.js 04:00).
//
// Kiểm:
//   A. CLIENT (kiểm tĩnh): ChatSocietyView.onExit gỡ listener của chính view (như ChatWorldView:279);
//      ServerListView không lỗi khi server đã lưu KHÔNG còn trong danh sách (chọn server đầu tiên) và
//      danh sách RỖNG thì thoát sớm, không vẽ màn với dữ liệu rỗng.
//   B. #145 Đầu-cuối qua WS: 3 lần "Đổi" liên tiếp ở Lôi Đài (MatcDarkhFighters) và ở Đấu trường
//      (MatchFighters) ra 3 danh sách KHÁC nhau; mỗi danh sách: đúng số ô, không trùng trong danh sách,
//      mọi hạng đều CAO HƠN mình, và MỌI đối thủ hiện ra đều mở được đội hình (đánh được).
//      ĐỐI CHỨNG ÂM: công thức CŨ (r-1, r-2, r-3 cố định) cho 3 lần GIỐNG HỆT nhau ⇒ chính phép kiểm
//      "3 danh sách khác nhau" phải FAIL trên code cũ.
//   C. #146: ẩn 1 server qua API admin ⇒ danh sách server của game KHÔNG còn nó (kể cả người đã có nhân
//      vật ở đó, trước đó vẫn thấy); Login vào thẳng bị từ chối ĐÚNG mã 5 + câu của server đóng; người
//      ĐANG online trên server đó vẫn chơi tiếp (không bị ngắt); admin_audit_log có dòng server_hide;
//      hiện lại ⇒ danh sách + Login trở về như cũ; ẩn TẤT CẢ ⇒ danh sách rỗng (client không văng).
//      Vai trò: gọi API khi chưa đăng nhập = 401 (cùng cửa với nút đóng/mở server).
//   D. #147: purge xoá theo lô đúng luật (exp 14 ngày, còn lại 90 ngày, error_log 30 ngày), KHÔNG đụng
//      source='admin' và admin_audit_log; dòng MỚI không bị xoá; --dry-run chỉ đếm; đổi hằng số qua
//      biến môi trường thì không xoá nữa (đối chứng âm: luật do hằng số quyết định, không phải "xoá hết").
//
// Cách chạy tay: PGDATABASE=ninja_test MOCK_PORT=43000 node work/tools/tests/t18_hide_ledger_refresh.js
// Cổng/schema suy ra từ MOCK_PORT qua work/tools/ports.js; DB chỉ ninja_test (PORTS.testDatabase()).
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");
const { Harness, sql } = require("../t7b_harness");

const SCHEMA = PORTS.schema("t18");
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(60, "T18_MOCK_PORT"), adminPort: PORTS.adminPort(60, "T18_ADMIN_PORT") });
const pg = (text, params) => sql(text, params, H.schema);
const ROOT = path.join(__dirname, "../..");
const REPO = path.join(ROOT, "..");
const DB = PORTS.testDatabase();

const serverList = async () => (await (await fetch(H.mock + "/auth?api=get_server_list", { method: "POST", body: "[]" })).json());
async function session(username, password) {
  const r = await (await fetch(H.mock + "/auth?api=signin", { method: "POST", body: JSON.stringify([username, password]) })).json();
  return { accountId: Number(r[0]), key: r[1] };
}
async function tryLogin(sess, serverId) {
  const ws = await H.connect();
  ws.send(JSON.stringify({ func_name: "Login", params: [sess.accountId, sess.key, serverId] }));
  const reply = await H.waitFor((p) => p.func_name === "Login", "reply Login", 8000, ws);
  try { ws.close(); } catch (e) { /* đã đóng */ }
  return reply;
}
// Công thức CŨ của dark_arena.foeRanks (trước J71): 3 hạng NGAY TRÊN hạng của mình, cố định.
const oldFoeRanks = (r) => [r - 1, r - 2, r - 3].filter((x) => x >= 1);

(async () => {
  let charId = 0;
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();

    // ================================================================ A. kiểm tĩnh phía client
    const society = fs.readFileSync(path.join(ROOT, "client/src/modules/chat/ChatSocietyView.js"), "utf8");
    const world = fs.readFileSync(path.join(ROOT, "client/src/modules/chat/ChatWorldView.js"), "utf8");
    const exits = (src) => (src.match(/onExit\s*:\s*function[\s\S]{0,400}?\n\s{4}\}/) || [""])[0];
    H.check("A1 ChatSocietyView.onExit gỡ listener của chính view (removeListenerByDelgate(this)) như ChatWorldView",
      /removeListenerByDelgate\(this\)/.test(exits(society)) && /removeListenerByDelgate\(this\)/.test(exits(world)),
      "ChatSocietyView " + exits(society).replace(/\s+/g, " ").slice(0, 130));
    H.check("A2 ChatSocietyView.onExit vẫn gỡ delegate riêng (delgate_SocietyChat) — không mất bản sửa cũ",
      /delgate_SocietyChat/.test(exits(society)));

    const srvView = fs.readFileSync(path.join(ROOT, "client/src/modules/login/ServerListView.js"), "utf8");
    const fallback = (srvView.match(/if \(!_this\.last_server\)[\s\S]{0,700}?\}/) || [""])[0];
    H.check("A3 ServerListView: server đã lưu mà KHÔNG còn trong danh sách ⇒ giữ NGUYÊN bản gốc, chọn server MỚI NHẤT (servers[len - 1])",
      /servers\[len - 1\]/.test(fallback), fallback.replace(/\s+/g, " ").slice(0, 160));
    H.check("A4 ServerListView: danh sách RỖNG thì báo lỗi rồi THOÁT SỚM (return trước initServer) — không văng",
      /len\s*<=\s*0[\s\S]{0,220}?return/.test(srvView) &&
      srvView.indexOf("len <= 0") < srvView.indexOf("_this.initServer()"));
    const appJs = fs.readFileSync(path.join(ROOT, "admin/public/app.js"), "utf8");
    H.check("A5 trang Lịch sử admin ghi rõ cửa sổ lưu: \"Tiền tệ giữ 90 ngày, exp giữ 14 ngày\"",
      appJs.indexOf("Tiền tệ giữ 90 ngày, exp giữ 14 ngày") >= 0);
    H.check("A6 trang Tổng quan admin hiện dung lượng bảng ledger bằng pg_total_relation_size",
      /pg_total_relation_size\('ledger'\)/.test(fs.readFileSync(path.join(ROOT, "admin/api/overview.js"), "utf8")) &&
      /ledger_bytes/.test(appJs));

    // ================================================================ B. #145 nút "Đổi"
    const player = await H.playAs(1, "t18");
    charId = player.characterId;

    // Hạng THẬT của mình lấy từ reply DarkArenaInfo (`rank.rank`, ShadowView.js:56-190) TRƯỚC các lần
    // "Đổi" — mock bốc đối thủ trong dải hạng CAO HƠN mình nên max(danh sách)+1 có thể vẫn thấp hơn
    // hạng thật ⇒ B4 đỏ giả dù matchRanks đúng luật.
    const darkInfo = await H.rpc("DarkArenaInfo", []);
    const myRank = Number(darkInfo.data && darkInfo.data.rank && darkInfo.data.rank.rank) || 0;

    // Lôi Đài: 3 lần bấm "Đổi" liên tiếp.
    const dark = [];
    const darkIds = [];
    for (let i = 0; i < 3; i += 1) {
      const r = await H.rpc("MatcDarkhFighters", []);
      const rows = Object.values(r.data || {}).sort((a, b) => Number(a.rank) - Number(b.rank));
      dark.push(rows.map((x) => Number(x.rank)));
      darkIds.push(rows.map((x) => Number(x.fighter_id || x.player_id)));
    }
    H.check("B1 Lôi Đài: mỗi lần bấm Đổi trả đúng 3 đối thủ", dark.every((r) => r.length === 3), JSON.stringify(dark));
    H.check("B2 Lôi Đài: 3 lần Đổi liên tiếp ra 3 DANH SÁCH KHÁC NHAU (đúng lỗi #145)",
      new Set(dark.map((r) => r.join(","))).size === 3, JSON.stringify(dark));
    H.check("B3 Lôi Đài: không trùng hạng trong cùng một danh sách",
      dark.every((r) => new Set(r).size === r.length), JSON.stringify(dark));
    H.check("B4 Lôi Đài: mọi đối thủ đều CAO HƠN hạng của mình (hạng nhỏ hơn = cao hơn)",
      dark.every((r) => r.every((x) => x >= 1 && x < myRank)), "myRank " + myRank + " " + JSON.stringify(dark));
    let fightable = true;
    for (let i = 0; i < darkIds.length; i += 1) {
      for (const id of darkIds[i]) {
        const foe = await H.rpc("PlayerDarkArenaInfo", [id]);
        if (!foe.data || foe.error || Number(foe.data.player_id) !== Number(id)) fightable = false;
      }
    }
    H.check("B5 Lôi Đài: MỌI đối thủ hiện ra đều mở được đội thủ (đánh được), không có dòng ma", fightable);

    // Đối chứng âm: công thức CŨ cho 3 lần GIỐNG HỆT ⇒ phép kiểm B2 phải FAIL nếu code quay lại cũ.
    const old3 = [0, 1, 2].map(() => oldFoeRanks(myRank));
    H.check("B6 ĐỐI CHỨNG ÂM: công thức cũ (r-1,r-2,r-3 cố định) cho 3 lần GIỐNG NHAU ⇒ B2 bắt được lỗi cũ",
      new Set(old3.map((r) => r.join(","))).size === 1, JSON.stringify(old3));

    // Đấu trường thường (#116 đã sửa): cùng phép kiểm, để chế độ chạy được thứ hai cũng nằm trong danh sách.
    const arena = [];
    for (let i = 0; i < 3; i += 1) {
      const r = await H.rpc("MatchFighters", []);
      arena.push(Object.keys(r.data || {}).map(Number).sort((a, b) => a - b));
    }
    H.check("B7 Đấu trường: 3 lần Đổi liên tiếp ra 3 danh sách khác nhau (không tái phát #116)",
      arena.every((r) => r.length === 5) && new Set(arena.map((r) => r.join(","))).size === 3, JSON.stringify(arena));

    // 3 chế độ còn lại: từ J100 Liên server CÓ THẬT (server/cross_arena.js) nên CrossMatcDarkhFighters
    // trả MAP hạng→dòng đối thủ, client vẽ 3 ô (CrossPKChallengeView.js:74-95) — kỳ vọng cũ "chưa model,
    // trả rỗng" đã hết hiệu lực (J114). Đấu trường giới hạn (LimitedArenaOpponents) vẫn chưa model.
    const cross = await H.rpc("CrossMatcDarkhFighters", []);
    H.check("B8 Liên server (CrossMatcDarkhFighters) đã CÓ THẬT: trả đúng 3 ô đối thủ (hạng + dòng thủ)",
      !cross.error && Object.keys(cross.data || {}).length === 3,
      cross.error ? JSON.stringify(cross.error) : Object.keys(cross.data || {}).join(","));

    // ---------------------------------------------------------------- B9-B12 (J79): mức HÀM THUẦN
    // Hạng cao (dưới ~40) bấm "Đổi" chỉ đổi được 1 đối thủ, có lúc ra y nguyên. Gốc: dải cũ
    // `lo = r - step*TEAM_SIZE` (step = round(r/25)) quá hẹp, trừ danh sách cần tránh là gần hết dải,
    // phần thiếu lại bốc TỪ hi XUỐNG nên luôn giữ hạng sát mình. Nay dải tối thiểu want*4 và bốc ngẫu
    // nhiên. Test gọi thẳng `arena_ladder.matchRanks(..., rnd, count)` với rnd ghim seed.
    const LADDER2 = require("../../server/arena_ladder");
    const seeded = (seed) => {
      let s = seed >>> 0;
      return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    };
    // Công thức CŨ (đối chứng âm) — chép đúng thân hàm trước J79.
    const oldMatch = (myRank, prev, rnd, count) => {
      const r = Number(myRank) || 0;
      const want = Math.max(1, Number(count) || 5);
      if (!r) return [];
      const avoid = new Set((prev || []).map(Number).filter((x) => x >= 1 && x < r));
      if (r <= 6) {
        const all = [1, 2, 3, 4, 5, 6].filter((x) => x !== r);
        const higher = all.filter((x) => x < r);
        const pool = higher.length >= want ? higher : all;
        const fresh = pool.filter((x) => !avoid.has(x));
        return fresh.concat(pool.filter((x) => !fresh.includes(x))).slice(0, want);
      }
      const step = Math.max(1, Math.round(r / 25));
      const lo = Math.max(1, r - step * 5);
      const hi = r - 1;
      const out = [];
      for (let i = 0; i < 400 && out.length < want; i++) {
        const x = lo + Math.floor(rnd() * (hi - lo + 1));
        if (x < 1 || x >= r || out.includes(x) || avoid.has(x)) continue;
        out.push(x);
      }
      for (let x = hi; x >= lo && out.length < want; x--) if (!out.includes(x)) out.push(x);
      return out.sort((a, b) => a - b);
    };
    const runs = (fn, r, count, seed) => {
      const rnd = seeded(seed);
      const out = [];
      let prev = [];
      for (let i = 0; i < 20; i += 1) { const cur = fn(r, prev, rnd, count); out.push(cur); prev = cur; }
      return out;
    };
    const changedAvg = (lists) => {
      let sum = 0;
      for (let i = 1; i < lists.length; i += 1) {
        const beforeSet = new Set(lists[i - 1]);
        sum += lists[i].filter((x) => !beforeSet.has(x)).length;
      }
      return sum / (lists.length - 1);
    };
    const identicalPair = (lists) => lists.some((l, i) => i > 0 && l.join(",") === lists[i - 1].join(","));
    // J97 (#167): dải là MỘT NỬA hạng ⇒ hạng 12 chỉ có 6 hạng (6..11) nên 5 ô KHÔNG thể đổi ≥ 2/3 mỗi
    // lần (tối đa 1 hạng mới/lần). Bỏ ca hạng 12 khỏi count 5, giữ ca dải đủ rộng (30, 50).
    for (const [count, ranks] of [[3, [8, 12, 20, 30, 50]], [5, [30, 50]]]) {
      for (const r of ranks) {
        const got = runs(LADDER2.matchRanks, r, count, 1000 + r * 7 + count);
        const bad = [];
        if (got.some((l) => l.length !== count)) bad.push("số ô khác " + count);
        if (got.some((l) => new Set(l).size !== l.length)) bad.push("trùng hạng trong danh sách");
        if (got.some((l) => l.some((x) => !(x >= 1 && x < r)))) bad.push("có hạng KHÔNG cao hơn mình");
        if (identicalPair(got)) bad.push("có lần Đổi ra y nguyên lần trước");
        const avg = changedAvg(got);
        if (avg < (2 / 3) * count) bad.push("trung bình chỉ đổi " + avg.toFixed(2) + "/" + count);
        H.check("B9 count " + count + " hạng " + r + ": 20 lần Đổi liên tiếp lần nào cũng KHÁC lần trước, "
          + "trung bình đổi >= 2/3 số đối thủ, mọi hạng nhỏ hơn " + r,
          bad.length === 0, bad.length ? bad.join("; ") + " " + JSON.stringify(got.slice(0, 4)) : "avg đổi " + avg.toFixed(2) + "/" + count);

        // Đối chứng âm: phép kiểm B9 PHẢI FAIL với công thức cũ. Ở count 3 công thức cũ vẫn đổi được
        // đúng 2/3 (ngưỡng) nên phải kiểm thêm GỐC: dải cũ chỉ `step*5` hạng (5 hạng ở hạng cao), hẹp
        // hơn mức tối thiểu `want*4` mà đề bài chốt ⇒ không đủ chỗ bốc.
        const old = runs(oldMatch, r, count, 1000 + r * 7 + count);
        const oldBand = Math.min(r - 1, 5 * Math.max(1, Math.round(r / 25)));
        const oldBad = identicalPair(old) || changedAvg(old) < (2 / 3) * count
          || old.some((l) => l.length !== count) || oldBand < count * 4;
        H.check("B10 ĐỐI CHỨNG ÂM hạng " + r + " count " + count + ": công thức CŨ vi phạm phép kiểm B9",
          oldBad, "avg đổi " + changedAvg(old).toFixed(2) + "/" + count + " · dải cũ " + oldBand + " hạng (tối thiểu "
          + count * 4 + ")" + (identicalPair(old) ? " · có lần y nguyên" : "") + " " + JSON.stringify(old.slice(0, 3)));
      }
    }
    // Lôi Đài phải dùng CHUNG dải với Đấu trường (không chép công thức riêng) — kiểm tĩnh lẫn hành vi.
    const darkSrc = fs.readFileSync(path.join(ROOT, "server/dark_arena.js"), "utf8");
    H.check("B11 Lôi Đài dùng CHUNG dải hạng: dark_arena.rankBand gọi LADDER.rankBand (không tự tính lo)",
      /function rankBand\(myRank\)\s*\{\s*return LADDER\.rankBand\(myRank, TEAMS\);\s*\}/.test(darkSrc)
      && !/const lo = r <= 6 \? 1 : Math\.max\(1, r - step \* TEAMS\)/.test(darkSrc));
    // J97 (#167): dải là MỘT NỬA hạng (r > 10 ⇒ [floor(r/2), r-1]; r ≤ 10 ⇒ [1, r-1]) — không còn
    // công thức `step = round(r/25)` của f223c82b. Kỳ vọng cũ ([1..r-1] cho mọi r) đã sửa theo.
    // J99: top 4 KHÔNG còn "chỉ hạng cao hơn" — hạng 1 thấy 2,3,4 (kỳ vọng cũ `rankBand(1).length === 0`).
    H.check("B12 dải hạng = MỘT NỬA hạng (r > 10 ⇒ [floor(r/2), r-1]; r ≤ 10 ⇒ [1, r-1]); r ≤ 4 ⇒ {1,2,3,4}\\{r}",
      JSON.stringify(LADDER2.rankBand(20, 5)) === JSON.stringify([10, 11, 12, 13, 14, 15, 16, 17, 18, 19])
      && LADDER2.rankBand(105, 5).length === 53 && LADDER2.rankBand(10, 5)[0] === 1
      && JSON.stringify(LADDER2.rankBand(1, 5)) === JSON.stringify([2, 3, 4])
      && JSON.stringify(LADDER2.rankBand(4, 5)) === JSON.stringify([1, 2, 3]),
      "r20 ⇒ " + JSON.stringify(LADDER2.rankBand(20, 5)) + " · r105 ⇒ " + LADDER2.rankBand(105, 5).length + " hạng"
        + " · r10 ⇒ " + JSON.stringify(LADDER2.rankBand(10, 5)) + " · r1 ⇒ " + JSON.stringify(LADDER2.rankBand(1, 5))
        + " · r4 ⇒ " + JSON.stringify(LADDER2.rankBand(4, 5)));

    // ================================================================ C. #146 ẩn server
    // Nhân vật của `player` ĐÃ ở server 1 ⇒ đây chính là ca "người đã có nhân vật ở server bị ẩn".
    const sess = await session(player.username, player.password);
    const before = await serverList();
    H.check("C1 trước khi ẩn: danh sách server có server 1 (người chơi có nhân vật ở đó thấy nó)",
      before.servers.some((s) => s.id === 1), JSON.stringify(before.servers.map((s) => s.id)));

    const unauth = await new Api2(H.adminBase).post("/api/servers/hidden", { ids: [1], hidden: true, reason: "thử" });
    H.check("C2 API ẩn server đòi đăng nhập như nút đóng/mở server (chưa đăng nhập ⇒ 401)", unauth.status === 401,
      String(unauth.status));

    const hide = await H.api.post("/api/servers/hidden", { ids: [1], hidden: true, reason: "Gộp server 1 vào server 2 theo kế hoạch" });
    H.check("C3 admin ẩn server 1: 200, changed=1", hide.status === 200 && (hide.body.changed || []).length === 1,
      JSON.stringify(hide.body.error || hide.body.changed));
    const rowsAfter = await H.api.get("/api/servers");
    H.check("C4 bảng server của admin có cột trạng thái ẩn (hidden=true cho server 1)",
      rowsAfter.status === 200 && rowsAfter.body.rows.find((r) => r.id === 1).hidden === true);

    const audited = await pg("SELECT action, actor FROM admin_audit_log WHERE target_type='server' AND target_id=1 AND action='server_hide'");
    H.check("C5 ẩn server ghi admin_audit_log (action=server_hide, actor=admin)", audited.length === 1 && audited[0].actor === "admin",
      JSON.stringify(audited));

    const list = await serverList();
    H.check("C6 danh sách server của GAME không còn server ẩn (kể cả với người đã có nhân vật ở đó)",
      !list.servers.some((s) => s.id === 1), JSON.stringify(list.servers.map((s) => s.id)));

    const deniedHidden = await tryLogin(sess, 1);
    H.check("C7 Login vào server ẩn bị TỪ CHỐI đúng mã 5 (mã của server đóng)",
      !!deniedHidden.error && deniedHidden.error.code === 5, JSON.stringify(deniedHidden.error || deniedHidden.data));
    const denyMsg = deniedHidden.error ? deniedHidden.error.msg : "";
    H.check("C8 câu từ chối là câu ĐANG DÙNG cho server đóng (\"Máy chủ đã đóng\" + lý do GM nếu có)",
      /Máy chủ đã đóng/.test(denyMsg), denyMsg);

    // Người ĐANG online trên server đó không bị ngắt: socket cũ vẫn chạy lệnh bình thường.
    const still = await H.rpc("PlayerInfo", [], player.ws);
    H.check("C9 người đang online trên server bị ẩn KHÔNG bị ngắt (vẫn nhận reply lệnh thường)",
      !player.ws.closed && !!still.data && !still.error, JSON.stringify(still.error || "ok"));

    // Ẩn TẤT CẢ server ⇒ danh sách rỗng, không lỗi HTTP/JSON (client thoát sớm, xem A4).
    const allIds = (await H.api.get("/api/servers")).body.rows.map((r) => r.id);
    const hideAll = await H.api.post("/api/servers/hidden", { ids: allIds, hidden: true, reason: "Bảo trì toàn bộ cụm server" });
    const empty = await serverList();
    H.check("C10 ẩn TẤT CẢ server: API 200 và danh sách trả về rỗng (client không văng — A4)",
      hideAll.status === 200 && Array.isArray(empty.servers) && empty.servers.length === 0,
      JSON.stringify(empty));

    // Hiện lại toàn bộ ⇒ trở về như cũ.
    const showAll = await H.api.post("/api/servers/hidden", { ids: allIds, hidden: false, reason: "Mở lại toàn bộ sau khi kiểm" });
    const back = await serverList();
    const okLogin = await tryLogin(sess, 1);
    H.check("C11 hiện lại server: danh sách có lại đủ server và Login vào được",
      showAll.status === 200 && back.servers.length === allIds.length && !!okLogin.data && !okLogin.error,
      JSON.stringify(okLogin.error || okLogin.data));
    const auditShow = await pg("SELECT count(*)::int AS n FROM admin_audit_log WHERE action='server_show'");
    H.check("C12 hiện lại cũng ghi audit (server_show)", Number(auditShow[0].n) >= allIds.length, JSON.stringify(auditShow));

    // ================================================================ D. #147 dọn ledger
    const idx = await pg("SELECT indexname FROM pg_indexes WHERE schemaname = $1 AND indexname IN ('ledger_source_ts_idx','ledger_source_kind_ts_idx')", [SCHEMA]);
    H.check("D1 migration 012 tạo index lọc theo (source, ts) và (source, kind, ts)", idx.length === 2, JSON.stringify(idx));

    // Dòng mẫu: ts ghi ĐÈ để không phải chờ 14/90/30 ngày. Tất cả trên DB TEST của job.
    const ins = async (source, kind, days) => {
      const r = await pg(
        `INSERT INTO ledger (character_id, ts, cmd, kind, delta, before, after, source, params)
         VALUES ($1, now() - ($2::text || ' days')::interval, 'fixture', $3, 1, 0, 1, $4, '{}') RETURNING id`,
        [charId, String(days), kind, source]);
      return Number(r[0].id);
    };
    const oldExp = await ins("player", "hero_exp", 30);     // quá 14 ngày ⇒ XOÁ
    const oldTeamExp = await ins("player", "team_exp", 20); // quá 14 ngày ⇒ XOÁ
    const newExp = await ins("player", "hero_exp", 1);      // MỚI ⇒ giữ
    const oldGold = await ins("player", "gold", 100);       // quá 90 ⇒ XOÁ
    const midGold = await ins("player", "gold", 80);        // 80 ngày: chưa quá 90 ⇒ giữ
    const newItem = await ins("player", "item", 3);         // MỚI ⇒ giữ
    const oldAdmin = await ins("admin", "gold", 400);       // source admin ⇒ KHÔNG BAO GIỜ xoá
    const oldErr = await pg(`INSERT INTO error_log (ts, cmd, message) VALUES (now() - interval '40 days', 'x', 'cũ') RETURNING id`);
    const newErr = await pg(`INSERT INTO error_log (ts, cmd, message) VALUES (now() - interval '1 days', 'x', 'mới') RETURNING id`);
    const auditBefore = await pg("SELECT count(*)::int AS n FROM admin_audit_log");

    const runPurge = (extra, opts) => {
      const o = opts || {};
      const out = execFileSync(process.execPath, [path.join(ROOT, "admin/purge.js"), "--json"].concat(extra),
        { env: H.env(Object.assign({ LEDGER_PURGE_BATCH: "2", LEDGER_PURGE_SLEEP_MS: "0" }, o.env || {})), encoding: "utf8", timeout: 180000 });
      return JSON.parse(out.slice(out.indexOf("{")));
    };
    // --dry-run: chỉ đếm, không xoá gì.
    const dry = runPurge(["--dry-run"]);
    const stillThere = async (ids) => {
      const r = await pg("SELECT count(*)::int AS n FROM ledger WHERE id = ANY($1::bigint[])", [ids]);
      return Number(r[0].n);
    };
    H.check("D2 --dry-run chỉ ĐẾM (báo sẽ xoá 3 dòng exp/lẻ + 1 error) và không xoá dòng nào",
      dry.ledger.exp_deleted === 2 && dry.ledger.money_deleted === 1 && dry.ledger.error_deleted === 1 &&
      (await stillThere([oldExp, oldTeamExp, oldGold])) === 3,
      JSON.stringify(dry.ledger));

    // ĐỐI CHỨNG ÂM: hằng số bị đè bằng biến môi trường (giữ 1000 ngày) ⇒ KHÔNG xoá dòng cũ nào.
    const wide = runPurge([], { env: { LEDGER_EXP_DAYS: "1000", LEDGER_MONEY_DAYS: "1000", ERROR_LOG_DAYS: "1000" } });
    H.check("D3 ĐỐI CHỨNG ÂM: đổi hằng số qua biến môi trường (1000 ngày) ⇒ chưa xoá dòng cũ nào (luật do hằng số)",
      wide.ledger.exp_deleted === 0 && wide.ledger.money_deleted === 0 && wide.ledger.error_deleted === 0 &&
      (await stillThere([oldExp, oldGold])) === 2, JSON.stringify(wide.ledger));

    const run = runPurge([], { env: { LEDGER_PURGE_BATCH: "2" } });
    H.check("D4 purge xoá theo LÔ: exp cũ -2, ledger còn lại cũ -1 (lô 2 dòng, nhiều lô), error_log cũ -1",
      run.ledger.exp_deleted === 2 && run.ledger.money_deleted === 1 && run.ledger.error_deleted === 1,
      JSON.stringify(run.ledger));
    H.check("D5 dòng MỚI không bị xoá (exp 1 ngày, item 3 ngày, gold 80 ngày vẫn còn)",
      (await stillThere([newExp, newItem, midGold])) === 3);
    H.check("D6 dòng cũ đã bị xoá đúng nhóm (exp 14 ngày, tiền 90 ngày)",
      (await stillThere([oldExp, oldTeamExp, oldGold])) === 0);
    H.check("D7 source='admin' KHÔNG BAO GIỜ bị xoá (gold 400 ngày vẫn còn)", (await stillThere([oldAdmin])) === 1);
    const errLeft = await pg("SELECT id FROM error_log WHERE id = ANY($1::bigint[])", [[oldErr[0].id, newErr[0].id]]);
    const errIds = errLeft.map((r) => Number(r.id));
    H.check("D8 error_log: dòng 40 ngày bị xoá, dòng 1 ngày được giữ",
      errIds.length === 1 && errIds[0] === Number(newErr[0].id), JSON.stringify(errIds));
    const auditAfter = await pg("SELECT count(*)::int AS n FROM admin_audit_log");
    H.check("D9 admin_audit_log KHÔNG bị purge đụng tới (không giảm dòng)",
      Number(auditAfter[0].n) >= Number(auditBefore[0].n), auditBefore[0].n + "→" + auditAfter[0].n);

    const ov = await H.api.get("/api/overview");
    H.check("D10 Tổng quan trả dung lượng THẬT của bảng ledger (pg_total_relation_size > 0) + số dòng",
      ov.status === 200 && Number(ov.body.ledger_bytes) > 0 && Number(ov.body.ledger_rows) >= 0,
      (ov.body.ledger_bytes || 0) + " bytes · " + (ov.body.ledger_rows || 0) + " dòng");

    // Idempotent: chạy lại không xoá thêm.
    const again = runPurge([]);
    H.check("D11 chạy lại: 0 dòng bị xoá (idempotent)", again.ledger.exp_deleted + again.ledger.money_deleted + again.ledger.error_deleted === 0,
      JSON.stringify(again.ledger));

    void DB;
    void REPO;
  } catch (e) {
    H.check("ngoại lệ khi chạy test: " + e.message, false, String(e.stack || "").split("\n")[1] || "");
  } finally {
    await H.finish();
  }
})();

// Api tối giản cho phép kiểm "chưa đăng nhập": KHÔNG mang cookie phiên admin.
function Api2(base) {
  const call = async (p, body) => {
    const res = await fetch(base + p, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  return { post: (p, b) => call(p, b) };
}
