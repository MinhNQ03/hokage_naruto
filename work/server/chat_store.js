// Chat theo KÊNH — một chỗ duy nhất giữ luật chat (handlers/z_seed_social.js chỉ gọi vào đây).
//
// Client (modules/chat/*):
//   Chat [type, tên người nhận, id người nhận, nội dung, fight_record_id]   gửi
//   ChatMessage [type]                                                     lịch sử của một tab
//   type: 0 = Thế giới, -1 = Bang hội, -2 = Nhắn riêng (ChatConst.TYPE_*); tab Liên SV dùng riêng
//   LsvChatHistory / LsvChatSend / LsvChatReplay. Mọi danh sách client đọc theo thứ tự MỚI NHẤT TRƯỚC
//   (tin mới `unshift` lên đầu, vẽ phần tử 0 ở trên cùng) và chỉ vẽ 30 dòng.
//   send_to của dòng chat: 0 = thế giới, -1 = bang, >0 = id người nhận (MainScene chấm đỏ + mỗi tab lọc
//   theo trường này).
// Người chơi khác thấy tin ngay nhờ gói push `Chat` (cùng dạng reply) gửi tới socket của họ.
// Nhắn riêng đi XUYÊN SERVER được (bấm tên người nói trong tab Liên SV → "Nhắn tin"): bản của người
// nhận nằm ở kho Riêng của SERVER HỌ — xem targetServer().
//
// Lưu Postgres bảng `server_state` (name 'chat'), cùng cách với guild_store.js / arena_ladder.js: nạp
// MỘT lần lúc Login (index.js cạnh GUILD/ARENA.ensureLoaded), ghi SAU khi trả lời, /__shutdown + SIGTERM
// chờ idle(). Kênh Liên SV là kênh CHUNG của mọi server nên nằm ở dòng `server_id = 0` (kho server 0);
// ba kênh còn lại nằm ở dòng của server mình.
//
// Trước đây: mọi tin dồn vào MỘT danh sách mà LsvChatHistory trả ra (tin thế giới "nhảy" sang Liên SV),
// ChatMessage luôn rỗng (tab Thế giới/Bang/Riêng không lưu), lịch sử cũ-trước-mới-sau (tin mới nằm cuối),
// không ai khác nhận được tin, và mọi thứ mất khi restart mock.
// Cũng đã sửa ở T12d: `type` lạ (vd -4 = TYPE_LSV) từng bị đăng vào kênh THẾ GIỚI, và tin nhắn riêng
// cho người ở server khác từng bị nhét vào kho Riêng của server NGƯỜI GỬI (người nhận không thấy).
const S = require("./state");
const db = require("./db/config");
const forServer = require("./server_store").forServer;

const NAME = "chat";      // tên kho trong bảng Postgres server_state
const KEY = "chat";       // khoá kho trong server_store của từng server
const TYPE = { WORLD: 0, GUILD: -1, PRIVATE: -2 };
const KEEP = 50;          // số dòng giữ mỗi kênh (client vẽ 30)
const SHOW = 30;
const MSG_MAX = 200;      // ký tự / tin (ô nhập của client giới hạn 46–120)
const CROSS_SERVER = 0;   // dòng server_state của kênh Liên SV (chung mọi server)
const FIGHT_KEEP = 50;    // số biên bản trận giữ lại cho "xem lại trận" trong chat
const NOW = () => Math.floor(Date.now() / 1000);

function sidOf(serverId) { return Number(serverId === undefined ? (global.__server_id || S.server_id) : serverId) || 1; }

