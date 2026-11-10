// J120 — Đấu Trường Giới Hạn (Arena Limited): toàn bộ phần server của chế độ.
//
// NGUỒN (không đoán):
//  · Client: work/client/src/modules/pk/ArenaLimitedView.js — Info (:1063, listener đọc `data.data`),
//    Opponents (:1246, `data.fighters`), Lineup (:560 tấn công / :635 phòng thủ, trả CẢ object info),
//    Fight (:632, listener đọc `result.fight_data` / `isWin` / `newRank`), Rank (:787, `data.ranks`),
//    History (:844, `data.history` → mỗi dòng `row.result.fight_data`), ClearCD (:1178), BuyFights (:1186).
//  · Luật (người dùng chốt 10/11): (1) danh sách tướng được phép theo kỳ do ADMIN cấu hình, tướng
//    ngoài danh sách bị CẤM ở cả đội công và đội thủ; (2) mỗi đội tối đa 5 tướng SỞ HỮU trong danh
//    sách hôm nay; (3) 5 lượt đấu miễn phí/ngày, cách nhau 10 phút; (4) BXH + đội hình reset khi sang
//    kỳ mới (tuần/tháng theo cấu hình), lượt đấu/cooldown reset 00:00 UTC+7; (5) quà ngày qua Thư lúc
//    00:00 UTC+7 nếu đấu ≥3 trận.
//  · BA LUẬT CHỐT 10/11 (J125): (a) "Mua lượt" dùng ĐÚNG nguồn của Đấu trường thường = goods2 id 3001
//    (`ConfigGoods2.ID_PK_BUY`, ConfigGoods.js:98; PkView.js:180-182/551) — dòng thứ `buyCount`, giá
//    `price` theo `price_type`, số lượt `value`, trần = số dòng + cổng `need_vip_lv` như BuyGoods2
//    (zzz_shop.js:80-118); (b) quà hạng r ≥ 2 GIẢM THEO TỈ LỆ kim cương của Đấu trường thường cùng
//    hạng — đọc `arena_rank_box` (hạng → box_id) + `box_drop` type 5 = kim cương (state.js grant());
//    (c) giá "Xóa CD" = `ARENA_CD_COST_STONE` (ConfigData.global_var, = 50), y như ClearArenaFightCD
//    (zzz_charges.js:38).
//  · Đấu trận: dùng lại ĐÚNG đường của Đấu trường thường — engine `battle/pool` mô phỏng, biên bản
//    kiểm dạng bằng `arena_replay.validRecord` (không tự chế luật replay), đội thủ NPC sinh bằng
//    `arena_ladder.npcRow/npcTeam`. Không sửa `zz_arena.js`/`arena_ladder.js`/`dark_arena.js`.
"use strict";
const S = require("./state");
const { E } = require("./errors");   // module export = { E, CODE } (index.js:67 dùng đúng kiểu này)
const LADDER = require("./arena_ladder");
const SNAP = require("./hero_snapshot");
const REPLAY = require("./arena_replay");
const SIM = require("./battle/pool");
const STORE = require("./server_store");
const mailStore = require("./mail_store");
const dbcfg = require("./db/config");
require("./vn_time");   // TZ = Asia/Ho_Chi_Minh ⇒ mọi mốc "00:00 UTC+7" là giờ máy của tiến trình

const DAILY_FIGHTS = 5;      // luật 3
const CD_SEC = 600;          // luật 3: 10 phút giữa hai trận
const TEAM_SIZE = 5;         // luật 2
const BUY_FIGHTS = 5;        // dự phòng khi ConfigData thiếu dòng — nguồn thật là `value` của goods2 3001
const OPPONENTS = 3;         // ArenaLimitedView.js:1253 vẽ đúng 3 ô đối thủ
const HIST_MAX = 20;         // như Đấu trường thường (arena_match giữ 20 dòng)
const MIN_FIGHTS_FOR_MAIL = 3;   // luật 5
const BAG = "limitedArena";
const CFG_NAME = "limitedArenaCfg";   // server_state(name) của server_id 0 (dùng chung mọi server)
const CFG_TTL_MS = 1000;

