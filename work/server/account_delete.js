// T12m — XOÁ TÀI KHOẢN: MỘT chỗ giữ luật "gỡ một nhân vật khỏi state CHUNG của server".
//
// Xoá mềm (web admin, vai trò gm) = tài khoản không đăng nhập được + mọi nhân vật biến khỏi game:
//   · bảng hạng Đấu trường: hạng trả về NPC, thẻ đội thủ bị xoá            → arena_ladder.purge()
//   · bang hội: thành viên rời bang, chủ bang nhường ngôi / bang giải tán  → guild_store.purge()
//   · chat (thế giới/bang/riêng/Liên SV + biên bản trận chia sẻ)           → chat_store.purge()
//   · danh bạ tên: tên được giải phóng (characters.name = '' ở DB + name_index.releaseName trong RAM)
//
// Luật nằm ở các module sở hữu dữ liệu đó (arena_ladder/guild_store/chat_store) dưới dạng hàm THUẦN
// `purge(data, id)`; file này chỉ là chỗ ÁP chúng cho hai người gọi khác nhau:
//   · GAME (work/server, nhận NOTIFY `account_delete` từ web admin): state chung đang nằm trong RAM,
//     game là CHỦ GHI của nó — gỡ trong RAM rồi tự lưu (arena/guild/chat.save). Không ai khác được ghi
//     đè, nên đường này là đường CHÍNH khi mock đang chạy.
//   · WEB ADMIN (work/admin): mock có thể KHÔNG chạy — khi đó không có RAM nào để gỡ, phải sửa thẳng
//     dòng `server_state` (name = 'arena' | 'guild' | 'chat') trong CHÍNH transaction của thao tác xoá
//     (SELECT … FOR UPDATE, ghi lại, commit cùng admin_audit_log). Nếu mock đang chạy thì nó nhận
//     NOTIFY và áp LẠI lần nữa (hàm idempotent) sau khi đã ngắt socket + chờ ghi xong.
//
// Thứ tự bắt buộc khi nhân vật ĐANG online (để không mất/hồi sinh dữ liệu):
//   1. chặn Login (accounts.deleted_at — web admin đặt TRƯỚC khi NOTIFY),
//   2. ngắt socket (đường ban/NOTIFY có sẵn),
//   3. chờ persist của nhân vật đó ghi xong (persist.idleFor),
//   4. mới gỡ state chung. persist còn chặn thêm ở tầng DB: không ghi dòng characters của tài khoản đã
//      xoá (db/persist.js write) nên lần ghi cuối của phiên không "mọc" lại tên/cấp/túi.
const ARENA = require("./arena_ladder");
const GUILD = require("./guild_store");
const CHAT = require("./chat_store");
const NAMES = require("./name_index");
const { pool } = require("./db/config");

const n = (v) => Number(v) || 0;

// ------------------------------------------------------------------ đường của WEB ADMIN (DB)
// `q` = hàm query của pg (client.query của transaction của web admin). `chars` = [{id, server_id}].
async function purgeInDb(q, chars) {
  const out = [];
  for (const ch of chars || []) out.push(await purgeOne(q, ch));
  // Kênh Liên SV là dòng server_id = 0 dùng chung mọi server: gỡ một lần cho cả tài khoản.
  if ((chars || []).length) {
    const ids = (chars || []).map((c) => n(c.id));
    const res = await mutate(q, CHAT.CROSS_SERVER, CHAT.NAME, (data) => {
      let changed = false;
      for (const id of ids) if (CHAT.purge(data, id).changed) changed = true;
      return { changed, data };
    });
    if (res.changed) out.push({ channel: "cross", character_ids: ids });
  }
  return out;
}

async function purgeOne(q, ch) {
  const id = n(ch.id);
  const sid = n(ch.server_id) || 1;
  const summary = { character_id: id, server_id: sid, arena: false, guild: null, chat: false };
  if (!id) return summary;
  const arena = await mutate(q, sid, ARENA.NAME, (data) => {
    const r = ARENA.purge(data, id);
    return { changed: r.changed, data };
  });
  summary.arena = arena.changed;
  // T63: bảng hạng Lôi Đài chung (cùng luật purge, kho 'dark_arena').
  const dark = await mutate(q, sid, "dark_arena", (data) => {
    const r = ARENA.purge(data, id);
    return { changed: r.changed, data };
  });
  summary.arena = summary.arena || dark.changed;
  // Bang hội: cần CỐNG HIẾN của các ứng viên kế vị (chỉ khi người bị xoá là chủ bang) — đọc từ bảng
  // characters trong cùng transaction, một câu cho cả danh sách.
  summary.guild = await mutate(q, sid, GUILD.NAME, async (data) => {
    const g = Object.values((data && data.guilds) || {}).find((x) => x && x.members && x.members[id]);
    if (!g) return { changed: false, data };
    const contributions = await GUILD.loadContributions(q, Object.keys(g.members));
    const r = GUILD.purge(data, id, contributions);
    return { changed: r.changed, data, info: r };
  });
  const chat = await mutate(q, sid, CHAT.NAME, (data) => {
    const r = CHAT.purge(data, id);
    return { changed: r.changed, data };
  });
  summary.chat = chat.changed;
  return summary;
}