// ---------------------------------------------------------------- kho
function blank() { return { seq: 0, world: [], guild: {}, private: {}, fights: {} }; }
const isRow = (r) => r && typeof r === "object" && r.msg !== undefined;
function trim(list) { return Array.isArray(list) ? list.filter(isRow).slice(0, KEEP) : []; }
function normalize(d) {
  const out = blank();
  if (d && typeof d === "object") {
    out.seq = Number(d.seq) || 0;
    out.world = trim(d.world);
    for (const [gid, list] of Object.entries(d.guild || {})) { const l = trim(list); if (l.length) out.guild[gid] = l; }
    for (const [pid, list] of Object.entries(d.private || {})) { const l = trim(list); if (l.length) out.private[pid] = l; }
    for (const [fid, rec] of Object.entries(d.fights || {})) if (rec && typeof rec === "object") out.fights[fid] = rec;
  }
  return out;
}
function bag(serverId) {
  const s = forServer(sidOf(serverId));
  if (!s[KEY]) s[KEY] = blank();
  return s[KEY];
}

// Kênh Liên SV: state CHUNG của mọi server nên không thuộc kho của server nào — giữ riêng ở đây và
// lưu vào dòng server_id = 0 của server_state.
let crossBag = null;
function cross() { if (!crossBag) crossBag = blank(); return crossBag; }

// Nạp kho của một server MỘT lần cho mỗi tiến trình (Login chờ hàm này trước handler đầu tiên). Nhiều
// Login cùng lúc dùng chung một promise: chỉ một lượt SELECT. Kênh Liên SV nạp kèm một lần duy nhất.
// Một lỗi Postgres THOÁNG QUA không được làm chết Login của mọi người chơi sau đó: kho không nạp được
// thì bỏ dấu "đã nạp" để lần Login sau thử lại, và `save()` thấy "chưa nạp" nên KHÔNG ghi đè kho đã có
// bằng kho rỗng (mất lịch sử chat). Tin gửi trong đúng khoảng lỗi đó chỉ nằm ở RAM.
const loaded = new Map();
let crossLoaded = null;
function fail(id, e) {
  console.log("[chat] không nạp được kênh chat" + (id === null ? " (Liên SV)" : " của server " + id) + ": " + e.message);
}
function ensureLoaded(serverId) {
  const id = sidOf(serverId);
  if (!loaded.has(id)) {
    loaded.set(id, db.pool
      .query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [id, NAME])
      .then((r) => { forServer(id)[KEY] = normalize(r.rows.length ? r.rows[0].data : null); return bag(id); })
      .catch((e) => { loaded.delete(id); fail(id, e); return bag(id); }));
  }
  return Promise.all([loaded.get(id), ensureCross()]).then(() => bag(id));
}
function ensureCross() {
  if (!crossLoaded) {
    crossLoaded = db.pool
      .query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [CROSS_SERVER, NAME])
      .then((r) => { crossBag = normalize(r.rows.length ? r.rows[0].data : null); return crossBag; })
      .catch((e) => { crossLoaded = null; fail(null, e); return cross(); });
  }
  return crossLoaded;
}

