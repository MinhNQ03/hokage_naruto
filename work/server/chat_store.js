// Chat theo KÊNH — một chỗ duy nhất giữ luật chat (handlers/z_seed_social.js chỉ gọi vào đây).
//
// Client (modules/chat/*):
//   Chat [type, tên người nhận, id người nhận, nội dung, fight_record_id]   gửi
//   ChatMessage [type]                                                     lịch sử của một tab
//   type: 0 = Thế giới, -1 = Bang hội, -2 = Nhắn riêng (ChatConst.TYPE_*); tab Liên SV dùng riêng
//   LsvChatHistory / LsvChatSend. Mọi danh sách client đọc theo thứ tự MỚI NHẤT TRƯỚC (tin mới
//   `unshift` lên đầu, vẽ phần tử 0 ở trên cùng) và chỉ vẽ 30 dòng.
//   send_to của dòng chat: 0 = thế giới, -1 = bang, >0 = id người nhận (MainScene chấm đỏ + mỗi tab lọc
//   theo trường này).
// Người chơi khác thấy tin ngay nhờ gói push `Chat` (cùng dạng reply) gửi tới socket của họ.
//
// Trước đây: mọi tin dồn vào MỘT danh sách mà LsvChatHistory trả ra (tin thế giới "nhảy" sang Liên SV),
// ChatMessage luôn rỗng (tab Thế giới/Bang/Riêng không lưu), lịch sử cũ-trước-mới-sau (tin mới nằm cuối),
// và không ai khác nhận được tin.
const S = require("./state");
const forServer = require("./server_store").forServer;

const TYPE = { WORLD: 0, GUILD: -1, PRIVATE: -2 };
const KEEP = 50;          // số dòng giữ mỗi kênh (client vẽ 30)
const SHOW = 30;
const MSG_MAX = 200;      // ký tự / tin (ô nhập của client giới hạn 60–120)
const LSV_STORE = 0;      // kênh Liên SV dùng chung mọi server: kho của "server 0"
const NOW = () => Math.floor(Date.now() / 1000);

function serverId() { return Number(global.__server_id) || Number(S.server_id) || 1; }

function bag(sid) {
  const s = forServer(sid);
  if (!s.chat) s.chat = { seq: 0, world: [], guild: {}, private: {}, lsv: [] };
  return s.chat;
}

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

function cleanText(v) {
  return String(v === undefined || v === null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, MSG_MAX);
}

// ---------- gửi gói cho người chơi khác (socket theo nhân vật nằm ở admin_notify) ----------
function sockets() { return require("./admin_notify").sockets; }
function send(set, pkg) {
  const raw = JSON.stringify(pkg);
  for (const ws of set) { try { if (ws._ready) ws.send(raw); } catch (e) { /* socket vừa đóng */ } }
}
// Mọi người đang online ở server `sid`, trừ `exceptId` (người gửi đã nhận reply của chính lệnh).
function toServer(sid, pkg, exceptId) {
  for (const [charId, set] of sockets()) {
    if (Number(charId) === Number(exceptId)) continue;
    const st = S.onlineState(charId);
    if (!st || Number(st.server_id) !== Number(sid)) continue;
    send(set, pkg);
  }
}
function toPlayers(ids, pkg, exceptId) {
  const all = sockets();
  for (const id of ids) {
    if (Number(id) === Number(exceptId)) continue;
    const set = all.get(Number(id));
    if (set) send(set, pkg);
  }
}

// ---------- kênh ----------
function guildOf(id) { return require("./guild_store").guildOf(id); }

// Gửi một tin. Trả { chat } hoặc { error: "<lý do tiếng Việt>" }.
function say(type, msgIn, opts) {
  const o = opts || {};
  const msg = cleanText(msgIn);
  if (!msg) return { error: "nội dung tin nhắn không được để trống" };
  const me = S.currentPlayerId();
  const sid = serverId();
  const b = bag(sid);
  const fight = Number(o.fightId) || 0;
  const t = Number(type) || 0;
  if (t === TYPE.GUILD) {
    const g = guildOf(me);
    if (!g) return { error: "bạn chưa vào bang hội" };
    const r = row(msg, { type: t, send_to: -1, fight_record_id: fight, guild_id: g.id });
    const list = b.guild[g.id] || (b.guild[g.id] = []);
    push(list, r);
    toPlayers(Object.keys(g.members).map(Number), { func_name: "Chat", data: { chat: r, value: 0 } }, me);
    return { chat: r };
  }
  if (t === TYPE.PRIVATE) {
    const to = Number(o.toId) || 0;
    if (!to) return { error: "chưa chọn người nhận tin nhắn" };
    if (to === me) return { error: "không thể nhắn tin cho chính mình" };
    const r = row(msg, { type: t, send_to: to, send_to_name: cleanText(o.toName).slice(0, 40), fight_record_id: fight });
    for (const id of [me, to]) push(b.private[id] || (b.private[id] = []), r);
    toPlayers([to], { func_name: "Chat", data: { chat: r, value: 0 } }, me);
    return { chat: r };
  }
  const r = row(msg, { type: TYPE.WORLD, send_to: 0, fight_record_id: fight });
  push(b.world, r);
  toServer(sid, { func_name: "Chat", data: { chat: r, value: 0 } }, me);
  return { chat: r };
}

function history(type) {
  const t = Number(type) || 0;
  const b = bag(serverId());
  if (t === TYPE.GUILD) {
    const g = guildOf(S.currentPlayerId());
    return g ? (b.guild[g.id] || []).slice(0, SHOW) : [];
  }
  if (t === TYPE.PRIVATE) return (b.private[S.currentPlayerId()] || []).slice(0, SHOW);
  return b.world.slice(0, SHOW);
}

// Liên SV: một kênh chung mọi server (mỗi dòng ghi server nguồn).
function lsvSay(msgIn) {
  const msg = cleanText(msgIn);
  if (!msg) return { error: "nội dung tin nhắn không được để trống" };
  const r = row(msg, { lsv: 1, type: 0, send_to: 0 });
  push(bag(LSV_STORE).lsv, r);
  return { chat: r };
}
function lsvHistory() { return bag(LSV_STORE).lsv.slice(0, SHOW); }

// Hô to (ChatShoutView, đã trả phí BuyGoods2 trước): chữ chạy TYPE_PLAYER_SAY cho cả server.
function shout(msgIn) {
  const msg = cleanText(msgIn);
  if (!msg) return { error: "nội dung tin nhắn không được để trống" };
  const p = global.__player || {};
  const now = NOW();
  const lantern = { id: 0, type: 8, msg, params: [String(p.team_name || "")], from: now, to: now + 60, interval: 1 };
  toServer(serverId(), { func_name: "Lantern", data: { lantern } }, 0);
  return { lantern };
}

// Đếm dòng (delta_audit / test): tổng số dòng mọi kênh của server hiện tại + Liên SV.
function counts() {
  const b = bag(serverId());
  const priv = Object.values(b.private).reduce((n, l) => n + l.length, 0);
  const guild = Object.values(b.guild).reduce((n, l) => n + l.length, 0);
  return { world: b.world.length, guild, private: priv, lsv: bag(LSV_STORE).lsv.length };
}
// Chỉ cho tool kiểm (delta_audit chạy từng case từ trạng thái sạch).
function clear() {
  forServer(serverId()).chat = null;
  forServer(LSV_STORE).chat = null;
}

module.exports = { TYPE, KEEP, SHOW, say, history, lsvSay, lsvHistory, shout, counts, clear };