// Đọc → sửa → ghi MỘT dòng server_state, khoá dòng đó (FOR UPDATE) để lần ghi khác của game không chen
// vào giữa. Không có dòng (server chưa có dữ liệu) = không có gì để gỡ, không tạo dòng rỗng.
async function mutate(q, serverId, name, fn) {
  const sel = await q("SELECT data FROM server_state WHERE server_id = $1 AND name = $2 FOR UPDATE", [serverId, name]);
  if (!sel.rows.length) return { changed: false };
  const data = sel.rows[0].data && typeof sel.rows[0].data === "object" ? sel.rows[0].data : {};
  const res = (await fn(data)) || { changed: false, data };
  if (res.changed) {
    await q("UPDATE server_state SET data = $3, updated_at = now() WHERE server_id = $1 AND name = $2",
      [serverId, name, JSON.stringify(res.data === undefined ? data : res.data)]);
  }
  return res;
}

// ------------------------------------------------------------------ đường của GAME (RAM)
// Gỡ trong state đang chạy rồi lưu. Idempotent: gọi lần hai không đổi gì, không hỏng dữ liệu.
// `chars` = [{id, server_id, serverId?, name?}] (payload NOTIFY của web admin).
async function purgeLocal(chars) {
  const out = [];
  for (const ch of chars || []) {
    const id = n(ch.id);
    const sid = n(ch.server_id === undefined ? ch.serverId : ch.server_id) || 1;
    if (!id) continue;
    const summary = { character_id: id, server_id: sid, arena: false, guild: null, chat: false, name: false };
    summary.arena = ARENA.remove(id, sid).changed;
    if (ARENA.dark.remove(id, sid).changed) summary.arena = true;   // T63: bảng hạng Lôi Đài chung
    // Bang hội: cần CỐNG HIẾN của các ứng viên kế vị (chỉ khi người bị xoá là chủ bang) — đọc từ DB.
    const gb = GUILD.bag(sid);
    const g = Object.values((gb && gb.guilds) || {}).find((x) => x && x.members && x.members[id]);
    if (g) {
      const contributions = await GUILD.loadContributions(pool.query.bind(pool), Object.keys(g.members));
      const r = GUILD.removeMember(id, contributions, sid);
      summary.guild = r;
      if (r.changed) {
        console.log("[account-delete] nhân vật " + id + " rời bang " + r.guild_id +
          (r.dissolved ? " (bang giải tán — không còn thành viên)"
            : r.successor ? " (nhường ngôi Chủ Bang cho nhân vật " + r.successor + ")" : ""));
      }
    }
    summary.chat = CHAT.removePlayer(id, sid).changed;
    // J462: bảng Đấu Hạng chung (RAM là nguồn, ghi lại DB) — không còn hiện trên BXH / làm đối thủ.
    try { summary.ranked = require("./ranked").purge(id); } catch (e) { console.log("[account-delete] Đấu Hạng: " + e.message); }
    // Danh bạ tên: nhả tên đã giải phóng (DB đã đặt characters.name = '' ở transaction của web admin).
    const nm = String(ch.name || ch.deleted_name || "");
    if (nm) { NAMES.releaseName(sid, nm); summary.name = true; }
    out.push(summary);
  }
  return out;
}

// Khôi phục: giữ lại đúng tên đã trả (nếu còn trống) trong danh bạ tên của tiến trình game, nếu không
// thì hai người có thể cùng lấy một tên (unique index ở DB chỉ là chốt chặn cuối, ghi lỗi vào error_log).
function reserveNames(chars) {
  let reserved = 0;
  for (const ch of chars || []) {
    const id = n(ch.id);
    const sid = n(ch.server_id === undefined ? ch.serverId : ch.server_id) || 1;
    const nm = String(ch.name || "");
    if (!id || !nm) continue;
    NAMES.reserveName(sid, nm, id);
    reserved += 1;
  }
  return reserved;
}

module.exports = { purgeInDb, purgeLocal, reserveNames, mutate };