// Ghi sau khi đã trả lời (như db/persist.js): Postgres chậm không được làm chậm lệnh của người chơi.
// Chỉ ghi khi kho đã được nạp — tool/audit gọi thẳng handler (delta_audit, isolation_audit) thì chỉ đổi
// trong RAM, không ghi DB của test.
let tail = Promise.resolve();
function enqueue(id, data) {
  tail = tail.then(() => write(id, data)).catch((e) => console.log("[chat] không lưu được kênh chat: " + e.message));
}
function write(id, data) {
  return db.pool.query(
    `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [id, NAME, JSON.stringify(data)]
  );
}
function save(serverId) {
  const id = sidOf(serverId);
  if (!loaded.has(id)) return;
  enqueue(id, bag(id));
}
function saveCross() {
  if (!crossLoaded) return;
  enqueue(CROSS_SERVER, cross());
}
// /__shutdown + SIGTERM chờ hàm này: mọi tin người chơi đã thấy thành công phải nằm trong DB trước khi tắt.
function idle() { return tail; }

function push(list, row) {
  list.unshift(row);
  if (list.length > KEEP) list.length = KEEP;
}

// Dòng chat của CHÍNH người gửi (tên/cấp/VIP thật — chưa đặt tên thì rỗng, không tự nhận "Admin").
function row(msg, extra) {
  const p = global.__player || {};
  const b = bag(serverId());
  b.seq += 1;
  return Object.assign({
    id: b.seq, player_id: S.currentPlayerId(), player_name: String(p.team_name || ""),
    player_icon: p.icon || 10010, player_lv: p.team_lv || 1, player_vip: p.vip_lv || 0, vip_lv: p.vip_lv || 0,
    msg, content: msg, value: msg, send_to: 0, send_to_name: "", type: TYPE.WORLD,
    create_time: NOW(), lsv: 0, source_server: serverId(), fight_record_id: 0,
  }, extra || {});
}

// Nội dung tin: bỏ ký tự điều khiển, cắt đúng MSG_MAX nhưng KHÔNG cắt đôi cặp surrogate (emoji) —
// cắt giữa cặp làm client vẽ ra ký tự hỏng "�".
function cleanText(v) {
  let s = String(v === undefined || v === null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if (s.length > MSG_MAX) {
    let cut = MSG_MAX;
    const c = s.charCodeAt(cut - 1);
    if (c >= 0xd800 && c <= 0xdbff) cut -= 1;
    s = s.slice(0, cut);
  }
  return s;
}

// ---------- gửi gói cho người chơi khác (socket theo nhân vật nằm ở admin_notify) ----------
function sockets() { return require("./admin_notify").sockets; }
function send(set, pkg) {
  const raw = JSON.stringify(pkg);
  for (const ws of set) { try { if (ws._ready) ws.send(raw); } catch (e) { /* socket vừa đóng */ } }
}
// #144 — danh sách đen của NGƯỜI ĐỌC (không phải người đang gọi lệnh): A chặn B thì A không thấy
// BẤT KỲ tin nào của B. Người đang đọc state của họ qua S.onlineState (misc.blacks — xem
// handlers/z_seed_social.js AddBlack, mỗi dòng có `target_id`); người đang gọi lệnh thì state của
// chính họ là `S.getState()` (misc thật, chưa nạp qua onlineState thì vẫn đúng).
function blacksOf(readerId) {
  const cur = S.getState();
  if (cur && Number(cur.player && cur.player.id) === Number(readerId)) return cur.misc.blacks || [];
  const st = S.onlineState(readerId);
  return (st && st.misc && st.misc.blacks) || [];
}
// Người đọc `readerId` có chặn người gửi `senderId` không (bỏ chặn ⇒ false, thấy lại bình thường).
function blockedFrom(readerId, senderId) {
  const from = Number(senderId) || 0;
  if (!from) return false;
  return blacksOf(readerId).some((b) => Number(b.target_id) === from || Number(b.player_id) === from);
}
// Một dòng chat có bị NGƯỜI ĐỌC chặn không (lọc lịch sử: chỉ lọc tin của NGƯỜI KHÁC).
function hiddenFrom(readerId, r) {
  return !!r && blockedFrom(readerId, r.player_id);
}

// Mọi người đang online ở server `sid`, trừ `exceptId` (người gửi đã nhận reply của chính lệnh).
// `fromId` = người GỬI: người nhận đã chặn người gửi thì KHÔNG gửi gói push cho họ (#144).
function toServer(sid, pkg, exceptId, fromId) {
  for (const [charId, set] of sockets()) {
    if (Number(charId) === Number(exceptId)) continue;
    const st = S.onlineState(charId);
    if (!st || Number(st.server_id) !== Number(sid)) continue;
    if (fromId && blockedFrom(charId, fromId)) continue;
    send(set, pkg);
  }
}
// J434: Liên SV là kênh CHUNG mọi server ⇒ đẩy tới MỌI người đang online (một tiến trình giữ socket
// của tất cả server: admin_notify.sockets, cùng chỗ toServer lọc theo server_id), trừ người gửi và
// người đã chặn người gửi (#144).
// Gói giống hệt cho mọi người ⇒ stringify MỘT lần (send() stringify theo từng người nhận).
function toAll(pkg, exceptId, fromId) {
  const raw = JSON.stringify(pkg);
  for (const [charId, set] of sockets()) {
    if (Number(charId) === Number(exceptId)) continue;
    if (fromId && blockedFrom(charId, fromId)) continue;
    for (const ws of set) { try { if (ws._ready) ws.send(raw); } catch (e) { /* socket vừa đóng */ } }
  }
}
function toPlayers(ids, pkg, exceptId, fromId) {
  const all = sockets();
  for (const id of ids) {
    if (Number(id) === Number(exceptId)) continue;
    if (fromId && blockedFrom(id, fromId)) continue;
    const set = all.get(Number(id));
    if (set) send(set, pkg);
  }
}

// ---------- biên bản trận đính kèm tin chat ("chia sẻ trận") ----------
// Share trận gửi kèm `fight_record_id`; biên bản THẬT của chính người gửi (lịch sử Đấu trường) được
// chụp lại vào kho chat để người nhận mở được bằng GetChatFightData/LsvChatReplay. Không có biên bản
// (trận của người khác, trận đấu nhóm chưa model) thì KHÔNG bịa: xem fightData().
function findFight(fightId) {
  const st = S.getState() || {};
  const arena = st.arena || {};
  for (const list of [arena.history, arena.dark_history, arena.cross_history, ((st.misc || {}).limitedArena || {}).history]) {
    if (!Array.isArray(list)) continue;
    for (const r of list) if (r && Number(r.id) === Number(fightId)) return r;
  }
  return null;
}
function keepFight(b, fightId, rec) {
  if (!rec) return;
  // #117: biên bản REPLAY của trận (client chạy trận và ghi ra) nằm ở arena_replay.js — đính vào bản
  // chụp chia sẻ thì NGƯỜI NHẬN mới mở lại được đúng trận đó (ChatContentItemRender.js:185 →
  // GetChatFightData → history.fight_data → ReplayScene). Không có biên bản thì giữ nguyên (không bịa).
  const row = Object.assign({}, rec);
  if (!row.fight_data) {
    const rep = require("./arena_replay").ownData(fightId);
    if (rep) row.fight_data = rep;
  }
  b.fights[Number(fightId)] = row;
  const keys = Object.keys(b.fights);
  for (let i = 0; i < keys.length - FIGHT_KEEP; i++) delete b.fights[keys[i]];
}
// Tiêu đề tin chia sẻ khi client không gửi nội dung (LsvChatSend ["", id]): lấy từ biên bản thật.
function shareMsg(rec) {
  if (!rec) return "";
  const atk = String(rec.atk_name || "").trim(), def = String(rec.def_name || "").trim();
  const titl = def ? "[" + atk + " VS " + def + "]" : "[" + atk + "]";
  const msg = rec.is_atk_win ? "Thắng" : "Thua";
  return JSON.stringify({ titl, msg, type: 0 });
}

// ---------- T12m: gỡ một nhân vật khỏi mọi kênh chat ----------
// Xoá tài khoản ⇒ người chơi không còn hiện ở chat: bỏ tin của họ ở cả 4 kênh (thế giới, bang, riêng,
// Liên SV), bỏ tin NGƯỜI KHÁC gửi cho họ (send_to = họ), bỏ hộp thư riêng của họ và các biên bản trận
// có họ (tên họ hiện trong tiêu đề tin chia sẻ `[A VS B]`). Hàm THUẦN trên một kho (bag) nên game và
// web admin (dòng server_state) dùng chung; người gọi tự lưu.
function purge(d, pid) {
  const id = Number(pid) || 0;
  const out = { changed: false, removed: 0 };
  if (!id || !d) return out;
  const mine = (r) => Number(r && r.player_id) === id || Number(r && r.send_to) === id;
  const strip = (list) => {
    const keep = (list || []).filter((r) => !mine(r));
    out.removed += (list || []).length - keep.length;
    if (keep.length !== (list || []).length) out.changed = true;
    return keep;
  };
  d.world = strip(d.world);
  for (const [gid, list] of Object.entries(d.guild || {})) {
    const keep = strip(list);
    if (keep.length) d.guild[gid] = keep;
    else { delete d.guild[gid]; out.changed = true; }
  }
  for (const [to, list] of Object.entries(d.private || {})) {
    const keep = strip(list);
    if (keep.length) d.private[to] = keep;
    else { delete d.private[to]; out.changed = true; }
  }
  if (d.private && d.private[id]) { delete d.private[id]; out.changed = true; }
  for (const [fid, rec] of Object.entries(d.fights || {})) {
    if (rec && (Number(rec.atk_id) === id || Number(rec.def_id) === id)) { delete d.fights[fid]; out.changed = true; }
  }
  return out;
}
// Đường của GAME: gỡ khỏi kho của server + kênh Liên SV (dòng server_state riêng) rồi lưu.
function removePlayer(pid, serverId) {
  const r = purge(bag(serverId), pid);
  if (r.changed) save(serverId);
  const c = purge(cross(), pid);
  if (c.changed) saveCross();
  return { changed: r.changed || c.changed, removed: r.removed + c.removed };
}

// ---------- kênh ----------
function guildOf(id) { return require("./guild_store").guildOf(id); }

// Server của NGƯỜI NHẬN tin riêng. Bấm tên một người nói trong tab Liên SV rồi "Nhắn tin" là gửi tin
// sang NGƯỜI Ở SERVER KHÁC (dòng Liên SV mang player_id của server họ) — trước đây tin được nhét vào
// kho Riêng của server MÌNH nên người nhận không bao giờ đọc thấy (mất tin im lặng).
//   · đang online  ⇒ biết chắc qua S.onlineState(id) (kèm server_id của chính họ);
//   · offline      ⇒ tra danh bạ tên của các server ĐÃ nạp (name_index.servers()), tên client gửi kèm
//                    (send_to_name) cho biết id đó thuộc server nào;
//   · không xác định ⇒ 0, dùng kho của server mình như trước.
function targetServer(toId, name) {
  const st = S.onlineState(toId);
  if (st) return Number(st.server_id) || serverId();
  const NAMES = require("./name_index");
  const want = Number(toId) || 0;
  for (const sid of NAMES.servers()) if (want && NAMES.idOf(sid, name) === want) return Number(sid);
  return 0;
}

// Gửi một tin. Trả { chat } hoặc { error: "<lý do tiếng Việt>" }.
function say(type, msgIn, opts) {
  const o = opts || {};
  const t = Number(type) || 0;
  const fight = Number(o.fightId) || 0;
  let msg = cleanText(msgIn);
  if (!msg && fight) msg = shareMsg(findFight(fight)); // chia sẻ trận: nội dung suy từ biên bản thật
  if (!msg) return { error: "nội dung tin nhắn không được để trống" };
  // Chỉ có ĐÚNG 3 kênh gửi được (ChatConst.TYPE_WORLD/SOCIETY/PRIVATE). `type` lạ (vd -4 = hằng
  // TYPE_LSV của tab Liên SV, thứ client KHÔNG gửi lên) trước đây rơi xuống nhánh cuối ⇒ tin bị đăng
  // vào kênh THẾ GIỚI, tức là lẫn kênh im lặng cho cả server đọc. Nay trả lỗi rõ.
  if (t !== TYPE.WORLD && t !== TYPE.GUILD && t !== TYPE.PRIVATE) {
    return { error: "kênh chat không hợp lệ (chỉ Thế giới / Bang hội / Nhắn riêng)" };
  }
  const me = S.currentPlayerId();
  const sid = serverId();
  const b = bag(sid);
  if (t === TYPE.GUILD) {
    const g = guildOf(me);
    if (!g) return { error: "bạn chưa vào bang hội" };
    const r = row(msg, Object.assign({ type: t, send_to: -1, fight_record_id: fight, guild_id: g.id }, o.extra || {}));
    const list = b.guild[g.id] || (b.guild[g.id] = []);
    push(list, r);
    if (fight) keepFight(b, fight, findFight(fight));
    save(sid);
    // #144: người nhận đã chặn người gửi thì không nhận gói push này.
    toPlayers(Object.keys(g.members).map(Number), { func_name: "Chat", data: { chat: r, value: 0 } }, me, me);
    return { chat: r };
  }
  if (t === TYPE.PRIVATE) {
    const to = Number(o.toId) || 0;
    if (!to) return { error: "chưa chọn người nhận tin nhắn" };
    if (to === me) return { error: "không thể nhắn tin cho chính mình" };
    const toName = cleanText(o.toName).slice(0, 40);
    const r = row(msg, { type: t, send_to: to, send_to_name: toName, fight_record_id: fight });
    push(b.private[me] || (b.private[me] = []), r);            // bản của người GỬI
    // Bản của người NHẬN nằm ở kho Riêng của SERVER HỌ (người nhận đọc `bag(server họ).private[id]`
    // trong ChatMessage [-2]); cùng server thì đây vẫn là `b`.
    const tsid = targetServer(to, toName);
    const tb = tsid && tsid !== sid ? bag(tsid) : b;
    push(tb.private[to] || (tb.private[to] = []), r);
    if (fight) keepFight(tb, fight, findFight(fight));
    save(sid);
    if (tb !== b) save(tsid);
    toPlayers([to], { func_name: "Chat", data: { chat: r, value: 0 } }, me);
    return { chat: r };
  }
  const r = row(msg, Object.assign({ type: TYPE.WORLD, send_to: 0, fight_record_id: fight }, o.extra || {}));
  push(b.world, r);
  if (fight) keepFight(b, fight, findFight(fight));
  save(sid);
  // #144: người nhận đã chặn người gửi thì không nhận gói push này (nội dung vẫn nằm trong kho,
  // lọc lúc đọc — bỏ chặn là thấy lại).
  toServer(sid, { func_name: "Chat", data: { chat: r, value: 0 } }, me, me);
  return { chat: r };
}

// #144: lịch sử lọc theo danh sách đen của NGƯỜI ĐANG ĐỌC (Thế giới + Bang hội; kênh Nhắn riêng giữ
// nguyên luật). Kho vẫn giữ đủ dòng nên bỏ chặn là thấy lại — không xoá tin của ai.
function history(type) {
  const t = Number(type) || 0;
  const b = bag(serverId());
  const me = S.currentPlayerId();
  if (t === TYPE.GUILD) {
    const g = guildOf(me);
    return g ? filterHidden((b.guild[g.id] || []), me) : [];
  }
  if (t === TYPE.PRIVATE) return (b.private[me] || []).slice(0, SHOW);
  return filterHidden(b.world, me);
}
// Bỏ các dòng của người đã bị `readerId` chặn, rồi cắt còn SHOW dòng (client vẽ 30).
function filterHidden(list, readerId) {
  const out = [];
  for (const r of list) {
    if (hiddenFrom(readerId, r)) continue;
    out.push(r);
    if (out.length >= SHOW) break;
  }
  return out;
}

// Liên SV: một kênh chung mọi server (mỗi dòng ghi server nguồn). Chia sẻ trận vào LSV gửi nội dung
// rỗng + id biên bản (PkSharePopup.js:76 `LsvChatSend ["", this._data.id]`).
function lsvSay(msgIn, fightId, extra) {   // J436: extra = trường thêm của dòng (mời Huyết Nguyệt: coboss_room…)
  const fight = Number(fightId) || 0;
  let msg = cleanText(msgIn);
  if (!msg && fight) msg = shareMsg(findFight(fight));
  if (!msg) return { error: "nội dung tin nhắn không được để trống" };
  const r = row(msg, Object.assign({ lsv: 1, type: 0, send_to: 0, fight_record_id: fight }, extra || {}));
  // Id dòng Liên SV đánh theo bộ đếm của kho CHUNG: hai server cùng gửi thì id không trùng nhau.
  const cb = cross();
  cb.seq += 1;
  r.id = cb.seq;
  push(cb.world, r);
  if (fight) keepFight(cb, fight, findFight(fight));
  saveCross();
  // J434: báo "có tin Liên SV mới" để người khác hiện CHẤM ĐỎ ở nút chat + tab Liên SV (như gói `Chat` của
  // Thế giới/Bang/Riêng). Tên gói RIÊNG, không dùng lại `Chat`: listener `Chat` của tab Thế giới
  // (ChatWorldView) coi mọi dòng send_to=0 là tin Thế giới ⇒ tin Liên SV sẽ lọt vào danh sách Thế giới.
  // Client cũ không có listener ⇒ EventDispatcher bỏ qua gói lạ, không lỗi.
  const me = S.currentPlayerId();
  toAll({ func_name: "LsvChatNew", data: { chat: r } }, me, me);
  return { chat: r };
}
// #144: kênh Liên SV cũng lọc theo danh sách đen của người đang đọc (tab Liên SV hỏi lại lệnh này mỗi 2 s
// — ChatLsvView.refreshLsv — và ngay khi nhận push `LsvChatNew` của lsvSay, J434).
function lsvHistory() { return filterHidden(cross().world, S.currentPlayerId()); }

// Biên bản trận của một tin chat share: trả biên bản THẬT đã chụp, hoặc null (client hiện câu
// "Không tìm thấy dữ liệu trận đấu" / "Không thể mở replay này" — không giả replay).
function fightData(fightId) {
  const id = Number(fightId) || 0;
  if (!id) return null;
  return bag(serverId()).fights[id] || cross().fights[id] || null;
}

// Hô to (ChatShoutView, đã trả phí BuyGoods2 trước): chữ chạy TYPE_PLAYER_SAY cho cả server.
function shout(msgIn) {
  const msg = cleanText(msgIn);
  if (!msg) return { error: "nội dung tin nhắn không được để trống" };
  const p = global.__player || {};
  const now = NOW();
  const lantern = { id: 0, type: 8, msg, params: [String(p.team_name || "")], from: now, to: now + 60, interval: 1 };
  // #144: chữ chạy là tin của NGƯỜI CHƠI này — ai đã chặn người gửi thì không thấy.
  toServer(serverId(), { func_name: "Lantern", data: { lantern } }, 0, S.currentPlayerId());
  return { lantern };
}

function serverId() { return sidOf(); }

// Đếm dòng (delta_audit / test): tổng số dòng mọi kênh của server hiện tại + Liên SV.
function counts() {
  const b = bag(serverId());
  const priv = Object.values(b.private).reduce((n, l) => n + l.length, 0);
  const guild = Object.values(b.guild).reduce((n, l) => n + l.length, 0);
  return { world: b.world.length, guild, private: priv, lsv: cross().world.length };
}
// Chỉ cho tool kiểm (delta_audit chạy từng case từ trạng thái sạch).
function clear() {
  forServer(serverId())[KEY] = null;
  crossBag = null;
}

module.exports = {
  TYPE, KEEP, SHOW, NAME, CROSS_SERVER,
  ensureLoaded, save, saveCross, idle,
  say, history, lsvSay, lsvHistory, fightData, shout, counts, clear,
  purge, removePlayer, crossBag: cross,
};
