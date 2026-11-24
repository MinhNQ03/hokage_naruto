// delta_audit.js — keep the "a number the player sees must change, and by the config amount" class of
// bug out of the mock (NGUYÊN TẮC SỐ 1, see work/tools/dsh/LESSONS.md).
//
// The audit builds the handler table the same way index.js does (server/rpc_handlers.js), then puts
// EVERY effective handler in exactly one group:
//   (a) CASES     — has a case below: state is snapshotted, the handler is called with valid params and
//                   the delta must match the config price/reward (or the error must take nothing).
//   (b) READ_ONLY — display command: called with undefined and [], it must not touch the state and must
//                   not answer an error. A handler that calls a state-changing helper is refused here,
//                   so a stub cannot hide as "read only".
//   (c) EXEMPT    — one-line reason (needs a real replay, config missing, ...).
// A handler in no group, in two groups, or a READ_ONLY handler that moves a number => FAIL.
//
// Usage: node delta_audit.js        exit 0 = all good, 1 = at least one FAIL
const path = require("path");
const SERVER = path.join(__dirname, "../server");
const S = require(path.join(SERVER, "state"));
global.__currency = S.currency;
global.__player = S.attr;
const store = require(path.join(SERVER, "beast_store"));
const social = require(path.join(SERVER, "social_store"));
const CHAT = require(path.join(SERVER, "chat_store"));
const chatTotal = () => Object.values(CHAT.counts()).reduce((a, b) => a + b, 0);
// T11d: bang hội là state CHUNG của server (guild_store.js) — không nằm trong snapshot nhân vật, nên
// audit cần khoá snapshot riêng cho cấu hình bang và một setup tạo bang THẬT (qua API của store) trước
// khi gọi lệnh cần "đang ở trong bang".
const guild = require(path.join(SERVER, "guild_store"));
// Bảng hạng Đấu trường (arena_ladder.js) cũng là state CHUNG của server: một case thắng làm hạng của
// mình đổi Ở BẢNG, nên phải trả hạng về mốc BASE cùng lúc với S.arena (nếu không mọi case sau thấy
// "S.arena đổi" vì myRank() đồng bộ lại từ bảng).
const LADDER = require(path.join(SERVER, "arena_ladder"));
// J127: Đấu Trường Giới Hạn — trạng thái nằm trong misc.limitedArena (server/limited_arena.js).
const LA = require(path.join(SERVER, "limited_arena"));
// Đối thủ Đấu trường lấy từ MatchFighters như client (PkView.js:97-100) — T12: NPC = 900000+hạng nên
// `900001` chỉ tồn tại khi hạng 1 trống; viết cứng id sẽ đỏ ngay khi có nhân vật thật giữ hạng đó.
const ARENA_FOE = require(path.join(__dirname, "arena_foe"));
// Handler chạy ĐỒNG BỘ trong audit ⇒ dùng bản sync (hàm async sẽ trả Promise, thành fighter_id NaN).
const arenaFoe = (i) => ARENA_FOE.foeIdSync((cmd, prm) => (handlers[cmd] ? handlers[cmd](prm) : {}), i);
const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();

const CONF = S.CONFIG;
const GV = S.GV;
const ATTR_NUM = Object.keys(S.attr).filter((k) => typeof S.attr[k] === "number");
const LINEUP_BAGS = ["lineups", "dark_lineups", "cross_lineups", "cross_dark_lineups"];

// ---------- snapshot / restore ----------
function snap() {
  const out = {};
  for (const k of ATTR_NUM) out["attr." + k] = Number(S.attr[k]) || 0;
  for (const [id, n] of Object.entries(S.items)) out["item." + id] = n;
  for (const [id, n] of Object.entries(S.equips)) out["equip." + id] = n;
  for (const [id, n] of Object.entries(S.tools)) out["tool." + id] = n;
  for (const [id, h] of Object.entries(S.heroes)) {
    for (const [k, v] of Object.entries(h)) if (typeof v === "number") out["hero." + id + "." + k] = v;
  }
  for (const [heroId, list] of Object.entries(store.beastsByHero)) {
    for (const b of list) {
      out["beast." + heroId + "." + b.beast_id + ".lv"] = b.lv;
      out["beast." + heroId + "." + b.beast_id + ".exp"] = b.exp;
    }
  }
  out["S.arena"] = JSON.stringify(S.arena);
  out["S.goods2Count"] = JSON.stringify(S.goods2Count);
  // Social state (world chat + black list) and the saved formations: these are lists the player sees,
  // so a command that writes one must show up here (review point 1: chat/black list/lineup).
  out["_chats"] = chatTotal();
  out["_lsv"] = CHAT.counts().lsv;
  out["_blacks"] = social.blacks.length;
  for (const bag of LINEUP_BAGS) {
    for (const team of ["1", "2"]) {
      out["_" + bag + "_" + team] = ((S.arena[bag] || {})[team] || []).reduce((n, a) => n + a.length, 0);
    }
  }
  out["_skill_points"] = handlers.SkillUpgradeInfo().leftCount;
  out["_arena_fights"] = handlers.ArenaInfo().fightCount;
  // J63 (#137): lượt Lôi Đài là bộ đếm RIÊNG (server/dark_arena.js) — goods2 12001 phải trừ số này.
  out["_dark_fights"] = Number((S.misc.darkArena || {}).fightCount) || 0;
  // J127: Đấu Trường Giới Hạn — bag riêng trong misc.limitedArena, nên 4 lệnh đổi state của nó phải
  // thấy số đổi ở đây (lượt đấu / lượt mua / cooldown / đội hình).
  {
    const la = S.misc.limitedArena || {};
    out["_la_fights"] = Number(la.fights) || 0;
    out["_la_buy"] = Number(la.buyCount) || 0;
    out["_la_cd"] = Number(la.lastFightTime) > 0 ? 1 : 0;
    out["_la_atk"] = (la.attack || []).length;
    out["_la_def"] = (la.defense || []).length;
  }
  // J138: Boss liên server — bag riêng trong misc.csBoss (server/cs_boss.js): lệnh Fight trừ 1 lượt,
  // ghi ninja đã dùng; tổng sát thương chốt ở bước `done` nên cũng phải có khoá ở đây.
  {
    const cb = S.misc.csBoss || {};
    out["_cb_fights"] = Number(cb.fights) || 0;
    out["_cb_damage"] = Number(cb.damage) || 0;
    out["_cb_join"] = (cb.joinHeroIds || []).length;
  }
  // Mốc bắt đầu thời gian chờ Đấu trường (#46): case xoá CD phải thấy nó về 0.
  out["_arena_cd"] = Number((S.misc.chargesCd || {}).arena) || 0;
  // J100: thời gian chờ Liên server 1v1/7v7 — J114 dùng CÙNG nguồn với Đấu trường/Lôi Đài
  // (misc.chargesCd.arena/dark, live_state.setCd/cdLeft) nên phép kiểm đọc đúng chỗ handler đọc.
  out["_cross_cd"] = Number((S.misc.chargesCd || {}).arena) || 0;
  out["_cross_dark_cd"] = Number((S.misc.chargesCd || {}).dark) || 0;
  // Đội hình thủ bang chiến (#87): lưu trong S.misc.groupLineup.ids nên phải có khoá để case thấy thay đổi.
  out["_group_lineup"] = JSON.stringify((S.misc.groupLineup || {}).ids || []);
  // Kho bí kíp (J61 #138): bí kíp rơi từ Học viện đi vào `misc.secrets` (KHÔNG vào túi nhẫn), nên phải
  // có khoá ở đây — không thì `SchoolSweep` chỉ thấy "trừ KC" và bị bắt là charge-only oan.
  out["_secrets"] = JSON.stringify((S.misc.secrets || []).map((r) => [r.id, r.equip_id, r.lv, r.exp, r.pos, r.status, r.hero_id]));
  // Cấu hình bang của nhân vật đang chơi (icon:join_type:min_lv) — GroupSetting phải đổi được số này
  // (#84: trước đây trả {} "thành công" mà không lưu gì).
  {
    const entry = guild.myEntry();
    out["_guild_settings"] = entry ? entry.guild.icon + ":" + entry.guild.join_type + ":" + entry.guild.min_lv : "";
  }
  // J268: skin theo từng ninja (misc.skins = {lv, owned[], wear}). Nâng/mở/mặc là state của CHÍNH người
  // chơi nên phải có khoá ở đây, không thì 3 lệnh đó bị chấm oan "no-op"/"chỉ trừ tiền".
  {
    const sk = Object.values(S.misc.skins || {});
    out["_skin_lv"] = sk.reduce((n, r) => n + (Number(r && r.lv) || 0), 0);
    out["_skin_owned"] = sk.reduce((n, r) => n + ((r && r.owned) || []).length, 0);
    out["_skin_wear"] = sk.reduce((n, r) => n + ((Number(r && r.wear) || 0) > 0 ? 1 : 0), 0);
  }
  out["_g2_2001"] = handlers.DailyGet(["PLAYER_GOODS2_COUNT_ID_2001"]).value;
  // The name the HUD shows is a string, so it is snapshotted separately (diff counts a change as 1).
  out["_name"] = String(S.attr.team_name || "");
  return out;
}
CHAT.clear();
// Lần đầu mở đấu trường là lúc được cấp hạng (arena_ladder.js): gọi một lần TRƯỚC khi chụp BASE để
// phép chụp (đọc ArenaInfo) không bị tính là "đổi state" ở case đầu tiên.
handlers.ArenaInfo();
const BASE = snap();
// Bag Đấu Trường Giới Hạn lưu riêng (chuỗi) — không đưa vào snap(): lần đọc ĐẦU tự tạo bag, đó không
// phải "đổi state", còn restore() vẫn phải trả bag về đúng ảnh chụp BASE.
const BASE_LA = JSON.stringify(S.misc.limitedArena || null);
// J268: trạng thái skin nằm trong misc.skins (server/skin_store.js) — cùng lý do với BASE_LA.
const BASE_SKINS = JSON.stringify(S.misc.skins || null);
function restore() {
  for (const k of ATTR_NUM) if ("attr." + k in BASE) S.attr[k] = BASE["attr." + k];
  const fill = (bag, prefix) => {
    for (const k of Object.keys(bag)) delete bag[k];
    for (const [key, v] of Object.entries(BASE)) if (key.startsWith(prefix)) bag[key.slice(prefix.length)] = v;
  };
  fill(S.items, "item.");
  fill(S.equips, "equip.");
  fill(S.tools, "tool.");
  for (const k of Object.keys(S.heroes)) delete S.heroes[k];
  for (const [key, v] of Object.entries(BASE)) {
    const m = /^hero\.(\d+)\.(\w+)$/.exec(key);
    if (!m) continue;
    const h = S.heroes[m[1]] || (S.heroes[m[1]] = { hero_id: Number(m[1]), lv: 1, exp: 0, quality: 1 });
    h[m[2]] = v;
  }
  for (const heroId of Object.keys(store.beastsByHero)) delete store.beastsByHero[heroId];
  for (const [key, v] of Object.entries(BASE)) {
    const m = /^beast\.(\d+)\.(\d+)\.(lv|exp)$/.exec(key);
    if (!m) continue;
    const list = store.beastsByHero[m[1]] || (store.beastsByHero[m[1]] = []);
    let b = list.find((x) => x.beast_id === Number(m[2]));
    if (!b) { b = { beast_id: Number(m[2]), hero_id: Number(m[1]), lv: 1, exp: 0 }; list.push(b); }
    b[m[3]] = v;
  }
  for (const t of ["arena", "goods2Count"]) Object.assign(S[t], JSON.parse(BASE["S." + t]));
  // Hạng trên BẢNG chung phải về cùng mốc với bản sao S.arena.rank, không thì snap() kế tiếp thấy lệch.
  LADDER.setRank(S.currentPlayerId(), Number(S.arena.rank) || 0);
  S.attr.team_name = BASE["_name"] || "";
  // Trả kho bí kíp về ảnh chụp BASE (mỗi case tự dựng bí kíp nếu cần).
  S.misc.secrets = JSON.parse(BASE["_secrets"]).map((a) => ({ id: a[0], equip_id: a[1], lv: a[2], exp: a[3], pos: a[4], status: a[5], hero_id: a[6] }));
  CHAT.clear(); // BASE chụp lúc kênh còn trống (xem dòng BASE = snap())
  social.blacks.length = BASE["_blacks"];
  // Bang hội là state chung của server: mỗi case bắt đầu từ "chưa có bang nào" (setup tự tạo bang khi
  // cần), nếu không bang của case trước sẽ làm lệnh của case sau đổi nghĩa.
  guild.bag().guilds = {};
  // J127: trả bag Đấu Trường Giới Hạn về ảnh chụp (4 case dưới tự dựng lại state chúng cần).
  if (BASE_LA === "null") delete S.misc.limitedArena; else S.misc.limitedArena = JSON.parse(BASE_LA);
  // J268: trả skin về ảnh chụp ĐẦU (audit chạy trên state mới nên thường là "không có misc.skins"), trả
  // cờ `skin.enabled` đã bật cho case và bỏ các dòng hero_skins.json do case tự dựng.
  if (BASE_SKINS === "null") delete S.misc.skins; else S.misc.skins = JSON.parse(BASE_SKINS);
  T.get = T_GET;
  SKIN.rows.length = SKIN_ROWS;
  S.takePushes();
}

