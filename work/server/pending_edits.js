// T64: MỘT đường ghi vào nhân vật KHÁC (đối thủ bị đánh, chủ mỏ bị cướp…), người đó online hay offline.
// Luật chủ game 9/11: logic game một đường duy nhất; online chỉ khác ở chỗ áp NGAY thay vì chờ Login.
//   push(pid, entry, cmd): online → áp ngay bằng apply() qua persist.editOther (ghi DB + ledger);
//                          offline → xếp vào hàng đợi bền (server_state 0/"pending_edits"), CHÍNH apply() đó
//                          chạy ở Login (applyAll, index.js). Dữ liệu lưu của hai trường hợp y hệt nhau.
// Cũng giữ SỔ MỎ chung (mines[pid]) để Tìm cứ điểm thấy mỏ của MỌI người (online + offline).
const S = require("./state");
const NAME = "pending_edits";
const SERVER = 0;
const CAP = 40;
let store = { queue: {}, mines: {}, mineSv: {}, minesInit: false, mineSvInit: false };
let loaded = false;
let tail = Promise.resolve();

function pool() { return require("./db/config").pool; }
function normalize(d) {
  const out = { queue: {}, mines: {}, mineSv: {}, minesInit: !!(d && d.minesInit), mineSvInit: !!(d && d.mineSvInit) };
  if (d && typeof d === "object") {
    for (const [k, v] of Object.entries(d.queue || {})) if (Array.isArray(v)) out.queue[k] = v.filter((x) => x && typeof x === "object");
    for (const [k, v] of Object.entries(d.mines || {})) if (Array.isArray(v)) out.mines[k] = v;
    for (const [k, v] of Object.entries(d.mineSv || {})) if (Number(v) > 0) out.mineSv[k] = Number(v);
  }
  return out;
}
async function ensureLoaded() {
  if (loaded) return store;
  const r = await pool().query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [SERVER, NAME]);
  if (loaded) return store;
  store = normalize(r.rows.length ? r.rows[0].data : null);
  loaded = true;
  if (!store.minesInit) {
    // Một lần: nạp mỏ đang khai thác của nhân vật đã có (chưa từng đi qua hook ghi sổ).
    try {
      const m = await pool().query(
        "SELECT id, data FROM characters WHERE jsonb_typeof(data->'misc'->'treasures') = 'array' AND jsonb_array_length(data->'misc'->'treasures') > 0");
      for (const row of m.rows) {
        const list = (row.data.misc.treasures || []).filter((t) => t && !t.has_pick);
        if (list.length && !store.mines[row.id]) store.mines[row.id] = list;
        if (row.data && Number(row.data.server_id) > 0) store.mineSv[row.id] = Number(row.data.server_id);
      }
    } catch (e) { console.log("[pending] không nạp được sổ mỏ: " + e.message); }
    store.minesInit = true;
    save();
  }
  if (!store.mineSvInit) {
    // J404: sổ mỏ trước J404 không ghi server của chủ mỏ ⇒ Tìm cứ điểm ở server 1 ra mỏ người server 2.
    // Một lần: điền server cho mọi chủ mỏ đang có trong sổ. Chủ mỏ không rõ server bị loại khỏi Tìm.
    try {
      const ids = Object.keys(store.mines).map(Number).filter((x) => x > 0);
      if (ids.length) {
        const r = await pool().query("SELECT id, server_id FROM characters WHERE id = ANY($1::bigint[])", [ids]);
        for (const row of r.rows) store.mineSv[row.id] = Number(row.server_id) || 1;
      }
      store.mineSvInit = true;
      save();
    } catch (e) { console.log("[pending] không nạp được server của sổ mỏ: " + e.message); }
  }
  return store;
}
function save() {
  if (!loaded) return tail;   // tool gọi thẳng handler: chỉ RAM
  const payload = JSON.stringify(store);
  tail = tail.then(() => pool().query(
    `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [SERVER, NAME, payload])).catch((e) => console.log("[pending] không lưu được: " + e.message));
  return tail;
}
const idle = () => tail;

// CHÍNH hàm áp: dùng cho người online (ngay) và cho người offline (lúc Login).
function apply(st, e) {
  if (!st || !e) return false;
  if (e.type === "def") {
    if (!st.arena) return false;
    const key = require("./arena_match").histKey(e.kind);
    if (!Array.isArray(st.arena[key])) st.arena[key] = [];
    st.arena[key].unshift(e.row);
    if (st.arena[key].length > 20) st.arena[key].length = 20;
    return true;
  }
  if (e.type === "rankdef") return require("./ranked").applyDefNote(st, e);   // J462: dòng "bị đánh" Đấu Hạng
  if (e.type === "rankusd") return require("./ranked").applyUsd(st, e);   // J462: ví $ top mùa / Giải (một lần theo key)
  if (e.type === "limdef") {   // T179: dòng "bị đánh" của Đấu Trường Giới Hạn (chỉ nếu cùng kỳ; kỳ khác bag() sẽ bỏ lịch sử)
    const lb = st.misc && st.misc.limitedArena;
    if (!lb || lb.revision !== e.revision) return true;
    if (!Array.isArray(lb.history)) lb.history = [];
    lb.history.unshift(e.row);
    if (lb.history.length > 20) lb.history.length = 20;
    return true;
  }
  if (e.type === "hirepoint") {   // T182: điểm cống hiến Trại lính cho CHỦ lính (online áp ngay, offline lúc Login)
    if (!st.attr) return false;
    st.attr.group_point = (Number(st.attr.group_point) || 0) + (Number(e.amount) || 0);
    return true;
  }
  if (e.type === "rank") {
    if (e.key === "arena") { if (!st.arena) return false; st.arena.rank = Number(e.rank) || 0; return true; }
    if (e.key === "dark") { if (!(st.misc && st.misc.darkArena)) return false; st.misc.darkArena.rank = Number(e.rank) || 0; return true; }
    return false;
  }
  if (e.type === "plunder") {
    const list = (st.misc && st.misc.treasures) || [];
    const t = list.find((x) => Number(x.id) === Number(e.treasureId));
    if (t) { t.status = 2; t.plundered_at = e.at; }
    // J188: chủ mỏ đọc được AI đã cướp mình (trước chỉ đổi status nên Lịch sử bên bị cướp trống).
    // `historyRow` giữ đúng dạng client đọc; dòng cũ thiếu tên vẫn nằm nguyên trong danh sách, không
    // đụng tới, nên dữ liệu lưu từ trước vẫn đọc được.
    if (!st.misc) st.misc = {};
    const md = (st.misc.minerals = st.misc.minerals || {});
    const hist = Array.isArray(md.history) ? md.history : (md.history = []);
    const at = Number(e.at) || 0;
    // Chống áp trùng theo uid riêng từng lần cướp (KHÔNG theo giây: 2 lần cướp cùng mỏ trong 1 giây là 2 dòng).
    const dup = e.uid ? hist.some((h) => h.uid === e.uid)
      : (hist[0] && Number(hist[0].treasure_id) === Number(e.treasureId) && Number(hist[0].create_time) === at);
    if (!dup) {
      // 16/11: phía bị cướp = chính chủ mỏ (st), đội thủ = ninja trấn giữ mỏ (t.hero_ids) chụp lúc áp.
      const a = st.attr || {};
      let defHeros = "";
      try {
        const heroes = st.heroes || {};
        const ids = String((t && t.hero_ids) || "").split(",").map(Number).filter((id) => id > 0 && heroes[id]);
        if (ids.length) defHeros = JSON.stringify(require("./hero_snapshot").snapshotTeam(ids.map((id) => heroes[id]), (st.misc && st.misc.secrets) || [], st));
      } catch (err) { defHeros = ""; }
      const row = require("./mineral_state").historyRow({
        win: 1, name: e.foe_name, lv: e.foe_lv, icon: e.foe_icon, types: e.types, at: e.at, treasureId: e.treasureId,
        def: { name: a.team_name, lv: a.team_lv, icon: a.icon }, atkHeros: e.atk_heros || "", defHeros,
      });
      if (e.uid) row.uid = e.uid;
      hist.unshift(row);
      if (hist.length > 20) hist.length = 20;
    }
    return !!t;
  }
  return false;
}

function push(pid, entry, cmd) {
  const id = Number(pid) || 0;
  if (!id || !entry) return null;
  if (entry.type === "plunder") markMine(id, entry);   // sổ mỏ chung đổi ngay, dù chủ mỏ online hay không
  if (S.onlineState(id)) {
    let out = null;
    require("./db/persist").editOther(id, cmd || "PendingEdit", [id], (st) => { out = apply(st, entry); });
    return out;
  }
  const list = (store.queue[id] = store.queue[id] || []);
  list.push(entry);
  if (list.length > CAP) list.splice(0, list.length - CAP);
  save();
  return true;
}
// Login: áp mọi dòng chờ vào state vừa nạp (gọi SAU persist.capture để nằm trong lần ghi Login).
function applyAll(st) {
  const id = Number(st && st.player && st.player.id) || 0;
  const list = store.queue[id];
  if (!id || !list || !list.length) return 0;
  const keep = [];
  let n = 0;
  for (const e of list) { if (apply(st, e)) n += 1; else if (e.type === "def" && !st.arena) keep.push(e); }
  if (keep.length) store.queue[id] = keep; else delete store.queue[id];
  save();
  return n;
}
const queued = (pid) => (store.queue[Number(pid)] || []).slice();

// ---- sổ mỏ chung ----
function markMine(pid, e) {
  const list = store.mines[pid];
  const t = Array.isArray(list) && list.find((x) => Number(x.id) === Number(e.treasureId));
  if (t) { t.status = 2; t.plundered_at = e.at; save(); }
}
// Hook sau mỗi lần state đổi (persist.enqueue): chép mỏ chưa nhận của nhân vật vào sổ chung.
function syncMines(st) {
  const id = Number(st && st.player && st.player.id) || 0;
  if (!id) return;
  const list = ((st.misc && st.misc.treasures) || []).filter((t) => t && !t.has_pick).map((t) => Object.assign({}, t));
  const sv = Number(st.server_id) || 0;
  const svChanged = sv > 0 && store.mineSv[id] !== sv;
  if (svChanged) store.mineSv[id] = sv;
  const prev = store.mines[id];
  if (!list.length && !prev) { if (svChanged) save(); return; }
  if (JSON.stringify(list) === JSON.stringify(prev || [])) { if (svChanged) save(); return; }
  if (list.length) store.mines[id] = list; else delete store.mines[id];
  save();
}
// Server của chủ mỏ theo sổ (0 = chưa rõ).
const mineServer = (pid) => Number(store.mineSv[Number(pid)]) || 0;
// J404 (lỗi nặng 24/11: người server 1 tìm ra cứ điểm người server 2): CHỈ trả mỏ của chủ CÙNG server.
// Các server tách hẳn (chưa có gộp server) — chủ mỏ chưa rõ server bị loại, không bao giờ đoán.
function allMines(exceptPid, serverId) {
  const out = [];
  const sv = Number(serverId) || 0;
  if (!sv) return out;
  for (const [pid, list] of Object.entries(store.mines)) {
    if (Number(pid) === Number(exceptPid)) continue;
    if (mineServer(pid) !== sv) continue;
    // 15/11: cứ điểm GHI player_id = chính mình (bản sao/khoá sổ lệch) cũng bị loại — không bao giờ tìm ra mỏ chính của mình.
    for (const t of list) if (!t.has_pick && !(exceptPid && Number(t.player_id) === Number(exceptPid))) out.push(Object.assign({}, t));
  }
  return out;
}

module.exports = { ensureLoaded, idle, apply, push, applyAll, queued, syncMines, allMines, mineServer, save };
