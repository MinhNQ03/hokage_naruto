// Bảng xếp hạng Đấu trường CHUNG của một server — nguồn DUY NHẤT của hạng đấu trường.
//
// Mỗi hạng 1..MAX_RANK do một NHÂN VẬT THẬT hoặc một NPC giữ. Kho chỉ ghi hạng của nhân vật thật
// (`byRank`), mọi hạng còn lại là NPC sinh CỐ ĐỊNH theo số hạng (npcAt) — không lưu, không lệch.
//   · Vào đấu trường lần đầu (cấp đội ≥ ARENA_OPEN_LV): bốc NGẪU NHIÊN một hạng CÒN TRỐNG trong
//     [START_MIN, START_MAX] (người dùng chốt 2000–4000) — không bao giờ đè lên chỗ của người khác.
//   · Thắng đối thủ hạng cao hơn ⇒ ĐỔI CHỖ (đối thủ là NPC thì chỗ cũ của mình trở lại thành NPC).
//   · NPC: hạng 1 cấp 45, xuống dần tới cấp 10 ở hạng ~3000; phẩm theo dải hạng (BANDS):
//     Jounin+1 → Jounin → Chunin+1 → Chunin (Hero.QUALITY_NAME); 5 ninja, mọi kỹ năng cấp 1.
//   · Người chơi offline vẫn bị khiêu chiến được: thẻ đội thủ (`cards`) chụp lại mỗi lần họ mở đấu trường /
//     lưu đội hình / đánh.
// Lưu Postgres bảng server_state (name 'arena'), cùng cách với guild_store.js: nạp một lần lúc Login,
// ghi SAU khi trả lời, /__shutdown chờ idle().
const db = require("./db/config");
const S = require("./state");
const forServer = require("./server_store").forServer;

const NAME = "arena";
const KEY = "arenaLadder";
const MAX_RANK = 10000;
const START_MIN = 2000;
const START_MAX = 4000;
const OPEN_LV = Number(S.GV && S.GV.ARENA_OPEN_LV) || 10;
const NPC_BASE = 900000;          // fighter_id NPC = NPC_BASE + hạng (hạng 1 = 900001)
const TEAM_SIZE = 5;
// Dải phẩm NPC theo hạng (quality: 2 Chunin, 3 Chunin+1, 4 Jounin, 5 Jounin+1).
const BANDS = [
  { to: 50, quality: 5 },
  { to: 500, quality: 4 },
  { to: 2000, quality: 3 },
  { to: MAX_RANK, quality: 2 },
];
const LV_TOP = 45, LV_BOTTOM = 10, LV_BOTTOM_RANK = 3000;