// Hai bản ghi bí kíp để một case thử ghép/khảm: equip 30101 (skill_pos "1/2/3/4/5") và 30102 (ô 6),
// cả hai quality 2 — id 1/2 chỉ để client phân biệt bản ghi (Tactic.js:22-29).
function secretRecs() {
  return [{ id: 1, equip_id: 30101, lv: 1, exp: 0, pos: 0, status: 0, hero_id: 0 },
    { id: 2, equip_id: 30102, lv: 1, exp: 0, pos: 0, status: 0, hero_id: 0 }];
}

function diff(before, after) {
  const out = {};
  for (const k of Object.keys(after)) {
    if (before[k] === undefined) { if (after[k]) out[k] = typeof after[k] === "number" ? after[k] : 1; continue; }
    if (after[k] === before[k]) continue;
    out[k] = typeof after[k] === "number" && typeof before[k] === "number" ? after[k] - before[k] : 1;
  }
  return out;
}

// ---------- setup helpers (state the case needs, as the real game would reach it) ----------
// Bang cho các case cần "đang ở trong bang": tạo THẬT qua API của guild_store (không seed tay vào
// handler), cấp đội 30 như lúc mở bang hội, xoá kho trước để case chạy lại được nhiều lần.
function guildSetup() {
  guild.bag().guilds = {};
  delete S.misc.guild;
  S.attr.team_lv = 30;
  // Nhân vật của audit chưa có id (makeState: id 0 = "chưa đăng nhập"); bang hội khoá thành viên theo
  // id nhân vật thật nên phải có một id > 0 như lúc vào game.
  S.setPlayerId(9001);
  return guild.create("AuditBang", 20806);
}
const firstHero = () => Number(Object.keys(S.heroes)[0]);
// J268: `skin.enabled` mặc định TẮT (chờ đo trên dữ liệu thật) và hero_skins.json chưa có dòng rarity 1
// nào bật, nên case skin phải bật cờ + dựng 1 dòng skin HIẾM như một phần thưởng sự kiện thật. Bật bằng
// cách vá tunables.get (skin_store đọc T.get ở mỗi lần gọi) và trả lại ở restore().
const T = require(path.join(SERVER, "tunables"));
const SKIN = require(path.join(SERVER, "skin_store"));
const T_GET = T.get;
const SKIN_ROWS = SKIN.rows.length;
const AUDIT_SKIN_ID = 91001;
const skinOn = () => { T.get = (k) => (k === "skin.enabled" ? 1 : T_GET(k)); };
function auditSkinRow(heroId) {
  const row = { hero_id: heroId, skin_id: AUDIT_SKIN_ID, name: "Audit", rarity: 1, theme: "công",
    source_text: "", card: "", preview: "", enabled: true };
  SKIN.rows.push(row);
  return row;
}
// Tướng ĐẦU TIÊN vừa sở hữu vừa nằm trong danh sách được phép của kỳ (server/limited_arena.js
// allowedIds): cấu hình ADMIN có thể giới hạn tướng, chọn bừa sẽ bị từ chối.
const laHeroId = () => {
  const own = Object.keys(S.heroes).map(Number);
  const ok = LA.allowedIds().find((id) => own.indexOf(Number(id)) >= 0);
  return Number(ok) || firstHero();
};
const firstItem = (pred) => Number((CONF.item.find(pred) || {}).id) || 0;

const heroWithExp = () => {
  const id = firstHero();
  S.heroes[id].lv = 10;
  S.heroes[id].skill_1_lv = 1;
  return id;
};
// Ô j của ninja ở bậc hiện tại chỉ nhận đúng `hero_quality[hero, bậc].equip_j` (T11b #29), nên setup
// đặt đúng nhẫn của bậc đó (không phải "nhẫn bất kỳ" như trước).
const slotEquip = (heroId, quality, slot) => {
  const r = CONF.hero_quality.find((q) => Number(q.hero_id) === Number(heroId) && Number(q.quality) === Number(quality)) || {};
  return Number(r["equip_" + slot]) || 0;
};
const fullEquips = () => {
  const id = firstHero();
  const q = Number(S.heroes[id].quality) || 1;
  for (let e = 1; e <= 6; e++) S.heroes[id]["equip_" + e] = slotEquip(id, q, e);
  return id;
};
// Ải đã 3 sao (điều kiện càn quét, FightGoView.js:695) — đúng như người chơi đã thắng ải đó.
const cleared = (chapterId, difficult) => {
  const p = S.miscGet("fightProgress", () => ({}));
  (p[difficult] = p[difficult] || {})[chapterId] = 3;
};

// BuyShopGoods takes [rowId, shopType, dropId]; the drop id is what ShopInfo offers right now.
function shopArgs() {
  const info = JSON.parse(handlers.ShopInfo([1]).playerShop.info);
  const key = Object.keys(info).find((k) => info[k]);
  const [rowId, dropId] = key.split("_").map(Number);
  return [rowId, 1, dropId];
}

const list = (s) => String(s || "").split(",").map(Number);

// ---------- (a) CASES ----------
const item = firstItem((r) => (Number(r.sell_price) || 0) > 0 && Number(r.item_type) === 1);
const equipId = Number(Object.keys(S.starterLoadout().equips)[0]); // nhẫn thuật có trong túi khởi đầu (data/starter.json)
const todaySignIn = CONF.sign_in.find((r) => r.month === new Date().getMonth() + 1 && r.day === new Date().getDate());
// A ninja that owns talent skills (skill_id_11) and a ninja the account already has for tool tests.
const tfHero = Number((CONF.hero.find((h) => Number(h.skill_id_11) > 0) || {}).id) || 10010;
const gemRow = CONF.equip.find((r) => Number(r.forge_id) && CONF.equip.some((x) => x.id === Number(r.forge_id)));
const beastHero = Number(Object.keys(S.starterLoadout().heroes)[0]); // ninja đầu tiên của tài khoản mới (data/starter.json)
const beastId = Number((CONF.beast.find((b) => b.level === 1) || {}).id);
const soulHero = Number((CONF.item.find((r) => r.item_type === 2) || {}).merge_id);

