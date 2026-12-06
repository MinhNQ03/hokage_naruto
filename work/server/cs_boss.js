// J138 — BOSS LIÊN SERVER (CS World Boss). Ba lệnh `CrossBossInfo / CrossBossRank / CrossBossFight`
// của client `modules/crossBoss/*` trước đây chỉ là stub giả ở `handlers/g1.js:60-62`
// (`unsupported` / `ok()` / `{ranks:[]}`) nên màn hình Boss liên server không mở được.
//
// LUẬT (work/docs/game_spec/boss.md §1 + chính client):
//  · 9 dải cấp 70-89, 90-109, … 230-299 (`CrossBossMainView.js:113` `rank = [70,90,…,230,300]`), chia
//    theo `team_lv`; dải của mình là `boss_lv` client nhận ở CrossBossInfo (`MainView.js:220`).
//  · Xếp hạng theo TỔNG sát thương đánh boss TRONG NGÀY (cộng dồn nhiều trận), không phải sát thương
//    một trận.
//  · BXH LIÊN SERVER: mỗi dải cấp một bảng dùng chung mọi server, dòng có `server_id` + tên + sát
//    thương (`CrossBossRankItemRender`). Bảng để ở `server_state` server_id 0 (như cross_arena).
//  · Lượt: `global_var CS_BOSS_MAX_FIGHT_COUNT` = 5 trận/ngày (reset 00:00 UTC+7). Mỗi trận mô phỏng
//    engine thật; client gửi `[heroIds, type]` (`CrossBossEmbattleView.js:298`), ninja đã đánh trong
//    ngày không đánh lại (khôi phục `join_hero_ids` cho client), đội boss = `chapter_npc` của
//    `(type==1?130000:120000) + ww*1000 + dải`, `difficult 15` (Chapter.DIFFICULT_Boss, :114-121).
//  · Quà 00:00 UTC+7: thư loại 19 (`Mail.TYPE_CS_BOSS`), rương = `cs_world_boss_rank_box` theo ĐÚNG
//    dải cấp + hạng trong ngày. Ngày đó KHÔNG đánh trận nào ⇒ KHÔNG có thư.
//  · Sát thương = tổng `d[unitId]` của các unit TẤN CÔNG trong biên bản engine trả về
//    (`ReplayData.recDmgTotal`, id unit tấn công = 1..atk.length, `engine_node.js` buildBm) — số liệu
//    lấy từ chính biên bản, không tự chế.
"use strict";
const { CROSS_NIGHT_END_MIN, CROSS_BOSS_LOCK_MIN, crossMinuteVN } = require("./vn_time");
const FS = require("./boss_fight_snap");
const S = require("./state");
const SNAP = require("./hero_snapshot");
const SIM = require("./battle/pool");
const MAIL = require("./mail_store");
const REPLAY = require("./arena_replay");
const forServer = require("./server_store").forServer;
const db = require("./db/config");
const { E } = require("./errors");

const BAG = "csBoss";
const BOARD_NAME = "csBossBoard";   // server_state(name) của server_id 0
const BOARD_KEY = "csBossBoard";
const TIERS = [70, 90, 110, 130, 150, 170, 190, 210, 230];   // CrossBossMainView.js:113
const MAX_LV = 299;                 // boss.md §1: dải cuối 230-299
const MAIL_TYPE = 19;               // Mail.TYPE_CS_BOSS
const BOSS_DIFFICULT = 15;          // Chapter.DIFFICULT_Boss (Chapter.js:30)
const MAX_ROWS = 200;