// Kho hạng theo LOẠI (Đấu trường 'arena', Lôi Đài 'dark_arena'): CÙNG một bộ hàm, khác tên kho + dải hạng khởi đầu.
function sidOf(serverId) { return Number(serverId === undefined ? (global.__server_id || S.server_id) : serverId) || 1; }
let tail = Promise.resolve();
function idle() { return tail; }
function makeStore(NAME, KEY, START_MIN, START_MAX) {
  // ---------------------------------------------------------------- kho
  function blank() { return { byRank: {}, cards: {}, defNotes: {}, meta: {} }; }
  function normalize(d) {
    const out = blank();
    if (d && typeof d === "object") {
      for (const [r, pid] of Object.entries(d.byRank || {})) {
        const rank = Number(r), id = Number(pid);
        if (rank >= 1 && rank <= MAX_RANK && id > 0) out.byRank[rank] = id;
      }
      if (d.meta && typeof d.meta === "object") out.meta = d.meta;
      for (const [pid, c] of Object.entries(d.cards || {})) if (c && typeof c === "object") out.cards[Number(pid)] = c;
      // #169: dòng lịch sử "BỊ ĐÁNH" chờ giao cho người đang OFFLINE (xem arena_match.giveDefNote).
      for (const [pid, rows] of Object.entries(d.defNotes || {})) {
        const id = Number(pid);
        if (id > 0 && Array.isArray(rows)) out.defNotes[id] = rows.filter((x) => x && typeof x === "object");
      }
    }
    return out;
  }
  function bag(serverId) {
    const s = forServer(sidOf(serverId));
    if (!s[KEY]) s[KEY] = blank();
    if (!s[KEY].defNotes) s[KEY].defNotes = {};
    if (!s[KEY].meta) s[KEY].meta = {};
    if (!s[KEY].rankOf) {
      // chỉ mục ngược pid -> hạng (không lưu, dựng lại từ byRank)
      Object.defineProperty(s[KEY], "rankOf", { value: {}, writable: true, enumerable: false });
      for (const [r, pid] of Object.entries(s[KEY].byRank)) s[KEY].rankOf[pid] = Number(r);
    }
    return s[KEY];
  }

  const loaded = new Map();
  function ensureLoaded(serverId) {
    const id = Number(serverId) || 1;
    if (loaded.has(id)) return loaded.get(id);
    const p = db.pool
      .query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [id, NAME])
      .then((r) => { forServer(id)[KEY] = normalize(r.rows.length ? r.rows[0].data : null); return bag(id); });
    loaded.set(id, p);
    return p;
  }
  const queuedSave = new Set();   // T65: nhiều lần save() liền nhau gộp thành MỘT lần ghi (JSON dựng lúc ghi, đủ mọi thay đổi tới lúc đó)
  function save(serverId) {
    const id = sidOf(serverId);
    if (!loaded.has(id)) return; // audit gọi thẳng handler: chỉ RAM
    if (queuedSave.has(id)) return;
    queuedSave.add(id);
    tail = tail.then(() => {
      queuedSave.delete(id);
      return db.pool.query(
      `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3, now())
       ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
      [id, NAME, JSON.stringify({ byRank: bag(id).byRank, cards: bag(id).cards, defNotes: bag(id).defNotes, meta: bag(id).meta })]
    ); }).catch((e) => console.log("[arena] không lưu được bảng xếp hạng: " + e.message));
  }

  // ---------------------------------------------------------------- lịch sử "BỊ ĐÁNH" (#169)
  // Một trận giữa HAI NGƯỜI THẬT phải có một dòng lịch sử cho CẢ NGƯỜI BỊ ĐÁNH. Người bị đánh đang
  // ONLINE thì ghi thẳng vào state của họ (persist.editOther); đang OFFLINE thì không có state sống để
  // sửa (db/persist.editOther trả null) ⇒ dòng chờ ở kho server_state này rồi được GIAO vào lịch sử của
  // họ ngay lần đăng nhập kế tiếp (arena_match.mergeDefNotes, index.js). Cùng kho/lối ghi với bảng hạng
  // nên không thêm bảng mới, không ghi thẳng `characters.data` của người khác.
  const DEF_NOTE_MAX = 20;                 // cùng trần với lịch sử (arena_match giữ 20 dòng)
  function defNotesOf(pid, serverId) {
    const id = Number(pid) || 0;
    if (!id) return null;
    const all = bag(serverId).defNotes;
    if (!Array.isArray(all[id])) all[id] = [];
    return all[id];
  }
  function addDefNote(pid, row, serverId) {
    const list = defNotesOf(pid, serverId);
    if (!list || !row) return null;
    list.push(row);
    if (list.length > DEF_NOTE_MAX) list.splice(0, list.length - DEF_NOTE_MAX);
    save(serverId);
    return row;
  }
  // Lấy HẾT dòng đang chờ của nhân vật (người gọi GIAO vào lịch sử của họ rồi mới xoá kho).
  function takeDefNotes(pid, serverId) {
    const list = defNotesOf(pid, serverId);
    if (!list || !list.length) return [];
    const out = list.slice();
    bag(serverId).defNotes[Number(pid)] = [];
    save(serverId);
    return out;
  }

  // ---------------------------------------------------------------- hạng
  function rankOf(pid, serverId) { return Number(bag(serverId).rankOf[Number(pid)]) || 0; }
  function holder(rank, serverId) { return Number(bag(serverId).byRank[Number(rank)]) || 0; }
  function place(b, rank, pid) {
    const old = b.rankOf[pid];
    if (old && b.byRank[old] === pid) delete b.byRank[old];
    if (rank) {
      // Hạng này đang do NGƯỜI KHÁC giữ (setRank/khôi phục về một hạng đã có chủ): người cũ phải RỜI
      // hạng, nếu không `rankOf` của họ vẫn trỏ vào hạng đó ⇒ BXH có hai người cùng một hạng và
      // `myRank()` của người cũ trả hạng không còn do mình giữ (chỉ mục ngược lệch byRank).
      const prev = Number(b.byRank[rank]) || 0;
      if (prev && prev !== Number(pid)) delete b.rankOf[prev];
      b.byRank[rank] = pid;
      b.rankOf[pid] = rank;
    } else delete b.rankOf[pid];
  }

  // Hạng của nhân vật; chưa có thì cấp một hạng trống ngẫu nhiên trong [START_MIN, START_MAX].
  function ensureRank(pid, serverId, rnd) {
    const b = bag(serverId);
    const id = Number(pid);
    if (b.rankOf[id]) return b.rankOf[id];
    const rand = rnd || Math.random;
    const span = START_MAX - START_MIN + 1;
    let rank = 0;
    for (let i = 0; i < 64 && !rank; i++) {
      const r = START_MIN + Math.floor(rand() * span);
      if (!b.byRank[r]) rank = r;
    }
    // Dải đã gần kín: lấy chỗ trống đầu tiên từ một điểm ngẫu nhiên (vòng lại), rồi tới sau START_MAX.
    for (let i = 0; i < span && !rank; i++) {
      const r = START_MIN + ((Math.floor(rand() * span) + i) % span);
      if (!b.byRank[r]) rank = r;
    }
    for (let r = START_MAX + 1; r <= MAX_RANK && !rank; r++) if (!b.byRank[r]) rank = r;
    if (!rank) return 0;
    place(b, rank, id);
    save(serverId);
    return rank;
  }

  // Áp một trận THẮNG của `pid` trước người giữ `foeRank`: đổi chỗ. Trả biên nhận để hoàn lại.
  function swapWin(pid, foeRank, serverId) {
    const b = bag(serverId);
    const id = Number(pid);
    const myRank = b.rankOf[id] || 0;
    const fr = Number(foeRank) || 0;
    if (!myRank || !fr || fr >= myRank) return null;
    const foePid = Number(b.byRank[fr]) || 0;
    place(b, fr, id);
    if (foePid) place(b, myRank, foePid);
    save(serverId);
    return { pid: id, myRank0: myRank, foeRank0: fr, foePid };
  }
  function unswap(rec, serverId) {
    if (!rec) return;
    const b = bag(serverId);
    place(b, rec.myRank0, rec.pid);
    if (rec.foePid) place(b, rec.foeRank0, rec.foePid);
    save(serverId);
  }

  // Đặt hạng của MỘT nhân vật về đúng `rank` (0 = bỏ hạng). Dùng khi phải trả state về mốc trước đó
  // (client báo kết quả khác → unswap, audit chụp/hoàn state giữa hai case) — vẫn là một chỗ ghi duy nhất
  // của bảng hạng, không nơi nào khác được sửa byRank/rankOf.
  function setRank(pid, rank, serverId) {
    const id = Number(pid) || 0;
    const r = Number(rank) || 0;
    if (!id) return 0;
    const b = bag(serverId);
    const target = r >= 1 && r <= MAX_RANK ? r : 0;
    // Hạng đích đang do NGƯỜI KHÁC giữ: KHÔNG đè (đổi chỗ là việc của swapWin) — nếu không, hai nhân vật
    // cùng "nhận" một hạng và byRank/rankOf lệch nhau.
    const holderId = Number(b.byRank[target]) || 0;
    if (target && holderId && holderId !== id) return 0;
    place(b, target, id);
    save(serverId);
    return r;
  }

  // ---------------------------------------------------------------- T12m: gỡ nhân vật (xoá tài khoản)
  // Gỡ HẲN một nhân vật khỏi bảng hạng: hạng của họ trả về NPC (mất dòng byRank) và thẻ đội thủ bị xoá
  // — người khác không còn thấy họ ở bảng xếp hạng lẫn danh sách đối thủ. Trả {changed} để người gọi chỉ
  // ghi DB khi thật có thay đổi. Hàm THUẦN (chỉ đổi đúng object truyền vào) nên game (bag trong RAM) và
  // web admin (dòng server_state đọc từ DB) chạy CÙNG một luật — không có bản thứ hai của luật này.
  function purge(d, pid) {
    const id = Number(pid) || 0;
    if (!id || !d) return { changed: false };
    let changed = false;
    for (const rank of Object.keys(d.byRank || {})) {
      if (Number(d.byRank[rank]) === id) { delete d.byRank[rank]; changed = true; }
    }
    if (d.rankOf) delete d.rankOf[id];
    if (d.cards && d.cards[id] !== undefined) { delete d.cards[id]; changed = true; }
    return { changed };
  }
  // Đường của GAME: gỡ trong kho RAM của server rồi lưu (game giữ state nên nó là người ghi).
  function remove(pid, serverId) {
    const b = bag(serverId);
    const r = purge(b, pid);
    // Thẻ đội thủ nằm cùng kho; `byRank`/`rankOf` của bag đã được hàm thuần dọn.
    if (r.changed) save(serverId);
    return r;
  }

  function saveCard(pid, card, serverId) {
    const b = bag(serverId);
    // T64: thẻ được ghi lại mỗi khi state đổi ⇒ chỉ ghi DB khi nội dung thật sự khác.
    const prev = b.cards[Number(pid)];
    if (prev && JSON.stringify(prev) === JSON.stringify(card)) return;
    b.cards[Number(pid)] = card;
    save(serverId);
  }
  function cardOf(pid, serverId) { return bag(serverId).cards[Number(pid)] || null; }
  return { bag, ensureLoaded, save, rankOf, holder, ensureRank, swapWin, unswap, setRank, purge, remove, saveCard, cardOf, addDefNote, takeDefNotes, defNotesOf, place, blank, normalize };
}
const MAIN = makeStore(NAME, KEY, START_MIN, START_MAX);
const { bag, ensureLoaded, save, rankOf, holder, ensureRank, swapWin, unswap, setRank, purge, remove, saveCard, cardOf, addDefNote, takeDefNotes, defNotesOf, place, blank, normalize } = MAIN;
// T63: bảng hạng Lôi Đài CHUNG — cùng mã, kho riêng (server_state name 'dark_arena'), dải khởi đầu 101–200.
const DARK = makeStore("dark_arena", "darkLadder", 101, 200);

// ---------------------------------------------------------------- NPC sinh theo hạng
const isNpcId = (fid) => { const r = Number(fid) - NPC_BASE; return r >= 1 && r <= MAX_RANK; };
const npcRankOf = (fid) => Number(fid) - NPC_BASE;
const npcId = (rank) => NPC_BASE + Number(rank);

function hash(n) { // số nguyên giả ngẫu nhiên ổn định theo hạng
  let x = (Number(n) * 2654435761) >>> 0;
  x ^= x >>> 13; x = Math.imul(x, 1274126177) >>> 0; x ^= x >>> 16;
  return x >>> 0;
}
function qualityAt(rank) { return (BANDS.find((b) => rank <= b.to) || BANDS[BANDS.length - 1]).quality; }
function levelAt(rank) {
  if (rank <= 1) return LV_TOP;
  const t = Math.log10(rank) / Math.log10(LV_BOTTOM_RANK);
  return Math.max(LV_BOTTOM, Math.min(LV_TOP, Math.round(LV_TOP - (LV_TOP - LV_BOTTOM) * t)));
}
let poolCache = null;
function poolFor(quality) {
  if (!poolCache) poolCache = {};
  if (!poolCache[quality]) {
    const q = S.heroQualities || {};
    poolCache[quality] = S.NPC_IDS.filter((id) => (q[id] || []).includes(quality));
    if (poolCache[quality].length < TEAM_SIZE) poolCache[quality] = S.NPC_IDS.slice();
  }
  return poolCache[quality];
}
function npcName(rank) {
  const c = S.CONFIG || {};
  const last = c.lastname || [], male = c.male_firstname || [];
  if (!last.length || !male.length) return "Ninja " + rank;
  const h = hash(rank);
  return String(last[h % last.length].lastname) + " " + String(male[(h >>> 8) % male.length].firstname);
}
function npcTeam(rank) {
  const quality = qualityAt(rank), lv = levelAt(rank);
  const pool = poolFor(quality);
  const ids = [];
  for (let i = 0, h = hash(rank + 7); ids.length < TEAM_SIZE && i < pool.length * 3; i++) {
    const id = pool[(h + i * 7) % pool.length];
    if (!ids.includes(id)) ids.push(id);
  }
  return ids.map((id) => S.npcHeroQ(id, lv, quality));
}
// Chiến lực đội = tổng chiến lực client tính cho từng ninja (Hero.getPower đủ nguồn: chỉ số, kỹ năng,
// bí kíp, nhẫn cụ, ngọc — server/hero_snapshot.js). Trước đây là `S.heroPower` (chỉ số gốc + tổng cấp
// 12 ô kỹ năng) nên đối thủ thật hiện thấp hơn chiến lực thật của chính họ (#168).
const SNAP = require("./hero_snapshot");
const teamPower = (recs) => (recs || []).reduce((sum, h) => sum + SNAP.power(h), 0);

// Thẻ PkVo của NPC giữ hạng `rank`.
function npcRow(rank) {
  const team = npcTeam(rank);
  const heros = JSON.stringify(team.map((h) => ({ hero_id: h.hero_id })));
  return {
    fighter_id: npcId(rank), player_id: npcId(rank), player_name: npcName(rank), player_lv: levelAt(rank),
    icon: team[0] ? team[0].hero_id : 10010, fight_value: teamPower(team), rank, server_id: sidOf(),
    win_count: 0, atk_heros: heros, def_heros: heros, npc: 1,
  };
}

// ---------------------------------------------------------------- thẻ nhân vật thật (đánh được khi offline)

// Người giữ hạng `rank`: { real: true, pid, card } hoặc { real: false, row: npcRow }.
function at(rank, serverId) {
  const pid = holder(rank, serverId);
  return pid ? { real: true, pid, card: cardOf(pid, serverId) } : { real: false, row: npcRow(rank) };
}

// Hạng để khiêu chiến (PkView vẽ 5 ô): bốc NGẪU NHIÊN trong dải đối thủ của hạng mình (xem `rankBand`);
// top 4 thì là 3 hạng còn lại của {1,2,3,4} (có cả hạng THẤP hơn mình — J99).
// `prev` = 5 hạng client ĐANG hiện (lần MatchFighters trước, zz_arena lưu ở S.misc.arenaFoes): bốc lại
// phải KHÁC lần trước — nút "Đổi" (PkView.onChange) trước đây gọi lại cùng một danh sách cố định nên
// bấm không đổi gì (#116). Dải quá hẹp (hạng sát đỉnh) thì đành dùng lại hạng cũ.
// `count` = số ô cần (Đấu trường 5, Lôi Đài 3 — J71 #145 dùng CHUNG luật "Đổi" để không chép lại).
// Dải hạng ĐỐI THỦ hợp lệ: hạng CAO HƠN mình (hạng nhỏ hơn = cao hơn, luật điều 7 Lôi Đài) — trừ top 4
// (J99: thấy cả 3 hạng còn lại của 1..4, gồm cả hạng thấp hơn).
// J97 (#167) — LUẬT DẢI MỘT NỬA HẠNG. Nguồn: người dùng quan sát game gốc 2026-11-07, nguyên văn:
//   "hạng 130 thấy cao nhất 65, 65→32, 49→24, 25→12, 21→11, hạng 10 thấy được hạng 1"
// ⇒ dải đối thủ (LUÔN hạng cao hơn mình = số hạng NHỎ hơn):
//   · r > 10 : [floor(r/2), r-1]
//   · r ≤ 10 : [1, r-1]
// Công thức cũ `step = round(r/25)` (f223c82b) KHÔNG có nguồn ⇒ bỏ. Lôi Đài
// (`dark_arena.rankBand`) bắt buộc dùng CHUNG hàm này; Đấu trường Liên server hiện là mock rỗng
// (`CrossMatchArenaFighters`, g1.js/g2.js) nên chưa có luật riêng — khi mở phải gọi chính hàm này.
// J99 — LUẬT TOP 4 NHÌN THẤY NHAU (người dùng chốt từ game gốc 2026-11-07), nguyên văn:
//   "hạng 1 thấy 2,3,4; hạng 2 thấy 1,3,4; hạng 3 thấy 1,2,4; hạng 4 thấy 1,2,3
//    (= {1,2,3,4} trừ chính mình, 3 ô, cả Đấu trường lẫn Lôi Đài, "Đổi" vẫn trả đúng 3 ô này)"
// ⇒ r ≤ 4 : dải = {1,2,3,4} \ {r} — KHÔNG liền mạch (hạng 2 thấy cả hạng 1 cao hơn lẫn 3,4 thấp hơn),
//   đúng 3 hạng nên màn nào hỏi bao nhiêu ô cũng chỉ ra 3 hạng này; r ≥ 5 giữ nguyên dải một nửa ở trên.
function rankBand(myRank) {
  const r = Number(myRank) || 0;
  if (r < 1) return [];
  if (r <= 4) return [1, 2, 3, 4].filter((x) => x !== r);
  const lo = r > 10 ? Math.floor(r / 2) : 1;
  const out = [];
  for (let x = lo; x < r; x++) out.push(x);
  return out;
}

function matchRanks(myRank, prev, rnd, count) {
  const r = Number(myRank) || 0;
  const want = Math.max(1, Number(count) || TEAM_SIZE);
  if (!r) return [];
  const band = rankBand(r);
  // `prev` = danh sách lần NGAY TRƯỚC; chỉ hạng CÒN trong dải mới đáng tránh (top 4 có cả hạng thấp
  // hơn mình nên KHÔNG lọc theo "x < r" như trước).
  const avoid = new Set((prev || []).map(Number).filter((x) => band.indexOf(x) >= 0));
  const rand = typeof rnd === "function" ? rnd : Math.random;
  const shuffle = (list) => {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = out[i]; out[i] = out[j]; out[j] = t;
    }
    return out;
  };
  // Dải ≤ want ⇒ trả cả dải. Còn lại: bốc ngẫu nhiên đều `want` hạng từ CẢ dải (không ưu tiên hạng cũ/mới
  // ⇒ không bị kẹt 2 bộ cố định). Điều kiện: nếu dải có hạng chưa thuộc `prev` thì kết quả phải có ÍT NHẤT
  // 1 hạng như vậy ⇒ bấm "Đổi" luôn ra ít nhất một hạng mới. Bốc lại tối đa 30 lần; hết lượt thì thay 1
  // phần tử bằng một hạng chưa thuộc `prev` ngẫu nhiên.
  if (band.length <= want) return band.slice().sort((a, b) => a - b);
  const hasFresh = band.some((x) => !avoid.has(x));
  let pick = null;
  for (let attempt = 0; attempt < 30; attempt++) {
    const cand = shuffle(band).slice(0, want);
    if (!hasFresh || cand.some((x) => !avoid.has(x))) { pick = cand; break; }
  }
  if (!pick) {
    pick = shuffle(band).slice(0, want);
    const fresh = band.filter((x) => !avoid.has(x));
    const pos = Math.floor(rand() * pick.length);
    pick[pos] = fresh[Math.floor(rand() * fresh.length)];
  }
  return pick.sort((a, b) => a - b);
}

// T64 (bug T63): hạng để đổi chỗ khi chốt trận THẮNG — ĐÚNG người đã đánh (receipt.foe.fighter_id), theo hạng HIỆN TẠI
// của họ (swapWin tự chặn nếu họ không còn cao hơn người đánh). Đối thủ NPC: chỉ khi hạng đó vẫn chưa có người thật
// giữ. Không bao giờ đổi với NGƯỜI KHÁC đang giữ hạng cũ của đối thủ. Receipt không có id đối thủ ⇒ hạng ghi sẵn (cũ).
function foeTargetRank(foe, foeRank0, rankFn, holderFn) {
  const fid = Number((foe && foe.fighter_id) || 0);
  if (!fid) return Number(foeRank0) || 0;
  if (fid < 800000) return Number(rankFn(fid)) || 0;
  // NPC: foeRow chỉ trả ô NPC khi hạng trống HOẶC người giữ chưa dựng được thẻ (hiện NPC thay họ) ⇒ ô đó chính là người giữ.
  return Number(foeRank0) || 0;
}

module.exports = {
  foeTargetRank,
  NAME, MAX_RANK, START_MIN, START_MAX, OPEN_LV, NPC_BASE, TEAM_SIZE, BANDS,
  bag, ensureLoaded, save, idle, rankOf, holder, ensureRank, swapWin, unswap, setRank, purge, remove,
  isNpcId, npcRankOf, npcId, npcRow, npcTeam, qualityAt, levelAt, teamPower, saveCard, cardOf, at, matchRanks,
  // J79: dải hạng dùng CHUNG cho Đấu trường + Lôi Đài (dark_arena.rankBand).
  rankBand,
  dark: DARK, makeStore, idleAll: idle,
  // J63: tên NPC sinh từ bảng config lastname/male_firstname — dùng CHUNG cho Lôi Đài (dark_arena.js)
  // thay vì chép lại luật đặt tên.
  npcName,
  // #169: dòng lịch sử "bị đánh" chờ giao cho người OFFLINE (xem mục cùng tên ở trên).
  addDefNote, takeDefNotes,
};