const CASES = [
  // --- shop / bag ---
  // #124: mua vàng có BẠO KÍCH ×2 theo `global_var.BUY_GOLD_CRIT` (rule ở server/gold_crit.js). Ghim
  // seed + bậc mua (bộ đếm lượt KHÔNG được restore() đặt lại) để `expect` là con số xác định:
  // seed 1 → lượt đầu KHÔNG bạo kích; seed 7 → lượt đầu BẠO KÍCH.
  { cmd: "BuyGoods2", params: [2001], setup: () => { S.goods2Count[2001] = 0; require("../server/gold_crit").setSeed(1); }, expect: { "attr.stone": -10, "attr.gold": 10000 }, note: "10 KC -> 10.000 vàng (seed 1: không bạo kích)" },
  { cmd: "BuyGoods2", params: [2001], setup: () => { S.goods2Count[2001] = 0; require("../server/gold_crit").setSeed(7); }, expect: { "attr.stone": -10, "attr.gold": 20000 }, note: "10 KC -> 20.000 vàng (seed 7: bạo kích ×2)" },
  { cmd: "BuyGoods2", params: [1001], expect: { "attr.stone": -75, "attr.sp": 75 }, note: "75 KC -> 75 thể lực" },
  // fightCount = số lượt ĐÃ đánh (còn lại = DAILY_FIGHTS - fightCount) nên mua lượt phải giảm nó.
  { cmd: "BuyGoods2", params: [3001], setup: () => { S.arena.fight_count = 5; }, expect: { "attr.stone": -50, "_arena_fights": -5 }, negativeGain: ["_arena_fights"], note: "50 KC -> +5 lượt đấu trường (fightCount giảm)" },
  { cmd: "BuyGoods2", params: [9101], expect: { "attr.stone": -20, "_skill_points": 20 }, note: "20 KC -> 20 điểm kỹ năng" },
  // J63 (#137): goods2 12001 = "影之竞技场购买N次" (type 14, value +3 lượt LÔI ĐÀI) — trước đây trả
  // "chưa hỗ trợ" nên nút "Mua" của Lôi Đài không bao giờ chạy.
  { cmd: "BuyGoods2", params: [12001], setup: () => { S.misc.darkArena = { rank: 150, fightCount: 3, totalPoint: 0, lastAccrue: 0 }; },
    expect: { "attr.stone": -100, "_dark_fights": -3 }, negativeGain: ["_dark_fights"],
    note: "100 KC -> +3 lượt Lôi Đài (fightCount giảm), KHÔNG đụng lượt Đấu trường" },
  { cmd: "BuyShopGoods", params: () => shopArgs(), anyGain: true, note: "mua vật phẩm shop -> trừ tiền, nhận vật phẩm" },
  { cmd: "SellItem", setup: () => S.addItem(item, 3), params: [item, 1], expect: { ["item." + item]: -1, "attr.gold": (CONF.item.find((r) => r.id === item) || {}).sell_price }, note: "bán vật phẩm theo sell_price" },
  { cmd: "SellEquip", params: [equipId, 1], expect: { ["equip." + equipId]: -1, "attr.gold": (CONF.equip.find((r) => r.id === equipId) || {}).offer_pc }, note: "bán trang bị theo offer_pc" },
  { cmd: "SellManyItems", setup: () => { S.addItem(item, 2); }, params: [String(item)], anyGain: true, note: "bán nhiều: mất vật phẩm, nhận vàng" },
  { cmd: "BuyBox", params: [1, 1], anyGain: true, note: "rương free: nhận vật phẩm" },
  { cmd: "BuyBox", params: [2, 1], anyGain: true, note: "rương Động lực: trừ KC, nhận vật phẩm" },
  todaySignIn ? { cmd: "SignIn", params: [], anyGain: true, note: "điểm danh theo sign_in hôm nay" } : { cmd: "SignInInfo", params: [], readOnly: true, note: "hôm nay không có dòng sign_in" },
  // Hòm thư nay là bảng Postgres `mail` (T7b): state.mails là bản nạp từ DB lúc Login, và tài khoản
  // mới có 0 thư (TSb "thư"). Case dựng đúng dạng đó (params là chuỗi json, numbering ActiveItem) để
  // vẫn kiểm "thư GM có quà -> cộng đúng vàng/kim cương".
  {
    cmd: "ReadMessage", params: [1],
    setup: () => {
      const now = Math.floor(Date.now() / 1000);
      S.getState().mails = [{
        id: 1, box_id: 0, has_read: 0, message_type: 3, send_name: "Hệ thống", create_time: now,
        params: JSON.stringify({ intro: "thư GM", items: [{ type: 3, item_id: 0, amount: 1000000 }, { type: 4, item_id: 0, amount: 1000 }] }),
      }];
    },
    expect: { "attr.gold": 1000000, "attr.stone": 1000 },
    note: "thư GM có quà: cộng đúng vàng + kim cương (mail_store)",
  },
  // Thành tựu: mốc 10001 = "Nghênh chiến" (qua ải 50011); thưởng theo ConfigData.achievement item1..3
  // (TaskReward numbering -> BOXDROPTYPE của S.grant).
  ...(() => {
    const row = CONF.achievement.find((r) => Number(r.id) === 10001);
    const map = { 1: 1, 2: 2, 4: 4, 5: 5, 8: 10 };
    const expect = {};
    for (const i of [1, 2, 3]) {
      const t = map[Number(row["item" + i + "_type"]) || 0];
      if (!t) continue;
      const n = Number(row["item" + i + "_count"]) || 1;
      if (t === 4) expect["attr.gold"] = n;
      else if (t === 5) expect["attr.stone"] = n;
      else if (t === 10) expect["attr.sp"] = n;
      else if (t === 1) expect["item." + Number(row["item" + i + "_id"])] = n;
      else if (t === 2) expect["equip." + Number(row["item" + i + "_id"])] = n;
    }
    // #112: server kiểm điều kiện (target_type/pre_id) nên case dựng đúng trạng thái "đã thắng ải 50011"
    // — state mà người chơi thật có sau ải đầu (misc.fightProgress[1][50011]).
    return [{ cmd: "ReceiveAchievement", params: [10001], expect, setup: () => { S.misc.fightProgress = { 1: { 50011: 3 } }; },
      note: "nhận thưởng thành tựu theo ConfigData.achievement (item1/2/3)" }];
  })(),
  // Hoạt động: quà sự kiện phải ĐÚNG cái client vẽ trong màn Hoạt động. Sinh một case cho MỌI sự kiện
  // có quà trong lịch đang chạy (activity_store đọc data/events.json — admin sửa được, nên danh sách này
  // đổi theo file). Bảng dưới là numbering ActiveItem mà client dùng để vẽ quà (Activity.js:92-106,
  // ActiveItem.js:184-195), viết ĐỘC LẬP với state.grantActive để test bắt được lỗi mapping.
  ...(() => {
    const ACT = require(path.join(SERVER, "activity_store"));
    const KEY = { 1: "item", 2: "equip", 12: "tool" };
    const ATTR = { 3: "attr.gold", 4: "attr.stone", 5: "attr.sp", 6: "attr.arena_point", 7: "attr.dark_arena_point", 8: "attr.ninja_point" };
    return ACT.ALL.filter((a) => (a.rewards || []).length).map((ev) => {
      const expect = {};
      for (const r of ev.rewards || []) {
        const t = Number(r.type);
        const k = ATTR[t] ? ATTR[t] : KEY[t] ? KEY[t] + "." + Number(r.item_id || 0) : null;
        if (!k) continue;
        expect[k] = (expect[k] || 0) + (Number(r.amount) || 1);
      }
      return {
        cmd: "ReceivedEventAward",
        // Điều kiện nhận phải dựng ĐÚNG THEO LOẠI SỰ KIỆN THẬT (không phải luôn gán progress = conditions[0]):
        //  · 100 = dòng "Đang cập nhật" — server từ chối nhận nên không phải case thành công;
        //  · 101 = vòng quay — nhận thưởng qua `Lucky [id, tab, lượt]`, không qua ReceivedEventAward;
        //  · 13 = mốc VIP — cần `attr.vip_lv ≥ conditions[1]`;
        //  · 15 = đổi thưởng — cần ĐỦ vật phẩm ở conditions[2] (và còn lượt), KHÔNG lấy conditions[0] làm mốc.
        setup: () => {
          const types = Number(ev.types);
          if (types === 13) {
            S.attr.vip_lv = Number(String(ev.conditions).split(",")[1]) || 0;
            return [types, ev.id];
          }
          if (types === 15) {
            const need = String(String(ev.conditions).split(";")[2] || "");
            for (const n of need.split("-").filter(Boolean)) {
              const [type, itemId, amount] = n.split(",").map(Number);
              if (type === 1) S.addItem(itemId, amount);
              else if (type === 2) S.addEquip(itemId, amount);
              else if (type === 3) S.attr.gold = Number(S.attr.gold || 0) + amount;
              else if (type === 4) S.attr.stone = Number(S.attr.stone || 0) + amount;
              else if (type === 5) S.attr.sp = Number(S.attr.sp || 0) + amount;
            }
            return [types, ev.id];
          }
          ACT.progress()[ev.id] = Number(String(ev.conditions).split(",")[0]) || 0;
          return [types, ev.id];
        },
        params: (p) => p, expect,
        skip: Number(ev.types) === 100 ? "types 100 = dòng \"Đang cập nhật\" — server từ chối nhận (chỉ hiển thị)"
          : Number(ev.types) === 101 ? "types 101 = vòng quay — nhận thưởng qua Lucky [id, tab, lượt], không qua ReceivedEventAward"
            : undefined,
        note: "sự kiện " + ev.id + " (types " + ev.types + "): quà khớp đúng items client vẽ" +
          (Number(ev.types) === 13 ? " — dựng VIP " + (Number(String(ev.conditions).split(",")[1]) || 0) + " như mốc chặn conditions[1]"
            : Number(ev.types) === 15 ? " — trao đủ vật phẩm phải trả ở conditions[2] rồi mới đổi" : ""),
      };
    });
  })(),
  { cmd: "DailyTaskAward", setup: () => { const st = S.getState(); const c = (st.misc.cards = st.misc.cards || {}); c["11"] = Math.floor(Date.now() / 1000) + 86400; st.misc.cardsMigrated = 1; }, params: [0], anyGain: true, note: "thưởng nhiệm vụ ngày (task_type 0, daily_task[0])" },
  { cmd: "BattlePassClaim", params: [1, "free"], anyGain: true, note: "nhận thưởng battle pass mốc 1 (vàng/thể lực)" },
  { cmd: "GuildDonate", setup: () => guildSetup(), params: ["gold"], chargeOnly: true, expect: { "attr.gold": -100000 },
    note: "quyên góp bang bằng vàng (DONATIONS.gold); quỹ bang nằm trong state chung của server (guild_store)" },
  // Thiết lập bang phải LƯU thật (#84: trước đây GroupSetting trả {} "thành công" mà không đổi gì).
  { cmd: "GroupSetting", setup: () => guildSetup(), params: [20806, 2, 40], expect: { "_guild_settings": 1 },
    note: "lưu icon/kiểu gia nhập/cấp tối thiểu (SetUnionView.js:129-143) — snapshot _guild_settings" },
  { cmd: "Lucky", params: [9101, 1, 1], random: true, note: "quay 1 lượt bằng vàng" },
  { cmd: "FiveStar", params: [], anyGain: true, note: "thưởng đánh giá 5 sao" },
  // Càn quét chỉ mở cho ải đã 3 sao (FightGoView.js:695) — setup đánh dấu ải đã qua như game thật.
  { cmd: "Sweep", setup: () => cleared(50011, 1), params: [50011, 1, 1], chargeOnly: true, expect: { "attr.sp": -6 }, note: "quét ải 1 lượt: thể lực theo cost_sp, vàng + đồ theo chapter (có thể 0 món)" },
  { cmd: "SweepSpecial", setup: () => cleared(50011, 1), params: [50011, 1, 1], chargeOnly: true, expect: { "attr.sp": -6 }, note: "quét ải đặc biệt: như Sweep" },
  // "Tăng cấp ngay" chỉ có với khoá `quick_complete_stone` > 0 (14xx/15xx, #56): đi hết chuỗi
  // 1101 → 12xx → 13xx → 14xx bằng lệnh thật rồi quét ô 4.
  { cmd: "SchoolSweep", setup: () => { [1, 2, 3].forEach((i) => handlers.CompleteSchoolWithoutFight([i])); },
    params: [4], anyGain: true, note: "quét khoá 14xx (quick_complete_stone > 0): trừ KC, nhận đồ" },
  { cmd: "CompleteSchoolWithoutFight", params: [1], anyGain: true, note: "hoàn thành khoá học bằng KC: nhận đồ" },
  // #92: rương tháp vô hạn chỉ mở được khi vừa QUA một tầng (chống mở lặp) — mở đúng phiên do
  // BeforeNoEndTowerFight ký rồi thắng 1 tầng, rương của tầng đó mới có.
  { cmd: "OpenNoEndTowerBox", setup: () => { handlers.AfterNoEndTowerFight([handlers.BeforeNoEndTowerFight([]).sign, 1]); },
    params: [10], anyGain: true, note: "mở rương tháp vô hạn: nhận cả rương chapter_box của tầng vừa qua" },

  // Mua thêm lượt đánh ải (T11b #91): giá = Config.goods2[9201][resetCount+1] — dòng 1 là 10 KC,
  // need_vip_lv 0 (INIT_VIP 8 nên luôn đủ VIP).
  { cmd: "ResetChapter", params: [50011, 1], chargeOnly: true, expect: { "attr.stone": -10 }, note: "mua thêm lượt: trừ KC theo goods2 9201 (lượt trả lại là bộ đếm misc, kiểm ở t11_fight_rules.js)" },

  // --- ninja growth ---
  { cmd: "UpgradeSkill", setup: heroWithExp, params: () => { const id = firstHero(); return [id, S.heroCfg[id].skill_id_1]; }, anyGain: true, note: "nâng kỹ năng: trừ vàng, +1 cấp" },
  { cmd: "UseItem", setup: () => { const b = firstItem((r) => Number(r.item_type) === 1 && Number(r.add_exp) > 0); S.addItem(b, 2); return b; }, params: (setup) => [setup, firstHero(), 1], anyGain: true, note: "dùng sách exp" },
  // Ô phải là ô mà `hero_quality[hero, bậc]` gán cho chính nhẫn đó (T11b #29).
  {
    cmd: "LearnEquip",
    setup: () => {
      const id = firstHero();
      // Nhẫn cơ bản đòi ninja Lv.2 (EquipView.js:110); tài khoản ở đây đã luyện tới cấp đó.
      S.heroes[id].lv = Math.max(Number(S.heroes[id].lv) || 1, 20);
      const q = Number(S.heroes[id].quality) || 1;
      for (let e = 1; e <= 6; e++) if (slotEquip(id, q, e) === equipId) return e;
      return 1;
    },
    params: (slot) => [equipId, firstHero(), slot],
    anyGain: true, note: "học trang bị: mất trang bị, vào ô"
  },
  { cmd: "UpgradeQuality", setup: fullEquips, params: [firstHero()], anyGain: true, note: "nâng bậc: cần đủ 6 ô" },
  // Talent skill: gold + soul of that ninja (SkillItemTF.js:174), one level per call.
  {
    cmd: "UpgradeTfSkill",
    setup: () => {
      // Dựng tiền đề bằng chính hàm tạo ninja của game (newHero) — #159: talent của ninja có
      // `skill_id_11/12` nay mặc định Lv 1 nên newHero đã mở sẵn; dòng dưới chỉ để fixture tường minh.
      S.heroes[tfHero] = S.newHero(tfHero, 70, 1);
      S.heroes[tfHero].skill_11_lv = 1;
      S.attr.gold = 1e9;
      S.addItem(tfHero + 10000, 1000);
      return S.heroCfg[tfHero].skill_id_11;
    },
    params: (skillId) => [tfHero, skillId],
    expect: { ["hero." + tfHero + ".skill_11_lv"]: 1, "attr.gold": -list(GV.TF_SKILL_UPGRADE_COST_GOLD)[0], ["item." + (tfHero + 10000)]: -list(GV.TF_SKILL_UPGRADE_COST_SOUL)[0] },
    note: "nâng kỹ năng thiên phú: +1 cấp, trừ vàng + hồn phách theo TF_SKILL_UPGRADE_*",
  },
  // Ninja tool: worn tool leaves the bag, comes back on unwear (Hero.js:612-622).
  {
    cmd: "WearNinjaTool",
    setup: () => { const id = Number((CONF.ninja_tool[0] || {}).id); S.addTool(id, 2); return id; },
    params: (toolId) => [beastHero, 1, toolId],
    expect: (setup) => ({ ["tool." + setup]: -1, ["hero." + beastHero + ".ninja_tool_1"]: setup }),
    note: "mặc ninja tool: túi -1, ô 1 của ninja nhận tool",
  },
  {
    cmd: "UnWearNinjaTool",
    setup: () => { const id = Number((CONF.ninja_tool[0] || {}).id); S.addTool(id, 1); handlers.WearNinjaTool([beastHero, 1, id]); return id; },
    params: () => [beastHero, 1],
    expect: (setup) => ({ ["tool." + setup]: 1, ["hero." + beastHero + ".ninja_tool_1"]: -setup }),
    note: "tháo ninja tool: túi +1, ô trống",
  },
  {
    cmd: "UpgradeNinjaTool",
    setup: () => { const id = Number((CONF.ninja_tool[0] || {}).id); S.attr.gold = 1e9; S.attr.stone = 1e5; S.addTool(id, 9); return { id, used: [id, id].join(",") }; },
    params: (setup) => [setup.id, setup.used],
    anyGain: true, note: "ghép ninja tool: ăn bản gốc + forge_amount bản sao, ra target_item",
  },
  // J268: skin (server/handlers/zzz_skin.js) — nâng/mở/mặc đổi state của CHÍNH người chơi và TIÊU Đá
  // Skin (item 10180) theo bảng giá trong tunable, nên tiền phải trừ đúng giá cấp kế tiếp.
  { cmd: "SkinUpgrade", setup: () => {
      skinOn();
      const id = firstHero(), lv = SKIN.record(S.getState(), id).lv;
      S.addItem(SKIN.STONE_ID, 5000);
      return { id, cost: SKIN.value("default_cost." + (lv + 1)) };
    }, params: (v) => [v.id], expect: (v) => ({ _skin_lv: 1, ["item." + SKIN.STONE_ID]: -v.cost }),
    note: "nâng skin Mặc định: trừ ĐÁ SKIN đúng giá cấp kế tiếp, bậc +1" },
  { cmd: "SkinUpgrade", params: ["rác"], errorOnly: true,
    note: "params rác ⇒ lỗi rõ ràng, không ném exception" },
  { cmd: "SkinUnlock", setup: () => {
      skinOn();
      const id = firstHero();
      auditSkinRow(id);
      S.addItem(SKIN.STONE_ID, 5000);
      return { id, cost: SKIN.value("unlock_cost") };
    }, params: (v) => [v.id, AUDIT_SKIN_ID], expect: (v) => ({ _skin_owned: 1, ["item." + SKIN.STONE_ID]: -v.cost }),
    note: "mở skin Hiếm: trừ đúng unlock_cost, danh sách đã mở +1" },
  { cmd: "SkinWear", setup: () => {
      skinOn();
      const id = firstHero();
      auditSkinRow(id);
      SKIN.save(S.getState(), id, { lv: 0, owned: [AUDIT_SKIN_ID], wear: 0 });
      return id;
    }, params: (id) => [id, AUDIT_SKIN_ID], expect: { _skin_wear: 1 },
    note: "mặc skin đã mở: chỉ đổi skin đang mặc (không trừ tiền)" },
  // Gem/bí kíp forge: equip row with forge_id (e.g. 20101 -> 30101, forge_amount 3).
  gemRow ? {
    cmd: "UpgradeGem",
    setup: () => { S.attr.gold = 1e9; S.attr.stone = 1e5; S.addEquip(gemRow.id, Number(gemRow.forge_amount) || 3); return gemRow; },
    params: (row) => [row.id, 1],
    expect: (row) => ({ ["equip." + row.id]: -(Number(row.forge_amount) || 3), ["equip." + row.forge_id]: 1, "attr.gold": -(Number(row.forge_coin) || 0) }),
    note: "ghép ngọc: ăn forge_amount bản gốc, ra forge_id, trừ forge_coin",
  } : { cmd: "UpgradeGem", params: [0, 1], errorOnly: true, note: "không có dòng equip nào có forge_id" },
  {
    cmd: "SelectTfSkill",
    setup: () => {
      S.heroes[tfHero] = S.newHero ? S.newHero(tfHero, 70, 1) : { hero_id: tfHero, lv: 70, exp: 0, quality: 1 };
      S.heroes[tfHero].sel_tf_skill = 0;
      return S.heroCfg[tfHero].skill_id_11;
    },
    params: (skillId) => [tfHero, skillId],
    expect: (skillId) => ({ ["hero." + tfHero + ".sel_tf_skill"]: skillId }),
    note: "chọn kỹ năng thiên phú: sel_tf_skill đổi theo",
  },
  // Thể lực hồi dần: SpInfo KHÔNG còn read-only — mỗi INTERVAL_SP giây cộng PER_SP_ADD tới trần (#40).
  {
    cmd: "SpInfo",
    setup: () => {
      S.attr.team_lv = 1;
      S.attr.sp = 10;
      S.misc.spTime = Math.floor(Date.now() / 1000) - (Number(GV.INTERVAL_SP) || 60) * 3;
    },
    params: [], anyGain: true, note: "hồi thể lực theo INTERVAL_SP/PER_SP_ADD tới trần level[team_lv].init_sp",
  },
  { cmd: "ChangeIcon", setup: () => { S.attr.icon = S.STARTER.heroes[0].id - 10; }, params: () => [S.STARTER.heroes[0].id], expect: { "attr.icon": 10 }, note: "đổi ảnh đại diện (ảnh của ninja mình có): attr.icon đổi theo" },
  // Đổi tên (docs/game_spec/account.md mục 2, oracle.renameCost): tên rỗng -> miễn phí, sau đó
  // CHANGE_NAME_COST_STONE kim cương; tên trên HUD (team_name) phải đổi thật.
  { cmd: "CreateRole", setup: () => { S.attr.team_name = ""; }, params: ["Ninja Mới"], expect: { _name: 1 }, note: "đặt tên lần đầu miễn phí: không mất kim cương" },
  { cmd: "CreateRole", setup: () => { S.attr.team_name = "Tên Cũ"; }, params: ["Ninja Khác"], expect: { "attr.stone": -Number(GV.CHANGE_NAME_COST_STONE), _name: 1 }, note: "đổi tên lần sau: -CHANGE_NAME_COST_STONE kim cương" },

  // --- beasts (Vĩ thú) ---
  {
    cmd: "UpgradeBeastByStone",
    setup: () => { store.unlockBeasts(beastHero); return beastId; },
    params: (id) => [beastHero, id],
    expect: { "attr.stone": -Number(GV.BEAST_PER_STONE) },
    anyGain: true, note: "nuôi vĩ thú bằng KC: -BEAST_PER_STONE KC, exp/lv tăng",
  },
  (() => {
    const row = CONF.equip.find((r) => Number(r.forge_coin) > 0);
    return {
      cmd: "UpgradeBeastByEquip",
      setup: () => { store.unlockBeasts(beastHero); S.attr.gold = 1e9; S.addEquip(row.id, 2); return { [row.id]: 2 }; },
      params: (use) => [beastHero, beastId, use, {}],
      anyGain: true, note: "nuôi vĩ thú bằng trang bị: mất trang bị, trừ vàng theo BEAST_EQUIP_PER_GOLD, exp tăng",
    };
  })(),

  // --- shop hồn / quà / làm mới / lượt loa ---
  { cmd: "BuySoulShopItem", params: [soulHero, 1, 1], anyGain: true, note: "shop Bó Ren: 20 hồn vào túi" },
  { cmd: "BuyWorldChatCount", params: [], chargeOnly: true, expect: { "attr.stone": -Number((CONF.goods2.find((r) => r.id === 11001) || {}).price) }, note: "mua 10 lượt loa: trừ KC theo goods2 11001 (lượt loa là bộ đếm ngoài snapshot)" },
  { cmd: "RefreshTask", params: [1], chargeOnly: true, expect: { "attr.gold": -Number(GV.TASK_GOLD_REFRESH_COST) }, note: "làm mới nhiệm vụ bằng vàng (danh sách nhiệm vụ là module state)" },

  // --- fight rewards (After*Fight) ---
  { cmd: "AfterFight", setup: () => handlers.BeforeFight([50011, 1, 1]).sign, params: (sign) => [sign, 1, 3], anyGain: true, note: "thắng ải: vàng + exp đội + exp hero + đồ rơi" },
  { cmd: "AfterSpecialFight", setup: () => handlers.BeforeSpecialFight([50011, 1, 1]).sign, params: (sign) => [sign, 1, 3], anyGain: true, note: "thắng ải đặc biệt: như AfterFight" },
  { cmd: "AfterSchoolFight", setup: () => handlers.BeforeSchoolFight([1]).sign, params: (sign) => [sign, 1], anyGain: true, note: "thắng khoá học viện: nhận thưởng khoá" },
  // Chỉ cướp được cứ điểm vừa TÌM (SearchTreasure, phí 200 vàng — #59): mở phiên trên mỏ đó rồi
  // thắng => nhận 1/2 tài nguyên của đích (#60).
  { cmd: "AfterPlunderTreasure", setup: () => {
      const t = handlers.SearchTreasure([]).treasure || {};
      return handlers.BeforePlunderTreasure([t.player_id, t.id, "10070"]).sign;
    }, params: (sign) => [sign, 1], anyGain: true, note: "cướp kho báu thắng: +vàng, +đồ (mỏ địch vừa tìm)" },
  { cmd: "ArenaFight", setup: () => { S.arena.fight_count = 0; S.misc.chargesCd = { arena: 0, dark: 0 }; return arenaFoe(0); }, params: (foe) => [foe], expect: { "_arena_fights": 1 }, anyGain: true, note: "đánh đấu trường: fightCount +1 (đã dùng 1 lượt), đặt CD 600 s, ghi lịch sử (đối thủ từ MatchFighters)" },
  // #47: kết quả client BÁO (ArenaFightReport) là chuẩn — hạng và lịch sử phải đổi theo nó.
  // T45: ArenaFight nay do SERVER chốt (receipt.server = true) ⇒ báo cáo của client KHÔNG áp lại (18006, không
  // đổi gì). Nhánh áp kết quả client báo còn cho biên nhận CŨ (phiên trước nâng cấp, không cờ server): giả lập
  // bằng cách bỏ cờ `server` khỏi biên nhận vừa dựng.
  { cmd: "ArenaFightReport", setup: () => {
      S.arena.fight_count = 0; S.misc.chargesCd = { arena: 0, dark: 0 };
      const foe = arenaFoe(0);
      handlers.ArenaFight([foe, 1, "", "", 1]);
      const pend = require(path.join(SERVER, "arena_match")).pending(S.getState(), "arena");
      if (pend) delete pend.server;
      return foe;
    }, params: (foe) => [foe, 1, 0], anyGain: true, note: "biên nhận cũ (client tự chạy): báo thắng đổi hạng + ghi lịch sử (#47), đối thủ từ MatchFighters" },
  { cmd: "ArenaFightReport", setup: () => {
      S.arena.fight_count = 0; S.misc.chargesCd = { arena: 0, dark: 0 };
      const foe = arenaFoe(0);
      handlers.ArenaFight([foe, 1, "", "", 1]);
      return foe;
    }, params: (foe) => [foe, 1, 0], errorOnly: true, note: "T45: biên nhận do server chốt -> báo cáo client bị từ chối 18006, không đổi hạng/lịch sử" },
  // #46: CD 600 s là mốc bắt đầu; chưa có CD thì từ chối (không trừ KC), đang chờ thì xoá bằng 50 KC.
  { cmd: "ClearArenaFightCD", setup: () => { S.misc.chargesCd = { arena: 0, dark: 0 }; }, params: [], errorOnly: true, note: "chưa có thời gian chờ -> lỗi, không trừ KC" },
  { cmd: "ClearArenaFightCD", setup: () => { S.misc.chargesCd = { arena: Math.floor(Date.now() / 1000), dark: 0 }; }, params: [], expect: { "attr.stone": -Number(GV.ARENA_CD_COST_STONE) }, negativeGain: ["_arena_cd"], note: "đang chờ -> xoá bằng ARENA_CD_COST_STONE (50 KC)" },
  { cmd: "OpenTowerBox", setup: () => {
      // Mỗi After*Fight chỉ nhận đúng phiên do Before*Fight ký (server/fight_session.js).
      for (let i = 0; i < 2; i++) { const sign = handlers.BeforeTowerFight([]).sign; handlers.AfterTowerFight([sign, {}]); }
    }, params: [1], anyGain: true, note: "mở rương tháp: cần đã vượt tầng (setup 2 trận)" },
  { cmd: "OpenNinjaFightBox", setup: () => { handlers.AfterNinjaFight([handlers.BeforeNinjaFight([]).sign, 1]); }, params: [1], anyGain: true, note: "mở rương chiến dịch: cần thắng wave (setup)" },

  // Tìm cứ điểm địch tốn 200 vàng (PlunderVo.js FIND_GOLD; trước T11a mock không trừ — #59).
  { cmd: "SearchTreasure", params: [], chargeOnly: true, expect: { "attr.gold": -200 }, note: "phí tìm cứ điểm FIND_GOLD = 200 vàng (cứ điểm địch nằm trong misc.minerals)" },
  // Càn quét Tranh Bá (#72): 5 Thẻ Càn Quét 40010 hoặc 50 kim cương, nhận rương từng đợt còn lại.
  { cmd: "SweepNinja", setup: () => {
      S.misc.ninja = { difficult: 1, cleared: {1: 1}, waves: [{ wave: 1, is_win: 0, has_pick: 0, npc_info: "" }] };
      S.addItem(40010, 10);
    }, params: [], anyGain: true, note: "càn quét Tranh Bá: -5 Thẻ Càn Quét, +rương mỗi đợt" },
  { cmd: "SweepNinja", setup: () => {
      S.misc.ninja = { difficult: 1, cleared: {}, waves: [{ wave: 1, is_win: 0, has_pick: 0, npc_info: "" }] };
      S.addItem(40010, 10);
    }, params: [], errorOnly: true, note: "chưa thông quan độ khó đang chơi ⇒ lỗi, không trừ thẻ" },

  // --- lệnh chưa có dữ liệu: phải trả lỗi rõ ràng, không trừ tiền ---
  { cmd: "TaskSweep", setup: () => { S.attr.sp = 999; }, params: [], anyGain: true, note: "quét nhiệm vụ: -thể lực, +vàng +exp +đồ theo Config.task" },
  { cmd: "ClearDarkArenaFightCD", params: [], errorOnly: true, note: "chưa model thời gian chờ -> lỗi, không trừ KC" },
  { cmd: "CrossClearArenaFightCD", setup: () => { S.misc.chargesCd = { arena: 0, dark: 0 }; }, params: [], errorOnly: true, note: "chưa có thời gian chờ -> lỗi, không trừ KC" },
  { cmd: "CrossClearArenaFightCD", setup: () => { S.misc.chargesCd = { arena: Math.floor(Date.now() / 1000), dark: 0 }; }, params: [], expect: { "attr.stone": -Number(GV.CS_ARENA_CD_COST_STONE) }, negativeGain: ["_cross_cd"], note: "đang chờ -> xoá bằng CS_ARENA_CD_COST_STONE" },
  { cmd: "CrossClearDarkArenaFightCD", setup: () => { S.misc.chargesCd = { arena: 0, dark: 0 }; }, params: [], errorOnly: true, note: "chưa có thời gian chờ -> lỗi, không trừ KC" },
  { cmd: "CrossClearDarkArenaFightCD", setup: () => { S.misc.chargesCd = { arena: 0, dark: Math.floor(Date.now() / 1000) }; }, params: [], expect: { "attr.stone": -Number(GV.CS_DARK_ARENA_CD_COST_STONE) }, negativeGain: ["_cross_dark_cd"], note: "đang chờ -> xoá bằng CS_DARK_ARENA_CD_COST_STONE" },
  { cmd: "GetLvReward", params: [1], errorOnly: true, note: "bảng lv_reward rỗng -> lỗi, không thưởng giả" },
  { cmd: "UseGiftBagCode", params: ["TEST"], errorOnly: true, note: "mock không có mã quà -> lỗi" },
  // Bí kíp (J61 #138): kho ở `misc.secrets` (secret.md) — mỗi bản ghi là MỘT dòng tactics của client.
  { cmd: "UpgradeSecret", setup: () => { S.misc.secrets = secretRecs(); },
    params: [1, "2"], anyGain: true, note: "ghép bí kíp: đích +exp (forge_coin + exp + Σ equip_level), liệu bị xoá" },
  { cmd: "WearSecret", setup: () => { S.misc.secrets = secretRecs(); return firstHero(); },
    params: (heroId) => [heroId, 1, 1], anyGain: true, note: "khảm bí kíp vào ô 1 của ninja (status/hero_id/pos)" },
  { cmd: "UnWearSecret", setup: () => { const l = secretRecs(); l[0].status = 1; l[0].hero_id = firstHero(); l[0].pos = 1; S.misc.secrets = l; },
    params: [1], anyGain: true, note: "tháo bí kíp khỏi ninja" },
  { cmd: "SwapSecrets", setup: () => { const hs = Object.keys(S.heroes).map(Number); if (hs.length < 2) { const nid = hs.includes(10020) ? 10030 : 10020; S.heroes[nid] = S.newHero(nid, 10, 1); hs.push(nid); } const l = secretRecs(); l[0].status = 1; l[0].hero_id = hs[0]; l[0].pos = 1; S.misc.secrets = l; return [hs[0], hs[1]]; },
    params: (ids) => ids, anyGain: true, note: "T51: đổi bí kíp đang khảm giữa 2 ninja (chỉ đổi hero_id, như Wear/UnWearSecret — không tiền/đồ)" },
  { cmd: "UpgradeBaMen", params: [1], errorOnly: true, note: "chưa có dữ liệu bát môn -> lỗi" },

  // --- review T1c3 mục 1: những lệnh từng trả "ok" mà không lưu gì ---
  { cmd: "Chat", params: [0, "", 0, "xin chào thế giới"], expect: { "_chats": 1 }, note: "chat thế giới: tin vào kênh Thế giới (ChatMessage [0]), KHÔNG vào Liên SV" },
  { cmd: "LsvChatSend", params: ["alô"], expect: { "_chats": 1, "_lsv": 1 }, note: "chat Liên SV: tin vào LsvChatHistory" },
  { cmd: "AddBlack", params: [12345, 10010, 30, "Người chơi xấu"], expect: { "_blacks": 1 }, note: "chặn người chơi: vào BlackList" },
  { cmd: "RemoveFromBlack", setup: () => { handlers.AddBlack([12345, 10010, 30, "Người chơi xấu"]); }, params: [12345], expect: { "_blacks": -1 }, negativeGain: ["_blacks"], note: "bỏ chặn: ra khỏi BlackList" },
  // Player.js:649 getFrame đọc khung = floor(icon / 100000) nên icon phải mang số khung.
  {
    cmd: "ChangeFrame",
    setup: () => { S.attr.icon = 10010; return Number((CONF.item.find((r) => Number(r.item_type) === 10 && Number(r.id) > 0) || {}).id); },
    params: (frame) => [frame],
    expect: (frame) => ({ "attr.icon": frame * 100000 }),
    note: "chọn khung avatar: icon mang số khung",
  },
  { cmd: "SetArenaLineup", params: [1, [beastHero, tfHero].join(",")], expect: { _lineups_1: 2 }, note: "lưu đội hình đấu trường" },
  { cmd: "SetArenaLineup", params: [2, String(tfHero)], expect: { _lineups_2: 1 }, note: "lưu đội hình phòng thủ" },
  { cmd: "SetDarkArenaLineup", params: [1, [beastHero, tfHero].join(",")], expect: { _dark_lineups_1: 2 }, note: "lưu đội hình bóng tối" },
  // J63 (#137): nút "Nhận" của Lôi Đài đã model — điểm TÍCH LUỸ (misc.darkArena.totalPoint) chuyển
  // thành Xu Kage (ActiveItem type 7 -> attr.dark_arena_point) và ô tổng về 0. Trước đây lệnh này nằm
  // trong nhóm errorOnly "chưa model".
  {
    cmd: "ReceiceDarkArenaRecordPoint",
    setup: () => {
      // 500 điểm đã tích, mốc tích luỹ = BÂY GIỜ (không phát sinh thêm giờ nào trước khi gọi) ⇒ số nhận
      // đúng bằng 500 bất kể test chạy lúc mấy giờ.
      const now = Math.floor(Date.now() / 1000);
      S.misc.darkArena = { rank: 150, fightCount: 0, totalPoint: 500, lastAccrue: now };
      return 500;
    },
    params: [],
    expect: (pt) => ({ "attr.dark_arena_point": Number(pt) || 500 }),
    note: "nhận Xu Kage đã tích luỹ (điểm tích luỹ -> attr.dark_arena_point)",
  },
  { cmd: "CrossSetArenaLineup", params: [2, String(beastHero), String(tfHero), ""], expect: { _cross_lineups_2: 2 }, note: "đội hình đấu trường liên server: 2 cột" },
  { cmd: "CrossSetDarkArenaLineup", params: [1, String(beastHero), "", ""], expect: { _cross_dark_lineups_1: 1 }, note: "đội hình bóng tối liên server" },
  // Mở khoá Vĩ thú đúng luật beast.md: cần hồn của CHÍNH ninja đó (20,40,…,180). Tài khoản mới không có
  // hồn nên case này cấp 20 hồn trước; luật "thiếu hồn thì từ chối" do new_account_audit kiểm qua WS.
  {
    cmd: "UnlockBreast",
    setup: () => {
      const soul = CONF.item.find((r) => Number(r.item_type) === 2 && Number(r.merge_id) === beastHero);
      S.addItem(soul.id, 20);
      return beastHero;
    },
    params: (heroId) => [heroId],
    anyGain: true, note: "mở vĩ thú với 20 hồn của ninja: danh sách vĩ thú xuất hiện (BEAST_UNLOCK_NEED_SOUL)",
  },

  // --- #87: đội hình thủ bang chiến LƯU THẬT (trước đây báo "chưa hỗ trợ") ---
  // saveLineup (handlers/z_seed_guild.js) chỉ giữ ninja TÀI KHOẢN SỞ HỮU, đúng như client gửi ninja của
  // mình — nên params phải lấy từ S.heroes, không dùng id cố định của tài khoản cũ (10020/10030/10040).
  { cmd: "SetGroupFightLineup", setup: () => {
      S.misc.groupLineup = { ids: [] };
      return Object.keys(S.heroes).map(Number).filter((id) => S.heroes[id])[0];
    }, params: (heroId) => [String(heroId)], expect: { "_group_lineup": 1 },
    note: "lưu đội hình bang chiến (PkTeamSet.js:454-465), đọc lại qua GetGroupLinuUp" },
  { cmd: "SetGroupFightLineupEx", setup: () => {
      S.misc.groupLineup = { ids: [] };
      handlers.BuyBox([1, 1]); handlers.BuyBox([2, 1]);   // 2 rương hướng dẫn → 3 ninja như người chơi thật
      return Object.keys(S.heroes).map(Number).filter((id) => S.heroes[id]).slice(0, 2);
    }, params: (ids) => [ids.join(",")], expect: { "_group_lineup": 1 },
    note: "lưu đội hình thủ ngoài giờ bang chiến (Army.js:181-185)" },
  { cmd: "CsSetGroupFightLineup", setup: () => {
      S.misc.groupLineup = { ids: [] };
      return Object.keys(S.heroes).map(Number).filter((id) => S.heroes[id])[0];
    }, params: (heroId) => [String(heroId)], expect: { "_group_lineup": 1 },
    note: "bản liên server dùng chung một đội hình local" },

  // --- #31: quà nạp đầu / quà VIP trao đúng rương box_drop (numbering BOXDROPTYPE) ---
  // #118: server chỉ trao quà nạp đầu khi nhân vật ĐÃ nạp — bộ đếm `misc.recharge.count`, do admin ghi
  // lúc đơn nạp thành 'paid' (tests/t12h_first_recharge.js chạy đường nạp THẬT). Fixture ở đây là
  // "đã nạp 1 lần" để kiểm phần trao rương.
  { cmd: "ReceiveFirstRecharge", params: [], setup: () => {
      S.attr.had_recharge_gift = 0; S.misc.recharge = { count: 1 };
    }, anyGain: true,
    note: "quà nạp đầu = cả rương box_drop[FIRST_RECHARGE_ID]" },
  { cmd: "ReceiveVipGiftBag", params: [5], setup: () => {
    S.attr.had_recharge_gift = 1; S.attr.vip_lv = Math.max(5, Number(S.attr.vip_lv)); S.misc.giftFlags = { vip: {} };
  }, expect: (() => {
    const row = CONF.box_drop.find((d) => d.box_id === Number(GV.VIP_5_BOX) && Number(d.type) === 6) || {};
    return { ["item." + row.item_id]: Number(row.amount) };
  })(), note: "quà VIP5 = rương VIP_5_BOX (hồn theo box_drop)" },

  // --- review T1c3 mục 1: lệnh cho tính năng chưa model -> lỗi tiếng Việt, không trừ tiền ---
  ...["CreateGroup", "ApplyGroup", "CancelApplyGroup", "ExitGroup", "ExtendGroupBoss", "SetGroupNotice",
    "SetGroupRole", "TransferBoss",
    "Worship", "ReceiveWorship", "GetWorShipGold",
    "CreateOrder", "RechargeSuccess",
    "HeroRecall", "ResetTreasureLinneup",
    "NoEndSkipLayer", "DeleteSecret",
    "Registration", "CsRegistration", "GetGroupInfo"].map((cmd) => (
    { cmd, params: [1], errorOnly: true, note: "chưa model -> lỗi rõ ràng, không giả thành công" }
  )),
  // #182 (J118): bang chiến chưa model và listener JoinWarView/CrossJoinWarView đọc thẳng
  // `group.icon|name|id`, `.opponent.length`, `_battleData.point.point` — `{}` làm văng "Có lỗi khi hiển
  // thị dữ liệu", nên 4 lệnh này trả lỗi tiếng Việt rõ (errors.js E.unsupported), không còn READ_ONLY.
  ...["GroupFightInfo", "CsGroupFightInfo", "BattleInfo", "CsBattleInfo"].map((cmd) => (
    { cmd, params: [], errorOnly: true, note: "bang chiến chưa model -> lỗi rõ ràng, không {} gây lỗi listener" }
  )),
  // J127: Đấu Trường Giới Hạn ĐÃ model (server/limited_arena.js) — 4 lệnh dưới là phần ĐỔI STATE, kiểm
  // bằng số thật trong misc.limitedArena; 4 lệnh đọc (Info/Opponents/History/Rank) nằm trong READ_ONLY.
  { cmd: "LimitedArenaLineup", params: () => ["attack", String(laHeroId())],
    expect: { "_la_atk": 1 }, note: "lưu đội hình tấn công ⇒ misc.limitedArena.attack có tướng" },
  { cmd: "LimitedArenaBuyFights", setup: () => { handlers.LimitedArenaInfo(); S.attr.vip_lv = 2; },
    params: [], expect: { "_la_buy": 1, "attr.stone": -50 },
    note: "mua lượt đấu: trừ 50 KC (goods2 3001 dòng 1) và tăng buyCount" },
  { cmd: "LimitedArenaClearCD", setup: () => {
      handlers.LimitedArenaInfo();
      S.misc.limitedArena.lastFightTime = Math.floor(Date.now() / 1000);
    }, params: [], expect: { "_la_cd": -1, "attr.stone": -(Number(GV.ARENA_CD_COST_STONE) || 50) },
    negativeGain: ["_la_cd"], note: "xoá cooldown: trừ KC, lastFightTime về 0" },
  // J138: Boss liên server — 3 lệnh CrossBoss* (handlers/zzz_cs_boss.js). Info/Rank là lệnh đọc (nằm
  // trong READ_ONLY); Fight là phần ĐỔI STATE: trừ 1 lượt (CS_BOSS_MAX_FIGHT_COUNT) và ghi ninja đã
  // dùng vào misc.csBoss. Sát thương/hạng chốt ở bước `done` sau khi engine mô phỏng (như LimitedArenaFight).
  { cmd: "CrossBossFight", params: () => [String(firstHero()), 0], expect: { "_cb_fights": 1, "_cb_join": 1 },
    note: "vào trận boss: fightCount +1, joinHeroIds +1 ninja; sát thương chốt ở bước done" },
  { cmd: "LimitedArenaFight", setup: () => {
      handlers.LimitedArenaLineup(["attack", String(laHeroId())]);
      handlers.LimitedArenaOpponents();
      return Number(((S.misc.limitedArena || {}).foes || [])[0]) || 0;
    }, params: (fid) => [fid], expect: { "_la_fights": 1, "_la_cd": 1 },
    note: "vào trận: trừ 1 lượt đấu (fightCount +1) và đặt cooldown; hạng/lịch sử chốt ở bước done" },
  // T11d: lệnh bang hội cần "đang ở trong bang" — chưa có bang thì phải trả lỗi rõ, không giả thành công.
  { cmd: "AduitGroupApplyLog", params: [1, 1], errorOnly: true, note: "duyệt đơn khi chưa ở trong bang nào -> lỗi rõ ràng" },
];