const pad = (n) => (n < 10 ? "0" + n : "" + n);
const nowSec = () => Math.floor(Date.now() / 1000);
// Ngày Việt Nam (vn_time.js ghim TZ Asia/Ho_Chi_Minh cho cả tiến trình).
function dayKey(ms) {
  const d = new Date(Number(ms) || Date.now());
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
// Thứ trong tuần đúng như client tính: giờ server + 7h rồi getUTCDay, CN = 7 (`CrossBossEmbattleView.js:112`).
function weekday() {
  const d = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const w = d.getUTCDay();
  return w === 0 ? 7 : w;
}

const sidOf = () => Number(S.server_id) || 1;
const myPid = () => Number(S.currentPlayerId()) || 0;
const attrOf = (state) => (state && state.attr) || global.__player || {};
const pidOf = (state) => Number(state && state.player && state.player.id) || myPid();
const teamLvOf = (state) => Number(attrOf(state).team_lv) || 1;
const teamNameOf = (state) => String(attrOf(state).team_name || "");
const maxFight = () => Number((S.GV || {}).CS_BOSS_MAX_FIGHT_COUNT) || 5;

function tierOf(lv) {
  const n = Number(lv) || 1;
  let t = TIERS[0];
  for (const x of TIERS) if (n >= x) t = x;
  return t;
}
const maxLvOf = (t) => (t === TIERS[TIERS.length - 1] ? MAX_LV : t + 19);

// ---------------------------------------------------------------------------------------------
// Bộ đếm của MỘT nhân vật (misc.csBoss): ngày, lượt đã đánh, tổng sát thương, ninja đã dùng.
// `due` chạy cho state của từng nhân vật nên mọi hàm dưới đây nhận state, KHÔNG đọc con trỏ toàn cục.
function bagOf(state) {
  const misc = state && state.misc;
  if (!misc) return {};
  if (!misc[BAG]) misc[BAG] = {};
  const b = misc[BAG];
  const today = dayKey();
  if (b.day !== today) {
    // Chốt sổ ngày cũ TRƯỚC khi xoá — thư quà 00:00 đọc lại đúng số của ngày vừa hết.
    b.prev = b.day && Number(b.damage) > 0
      ? { day: String(b.day), level: Number(b.level) || tierOf(teamLvOf(state)), damage: Number(b.damage) || 0 }
      : null;
    b.day = today;
    b.damage = 0;
    b.fights = 0;
    b.level = tierOf(teamLvOf(state));
    b.joinHeroIds = [];
  }
  if (!Array.isArray(b.joinHeroIds)) b.joinHeroIds = [];
  if (!b.mailDay) b.mailDay = today;
  if (!b.level) b.level = tierOf(teamLvOf(state));
  if (!Number(b.damage)) b.damage = 0;
  if (!Number(b.fights)) b.fights = 0;
  return b;
}
const bag = () => bagOf(S.getState());

// ---------------------------------------------------------------------------------------------
// Bảng xếp hạng chung: { day, tiers: { "70": [dòng…] }, prev } — giữ trong RAM, ghi xuống
// server_state(server_id 0) để nhiều server/máy cùng thấy.
function store() { return forServer(0); }   // forServer gộp 0 → 1: một bảng chung, không theo server
function blankBoard(day) { return { day: day || dayKey(), tiers: {}, prev: null }; }
let loading = null;
function adopt(data) {
  const s = store();
  const today = dayKey();
  const d = data && typeof data === "object" ? data : null;
  s[BOARD_KEY] = d && d.day === today
    ? { day: d.day, tiers: d.tiers || {}, prev: null }
    // Bảng trong DB là của ngày cũ ⇒ giữ lại làm `prev` (nguồn hạng cho thư 00:00) rồi mở bảng mới.
    : { day: today, tiers: {}, prev: d && d.day ? { day: String(d.day), tiers: d.tiers || {} } : null };
}
function ensureLoaded() {
  if (!loading) {
    loading = db.pool
      .query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [0, BOARD_NAME])
      .then((r) => { adopt(r.rows.length ? r.rows[0].data : null); return board(); })
      // Không đọc được DB (công cụ chạy handler trực tiếp, DB tắt): dùng bảng trong RAM — KHÔNG ném
      // lỗi, vì lệnh đọc bảng có thể bị gọi mà không ai chờ (tools/delta_audit.js gọi tay).
      .catch((e) => { loading = null; console.log("[cs-boss] không nạp được bảng xếp hạng: " + e.message); return board(); });
  }
  return loading;
}
function board() {
  const s = store();
  if (!s[BOARD_KEY]) s[BOARD_KEY] = blankBoard();
  const b = s[BOARD_KEY];
  const today = dayKey();
  if (b.day !== today) { b.prev = { day: b.day, tiers: b.tiers || {} }; b.day = today; b.tiers = {}; }
  return b;
}
const boardLoaded = () => !!store()[BOARD_KEY];
let saveTail = Promise.resolve();
function save() {
  if (!boardLoaded()) return;   // lệnh gọi thẳng/audit: chỉ RAM
  const b = board();
  const data = { day: b.day, tiers: b.tiers, prev: b.prev };
  saveTail = saveTail.then(() => db.pool.query(
    `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [0, BOARD_NAME, JSON.stringify(data)]
  )).catch((e) => console.log("[cs-boss] không ghi được bảng xếp hạng: " + e.message));
}
function rowsOf(tier) {
  const b = board();
  const k = String(tier);
  if (!Array.isArray(b.tiers[k])) b.tiers[k] = [];
  return b.tiers[k];
}
const sorted = (list) => (list || []).slice().sort(
  (a, b) => (Number(b.damage) || 0) - (Number(a.damage) || 0) || (Number(a.pid) || 0) - (Number(b.pid) || 0));
const rankOf = (list, pid) => sorted(list).findIndex((r) => Number(r.pid) === Number(pid)) + 1;
function upsertMine(tier, row) {
  const list = rowsOf(tier);
  const at = list.findIndex((r) => Number(r.pid) === Number(row.pid));
  if (at >= 0) Object.assign(list[at], row);
  else list.push(row);
  save();
}

// ---------------------------------------------------------------------------------------------
// Đội boss = ĐÚNG dòng `chapter_npc` của ải boss hôm nay (`(type==1?130000:120000)+ww*1000+dải`).
// `chapter_npc` của ải boss là QUÁI: mọi dòng `hero_quality` của chúng có `equip_1..6 = 0`, mà engine
// dựng ninja bằng `Hero.initUpdate` → `Hero.addEquip` lấy trang bị từ dòng phẩm bậc
// (`new Equip(Config.equip[quality.equip_1])`, Hero.js:632-647) ⇒ `Config.equip[0]` không có ⇒ TypeError
// "Cannot read properties of undefined (reading 'id')". Client thật dựng quái bằng
// `MonsterUnitGenerater.gen` (không đi qua addEquip) nên không lỗi; engine server KHÔNG có đường đó.
// Dòng phẩm bậc CUỐI 17 = `Hero.QUALITY_MAX_QUALITY` (Hero.js:1083) được addEquip bỏ qua
// (:633) ⇒ chỉ dựng được quái CÓ dòng phẩm bậc 17; giữ đúng `hero_id`/`hero_level` của `chapter_npc`.
const ENGINE_Q = 17;
const ENGINE_MAX_LV = 270;
function engineQuality(heroId) {
  const qs = (S.heroQualities && S.heroQualities[Number(heroId)]) || [];
  return qs.indexOf(ENGINE_Q) >= 0 ? ENGINE_Q : 0;
}
function bossTeam(tier, type, ww) {   // T183a: `ww` (1..7) tuỳ chọn — Boss Guild chọn thứ cố định theo bậc
  const id = (Number(type) === 1 ? 130000 : 120000) + (Number(ww) || weekday()) * 1000 + Number(tier);
  const rows = ((S.CONFIG && S.CONFIG.chapter_npc) || []).filter(
    (r) => Number(r.chapter_id) === id && Number(r.difficult) === BOSS_DIFFICULT);
  // J394: ĐÚNG game gốc (MonsterUnitGenerater.gen): phẩm bậc = `r.hero_quality` của dòng chapter_npc
  // (Kaguya 12, Vĩ thú 11), chỉ số = hp + (cấp−1)·hp_inc… theo CẤP THẬT. Trước đây ép phẩm 17 ⇒ Vĩ thú
  // (không có dòng 17) bị BỎ khỏi đội ở mọi ngày T2–T5 và Kaguya mạnh hơn gốc. Phẩm 17 không còn cần:
  // engine_node (T193) đã vá Config.equip[0]. Cấp >270 chỉ hạ `lv` cho engine (bảng exp), chỉ số giữ cấp thật.
  return rows.map((r) => {
    const id = Number(r.hero_id);
    const lv = Math.max(1, Number(r.hero_level) || 1);
    const rec = S.npcHeroQ(id, lv, Number(r.hero_quality) || engineQuality(id) || 1);
    if (!rec) return null;
    rec.lv = Math.min(lv, ENGINE_MAX_LV);
    rec.maxhp = rec.hp;
    return rec;
  }).filter(Boolean);
}

// Tổng sát thương nhân vật gây ra trong biên bản: unit tấn công có id 1..atkCount
// (`engine_node.js` buildBm cấp `u.id = ++uid` cho đội công trước, đội thủ sau).
function damageOf(fightData, atkCount) {
  const d = FS.dOf(fightData);   // J490: parse chung với log (biên bản cỡ MB, không parse 2 lần)
  if (!d) return 0;
  let sum = 0;
  for (let i = 1; i <= Number(atkCount); i += 1) sum += Number(d[String(i)]) || 0;
  return Math.max(0, Math.floor(sum));
}

// ---------------------------------------------------------------------------------------------
// CrossBossInfo — client đọc all_ranks (top 1 từng dải) + rank/total_damage/boss_lv/fightCount/
// join_hero_ids (`CrossBossMainView.js:94-150`, `CrossBossMainViewItem.js`).
function info() {
  const st = S.getState();
  const b = bagOf(st);
  const tier = Number(b.level) || tierOf(teamLvOf(st));
  const myRank = rankOf(rowsOf(tier), pidOf(st));
  const all_ranks = {};
  for (const t of TIERS) {
    const top = sorted(rowsOf(t))[0];
    // Dải chưa ai đánh: để tên rỗng + server 0 — client hiện "Chưa có người tham gia"
    // (`CrossBossMainViewItem.js`), KHÔNG bịa tên NPC.
    all_ranks["ranks_" + t] = {
      lv: t, min_lv: t, max_lv: maxLvOf(t),
      player_name: top ? String(top.name || "") : "",
      icon: top ? Number(top.icon) || 10010 : 0,
      server_id: top ? Number(top.server_id) || 0 : 0,
      group_name: top ? String(top.group_name || "") : "",
      total_damage: top ? Number(top.damage) || 0 : 0,
    };
  }
  return {
    all_ranks,
    rank: myRank > 0 ? myRank : -1,           // client: -1 ⇒ hiện 9999
    total_damage: Number(b.damage) > 0 ? Number(b.damage) : -1,
    fightCount: Number(b.fights) || 0,
    maxCount: maxFight(),
    fightJingYingCount: 0,
    boss_lv: tier,
    min_lv: tier, max_lv: maxLvOf(tier),
    join_hero_ids: (b.joinHeroIds || []).join(","),
  };
}

// CrossBossRank [level] → {ranks:[{player_name, server_id, icon, player_lv, total_damage, …}]}.
// Thứ tự đã giảm dần theo tổng sát thương; client tự đánh số hạng theo vị trí
// (`CrossBossRankView.js:39-40 rank.rank = i+1`).
function rank(level) {
  const st = S.getState();
  const b = bagOf(st);
  let tier = Number(level);
  if (TIERS.indexOf(tier) < 0) tier = Number(b.level) || tierOf(teamLvOf(st));
  const list = sorted(rowsOf(tier)).slice(0, MAX_ROWS);
  return {
    ranks: list.map((r, i) => ({
      rank: i + 1,
      player_name: String(r.name || ""),
      server_id: Number(r.server_id) || 0,
      icon: Number(r.icon) || 10010,
      player_lv: Number(r.player_lv) || 1,
      group_name: String(r.group_name || ""),
      total_damage: Number(r.damage) || 0,
    })),
    boss_lv: tier,
    min_lv: tier,
    max_lv: maxLvOf(tier),
    rank: rankOf(rowsOf(tier), pidOf(st)) || -1,
    total_damage: Number(b.damage) > 0 ? Number(b.damage) : -1,
  };
}

// ---------------------------------------------------------------------------------------------
// CrossBossFight [ "id,id,…", type ] — phần ĐỒNG BỘ (kiểm lượt, trừ lượt, ghi ninja đã dùng) chạy
// ngay; phần chốt sát thương chạy trong `done` sau khi engine mô phỏng xong (index.js __async).
function startFight(params) {
  const p = Array.isArray(params) ? params : [];
  const st = S.getState();
  const b = bagOf(st);
  const crossMin = crossMinuteVN(S.NOW());
  if (crossMin < CROSS_NIGHT_END_MIN) return { fail: E.invalidMsg("Liên server không khả dụng từ 00:00 đến 08:00") };
  if (crossMin >= CROSS_BOSS_LOCK_MIN) return { fail: E.invalidMsg("Boss liên server đã chốt bảng xếp hạng lúc 21:30, quay lại ngày mai") };
  if ((Number(b.fights) || 0) >= maxFight()) return { fail: E.arenaNoFight() };
  const tier = tierOf(teamLvOf(st));
  const type = Number(p[1]) === 1 ? 1 : 0;
  const heroes = (st && st.heroes) || {};
  const wanted = String(p[0] === undefined ? "" : p[0]).split(",")
    .map((x) => Number(x)).filter((id) => id > 0 && heroes[id]);
  const joined = (b.joinHeroIds || []).map(Number);
  const ids = wanted.filter((id) => joined.indexOf(id) < 0).slice(0, 5);
  if (!ids.length) return { fail: E.invalid("chọn ninja chưa đánh boss hôm nay") };
  const atk = SNAP.snapshotTeam(ids.map((id) => heroes[id]), (st.misc && st.misc.secrets) || [], st);
  if (!atk.length) return { fail: E.heroMissing() };
  const def = bossTeam(tier, type);
  if (!def.length) return { fail: E.arenaFoe() };
  b.fights = (Number(b.fights) || 0) + 1;
  b.level = tier;
  b.joinHeroIds = joined.concat(ids);
  const seed = 1 + Math.floor(Math.random() * 2147483646);
  const job = {
    seed, tier, type, ids, atk, def,
    pid: pidOf(st), lv: teamLvOf(st), name: teamNameOf(st), icon: Number(atk[0].hero_id) || 10010,
  };
  job.sim = ensureLoaded()
    .then(() => (SIM.usable && !SIM.usable()
      // Engine không dùng được (máy thiếu JSC): vẫn TÍNH lượt + trả biên bản rỗng như các chế độ khác
      // (client báo ERROR_REPLAYDATA) thay vì từ chối trận.
      ? { result: 0, fightData: "", fallback: true }
      : SIM.simulate({ atk: job.atk, def: job.def, seed: job.seed }, {})));
  return job;
}

function applyFight(job, res, err) {
  if (err) console.log("[cs_boss] sim loi: " + (err && err.message));
  const st = S.getState();
  const b = bagOf(st);
  // J458: lỗi mô phỏng (quá trần/engine hỏng) ⇒ HOÀN lượt + trả 5 ninja (như Huyết Nguyệt), không ghi 0 sát thương.
  if (err || !res) {
    b.fights = Math.max(0, (Number(b.fights) || 0) - 1);
    b.joinHeroIds = (b.joinHeroIds || []).map(Number).filter((id) => job.ids.indexOf(id) < 0);
    return E.invalidMsg("Máy chủ bận, trận chưa được tính — đã hoàn lại lượt và ninja, hãy đánh lại");
  }
  let isWin = false;
  try { isWin = Number(res && res.result) === 1 || (res && res.result) === true; } catch (e) { isWin = false; }
  // Biên bản phải qua ĐÚNG bộ kiểm của Đấu trường (`seed` + `arena_protocol` + `result` khớp) — client
  // ném ERROR_REPLAYDATA nếu thiếu; hỏng thì trận vẫn tính lượt nhưng không có biên bản.
  let rec = "";
  try { rec = REPLAY.validRecord(res && res.fightData, job.seed, isWin) || ""; } catch (e) { rec = ""; }
  const dmg = err || !res ? 0 : damageOf(rec, job.atk.length);
  // J477: log MỖI trận (như [gboss]) — có khiếu nại thì tra lại được: seed + đội + số trên màn (recD = cái đang tính)
  // + máu boss mất thật (defLost) + phần máu tối đa bị cắt. Chỉ ghi, không đổi cách tính.
  try {
    console.log("[csboss] " + JSON.stringify({ sid: sidOf(), pid: job.pid, tier: job.tier, type: job.type, seed: job.seed, ids: job.ids,
      win: isWin ? 1 : 0, recD: dmg, defLost: res && res.defLost, hits: res && res.defHits, cut: res && res.defCut, total: (Number(b.damage) || 0) + dmg,
      hd: FS.heroDamage(rec, job.atk), ...FS.pack(job.atk, job.def) }));   // J490: sát thương từng ninja + ảnh đội lúc đánh
  } catch (e) { /* log không được làm hỏng trận */ }
  b.damage = (Number(b.damage) || 0) + dmg;
  b.level = job.tier;
  upsertMine(job.tier, {
    pid: job.pid, name: job.name, icon: job.icon, server_id: sidOf(), player_lv: job.lv,
    group_name: "", damage: Number(b.damage), at: nowSec(),
  });
  return {
    useZip: 0,                       // biên bản là JSON thường, client tự parse (`Common.getBattleRecData`)
    fightData: rec,
    damage: dmg,
    total_damage: Number(b.damage),
    rank: rankOf(rowsOf(job.tier), job.pid) || -1,
  };
}

// ---------------------------------------------------------------------------------------------
// Quà 00:00 UTC+7. Gọi từ side_effects.due(st, nowSec) — state đã trỏ đúng nhân vật.
function rankBox(level, rank) {
  const rows = (S.CONFIG && S.CONFIG.cs_world_boss_rank_box) || [];
  const lv = Number(level) || 0;
  for (const r of rows) {
    if (Number(r.level) !== lv) continue;
    if (Number(rank) >= Number(r.rank_start) && Number(rank) <= Number(r.rank_end)) return r;
  }
  return null;
}

// Chìa sắt (item 10410, cùng id Hợp Kích dùng ở tunables.js) thưởng THÊM theo hạng trong thư quà ngày.
// Bảng mặc định; rule text đọc cùng bảng (rule_vars cs_boss_iron_keys).
const IRON_KEY_ID = 10410;
const IRON_KEY_BY_RANK = [   // J417 (người dùng 25/11): trả về bảng cũ 10..1 — trần 5 trận THẮNG/ngày của Huyết Nguyệt đã chặn spam, chìa dư để dành
  { from: 1, to: 1, amount: 10 }, { from: 2, to: 2, amount: 8 }, { from: 3, to: 3, amount: 6 },
  { from: 4, to: 5, amount: 5 }, { from: 6, to: 10, amount: 4 }, { from: 11, to: 20, amount: 3 },
  { from: 21, to: 50, amount: 2 }, { from: 51, to: 200, amount: 1 },
];
function ironKeys(rank) {
  const r = Number(rank);
  const row = IRON_KEY_BY_RANK.find((x) => r >= x.from && r <= x.to);
  return row ? row.amount : 0;
}
// Dòng đính kèm thư: quà admin (nếu có) + Chìa sắt theo hạng. type 1 = vật phẩm (ActiveItem).
// J311: thư mặc định = Hoa Hồng (cùng số lượng dòng item 10120 trong rương cs_world_boss_rank_box) +
// Chìa sắt; KHÔNG gửi rương (rương còn KC + vàng, người chơi chỉ muốn hoa + chìa).
const FLOWER_ID = 10120;
function flowersOfBox(boxId) {
  const rows = S.boxDropRows ? S.boxDropRows(Number(boxId)) : [];
  const f = rows.find((r) => Number(r.type) === 1 && Number(r.item_id) === FLOWER_ID);
  return f ? Number(f.amount) || 0 : 0;
}
function flowerText() {
  const rows = (S.CONFIG && S.CONFIG.cs_world_boss_rank_box) || [];
  const lv = rows.length ? Number(rows[0].level) : 0;
  return rows.filter((r) => Number(r.level) === lv && Number(r.box_id)).map((r) => {
    const a = Number(r.rank_start), b = Number(r.rank_end);
    return (a === b ? "hạng " + a : "hạng " + a + "-" + b) + ": " + flowersOfBox(r.box_id);
  }).join(", ");
}
function mailAttachments(ov, rank, box) {
  let base = Array.isArray(ov) ? require("./rank_rewards").mailItems(ov) : [];
  if (Array.isArray(ov) && base.some((x) => Number(x.type) === 1 && Number(x.item_id) === IRON_KEY_ID)) return base;   // J326: admin đã đặt Chìa sắt trong danh sách (mặc định hiển thị sẵn) => không cộng thêm
  if (!Array.isArray(ov) && box) {
    const fl = flowersOfBox(box.box_id);
    if (fl > 0) base = [{ type: 1, item_id: FLOWER_ID, amount: fl }];
  }
  const k = ironKeys(rank);
  return k > 0 ? base.concat([{ type: 1, item_id: IRON_KEY_ID, amount: k }]) : base;
}
// J326: mặc định admin = ĐÚNG thư không ghi đè: Hoa Hồng (rương theo cấp) + Chìa sắt theo hạng, cắt theo mọi mốc của hai bảng.
function defaultRows() {
  const out = [];
  for (const r of (S.CONFIG && S.CONFIG.cs_world_boss_rank_box) || []) {
    const a = Number(r.rank_start), b = Number(r.rank_end), box = Number(r.box_id);
    if (!(a > 0) || !box) continue;
    const cuts = new Set([a, b + 1]);
    for (const x of IRON_KEY_BY_RANK) { if (x.from > a && x.from <= b) cuts.add(x.from); if (x.to + 1 > a && x.to + 1 <= b) cuts.add(x.to + 1); }
    const pts = [...cuts].sort((x, y) => x - y);
    for (let i = 0; i + 1 < pts.length; i++) {
      const lo = pts[i], hi = pts[i + 1] - 1;
      const items = mailAttachments(null, lo, { box_id: box });
      out.push({ rank_start: lo, rank_end: hi, level: Number(r.level) || 0, point: null, items: items.filter((x) => x.amount > 0) });
    }
  }
  return out;
}
function ironKeyText() {
  return IRON_KEY_BY_RANK.map((x) => (x.amount <= 0 ? "hạng " + x.from + " trở đi" : (x.from === x.to ? "hạng " + x.from : "hạng " + x.from + "-" + x.to)) + ": " + x.amount).join(", ");
}

async function dailyMail(state, whenSecArg) {
  if (!state || !state.player || !state.player.id) return null;
  const at = Number(whenSecArg) || nowSec();
  const today = dayKey(at * 1000);
  const b = bagOf(state);                 // nếu chưa có bag: mailDay = hôm nay ⇒ không có gì để thưởng
  const prevDay = String(b.mailDay || today);
  if (today <= prevDay) return null;
  b.mailDay = today;                      // chốt kỳ: hai lần tick chồng nhau chỉ phát một thư
  const prev = b.day === prevDay
    // Chưa ai chạm bag kể từ 00:00 ⇒ bộ đếm vẫn là của ngày hôm qua.
    ? { day: prevDay, level: Number(b.level) || tierOf(teamLvOf(state)), damage: Number(b.damage) || 0 }
    : (b.prev && b.prev.day === prevDay ? b.prev : null);
  if (!prev || !(Number(prev.damage) > 0)) return null;   // ngày đó không đánh ⇒ KHÔNG có thư
  await ensureLoaded();
  const bd = board();
  const tiers = bd.day === prevDay ? bd.tiers
    : (bd.prev && bd.prev.day === prevDay ? bd.prev.tiers : null);
  if (!tiers) return null;
  const pid = pidOf(state);
  const hạng = rankOf(tiers[String(prev.level)] || [], pid);
  if (!hạng) return null;                                  // không có dòng của mình trong bảng ngày đó
  // J159: admin đặt quà hạng Boss liên server (server_state 'rankRewards') ⇒ thư mang ĐÚNG danh sách
  // quà đó thay cho rương `cs_world_boss_rank_box.box_id` (81951 dùng CHUNG với LSV 1vs1).
  const ov = require("./rank_rewards").rewardFor("cs_boss", hạng, { level: Number(prev.level) });
  const box = Array.isArray(ov) ? null : rankBox(prev.level, hạng);   // hạng ngoài bảng ⇒ không rương ⇒ không thư
  if (!Array.isArray(ov) && !box) return null;
  const kind = "cs_boss_daily_" + prevDay;
  const mailId = await MAIL.sendSystem(Number(state.player.id), {
    message_type: MAIL_TYPE, box_id: 0,
    attachments: mailAttachments(ov, hạng, box),
    params: { rank: hạng, kind, level: Number(prev.level) },
    title: "", body: "", send_name: "Hệ thống", source: "cs_boss_rank",
  });
  if (mailId) await MAIL.refresh(state);
  return { message_type: MAIL_TYPE, rank: hạng, level: Number(prev.level), box_id: 0, kind, mail_id: mailId };
}

// Lệnh chạm bảng: bảng CHƯA nạp xong thì trả lời SAU khi nạp (index.js hiểu `{__async, done}` như
// LimitedArena). `done` chạy lại hàm trong ĐÚNG state của kết nối nên không đọc nhầm nhân vật khác.
function whenReady(fn) {
  return function (...args) {
    if (boardLoaded()) return fn.apply(null, args);
    return { __async: ensureLoaded(), done: () => fn.apply(null, args) };
  };
}

module.exports = {
  IRON_KEY_ID, IRON_KEY_BY_RANK, FLOWER_ID, ironKeys, mailAttachments, defaultRows, ironKeyText, flowerText, flowersOfBox, TIERS, MAX_LV, MAIL_TYPE, dayKey, tierOf, maxLvOf, maxFight, damageOf, bossTeam, engineQuality, rankBox,
  info: whenReady(info), rank: whenReady(rank), startFight, applyFight, bagOf, dailyMail, ensureLoaded,
  // T191: gỡ dòng theo `pred` khỏi bảng đang nạp (fn = hàm lọc thuần của cross_clean) rồi lưu.
  purgeWith: (pred, fn) => { if (!boardLoaded()) return 0; const r = fn(board(), pred); if (r) save(); return r; },
};
