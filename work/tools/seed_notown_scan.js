// Quét LỖ HỔNG CỦA CHÍNH BỘ CANH: `new_account_audit.js` miễn kiểm 74 lệnh đọc trong `NOT_OWN`
// ("dữ liệu NPC/đối thủ, bảng xếp hạng, lịch sử, cấu hình server"). Miễn kiểm là đúng cho phần NPC,
// nhưng nếu một lệnh trong đó vẫn mang STATE THEO TÀI KHOẢN (tiến độ, bộ đếm, quyền sở hữu) thì seed
// sẽ nằm im ở đó — đợt kiểm toán T4c tìm ra đúng kiểu này (`GetTowerLayer.has_pass`, `TreasureInfo`,
// `GoodsInfo.buyCount`). Script này gọi TẤT CẢ lệnh NOT_OWN trên một tài khoản MỚI rồi soi từng field
// theo bảng tên field "có mùi tiến độ" dưới đây, để người kiểm đọc và kết luận tay.
//
//   MOCK_PORT=8912 node work/tools/seed_notown_scan.js                 # báo cáo cho người đọc
//   MOCK_PORT=8912 node work/tools/seed_notown_scan.js --check         # bước regress: chỉ FAIL khi có mục MỚI
//   MOCK_PORT=8912 node work/tools/seed_notown_scan.js --update-baseline
//
// Chỉ gọi lệnh ĐỌC (danh sách lấy trực tiếp từ `const NOT_OWN` của new_account_audit.js, không chép tay).
// `--check` so với `seed_notown_baseline.json` theo fingerprint "LỆNH:đường.dẫn" (KHÔNG gồm giá trị, nên
// không phụ thuộc thời gian/id) ⇒ thêm một field "có mùi tiến độ" ở nhóm bị miễn kiểm là regress đỏ.
const fs = require("fs");
const path = require("path");
const WebSocket = require(path.join(__dirname, "../server/node_modules/ws"));

const PORT = Number(process.env.MOCK_PORT || 8912);
const BASELINE = path.join(__dirname, "seed_notown_baseline.json");
const MODE = process.argv.includes("--update-baseline") ? "update" : process.argv.includes("--check") ? "check" : "report";
const ACC = "notown_" + String(Date.now()).slice(-7);

// Field có mùi "state theo tài khoản": nếu khác 0/rỗng trên tài khoản mới thì phải giải thích được.
const SUSPECT = /(^|_)(is_win|has_pass|has_pick|has_received|star|exp|expire|count|num|times|left|used|receive|point|rank|lv|level|wave|layer|status|amount)$/i;
// Field mà giá trị "đang tiến độ" hợp lệ với NPC/đối thủ (bỏ qua khi đối tượng là NPC).
// Field mô tả NGƯỜI KHÁC (người nói trong chat, chủ dòng bảng xếp hạng, NPC) — không phải tiến độ của
// tài khoản mình. `vip_lv`/`player_vip` là của người nói (chat là state chung server, có tin của người khác
// thì tài khoản mới vẫn thấy) nên không tính là seed; phần "dòng của CHÍNH mình" do new_account_audit kiểm.
const NPC_KEYS = /^(npc|player_name|player_lv|player_vip|vip_lv|player_icon|player_id|hero_id|quality|name|id|box_|reward|price|cost|limit|cap|max|reset)/i;
// TRANG CẤU HÌNH (không phải tiến độ người chơi): `LuckyInfo` trả NGUYÊN bảng cấu hình 3 vòng quay đọc
// từ `server/data/lucky_wheels.json` (handlers/zz_events.js:317-325):
//   · `items{id vòng quay: [{seq,lucky_type,item_type,item_id,item_amount,weight}]}` = bảng quà;
//   · `luckys{id vòng quay: luckyBasic}` = id/tên/3 cờ tab/giá 3 tab/3 giới hạn.
// Khoá số ở đây là ID VÒNG QUAY (4003001, 9101…) + chỉ số ô trong vòng, `item_amount` là "số lượng
// trong một ô của bảng quà" ⇒ MỌI tài khoản ra y nhau. Lượt ĐÃ QUAY (state thật theo người chơi) nằm ở
// lệnh KHÁC `PlayerLuckyInfo` — lệnh đó vẫn bị soi bình thường (new_account_audit.js:259 kiểm "lượt
// quay … (chưa quay)"). Vì vậy chặn theo ĐƯỜNG DẪN của đúng 2 nhánh cấu hình, KHÔNG miễn cả lệnh:
// field state ở nhánh KHÁC của cùng lệnh vẫn bị bắt.
const CONFIG_PREFIX = ["LuckyInfo:items", "LuckyInfo:luckys"];
const isConfigPath = (cmd, p) => CONFIG_PREFIX.some((pre) => (cmd + ":" + p) === pre || (cmd + ":" + p).startsWith(pre + "."));