// ---------- (b) READ_ONLY: display commands, verified below (no state change, no error) ----------
const READ_ONLY = [
  // J366: Lễ Hội Tuyết Trắng — XmasInfo chỉ TÍNH (eff), không ghi misc.xmas.
  // J404: Thiền Chakra — OnlineInfo tính bản đổi ngày trên BẢN SAO, không ghi misc.onl.
  "OnlineInfo",
  "XmasInfo", "XmasRace",   // XmasRace: BXH tuần đọc DB (async), không ghi state
  // J360: bảng quà BXH (đọc rank_rewards, không ghi gì).
  "GetLbRewardTable",
  // J127: Đấu Trường Giới Hạn — 4 lệnh đọc (ArenaLimitedView.js) + bậc quà VIP đang hiển thị.
  "LimitedArenaInfo", "LimitedArenaOpponents", "LimitedArenaHistory", "LimitedArenaRank", "LimitedArenaPlayerInfo", "VipGiftInfo",
  "ArenaFightHistory", "ArenaInfo", "ArenaRank", "BagInfo",
  "BattlePassInfo", "Beast", "BeastInfo", "BestMatchGroups", "BlackList", "ChapterCountInfo",
  "ChapterInfo", "ChatMessage", "CheckTowerTime", "Connected", "CrossArenaAllRankInfo",
  "CrossArenaFightHistory", "CrossArenaFightHistoryInfo", "CrossArenaInfo", "CrossArenaRank",
  "CrossBossInfo", "CrossBossRank", "CrossDarkArenaAllRankInfo", "CrossDarkArenaFightHistory",
  "CrossDarkArenaFightHistoryInfo", "CrossDarkArenaInfo", "CrossDarkArenaRank",
  "CrossMatcDarkhFighters", "CrossMatchArenaFighters",
  "CrossReceiceDarkArenaRecordPoint", "CrossServerStatus", "CsGetGroupFighter",
  "CsGetGroupLinuUp", "CsGetHeroLineup", "CsGroupFightHistoryInfo", "CsGroupFightHistorys",
  "CsGroupFightStatus", "CsGroupRank", "CsGroupSeasonRank", "CsOpponentInfo",
  "DailyGet", "DailyInfo", "DarkArenaFightHistory", "DarkArenaFightHistoryInfo", "DarkArenaInfo",
  "DarkArenaRank", "Equip", "Get", "GetAllEvents", "GetAllEventsProcess", "GetAllHeroStatus",
  "GetChapterPerDayCountMulti", "GetChatFightData", "GetEventProcess", "GetFaceBookUrl",
  "GetGroupFighter", "GetGroupHires", "GetGroupLinuUp", "GetGroupResource",
  "GetHeroAwakeTasks", "GetHeroLineup", "GetHeros", "GetLastDialog", "GetLastGuide",
  "GetLvRewardInfo", "GetNinjaPassData", "GetPlayerHireEx", "GetPlayerHires",
  "GetSecrets", "GetSoulShopInfo", "GetTowerLayer", "GetTreasureDropMulti",
  "GoodsInfo", "GroupApplyLogList", "GroupEventLogs", "GroupFightHistoryInfo",
  "GroupFightHistorys", "GroupFightStatus", "GroupMembers", "GroupRank",
  "GroupStatus", "GuildGrowthInfo", "HasSepcialChapterOpenInEvent",
  { cmd: "Hero", params: [Number(Object.keys(S.starterLoadout().heroes)[0])] },
  "Hero2Soul", "HireStatus", "HireStatusInfo", "Item", "Lantern", "LanternInfo",
  "LsvChatHistory", "LuckyInfo", "LuckyLogs", "MatcDarkhFighters", "MatchFighters", "MessageInfo",
  "MidnightGet", "NinjaFightInfo", "NinjaTool", "NoEndTowerInfo", "NoEndTowerRank", "OpponentInfo",
  // #46/#47: bảng xếp hạng đấu trường — đối thủ phải là fighter_id CÓ THẬT, lấy từ MatchFighters
  // (T12: NPC = 900000+hạng, id khác trả 20003). params là hàm ⇒ tính lại sau mỗi lần restore().
  { cmd: "PlayerArenaInfo", params: () => [arenaFoe(0)] },
  // J100: đối thủ Liên server — params [arena_lv, server_id, fighter_id] (CrossPKChallengeItemRender.js:66).
  // NPC hạng 9999 (900000+9999) là hạng KHÔNG do người chơi giữ ⇒ trả dòng NPC, không đổi state.
  { cmd: "CrossPlayerArenaInfo", params: [70, 1, 909999] },
  { cmd: "CrossPlayerDarkArenaInfo", params: [70, 1, 909999] },
  "PlayerAttr", "PlayerGroupInfo", "PlayerInfo",
  // Chỉ có 5 đối thủ bóng tối (800001..800005); id khác trả lỗi (không bịa dữ liệu) nên phải gọi bằng id thật.
  { cmd: "PlayerDarkArenaInfo", params: [800001] },
  "PlayerLuckyInfo", "PlayerSchoolInfo", "PlayerTowerInfo", "PlayerTreasure", "PlunderHistoryInfo",
  "PlunderHistorys", "RaidInfo", "SearchGroup", "Secret", "ServerInfo", "ShopInfo", "SignInInfo",
  "SkillUpgradeInfo", { cmd: "SkinInfo", params: [firstHero()] }, "TaskInfo", "Time",
];