const pad = (n) => (n < 10 ? "0" + n : "" + n);
const sidOf = (serverId) => Number(serverId === undefined ? S.server_id : serverId) || 1;
const myPid = () => Number(S.currentPlayerId()) || 0;
const nowSec = () => Math.floor(Date.now() / 1000);
const clearCdCost = () => Number(S.GV.ARENA_CD_COST_STONE) || 50;
// "Mua lượt" = ĐÚNG nguồn Đấu trường thường: goods2 id 3001 (`ConfigGoods2.ID_PK_BUY`,
// ConfigGoods.js:98), client lấy dòng `Config.goods2[3001][count+1]` (PkView.js:180-182) rồi gửi
// `BuyGoods2 [3001]` (:551); server `BuyGoods2` (zzz_shop.js:80-118) lấy dòng thứ `goods2Count`, trừ
// `price` theo `price_type`, cộng `value` lượt, chặn bằng `need_vip_lv`, hết dòng ⇒ mã BUY_LIMIT.
// Chế độ này giữ bộ đếm RIÊNG (`bag().buyCount`, reset 00:00 UTC+7) nhưng dùng cùng bảng giá/trần.
const PK_GOODS_ID = 3001;    // ConfigGoods2.ID_PK_BUY
const pkRows = () => ((S.CONFIG && S.CONFIG.goods2) || [])
  .filter((r) => Number(r.id) === PK_GOODS_ID)
  .sort((a, b) => Number(a.buy_count) - Number(b.buy_count));
const pkRow = () => pkRows()[Number(bag().buyCount) || 0] || null;
const buyPrice = () => Number((pkRow() || {}).price) || 0;      // giá dòng hiện tại (KC), 0 = không có dòng
const buyFightsStep = () => Number((pkRow() || {}).value) || BUY_FIGHTS;
const buyMax = () => pkRows().length;

// ---------------------------------------------------------------- cấu hình ADMIN (server_state)
const DEF_CFG = { heroes: [], cycle: "week" };
let cfgCache = { at: 0, value: DEF_CFG };
let cfgLoading = false;
function parseCfg(data) {
  const d = data || {};
  const cycle = String(d.cycle || "").toLowerCase() === "month" ? "month" : "week";
  const heroes = Array.isArray(d.heroes) ? d.heroes.map(Number).filter((n) => n > 0) : [];
  return { heroes, cycle };
}
function loadCfg() {
  if (cfgLoading) return;
  cfgLoading = true;
  dbcfg.pool.query("SELECT data FROM server_state WHERE server_id = 0 AND name = $1", [CFG_NAME])
    .then((r) => { cfgCache = { at: Date.now(), value: parseCfg(r.rows[0] && r.rows[0].data) }; })
    .catch(() => { cfgCache.at = Date.now(); })
    .then(() => { cfgLoading = false; });
}
// Đọc ĐỒNG BỘ cho handler: trả giá trị đang có, quá CFG_TTL_MS thì nạp lại ở nền (như tunables).
function cfg() {
  if (!cfgCache.at || Date.now() - cfgCache.at > CFG_TTL_MS) loadCfg();
  return cfgCache.value;
}