function notOwnList() {
  const src = fs.readFileSync(path.join(__dirname, "new_account_audit.js"), "utf8");
  const s = src.indexOf("const NOT_OWN = {");
  let d = 0; let end = s;
  const i = src.indexOf("{", s);
  for (let j = i; j < src.length; j++) {
    if (src[j] === "{") d++;
    else if (src[j] === "}") { d--; if (!d) { end = j; break; } }
  }
  return [...new Set([...src.slice(i, end).matchAll(/"([A-Za-z0-9_]+)"/g)].map((m) => m[1]))];
}

function auth(api, body) {
  return fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }).then((r) => r.json());
}

// Duyệt object/array, trả [{path, value}] của các field "có mùi tiến độ" mang giá trị khác rỗng.
//
// CHỈ những bản đồ khoá theo HẠNG Đấu trường mới đổi khoá số thành "*": `MatchFighters` /
// `MatcDarkhFighters` khoá theo HẠNG (T12 arena_ladder.js: NPC = 900000+hạng) nên đường dẫn đổi theo
// hạng ngẫu nhiên của tài khoản mới. Mọi khoá số KHÁC (id vật phẩm/ninja, chỉ số mảng) giữ NGUYÊN để
// một seed tiến độ mới ở id/hạng mới vẫn bị bắt — chuẩn hoá toàn bộ sẽ làm audit mù (review T12a).
// CHỈ `MatchFighters` (đấu trường) khoá theo hạng NGẪU NHIÊN 2000–4000 của tài khoản mới. Bảng bóng tối
// (`MatcDarkhFighters`) và các bảng khác có khoá 1..N cố định ⇒ giữ nguyên khoá số để còn bắt seed mới.
// J114: CrossMatchArenaFighters/CrossMatcDarkhFighters (Liên server) CŨNG khoá theo HẠNG — hạng của
// tài khoản mới là NGẪU NHIÊN (arena_ladder START_MIN..START_MAX) nên đường dẫn đổi mỗi lượt chạy; không
// chuẩn hoá thì mỗi lần regress lại ra ~một nghìn mục "mới" giả. Cùng lý do, cùng cách với MatchFighters.
const RANK_KEYED = new Set(["MatchFighters", "CrossMatchArenaFighters", "CrossMatcDarkhFighters"]);
// J119: `CrossArenaAllRankInfo` / `CrossDarkArenaAllRankInfo` trả NGUYÊN một bảng xếp hạng của NGƯỜI
// KHÁC, khoá theo MỐC CẤP (`cs_arena_rank_box.level` = 70/90/…/230, cross_arena.LEVELS) và trong mỗi
// mốc là dãy HẠNG: `ranks` (10 dòng) + `data` = dòng hạng 1 (J117 thêm cho thẻ mốc cấp). Mọi field dưới
// `<mốc cấp>.ranks.*` và `<mốc cấp>.data.*` là tiến độ của nhân vật KHÁC/NPC (rank, team_num, win_count,
// arena_lv, def_heros…), không phải seed của tài khoản mới. `data` nằm nông hơn `ranks` một tầng nên
// `suspicious` đi được vào `def_heros_N` bên trong ⇒ ~2340 đường dẫn "mới" giả (J117, regress J119).
// Cùng ý với RANK_KEYED (khoá theo hạng), khác ở chỗ khoá ngoài là MỐC CẤP do server trả chứ không phải
// hạng ngẫu nhiên. `my_info` (dòng của CHÍNH tài khoản) vẫn bị soi bình thường.
const RANK_TABLE = new Set(["CrossArenaAllRankInfo", "CrossDarkArenaAllRankInfo"]);
const isRankTablePath = (cmd, p) => RANK_TABLE.has(cmd) && /^\d+\.(ranks|data)(\.|$)/.test(p);
function suspicious(obj, base = "", out = [], depth = 0, rankKeyed = false) {
  if (depth > 4 || obj === null || typeof obj !== "object") return out;
  for (const [k, v] of Object.entries(obj)) {
    const key = rankKeyed && /^\d+$/.test(k) ? "*" : k;
    const p = base ? base + "." + key : key;
    const childRankKeyed = rankKeyed;
    if (v && typeof v === "object") { suspicious(v, p, out, depth + 1, childRankKeyed); continue; }
    if (typeof v === "string" && /^[[{]/.test(v.trim())) {
      try { suspicious(JSON.parse(v), p, out, depth + 1, childRankKeyed); } catch (e) { /* chuỗi thường */ }
      continue;
    }
    if (!SUSPECT.test(k) || NPC_KEYS.test(k)) continue;
    const truthy = typeof v === "number" ? v !== 0 : typeof v === "boolean" ? v : String(v ?? "") !== "" && String(v) !== "0";
    if (truthy) out.push({ path: p, value: v });
  }
  return out;
}

(async () => {
  const [uid, sess] = await auth("signup", [ACC, "123456"]);
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/rpc`);
  const waiting = {};
  ws.on("message", (raw) => {
    const pkg = JSON.parse(raw.toString());
    if (pkg.push) return;
    if (waiting[pkg.func_name]) { const fn = waiting[pkg.func_name]; delete waiting[pkg.func_name]; fn(pkg); }
  });
  await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); });
  const send = (name, params = []) => new Promise((res) => {
    const t = setTimeout(() => { delete waiting[name]; res({ func_name: name, timeout: true }); }, 8000);
    waiting[name] = (p) => { clearTimeout(t); res(p); };
    ws.send(JSON.stringify({ func_name: name, params }));
  });
  const login = await send("Login", [uid, sess, 0]);
  if (login.error) { console.log("FATAL Login " + JSON.stringify(login.error)); process.exit(1); }

  const list = notOwnList();
  const rows = [];
  for (const name of list) {
    const r = await send(name, []);
    if (r.timeout) { rows.push({ name, state: "TIMEOUT" }); continue; }
    if (r.error) { rows.push({ name, state: "error", msg: r.error.msg }); continue; }
    // Bản đồ khoá theo HẠNG: cờ này do LỆNH quyết định (khoá cấp 1 chính là số hạng), không phải tên khoá.
    const sus = suspicious(r.data || {}, "", [], 0, RANK_KEYED.has(name))
      .filter((s2) => !isConfigPath(name, s2.path))
      .filter((s2) => !isRankTablePath(name, s2.path));
    rows.push({ name, state: sus.length ? "SUSPECT" : "ok", sus, size: JSON.stringify(r.data || {}).length });
  }
  ws.close();

  const bad = rows.filter((r) => r.state === "SUSPECT");
  const prints = [...new Set(bad.flatMap((r) => r.sus.map((s2) => r.name + ":" + s2.path)))].sort();

  // Chế độ so baseline (bước regress): chỉ FAIL khi có fingerprint MỚI.
  if (MODE === "update") {
    fs.writeFileSync(BASELINE, JSON.stringify({ note: "field 'có mùi tiến độ' trong nhóm NOT_OWN của new_account_audit — mỗi mục đã được người kiểm đọc và kết luận là dữ liệu NPC/cấu hình", fingerprints: prints }, null, 2) + "\n");
    console.log("seed_notown_scan: baseline ghi " + prints.length + " mục vào " + path.basename(BASELINE));
    process.exit(0);
  }
  if (MODE === "check") {
    const known = new Set(JSON.parse(fs.readFileSync(BASELINE, "utf8")).fingerprints || []);
    const now = new Set(prints);
    const added = prints.filter((p) => !known.has(p));
    const fixed = [...known].filter((p) => !now.has(p));
    for (const f of fixed) console.log("FIXED: " + f + " (đã hết — chạy --update-baseline)");
    if (added.length) { for (const a of added) console.log("NEW: " + a + " — field 'có mùi tiến độ' mới trong nhóm NOT_OWN"); console.log("seed_notown_scan: FAIL " + added.length + " mục mới (known=" + known.size + ")"); process.exit(1); }
    console.log("seed_notown_scan: PASS — " + list.length + " lệnh NOT_OWN, 0 mục mới (known=" + known.size + ")");
    process.exit(0);
  }

  console.log("# Quét " + list.length + " lệnh trong NOT_OWN của new_account_audit.js (tài khoản mới " + ACC + ")");
  console.log("# Có field 'mùi tiến độ' khác rỗng: " + bad.length + "\n");
  for (const r of bad) {
    console.log("## " + r.name);
    for (const s of r.sus) console.log("   " + s.path + " = " + JSON.stringify(s.value));
  }
  const errs = rows.filter((r) => r.state === "error" || r.state === "TIMEOUT");
  console.log("\n# Lệnh lỗi/timeout khi gọi [] (cần tham số, không kết luận được ở đây): " + errs.length);
  for (const r of errs) console.log("   " + r.name + " → " + (r.msg || r.state));
  console.log("\n# Lệnh sạch (không có field nghi vấn): " + rows.filter((r) => r.state === "ok").length);
})().catch((e) => { console.error("FATAL", e); process.exit(1); });