// ---------- (c) EXEMPT: one line each, printed in the summary ----------
// A handler only belongs here when the command cannot be checked by a delta case: it needs a real
// battle replay, it only signs a session for a fight, or the state it moves lives inside another
// module. Commands whose feature is simply missing MUST be errorOnly cases instead (review T1c3 mục 1).
const EXEMPT = {
  // J404 Thiền Chakra (handlers/zzz_online.js): delta thời gian/quà/giới hạn kiểm ở tests/t404_online_core.js.
  OnlineTick: "chỉ cộng thời gian khi khoảng cách tick ≤ 90 s ⇒ cần đồng hồ giả; kiểm ở tests/t404_online_core.js",
  OnlineClaim: "cần đủ phút tu luyện trong ngày ⇒ cần đồng hồ giả; delta quà/Bí Ấn kiểm ở tests/t404_online_core.js",
  OnlineWeekClaim: "cần đủ ngày 90 phút trong tuần ⇒ cần đồng hồ giả; kiểm ở tests/t404_online_core.js",
  // J366 Lễ Hội Tuyết Trắng (handlers/zzz_xmas.js).
  XmasClaimDay: "xmas.enabled=0 mặc định ⇒ lệnh ghi Lễ Hội trả lỗi; delta (trừ Tất/KC/Chocolate, cấp quà, giới hạn) kiểm ở tests/t366_xmas_core.js",
  XmasClaimTask: "xmas.enabled=0 mặc định ⇒ lệnh ghi Lễ Hội trả lỗi; delta (trừ Tất/KC/Chocolate, cấp quà, giới hạn) kiểm ở tests/t366_xmas_core.js",
  XmasShopBuy: "xmas.enabled=0 mặc định ⇒ lệnh ghi Lễ Hội trả lỗi; delta (trừ Tất/KC/Chocolate, cấp quà, giới hạn) kiểm ở tests/t366_xmas_core.js",
  XmasBuyChoco: "xmas.enabled=0 mặc định ⇒ lệnh ghi Lễ Hội trả lỗi; delta (trừ Tất/KC/Chocolate, cấp quà, giới hạn) kiểm ở tests/t366_xmas_core.js",
  XmasClaimRecharge: "xmas.enabled=0 mặc định ⇒ lỗi; delta mốc Tích Nạp kiểm ở tests/t366_xmas_core.js",
  XmasClaimSpin: "xmas.enabled=0 mặc định ⇒ lệnh ghi Lễ Hội trả lỗi; delta (trừ Tất/KC/Chocolate, cấp quà, giới hạn) kiểm ở tests/t366_xmas_core.js",
  XmasRaceClaim: "xmas.enabled=0 mặc định ⇒ lệnh ghi Lễ Hội trả lỗi; delta mốc Đua Tuyết (nhận 1 lần) kiểm ở tests/t366_xmas_core.js",
  // T174: cần nhân vật tạo TRƯỚC hôm nay trong tháng (created_at từ DB) + đã điểm danh hôm nay; tài khoản mới
  // của audit luôn 0 ngày lỡ ⇒ từ chối đúng luật. Delta vàng/quà kiểm ở tests/t174_signin_makeup.js (12 ca).
  SignInMakeup: "điểm danh bù: tài khoản mới không có ngày lỡ — delta kiểm ở tests/t174_signin_makeup.js",
  // Chat (chat_store.js): hô to chỉ đẩy chữ chạy cho người đang online — không ghi state nào.
  SendLatern: "hô to = chữ chạy đẩy cho cả server (Lantern type 8), không lưu lịch sử chat",
  // Nhắn riêng: tra tên người nhận trong danh bạ tên của server; tên trống / không có -> lỗi rõ.
  GetPlayerId: "tra id người nhận theo tên (danh bạ tên server); tên trống hoặc không có -> lỗi",
  // Chỉ trả cứ điểm CÓ THẬT (mỏ của mình hoặc mỏ địch vừa tìm); id lạ thì báo lỗi thay vì bịa một
  // cứ điểm NPC mới (#57). Client chỉ gọi bằng id đã có trong danh sách (`MineralItemRender.js:391/411`).
  TreasureInfo: "chỉ trả cứ điểm có thật trong danh sách; id lạ báo lỗi (không bịa mỏ)",
  // Chốt kết quả trận do job nền (T67): thoát giữa trận ⇒ server chốt ngay; cùng nhóm với ArenaFightReport.
  ArenaFightQuit: "chốt kết quả trận do job nền (T67)",
  // Trận đấu cần replay thật (TASKS_NEXT mục 1: không giả replay) — mọi lệnh này trả lỗi.
  AfterGroupFight: "thưởng đấu nhóm: cần replay trận thật",
  CsAfterGroupFight: "thưởng đấu nhóm liên server: cần replay trận thật",
  CrossArenaFight: "trận Liên server 1v1 do client chạy (local_fight + seed, như ArenaFight #117); kết quả áp ở ArenaFightReport, params rỗng thì từ chối",
  CrossDarkArenaFight: "trận Liên server 7v7 do client chạy (local_fight + seed); kết quả áp ở ArenaFightReport, params rỗng thì từ chối",
  // J64 (#139): trận 3 ván do CHÍNH CLIENT chạy (local_fight + 3 seed, như ArenaFight #117); kết quả
  // áp ở ArenaFightReport. Gọi với params rỗng (như phép kiểm EXEMPT) thì từ chối — không tiêu lượt.
  DarkArenaFight: "trận Lôi Đài 3 ván do client chạy (local_fight + 3 seed); kết quả áp ở ArenaFightReport, params rỗng thì từ chối",
  RaidCreate: "RAID: cần replay trận thật",
  RaidJoin: "RAID: cần replay trận thật",
  RaidLeave: "RAID: cần replay trận thật",
  RaidReplay: "RAID: cần replay trận thật (ERROR_REPLAYDATA)",
  RaidSelect: "RAID: cần replay trận thật",
  RaidStart: "RAID: cần replay trận thật (ERROR_REPLAYDATA)",
  // Tiến trình chỉ đổi bộ đếm nằm trong module, thưởng trao ở lệnh mở rương.
  AfterNinjaFight: "chỉ mở wave kế (bộ đếm module); thưởng ở OpenNinjaFightBox",
  AfterNoEndTowerFight: "chỉ tăng tầng (bộ đếm module); thưởng ở OpenNoEndTowerBox",
  AfterTowerFight: "chỉ tăng tầng (bộ đếm module); thưởng ở OpenTowerBox",
  AfterTaskFight: "chỉ ký phiên nhiệm vụ (bộ đếm module); thưởng ở TaskSweep/Award",
  BeforeFight: "chuẩn bị trận: kiểm thể lực + trả thông tin ải, thể lực trừ ở AfterFight",
  BeforeSpecialFight: "chuẩn bị trận đặc biệt: như BeforeFight",
  BeforeNinjaFight: "chuẩn bị trận chiến dịch: chỉ ký phiên",
  BeforeNoEndTowerFight: "chuẩn bị trận vô hạn: chỉ ký phiên",
  BeforePlunderTreasure: "chuẩn bị cướp kho báu: chỉ ký phiên",
  BeforeSchoolFight: "chuẩn bị trận học viện: chỉ ký phiên",
  BeforeTaskFight: "chuẩn bị trận nhiệm vụ: chỉ ký phiên",
  BeforeTowerFight: "chuẩn bị trận tháp: chỉ ký phiên",
  // Việc đổi nằm trong module khác (không có trong snapshot) hoặc là bản ghi danh sách, không phải
  // con số người chơi thấy — NOOP_OK bên dưới ghi rõ lý do cho từng lệnh.
  DugTreasure: "đặt kho báu: tạo bản ghi mỏ trong module zz_modes (danh sách, không phải con số)",
  Set: "lệnh Set chung của client (cài đặt), mock không lưu cài đặt",
  SetLastDialog: "lưu hội thoại đã xem: bộ đếm trong module, không hiện trên UI",
  SetLastGuide: "lưu bước hướng dẫn: bộ đếm trong module z_seed_rest",
  GenerateAwakeTask: "chọn nhiệm vụ thức tỉnh trong module zzz_tasks (không đổi con số nào)",
  SetNinjaFightDifficult: "đổi độ khó chiến dịch: reset wave (bộ đếm module zz_modes)",
  ResetNinjaFight: "reset tiến trình chiến dịch (state trong module zz_modes)",
  ResetTower: "reset tiến trình tháp (state trong module zz_modes)",
  ResetTowerEx: "reset tiến trình tháp vô hạn (state trong module zz_modes)",
  GuildSkillUpgrade: "nâng kỹ năng bang: trả bằng quỹ bang (state trong module z_seed_guild)",
  BattlePassRedeem: "đổi XP battle pass (state trong module z_seed_battlepass)",
  ReviceTreasure: "nhận kho báu phải chờ khai thác xong (DIG_SECONDS), audit không chờ được",
  addSkillPoints: "lệnh nội bộ cấp điểm kỹ năng (BuyGoods2 9101 gọi), không phải lệnh client gửi",
  // Trại lính cho thuê (#135): state nằm trong kho CHUNG của bang (guild_store.js `g.hires`), và
  // RemoveHire trả vàng công (số vàng chỉ có sau khi phái lính ≥ 30 phút) — luồng thật kiểm trong
  // tests/t15c_hire_busy.js. Gọi với params rỗng thì cả hai trả lỗi "chưa ở trong bang".
  SetHire: { params: [], reason: "phái lính cho thuê: ghi vào kho bang (guild_store), cần bang + ninja" },
  RemoveHire: { params: [], reason: "gọi lính về đội: trả vàng công tích luỹ (cần lính đã phái ≥ 30 phút)" },
  // Hồ sơ người chơi khác (bấm tên trong chat): mock chỉ có state của CHÍNH nhân vật đang chơi, id khác
  // trả lỗi tiếng Việt thay vì bịa hồ sơ "admin" cấp 50/VIP 15 (T4c: bỏ dữ liệu mồi).
  GetPlayerInfo: { params: [1], reason: "chỉ trả hồ sơ của chính nhân vật đang chơi; mock không có người chơi khác nên id khác trả lỗi" },
};