// ---------------------------------------------------------------- ngày / kỳ (giờ VN)
function dayKey(ms) {
  const d = new Date(ms === undefined ? Date.now() : ms);
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
// Kỳ = ISO week (thứ Hai → Chủ nhật) hoặc tháng, theo cấu hình ADMIN. Đổi cấu hình tuần⇔tháng cũng
// đổi chuỗi kỳ ⇒ BXH + đội hình reset đúng luật 4.
function revision(ms) {
  const d = new Date(ms === undefined ? Date.now() : ms);
  if (cfg().cycle === "month") return d.getFullYear() + "-M" + pad(d.getMonth() + 1);
  const t = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (t.getDay() + 6) % 7;                       // 0 = thứ Hai
  t.setDate(t.getDate() - dow + 3);                       // thứ Năm của tuần ISO
  const firstThu = new Date(t.getFullYear(), 0, 4);
  const week = 1 + Math.round(((t - firstThu) / 86400000 - 3 + ((firstThu.getDay() + 6) % 7)) / 7);
  return t.getFullYear() + "-W" + pad(week);
}

// ---------------------------------------------------------------- danh sách tướng được phép
let heroMap = null;
function heroCfg(id) {
  if (!heroMap) {
    heroMap = {};
    for (const r of (S.CONFIG && S.CONFIG.hero) || []) heroMap[Number(r.id)] = r;
  }
  return heroMap[Number(id)] || null;
}
function allHeroIds() {
  if (!heroMap) heroCfg(0);
  return Object.keys(heroMap).map(Number).sort((a, b) => a - b);
}
// Rỗng = ADMIN chưa cấu hình ⇒ mọi tướng trong ConfigData đều được phép (nói rõ trong report).
function allowedIds() {
  const list = cfg().heroes;
  if (!list.length) return allHeroIds();
  return list.filter((id) => !!heroCfg(id));
}
function isAllowed(id) { return allowedIds().indexOf(Number(id)) >= 0; }
function qualityOf(id) {
  const own = S.heroes[Number(id)] || {};
  const c = heroCfg(id) || {};
  return Number(own.quality) || Number(c.quality) || 1;
}
function heroRows() {
  return allowedIds().map((id) => ({
    id, name: String((heroCfg(id) || {}).name || ("Ninja " + id)), owned: S.heroes[id] ? 1 : 0,
  }));
}
function heroIds(ids) {
  const out = [];
  for (const raw of ids) {
    const id = Number(raw) || 0;
    if (!id || out.indexOf(id) >= 0) continue;
    out.push(id);
  }
  return out;
}

// ---------------------------------------------------------------- trạng thái người chơi
function bag() {
  const b = S.miscGet(BAG, () => ({}));
  const rev = revision(), day = dayKey();
  if (b.revision !== rev) {          // luật 4: sang kỳ mới ⇒ đội hình + lịch sử + hạng của kỳ cũ bỏ
    b.revision = rev; b.attack = []; b.defense = []; b.history = []; b.seq = 0; b.foes = []; b.rank = 0;
  }
  if (b.day !== day) {               // 00:00 UTC+7: lượt đấu / lượt mua / cooldown reset
    b.day = day; b.fights = 0; b.buyCount = 0; b.lastFightTime = 0; b.foes = [];
  }
  if (!b.mailDay) b.mailDay = day;
  if (!Array.isArray(b.attack)) b.attack = [];
  if (!Array.isArray(b.defense)) b.defense = [];
  if (!Array.isArray(b.history)) b.history = [];
  if (!Array.isArray(b.foes)) b.foes = [];
  return b;
}
// Số lượt đã mua = tổng `value` của các dòng đã mua (mọi dòng 3001 đều value 5, nhưng đọc config).
const boughtFights = () => {
  const rows = pkRows();
  const n = Number(bag().buyCount) || 0;
  if (!rows.length) return n * BUY_FIGHTS;                    // config thiếu ⇒ giữ như trước
  return rows.slice(0, n).reduce((a, r) => a + (Number(r.value) || 0), 0);
};
const dailyFights = () => DAILY_FIGHTS + boughtFights();

// ---------------------------------------------------------------- bảng xếp hạng (theo server, theo kỳ)
function ladder(serverId) {
  const store = STORE.forServer(sidOf(serverId));
  const rev = revision();
  let l = store[BAG];
  if (!l || l.revision !== rev) { l = { revision: rev, rows: [] }; store[BAG] = l; }
  return l;
}
function rankIn(l, pid) {
  const i = l.rows.findIndex((r) => Number(r.pid) === Number(pid));
  return i < 0 ? 0 : i + 1;
}
function teamRecs(ids, secrets) {
  return SNAP.snapshotTeam(ids.map((id) => S.heroes[id]).filter(Boolean), secrets || null);
}
const powerOf = (recs) => (recs || []).reduce((sum, h) => sum + SNAP.power(h), 0);
function iconOf(ids) { return Number((ids || [])[0]) || 10010; }
// Đưa người chơi vào BXH kỳ này (hạng cuối) — lần đầu mở màn hình đã có hạng như client mong đợi.
function enter(serverId) {
  const l = ladder(serverId);
  const pid = myPid();
  let r = l.rows.find((x) => Number(x.pid) === pid);
  if (!r) {
    const def = teamRecs(bag().defense || []);
    r = {
      pid, name: String(S.player.name || ""), lv: Number(S.player.lv) || 1, icon: iconOf((bag().defense || [])),
      fv: powerOf(def), wins: 0, def,
    };
    l.rows.push(r);
  }
  return r;
}
function rowCard(r, rank) {
  return {
    fighter_id: r.pid, player_id: r.pid, player_name: r.name, player_lv: r.lv, icon: r.icon,
    fight_value: Number(r.fv) || 0, rank, win_count: Number(r.wins) || 0,
    atk_heros: "[]", def_heros: JSON.stringify((r.def || []).map((h) => ({ hero_id: h.hero_id }))),
    server_id: sidOf(),
  };
}

// ---------------------------------------------------------------- thông tin cho client
function info() {
  const b = bag();
  const me = enter();
  const rank = rankIn(ladder(), myPid());
  me.rank = rank; b.rank = rank;
  const defRecs = (b.defense || []).length ? teamRecs(b.defense) : me.def;
  if ((b.defense || []).length) { me.def = defRecs; me.fv = powerOf(defRecs); me.icon = iconOf(b.defense); }
  const atkRecs = (b.attack || []).length ? teamRecs(b.attack) : [];
  const last = Number(b.lastFightTime) || 0;
  return {
    day: b.day, revision: revision(), rank, heroIds: allowedIds(), heroes: heroRows(),
    attack: (b.attack || []).map((id) => ({ hero_id: id, quality: qualityOf(id) })),
    defense: (b.defense || []).map((id) => ({ hero_id: id, quality: qualityOf(id) })),
    defensePower: powerOf(defRecs), attackPower: powerOf(atkRecs),
    fightCount: Number(b.fights) || 0, dailyFights: dailyFights(),
    lastFightTime: last, cooldown: CD_SEC,
    buyCount: Number(b.buyCount) || 0, buyFights: buyFightsStep(), buyPrice: buyPrice(),
    buyAvailable: !!pkRow() && Number(pkRow().need_vip_lv) <= (Number(S.attr.vip_lv) || 0),
    clearCooldownCost: clearCdCost(),
  };
}

// ---------------------------------------------------------------- lưu đội hình
function saveLineup(side, rawIds, day, rev) {
  const bad = checkStamp(day, rev);
  if (bad) return bad;
  const b = bag();
  const ids = heroIds(String(rawIds === undefined || rawIds === null ? "" : rawIds).split(","));
  if (!ids.length) return E.invalid("đội hình rỗng — chọn tướng trước khi lưu");
  if (ids.length > TEAM_SIZE) return E.invalid("đội hình tối đa " + TEAM_SIZE + " tướng");
  for (const id of ids) {
    if (!heroCfg(id)) return E.invalid("tướng #" + id + " không có trong ConfigData");
    if (!isAllowed(id)) return E.invalid("tướng #" + id + " nằm ngoài danh sách được phép của kỳ này");
    if (!S.heroes[id]) return E.invalid("bạn chưa sở hữu tướng #" + id);
  }
  const key = String(side || "").toLowerCase() === "defense" ? "defense" : "attack";
  b[key] = ids;
  if (key === "defense") {
    const me = enter();
    me.def = teamRecs(ids);
    me.fv = powerOf(me.def);
    me.icon = iconOf(ids);
  }
  return info();
}

// `day` + `revision` client gửi kèm (ArenaLimitedView.js:560/632) ⇒ chặn yêu cầu của kỳ/ngày cũ.
function checkStamp(day, rev) {
  const b = bag();
  if (day !== undefined && day !== null && String(day) !== "" && String(day) !== b.day) {
    return E.invalid("ngày " + day + " đã qua — mở lại màn hình Đấu Trường Giới Hạn");
  }
  if (rev !== undefined && rev !== null && String(rev) !== "" && String(rev) !== revision()) {
    return E.invalid("kỳ " + rev + " đã kết thúc — mở lại màn hình Đấu Trường Giới Hạn");
  }
  return null;
}

// ---------------------------------------------------------------- đối thủ
function foeEntries() {
  const l = ladder();
  const pid = myPid();
  const myRank = rankIn(l, pid) || 1;
  const out = [];
  const others = l.rows.map((r, i) => ({ r, rank: i + 1 })).filter((x) => Number(x.r.pid) !== pid);
  others.sort((a, c) => Math.abs(a.rank - myRank) - Math.abs(c.rank - myRank) || a.rank - c.rank);
  for (const o of others) {
    if (out.length >= OPPONENTS) break;
    out.push({ fid: Number(o.r.pid), rank: o.rank, row: o.r });
  }
  // Thiếu người thật ⇒ bù NPC quanh hạng của mình (cùng cách sinh NPC của Đấu trường thường).
  let step = 1;
  while (out.length < OPPONENTS) {
    const rank = Math.max(1, myRank + step * (step % 2 ? 1 : -1));
    step += 1;
    if (out.some((x) => x.rank === rank)) continue;
    out.push({ fid: LADDER.npcId(rank), rank, npc: rank });
  }
  return out;
}
function opponents() {
  const b = bag();
  enter();
  const foes = foeEntries();
  b.foes = foes.map((f) => Number(f.fid));
  b.foeRanks = foes.map((f) => Number(f.rank));
  return {
    fighters: foes.map((f) => (f.row ? rowCard(f.row, f.rank)
      : Object.assign(LADDER.npcRow(f.rank), { rank: f.rank }))),
  };
}
function foeById(fid) {
  const b = bag();
  const ids = (b.foes || []).map(Number);
  const ranks = (b.foeRanks || []).map(Number);
  const at = ids.indexOf(Number(fid));
  if (at < 0) return null;
  const rank = ranks[at] || 1;
  const l = ladder();
  const row = l.rows.find((r) => Number(r.pid) === Number(fid));
  if (row) return { fid: Number(fid), rank: rankIn(l, fid) || rank, row, recs: row.def || [] };
  return { fid: Number(fid), rank, npc: rank, recs: LADDER.npcTeam(rank) };
}

// ---------------------------------------------------------------- đánh
// Engine tắt/không dùng được ⇒ so chiến lực (không có biên bản): hạng vẫn được chốt như Đấu trường
// thường khi engine bận, nhưng client sẽ báo không xem lại được trận.
function simJob(atkRecs, defRecs, seed) {
  if (!SIM.usable || SIM.usable()) {
    try { return SIM.simulate({ atk: atkRecs, def: defRecs, seed }, {}); } catch (e) { /* rơi xuống dưới */ }
  }
  return Promise.resolve({ result: powerOf(atkRecs) >= powerOf(defRecs) ? 1 : 0, fightData: "", fallback: true });
}
// Trả {fail} (chưa trừ lượt) hoặc {seed, sim: Promise}: phần đồng bộ (trừ lượt + đặt cooldown) làm
// NGAY như Đấu trường thường, phần chốt hạng/lịch sử làm trong `apply` sau khi engine mô phỏng xong.
function startFight(foeId, day, rev) {
  const bad = checkStamp(day, rev);
  if (bad) return { fail: bad };
  const b = bag();
  const fid = Number(foeId) || 0;
  if (!fid) return { fail: E.arenaFoe() };
  if (fid === myPid()) return { fail: E.arenaSelf() };
  if ((Number(b.fights) || 0) >= dailyFights()) return { fail: E.arenaNoFight() };
  const t = nowSec();
  if (Number(b.lastFightTime) && CD_SEC - (t - Number(b.lastFightTime)) > 0) {
    return { fail: E.arenaCd(CD_SEC - (t - Number(b.lastFightTime))) };
  }
  if (!(b.attack || []).length) return { fail: E.invalid("chưa lưu đội hình tấn công") };
  for (const id of b.attack) {
    if (!isAllowed(id) || !S.heroes[id]) return { fail: E.invalid("đội hình tấn công có tướng không hợp lệ (#" + id + ")") };
  }
  const foe = foeById(fid);
  if (!foe) return { fail: E.arenaFoe() };
  const atkRecs = teamRecs(b.attack, (S.misc && S.misc.secrets) || null);
  const defRecs = (foe.row && foe.recs.length ? foe.recs : (foe.row ? LADDER.npcTeam(1) : foe.recs));
  const seed = (Math.floor(Math.random() * 1e9) || 1) + 1;
  b.fights = (Number(b.fights) || 0) + 1;
  b.lastFightTime = t;
  return { seed, foe, atkRecs, defRecs, sim: simJob(atkRecs, defRecs, seed) };
}

function applyFight(st, sim) {
  const b = bag();
  let isWin = false;
  const raw = sim && sim.fightData;
  try { isWin = Number(sim && sim.result) === 1 || (sim && sim.result) === true; } catch (e) { isWin = false; }
  const rec = REPLAY.validRecord(raw, st.seed, isWin) || "";
  const l = ladder();
  const pid = myPid();
  const myRank0 = rankIn(l, pid) || 1;
  let newRank = myRank0;
  if (isWin && myRank0 > 1) {                       // thắng ⇒ đổi chỗ với người ngay trên
    const rows = l.rows;
    const me = rows[myRank0 - 1], up = rows[myRank0 - 2];
    rows[myRank0 - 2] = me; rows[myRank0 - 1] = up;
    newRank = myRank0 - 1;
  }
  const me = l.rows[newRank - 1];
  if (me) me.wins = (Number(me.wins) || 0) + (isWin ? 1 : 0);
  me.rank = newRank; b.rank = newRank;
  // Id dòng lịch sử = số nguyên (arena_replay.put/own chỉ nhận Number) và DUY NHẤT trong server:
  // đếm trên bảng hạng của kỳ (`l.seq`) thay vì counter riêng từng người.
  l.seq = (Number(l.seq) || 0) + 1;
  const id = l.seq;
  const row = { id, day: b.day, isWin: isWin ? 1 : 0, newRank, atk_id: pid, def_id: Number(st.foe.fid) };
  if (rec) REPLAY.put(id, { atk_id: pid, def_id: Number(st.foe.fid) }, rec);
  b.history.unshift(row);
  if (b.history.length > HIST_MAX) b.history.length = HIST_MAX;
  return { isWin: isWin ? 1 : 0, newRank, fight_data: rec, seed: st.seed, note_id: id };
}

// ---------------------------------------------------------------- hạng / lịch sử
function rankInfo() {
  const l = ladder();
  enter();
  return { ranks: l.rows.map((r, i) => rowCard(r, i + 1)) };
}
function historyInfo() {
  const b = bag();
  return {
    history: (b.history || []).map((h) => {
      const rec = REPLAY.own(h.id);
      return { id: h.id, day: h.day, result: { isWin: h.isWin, newRank: h.newRank, fight_data: rec ? rec.data : "" } };
    }),
  };
}

// ---------------------------------------------------------------- xoá cooldown / mua lượt
function clearCD(day, rev) {
  const bad = checkStamp(day, rev);
  if (bad) return bad;
  const b = bag();
  if (!(Number(b.lastFightTime) > 0)) return info();
  const price = clearCdCost();
  if ((Number(S.attr.stone) || 0) < price) return E.stone(price);
  S.attr.stone -= price;
  b.lastFightTime = 0;
  return info();
}
function buyFights(day, rev) {
  const bad = checkStamp(day, rev);
  if (bad) return bad;
  const b = bag();
  const row = pkRow();                                        // dòng thứ buyCount của goods2 3001
  if (!row) return E.buyLimit();                              // hết dòng = hết lượt mua hôm nay
  const needVip = Number(row.need_vip_lv) || 0;
  if (needVip > (Number(S.attr.vip_lv) || 0)) return E.noVip("VIP " + needVip);
  const fail = S.charge(Number(row.price_type), Number(row.price));   // cùng hàm trừ tiền của BuyGoods2
  if (fail) return fail;
  b.buyCount = (Number(b.buyCount) || 0) + 1;
  b.fights = Math.max(0, (Number(b.fights) || 0) - (Number(row.value) || BUY_FIGHTS)); // +N lượt = bớt N đã dùng
  return info();
}

// ---------------------------------------------------------------- quà ngày qua Thư (luật 5)
// Bảng thưởng (người dùng chốt 10/11): hạng 1 = 1000 Táo (10150) + 10 Rương Nhẫn cụ cao cấp (11020)
// + Khung Discord 8 (808); hạng r ≥ 2 GIẢM THEO ĐÚNG TỈ LỆ kim cương của Đấu trường thường cùng hạng:
// k = kim_cương(r)/kim_cương(1) ⇒ Táo = round(1000·k), Rương = max(0, round(10·k)). Hạng ngoài bảng
// `arena_rank_box` ⇒ không quà. Nguồn kim cương = `arena_rank_box` (hạng → box_id) + `box_drop`
// type 5 = kim cương (state.js grant(), đúng bảng thư thường dùng ở side_effects.js:334/403).
const REWARD_APPLES = { item_id: 10150, amount: 1000 };        // ConfigData.item 10150 "Táo"
const REWARD_CHESTS = { item_id: 11020, amount: 10 };          // 11020 "Rương Nhẫn cụ cao cấp"
const REWARD_FRAME = 808;                                      // 808 "Khung Discord 8" — CHỈ hạng 1
const STONE_DROP_TYPE = 5;                                     // box_drop type 5 = kim cương
function arenaBoxId(rank) {
  const r = Number(rank) || 0;
  const row = ((S.CONFIG && S.CONFIG.arena_rank_box) || [])
    .find((b) => r >= Number(b.rank_start) && r <= Number(b.rank_end));
  return row ? Number(row.box_id) || 0 : 0;
}
// Tổng kim cương trong rương thưởng hạng của Đấu trường thường (0 = hạng ngoài bảng).
function arenaDiamonds(rank) {
  const box = arenaBoxId(rank);
  if (!box) return 0;
  let n = 0;
  for (const r of ((S.CONFIG && S.CONFIG.box_drop) || [])) {
    if (Number(r.box_id) === box && Number(r.type) === STONE_DROP_TYPE) n += Number(r.amount) || 0;
  }
  return n;
}
// Danh sách quà của một hạng; null = hạng ngoài bảng (không phát thư).
function rankReward(rank) {
  const base = arenaDiamonds(1);
  const cur = arenaDiamonds(rank);
  if (!(base > 0) || !(cur > 0)) return null;
  const k = cur / base;
  const items = [
    { type: 1, item_id: REWARD_APPLES.item_id, amount: Math.round(REWARD_APPLES.amount * k) },
    { type: 1, item_id: REWARD_CHESTS.item_id, amount: Math.max(0, Math.round(REWARD_CHESTS.amount * k)) },
  ];
  if (Number(rank) === 1) items.push({ type: 1, item_id: REWARD_FRAME, amount: 1 });
  return items;
}
// Gọi từ side_effects.due(st, nowSec) — state đã trỏ đúng nhân vật, nên dùng `st.misc` TRỰC TIẾP.
async function dailyMail(st, whenSec) {
  if (!st || !st.player || !st.player.id) return null;
  const m = st.misc || (st.misc = {});
  const b = m[BAG] || (m[BAG] = {});
  const today = dayKey((Number(whenSec) || nowSec()) * 1000);
  if (!b.mailDay) { b.mailDay = today; return null; }        // nhân vật mới: kỳ đầu chưa có gì để phát
  if (today <= b.mailDay) return null;                       // đồng hồ lùi về kỳ cũ ⇒ không gửi lại
  const prevDay = b.mailDay;
  b.mailDay = today;
  if (prevDay !== b.day) return null;                        // không mở màn hình ngày đó ⇒ không có trận
  if ((Number(b.fights) || 0) < MIN_FIGHTS_FOR_MAIL) return null;
  const l = ladder(st.server_id);
  const rank = rankIn(l, st.player.id);
  const items = rankReward(rank);                            // hạng ngoài bảng ⇒ null ⇒ không phát
  b.fights = 0;                                              // đã chốt quà ngày cũ
  b.lastFightTime = 0;
  if (!items) return { rank, skipped: "rank_reward_unknown" };
  await mailStore.sendSystem(st.player.id, {
    message_type: 3, box_id: 0, attachments: items,
    params: { kind: "limited_arena_daily_" + prevDay, rank, intro: "Quà ngày Đấu Trường Giới Hạn — hạng " + rank + "." },
    title: "", body: "", send_name: "Hệ thống", source: "limited_arena_rank",
  });
  await mailStore.refresh(st);
  return { message_type: 3, rank, kind: "limited_arena_daily_" + prevDay };
}

module.exports = {
  BAG, CFG_NAME, DAILY_FIGHTS, CD_SEC, TEAM_SIZE, BUY_FIGHTS, OPPONENTS,
  PK_GOODS_ID, pkRows, buyMax, buyFightsStep, arenaDiamonds, rankReward,
  cfg, parseCfg, dayKey, revision, allowedIds, heroRows, info, saveLineup, checkStamp,
  opponents, startFight, applyFight, rankInfo, historyInfo, clearCD, buyFights, dailyMail,
};