// EXEMPT handlers that may answer success while the snapshot sees no change, with the reason why a
// no-op is right here. Anything else that answers success without moving a number is the silent
// failure of work/tools/dsh/LESSONS.md and FAILs the audit (review T1c3 mục 2).
const NOOP_OK = {
  SendLatern: "chỉ đẩy gói Lantern cho người đang online (tests/t11g_chat.js kiểm người khác nhận được)",
  ArenaFightQuit: "thoát giữa trận PvP: chỉ chốt job nền (kết quả đã áp ở ArenaFightReport), không đổi số khi gọi không tham số (T67)",
  AfterNinjaFight: "chỉ mở wave kế trong module zz_modes",
  AfterNoEndTowerFight: "chỉ tăng tầng trong module zz_modes",
  AfterTowerFight: "chỉ tăng tầng trong module zz_modes",
  AfterTaskFight: "chỉ ký phiên nhiệm vụ trong module",
  AfterGroupFight: "trả bản ghi replay rỗng để client hiện ERROR_REPLAYDATA; server không giả trận",
  GenerateAwakeTask: "chọn nhiệm vụ thức tỉnh trong module zzz_tasks (không đổi con số nào)",
  BeforeFight: "chỉ ký phiên (thể lực trừ ở AfterFight)",
  BeforeSpecialFight: "chỉ ký phiên",
  BeforeNinjaFight: "chỉ ký phiên",
  BeforeNoEndTowerFight: "chỉ ký phiên",
  BeforePlunderTreasure: "chỉ ký phiên",
  BeforeSchoolFight: "chỉ ký phiên",
  BeforeTaskFight: "chỉ ký phiên",
  BeforeTowerFight: "chỉ ký phiên",
  DugTreasure: "bản ghi mỏ nằm trong module zz_modes",
  Set: "cài đặt phía client",
  SetLastDialog: "bộ đếm hội thoại trong module",
  SetLastGuide: "bước hướng dẫn trong state.guide",
  SetNinjaFightDifficult: "wave trong module zz_modes",
  ResetNinjaFight: "tiến trình trong module zz_modes",
  ResetTower: "tiến trình trong module zz_modes",
  ResetTowerEx: "tiến trình trong module zz_modes",
  GuildSkillUpgrade: "quỹ bang trong module z_seed_guild",
  BattlePassRedeem: "state battle pass trong module z_seed_battlepass",
  addSkillPoints: "điểm kỹ năng trong module",
  RaidCreate: "phòng RAID trong module z_seed_raid",
  RaidJoin: "phòng RAID trong module z_seed_raid",
  RaidLeave: "phòng RAID trong module z_seed_raid",
  RaidSelect: "phòng RAID trong module z_seed_raid",
};

// A READ_ONLY handler must not call a state-changing helper: otherwise the "no state change" check
// would only be measuring a handler that silently forgot to change anything.
const MUTATOR = /(^|[^.\w])(addItem|addEquip|addTool|addHero|addTeamExp|addHeroExp|grant|grantAll|charge|pushHero)\s*\(|S\.push\(/;

// isolation_audit.js reuses the case list and the display commands (same params, same handler table).
if (require.main !== module) { module.exports = process.env.DELTA_AUDIT_EXPORT ? { CASES, READ_ONLY, snap, restore, diff, handlers, S } : { CASES, READ_ONLY }; return; } // T262: DELTA_AUDIT_EXPORT cho consume_audit.js

// ---------- run ----------
const fails = [];
// T262: consume_audit.js dùng lại CASES/snap/restore (không chạy phần kiểm của file này).
const fail = (msg) => { fails.push(msg); console.log("FAIL  " + msg); };

// coverage: exactly one group per effective handler
const caseCmds = new Set(CASES.map((c) => c.cmd));
// HỢP ĐỒNG: một entry READ_ONLY có thể có `params` là MẢNG hoặc HÀM. Hàm được gọi lại sau mỗi
// `restore()` (cần cho lệnh phụ thuộc state vừa khôi phục, vd PlayerArenaInfo lấy đối thủ từ
// MatchFighters). Mọi nơi TIÊU THỤ `READ_ONLY` (new_account_audit, isolation_audit) phải gọi hàm —
// nếu không, params bị JSON bỏ qua/Number(NaN) và phép kiểm lặng lẽ kiểm nhánh lỗi.
const roName = (e) => (typeof e === "string" ? e : e.cmd);
const roParams = (e) => (typeof e === "string" ? undefined : e.params);
const roSet = new Set(READ_ONLY.map(roName));
const exSet = new Set(Object.keys(EXEMPT));
// --only <Prefix>: chỉ kiểm lệnh tên bắt đầu bằng Prefix (vd --only Xmas) — bỏ qua mọi nhóm/case khác (không sửa 63 lệnh cũ).
const onlyIdx = process.argv.indexOf("--only"), ONLY = onlyIdx > 0 ? String(process.argv[onlyIdx + 1] || "") : "";
if (ONLY) {
  const keep = (n) => String(n).startsWith(ONLY), nm = (e) => (typeof e === "string" ? e : e.cmd);
  for (let k = CASES.length - 1; k >= 0; k--) if (!keep(CASES[k].cmd)) CASES.splice(k, 1);
  for (let k = READ_ONLY.length - 1; k >= 0; k--) if (!keep(nm(READ_ONLY[k]))) READ_ONLY.splice(k, 1);
  for (const k of Object.keys(EXEMPT)) if (!keep(k)) delete EXEMPT[k];
  for (const k of Object.keys(NOOP_OK)) if (!keep(k)) delete NOOP_OK[k];
  console.log("--only " + ONLY + ": " + CASES.length + " case, " + READ_ONLY.length + " READ_ONLY (" + READ_ONLY.map(nm).join(",") + "), " + Object.keys(EXEMPT).length + " EXEMPT (" + Object.keys(EXEMPT).join(",") + ")");
}
const all = Object.keys(handlers).sort().filter((n) => !ONLY || n.startsWith(ONLY));
for (const name of all) {
  const n = (caseCmds.has(name) ? 1 : 0) + (roSet.has(name) ? 1 : 0) + (exSet.has(name) ? 1 : 0);
  if (n === 0) fail(name + " — không thuộc nhóm nào (thêm case, READ_ONLY hoặc EXEMPT kèm lý do)");
  else if (n > 1) fail(name + " — nằm ở nhiều nhóm");
}
for (const c of CASES) if (!handlers[c.cmd]) fail(c.cmd + " — case cho lệnh không tồn tại");
for (const n of roSet) if (!handlers[n]) fail(n + " — READ_ONLY cho lệnh không tồn tại");
for (const n of Object.keys(EXEMPT)) if (!handlers[n]) fail(n + " — EXEMPT cho lệnh không tồn tại");
for (const n of Object.keys(EXEMPT)) if (!EXEMPT[n]) fail(n + " — EXEMPT thiếu lý do");

// (a) cases
let cPass = 0;
const skipKeys = new Set();
for (const c of CASES) {
  const name = c.cmd + " " + JSON.stringify(typeof c.params === "function" ? "(auto)" : c.params);
  if (c.skip) { console.log("SKIP  " + name + "  — " + c.skip); skipKeys.add(c.cmd); continue; }
  if (!handlers[c.cmd]) { fail(name + " — không có handler"); continue; }
  restore();
  const setupValue = c.setup ? c.setup() : undefined;
  const before = snap();
  let reply, thrown = null;
  try { reply = handlers[c.cmd](typeof c.params === "function" ? c.params(setupValue) : c.params); }
  catch (e) { thrown = (e && e.message) || String(e); }
  const after = snap();
  const d = diff(before, after);
  const isErr = !!thrown || !!(reply && (reply.error || reply.err_code));
  const gain = (keys) => Object.values(d).some((v) => v > 0) || (keys || []).some((k) => (d[k] || 0) < 0);
  let problem = thrown ? "handler throw: " + thrown : null;
  if (!problem) {
    if (isErr && Object.keys(d).length) problem = "trả lỗi nhưng state vẫn đổi: " + JSON.stringify(d);
    else if (c.errorOnly && !isErr) problem = "đáng lẽ phải trả lỗi nhưng lại thành công";
    else if (isErr && !c.errorOnly) problem = "case kỳ vọng thành công nhưng handler trả lỗi: " + JSON.stringify(reply && (reply.error || reply.err_code));
    else if (!isErr && !Object.keys(d).length) problem = "no-op: trả thành công mà không đổi gì";
    else if (!isErr && !c.anyGain && !c.random && !c.chargeOnly && !c.expect) problem = "thiếu kỳ vọng cho case này";
    else if (!isErr && !c.random && !c.chargeOnly) {
      const vals = Object.values(d);
      if (vals.every((v) => v < 0) && !gain(c.negativeGain)) problem = "charge-only: chỉ trừ, không cộng gì (" + JSON.stringify(d) + ")";
      if (!problem && c.anyGain && !gain(c.negativeGain)) problem = "không có gì được cộng thêm (" + JSON.stringify(d) + ")";
    }
    if (!problem && c.expect) {
      const exp = typeof c.expect === "function" ? c.expect(setupValue) : c.expect;
      for (const [k, v] of Object.entries(exp)) {
        if (typeof v !== "number") continue;
        if ((d[k] || 0) !== v) { problem = "sai lượng: " + k + " đổi " + (d[k] || 0) + ", config kỳ vọng " + v; break; }
      }
    }
  }
  if (problem) fail(name + "  — " + problem + (c.note ? "  [" + c.note + "]" : ""));
  else { cPass++; console.log("PASS  " + name + "  " + Object.entries(d).slice(0, 4).map(([k, v]) => k + " " + (v > 0 ? "+" : "") + v).join(", ")); }
}
restore();

// (b) READ_ONLY verification: no state change and no error, with an empty param list and undefined
let roPass = 0;
for (const entry of READ_ONLY) {
  const name = roName(entry);
  const src = String(handlers[name]);
  if (MUTATOR.test(src)) { fail(name + " — nằm trong READ_ONLY nhưng gọi helper đổi state"); continue; }
  let ok = true;
  const roP = roParams(entry);
  const paramSets = roP ? [roP] : [undefined, []];
  for (const raw of paramSets) {
    restore();
    const params = typeof raw === "function" ? raw() : raw;
    const before = snap();
    let reply, thrown = null;
    try { reply = handlers[name](params); } catch (e) { thrown = (e && e.message) || String(e); }
    const d = diff(before, snap());
    if (thrown) { fail(name + " — throw khi gọi với params rỗng: " + thrown); ok = false; break; }
    if (reply && (reply.error || reply.err_code)) { fail(name + " — READ_ONLY mà trả lỗi: " + JSON.stringify(reply.error || reply.err_code)); ok = false; break; }
    if (Object.keys(d).length) { fail(name + " — READ_ONLY nhưng đổi state: " + JSON.stringify(d).slice(0, 160)); ok = false; break; }
  }
  if (ok) roPass++;
}
restore();

// (c) EXEMPT verification (review T1c3 mục 2): every EXEMPT handler is called once with its params.
// It must answer an error (honest refusal) or move the state. Success with no change is only accepted
// for NOOP_OK entries; a reason admitting the feature is missing ("chưa model ...") is refused outright,
// because such a command has to be an errorOnly case that the audit really calls.
const MISSING = /chưa model|chưa lưu|chưa có cổng/;
let exPass = 0;
const noopSeen = [];
for (const [name, entry] of Object.entries(EXEMPT)) {
  const reason = typeof entry === "string" ? entry : entry.reason;
  const params = typeof entry === "string" ? undefined : entry.params;
  if (MISSING.test(reason)) { fail(name + " — lý do nói tính năng chưa có (" + reason + "): phải là case errorOnly"); continue; }
  restore();
  const before = snap();
  let reply, thrown = null;
  try { reply = handlers[name](params); } catch (e) { thrown = (e && e.message) || String(e); }
  const changed = Object.keys(diff(before, snap())).length > 0;
  if (thrown) { fail(name + " — EXEMPT mà throw khi gọi với params hợp lệ: " + thrown); continue; }
  if (reply && (reply.error || reply.err_code)) { exPass++; continue; }
  if (changed) { exPass++; continue; }
  noopSeen.push(name);
  if (!NOOP_OK[name]) { fail(name + " — trả thành công mà không đổi gì (giả thành công) và không có lý do no-op: " + reason); continue; }
  exPass++;
}
for (const n of Object.keys(NOOP_OK)) if (!EXEMPT[n]) fail(n + " — có trong NOOP_OK nhưng không còn là EXEMPT");
restore();

// ---------- group table ----------
console.log("");
console.log("===== NHÓM HANDLER (bắt buộc: mỗi handler đúng 1 nhóm) =====");
console.log("(a) có case kiểm delta theo config : " + caseCmds.size);
console.log("(b) READ_ONLY (tự kiểm không đổi)  : " + roSet.size + "  (đã kiểm " + roPass + "/" + roSet.size + " đạt)");
console.log("(c) EXEMPT kèm lý do              : " + exSet.size + "  (đã gọi " + exPass + "/" + exSet.size + " đạt, " + noopSeen.length + " no-op có lý do trong NOOP_OK)");
console.log("tổng handler hiệu lực             : " + all.length + "  (a+b+c = " + (caseCmds.size + roSet.size + exSet.size) + ")");
const extra = [...caseCmds].filter((n) => !handlers[n]);
if (extra.length) console.log("case thừa (không có handler): " + extra.join(", "));

console.log("");
console.log("delta_audit: " + cPass + "/" + CASES.length + " case PASS, " + roPass + "/" + roSet.size + " READ_ONLY PASS, " + exPass + "/" + exSet.size + " EXEMPT PASS, " + all.length + " handler phủ " + (fails.length ? "KHÔNG đủ" : "đủ"));
if (fails.length) { console.log("FAIL chi tiết:\n- " + fails.join("\n- ")); process.exit(1); }
console.log("KẾT QUẢ: PASS");
process.exit(0);
