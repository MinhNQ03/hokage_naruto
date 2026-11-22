// Loại lỗi "dữ liệu mồi/seed của mock cũ còn sót": tài khoản MỚI có sẵn thứ mà game thật không cho
// (Vĩ thú mở sẵn cho Naruto, đội hình thủ toàn ninja cấp 100, ải đã 3 sao, "đã nạp" từ hôm qua, ...).
//
// Cách kiểm (tự liệt kê, không danh sách tự chọn): lấy MỌI lệnh đọc trạng thái = READ_ONLY của
// tools/delta_audit.js + mọi handler tên `Get*`/`*Info`/`*List` trong server/rpc_handlers.js. Mỗi lệnh
// phải nằm trong đúng một nhóm: RULES (có kỳ vọng cụ thể) hoặc NOT_OWN (dữ liệu NPC/cấu hình/server,
// kèm lý do). Lệnh chưa phân loại = FAIL, để lệnh đọc mới không lọt.
//
// Kỳ vọng của tài khoản mới lấy từ work/docs/game_spec/account.md + beast.md và oracle.newAccountState()
// (một nguồn: server/data/starter.json + global_var), không chép số vào đây.
//
//   MOCK_PORT=8910 node work/tools/new_account_audit.js
// Exit code: 0 = tài khoản mới sạch, 1 = có seed/khác kỳ vọng.
const path = require("path");
const WebSocket = require(path.join(__dirname, "../server/node_modules/ws"));
const oracle = require(path.join(__dirname, "spec/oracle.js"));
const rpc = require(path.join(__dirname, "delta_audit"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const CONF = require(path.join(__dirname, "../decoded/res_vn/res/ConfigData.json"));
const ACC = "t4c_new_" + String(Date.now()).slice(-7);
const PASSWORD = "123456";

const fails = [];
const fail = (m) => { fails.push(m); console.log("FAIL " + m); };
const ok = (m) => console.log("ok   " + m);
const eqJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function auth(api, body) {
  return fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }).then((r) => r.json());
}

async function connect() {
  const [uid, sess] = await auth("signup", [ACC, PASSWORD]);
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/rpc`);
  const waiting = {};
  ws.on("message", (raw) => {
    const pkg = JSON.parse(raw.toString());
    if (pkg.push) return;
    if (waiting[pkg.func_name]) { const fn = waiting[pkg.func_name]; delete waiting[pkg.func_name]; fn(pkg); }
  });
  await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); });
  const send = (name, params = []) => new Promise((res) => {
    const t = setTimeout(() => { delete waiting[name]; res({ func_name: name, timeout: true }); }, 10000);
    waiting[name] = (p) => { clearTimeout(t); res(p); };
    ws.send(JSON.stringify({ func_name: name, params }));
  });
  const login = await send("Login", [uid, sess, 0]);
  if (login.error) throw new Error("Login lỗi: " + JSON.stringify(login.error));
  const me = Number((login.data && (login.data.player_id || (login.data.player && login.data.player.id))) || 0);
  return { ws, send, me, uid, sess };
}

// ------------------------------------------------------------------ kỳ vọng
const NEW = oracle.newAccountState();
const HERO_Q = {}; // hero_id -> [quality...] (bảng hero_quality)
for (const r of CONF.hero_quality) (HERO_Q[r.hero_id] = HERO_Q[r.hero_id] || []).push(Number(r.quality));
const capOf = (r) => (Number(r.vip_lv) >= 5 ? 50 + Number(r.vip_lv) - 5 : 10);

const asPairs = (bag) => { // BagInfo: {0:{item_id|equip_id, amount}} -> {id: amount}
  const out = {};
  for (const row of Object.values(bag || {})) {
    const id = Number((row || {}).item_id || (row || {}).equip_id);
    if (id) out[id] = Number(row.amount) || 0;
  }
  return out;
};
const SCHOOL_IDS = new Set(CONF.school.map((r) => Number(r.id)));
const emptyObj = (v) => !v || (typeof v === "object" && Object.keys(v).length === 0);
const emptyArr = (v) => !v || (Array.isArray(v) ? v.length === 0 : Object.keys(v).length === 0);
// Chiến lực client tính cho MỘT ninja (Hero.getPower): hp*0.1 + atk*0.6 + def*0.3 + mp*0.6 + mp_def*0.3
// + cri*25 + mp_cri*25 + 4×Σ cấp kỹ năng MỞ (`Hero.getAllSKillLevel`: chỉ kỹ năng đã mở, `config.quality`
// khác 0; cấp lấy max(skill_i, skill_i+5) theo `initMaxSkills`; thiên phú 11/12 chỉ tính kỹ năng ĐANG
// CHỌN `sel_tf_skill`, mặc định `skill_12` — `initTFSkill`). Trang bị/ngọc/bí kíp của tài khoản mới = 0.
const HERO_CFG = {};
for (const r of CONF.hero) HERO_CFG[Number(r.id)] = r;
const SKILL_CFG = {};
for (const r of CONF.skill) SKILL_CFG[Number(r.id)] = r;
const heroPower = (h) => {
  const cfg = HERO_CFG[Number(h.hero_id)] || {};
  let skill = 0;
  for (let i = 1; i <= 5; i++) {
    const sc = SKILL_CFG[Number(cfg["skill_id_" + i])];
    if (!sc) continue;
    const lv = Math.max(Number(h["skill_" + i + "_lv"]) || 0, Number(h["skill_" + (i + 5) + "_lv"]) || 0);
    if (lv > 0 && Number(sc.quality) !== 0) skill += lv;
  }
  const sid11 = Number(cfg.skill_id_11) || 0;
  if (sid11) {
    const use11 = Number(h.sel_tf_skill) === sid11;
    skill += Number(h[use11 ? "skill_11_lv" : "skill_12_lv"]) || 0;
  }
  return Math.floor((h.hp || 0) * 0.1 + (h.atk || 0) * 0.6 + (h.def || 0) * 0.3 + (h.mp || 0) * 0.6
    + (h.mp_def || 0) * 0.3 + (h.cri || 0) * 25 + (h.mp_cri || 0) * 25 + skill * 4);
};
const heroIdsIn = (json) => {
  try { return (JSON.parse(json || "[]") || []).map((x) => Number(x.hero_id)); } catch (e) { return ["JSON hỏng: " + String(json).slice(0, 40)]; }
};

// ------------------------------------------------------------------ RULES: state của CHÍNH tài khoản
// Một record ninja của tài khoản mới: Lv.1, exp 0, quality thấp nhất trong hero_quality, không mặc gì,
// không ninja tool, Bát Môn 0, chưa thức tỉnh, kỹ năng 2..12 = 0. Dùng chung cho GetHeros (mọi ninja) và
// Hero [id] (gọi riêng từng ninja — nhánh đọc cần tham số, seed ở đó sẽ lọt nếu chỉ gọi với []).
function heroBad(h) {
  const id = Number(h.hero_id) || 0;
  const q = Math.min(...(HERO_Q[id] || [1]));
  const bad = [];
  if (Number(h.lv) !== 1) bad.push(`${id}.lv=${h.lv} (kỳ vọng 1)`);
  if (Number(h.exp) !== 0) bad.push(`${id}.exp=${h.exp} (kỳ vọng 0)`);
  if (Number(h.quality) !== q) bad.push(`${id}.quality=${h.quality} (kỳ vọng ${q})`);
  if (Number(h.has_awake)) bad.push(`${id}.has_awake=${h.has_awake} (kỳ vọng 0)`);
  if (Number(h.bagate_level)) bad.push(`${id}.bagate_level=${h.bagate_level} (Bát Môn kỳ vọng 0)`);
  for (let i = 1; i <= 6; i++) {
    if (Number(h["equip_" + i])) bad.push(`${id}.equip_${i}=${h["equip_" + i]} (chưa mặc gì)`);
    if (Number(h["ninja_tool_" + i])) bad.push(`${id}.ninja_tool_${i}=${h["ninja_tool_" + i]} (chưa có ninja tool)`);
  }
  // hero_growth.md mục "Kỳ vọng cho tài khoản mới": ninja Lv.1 có ĐÚNG 1 kỹ năng (skill 1, Lv.1), 2..12 = 0.
  if (Number(h.skill_1_lv) !== 1) bad.push(`${id}.skill_1_lv=${h.skill_1_lv} (kỳ vọng 1)`);
  for (let i = 2; i <= 12; i++) if (Number(h["skill_" + i + "_lv"])) bad.push(`${id}.skill_${i}_lv=${h["skill_" + i + "_lv"]} (kỳ vọng 0)`);
  return bad;
}

// Mỗi hàm trả về danh sách lỗi (rỗng = đạt). ctx = { me, heroes, attr }.
const RULES = {
  // J366: tài khoản mới + Lễ Hội tắt (mặc định) ⇒ chỉ {phase:"off"}; bật thì chưa nhận ô/nhiệm vụ/mốc nào.
  XmasInfo: (d) => {
    if (d.phase === "off") return [];
    const bad = [];
    for (const c of d.calendar || []) if (c.state === 2) bad.push(`ô lịch ${c.day} đã nhận`);
    for (const t of d.tasks || []) if (t.state === 2) bad.push(`nhiệm vụ ${t.id} đã nhận`);
    if (Number(d.earned) || Number((d.wheel || {}).spins)) bad.push(`earned=${d.earned} spins=${(d.wheel || {}).spins}`);
    for (const w of ((d.race_me || {}).weeks) || []) if (Number(w.spins) || (w.ms || []).some((m) => m.state)) bad.push(`Đua Tuyết tuần ${w.key} đã có điểm/mốc`);
    return bad;
  },
  PlayerInfo: (d, ctx) => {
    const a = d.player_attr || {};
    const want = {
      team_name: "", team_lv: NEW.team_lv, team_exp: NEW.team_exp, vip_lv: NEW.vip_lv, vip_exp: NEW.vip_exp,
      gold: NEW.gold, stone: NEW.stone, sp: NEW.sp, icon: oracle.STARTER_HEROES[0],
      arena_point: 0, group_point: 0, cs_group_point: 0, ninja_point: 0, dark_arena_point: 0, cs_dark_arena_point: 0,
      had_recharge_gift: 0, card_time: 0, is_card_forever: 0,
    };
    const bad = [];
    for (const [k, v] of Object.entries(want)) if (!eqJson(a[k], v)) bad.push(`player_attr.${k}=${JSON.stringify(a[k])} (kỳ vọng ${JSON.stringify(v)})`);
    ctx.attr = a;
    return bad;
  },
  BagInfo: (d) => {
    const bad = [];
    if (!eqJson(asPairs(d.items), NEW.items)) bad.push("items=" + JSON.stringify(asPairs(d.items)) + " (kỳ vọng " + JSON.stringify(NEW.items) + ")");
    if (!eqJson(asPairs(d.equip), NEW.equips)) bad.push("equip=" + JSON.stringify(asPairs(d.equip)) + " (kỳ vọng " + JSON.stringify(NEW.equips) + ")");
    if (!emptyObj(d.ninja_tools)) bad.push("ninja_tools=" + JSON.stringify(d.ninja_tools) + " (kỳ vọng rỗng)");
    return bad;
  },
  GetHeros: (d, ctx) => {
    const bad = [];
    const heroes = d.heros || {};
    const ids = Object.keys(heroes).map(Number).sort((a, b) => a - b);
    const want = oracle.STARTER_HEROES.slice().sort((a, b) => a - b);
    if (!eqJson(ids, want)) bad.push("danh sách ninja=" + JSON.stringify(ids) + " (kỳ vọng " + JSON.stringify(want) + ")");
    for (const id of ids) bad.push(...heroBad(heroes[id] || {}));
    ctx.heroes = heroes;
    return bad;
  },
  // J138: Boss liên server (server/cs_boss.js) — tài khoản mới CHƯA đánh trận nào: 0 lượt đã dùng,
  // chưa có sát thương, chưa dùng ninja nào, chưa có hạng; dải cấp kẹp lên mốc mở (CS_ARENA_OPEN_LV
  // = 70) và server luôn trả ĐỦ 9 dải (CrossBossMainView.js:113). Nội dung từng dải phụ thuộc người
  // chơi khác nên KHÔNG kiểm ở đây (CrossBossRank nằm trong NOT_OWN).
  CrossBossInfo: (d) => {
    const bad = [];
    if (Number(d.fightCount)) bad.push("fightCount=" + d.fightCount + " (kỳ vọng 0)");
    if (Number(d.total_damage) !== -1) bad.push("total_damage=" + d.total_damage + " (kỳ vọng -1)");
    if (String(d.join_hero_ids === undefined || d.join_hero_ids === null ? "" : d.join_hero_ids) !== "") {
      bad.push("join_hero_ids=" + JSON.stringify(d.join_hero_ids) + " (kỳ vọng rỗng)");
    }
    if (Number(d.rank) !== -1) bad.push("rank=" + d.rank + " (kỳ vọng -1)");
    if (Number(d.boss_lv) !== 70) bad.push("boss_lv=" + d.boss_lv + " (kỳ vọng 70)");
    const n = Object.keys(d.all_ranks || {}).length;
    if (n !== 9) bad.push("all_ranks có " + n + " dải (kỳ vọng 9)");
    return bad;
  },
  // Vĩ thú: tài khoản mới KHÔNG có con nào (beast.md: mở bằng 20/40/…/180 hồn của chính ninja).
  BeastInfo: (d) => (emptyObj(d.Beasts) ? [] : ["Beasts=" + JSON.stringify(d.Beasts).slice(0, 300) + " (kỳ vọng rỗng)"]),
  Beast: (d) => (emptyArr(d.beast) ? [] : ["beast=" + JSON.stringify(d.beast).slice(0, 300) + " (kỳ vọng rỗng)"]),
  GetSecrets: (d) => (emptyArr(d.secrets) ? [] : ["secrets=" + JSON.stringify(d.secrets).slice(0, 200)]),
  Secret: (d) => (emptyObj(d.secret) ? [] : ["secret=" + JSON.stringify(d.secret).slice(0, 200)]),
  NinjaTool: (d) => (Number((d.ninja_tool || {}).ninja_tool_id) ? ["ninja_tool=" + JSON.stringify(d.ninja_tool)] : []),
  Item: (d) => (Number((d.item || {}).item_id) ? ["item=" + JSON.stringify(d.item)] : []),
  Equip: (d) => (Number((d.equip || {}).equip_id) ? ["equip=" + JSON.stringify(d.equip)] : []),
  Hero2Soul: (d) => (Number(d.heroId) ? ["heroId=" + d.heroId + " (chưa có hồn)"] : []),
  // #26: tài khoản mới có ĐÚNG MỘT thư tân thủ (loại 3 = hệ thống, KHÔNG có quà/rương). Quà khởi đầu
  // đến từ `global_var.INIT_*` + starter.json, không phải từ thư (account.md mục 4: config không có
  // bảng thư); gửi trùng hay numbering ActiveItem cũ ("ninja id 0 ×1.000.000") đều là lỗi.
  MessageInfo: (d) => {
    const list = (d && d.messages) || [];
    const bad = [];
    if (list.length !== 1) bad.push("messages=" + JSON.stringify(list).slice(0, 300) + " (kỳ vọng đúng 1 thư tân thủ)");
    for (const m of list) {
      let p = {};
      try { p = JSON.parse(m.params || "{}"); } catch (e) { p = {}; }
      if (p.kind !== "newbie") bad.push("thư lạ (không phải thư tân thủ): " + JSON.stringify(m).slice(0, 200));
      if (Number(m.box_id)) bad.push("thư tân thủ có rương quà box_id=" + m.box_id);
      if (m.has_read) bad.push("thư tân thủ đã 'đã đọc' ngay khi vào");
    }
    return bad;
  },
  BlackList: (d) => (emptyArr(d.blacks) ? [] : ["blacks=" + JSON.stringify(d.blacks).slice(0, 200)]),
  GetPlayerHires: (d) => (emptyArr(d.hires) ? [] : ["hires=" + JSON.stringify(d.hires).slice(0, 200)]),
  GetGroupHires: (d) => (emptyArr(d.hires) ? [] : ["hires=" + JSON.stringify(d.hires).slice(0, 200)]),
  GetPlayerHireEx: (d) => (emptyArr(d.hires) ? [] : ["hires=" + JSON.stringify(d.hires).slice(0, 200)]),
  HireStatus: (d) => (Number(d.hireStatus) ? ["hireStatus=" + d.hireStatus] : []),
  HireStatusInfo: (d) => (Number(d.hireStatus) ? ["hireStatus=" + d.hireStatus] : []),
  // Bang hội: chưa có bang ⇒ cả hai field null, không phải object rỗng (#80) và không có thành viên.
  PlayerGroupInfo: (d) => {
    const bad = [];
    if (d.group) bad.push("group=" + JSON.stringify(d.group) + " (chưa có bang, kỳ vọng null)");
    if (d.playerGroup) bad.push("playerGroup=" + JSON.stringify(d.playerGroup) + " (chưa có bang, kỳ vọng null)");
    return bad;
  },
  GroupMembers: (d) => (emptyArr(d.members) ? [] : ["members=" + JSON.stringify(d.members).slice(0, 200)]),
  // Ải: chưa đánh ải nào ⇒ không dòng nào có sao (kỳ vọng star = 0, không phải "đã 3 sao").
  ChapterInfo: (d) => {
    const bad = [];
    for (const [mode, list] of Object.entries(d.chapters || {})) {
      for (const row of list || []) {
        if (Number(row.star) > 0) bad.push(`chapters[${mode}] ${row.chapter_id} star=${row.star} (chưa đánh ải nào)`);
      }
    }
    return bad;
  },
  ChapterCountInfo: (d) => (Number(d.todayCount) ? ["todayCount=" + d.todayCount] : []),
  PlayerTowerInfo: (d) => (Number((d.tower || {}).cur_layer) !== 1 ? ["tower.cur_layer=" + (d.tower || {}).cur_layer + " (kỳ vọng 1)"] : []),
  NoEndTowerInfo: (d) => (Number(d.layer) ? ["layer=" + d.layer + " (chưa leo tháp vô hạn)"] : []),
  // `rank` là OBJECT PkVo của CHÍNH người chơi (PkView.js:68 `new PkVo(data.rank)`) — bug #46 sửa ở
  // T11C; luật cũ đòi một con số nên báo FAIL sai. Nay kiểm: là PkVo của mình, hạng > 0 (bảng xếp hạng
  // của mock có 5 NPC + người chơi), chưa đánh trận nào.
  ArenaInfo: (d, ctx) => {
    const bad = [];
    if (Number(d.fightCount)) bad.push("fightCount=" + d.fightCount + " (chưa đánh trận nào)");
    const rank = d.rank;
    if (!rank || typeof rank !== "object") bad.push("rank=" + JSON.stringify(rank) + " (client dựng new PkVo(data.rank) — phải là object)");
    else {
      if (!(Number(rank.rank) > 0)) bad.push("rank.rank=" + rank.rank + " (bảng xếp hạng của mock có 5 NPC + người chơi)");
      if (Number(rank.fighter_id) !== Number(ctx.me)) bad.push("rank.fighter_id=" + rank.fighter_id + " (phải là chính mình: " + ctx.me + ")");
    }
    return bad;
  },
  // Đội hình thủ: id NPC (900001..) là dữ liệu ĐỐI THỦ (delta_audit gọi đúng id của đối thủ lấy từ MatchFighters) — chỉ kiểm đội của
  // CHÍNH mình mới phải là ninja sở hữu cấp 1 (T11C: đội mình trả def_heros = danh sách ninja của mình).
  PlayerArenaInfo: (d, ctx) => {
    const bad = [];
    const asked = Number(((ctx && ctx.params) || [])[0]) || Number(ctx.me);
    if (asked !== Number(ctx.me)) return bad;
    const ids = heroIdsIn(d.def_heros);
    for (const id of ids) {
      if (!ctx.heroes[id]) bad.push("đội hình thủ có ninja không sở hữu: " + id);
      else if (Number(ctx.heroes[id].lv) !== 1) bad.push(`đội hình thủ ${id} lv=${ctx.heroes[id].lv} (ninja của tài khoản mới là lv 1)`);
    }
    return bad;
  },
  // Hạng đấu trường bóng tối / liên server: def_heros_1..3 là đội hình thủ của CHÍNH người chơi.
  // Chưa lưu đội hình ⇒ chuỗi rỗng, client tự gửi SetDarkArenaLineup (ShadowView.js:107-183).
  DarkArenaInfo: (d) => defLineupBad("DarkArenaInfo", d),
  CrossArenaInfo: (d) => defLineupBad("CrossArenaInfo", d),
  CrossDarkArenaInfo: (d) => defLineupBad("CrossDarkArenaInfo", d),
  // Đội hình bang chiến của một thành viên: chưa lưu ⇒ rỗng, không bịa 5 ninja cấp 100.
  GetHeroLineup: (d, ctx) => lineupBad("GetHeroLineup", lineupArr(d), ctx),
  GetGroupLinuUp: (d, ctx) => lineupBad("GetGroupLinuUp", lineupArr(d), ctx),
  CsGetHeroLineup: (d, ctx) => lineupBad("CsGetHeroLineup", lineupArr(d), ctx),
  CsGetGroupLinuUp: (d, ctx) => lineupBad("CsGetGroupLinuUp", lineupArr(d), ctx),
  // Thông tin người chơi khác (bấm tên trong chat): hỏi chính mình phải ra số của mình.
  GetPlayerInfo: (d, ctx) => {
    const a = d.player_attr || {};
    const bad = [];
    for (const k of ["team_lv", "vip_lv", "icon"]) {
      if (a[k] !== undefined && !eqJson(a[k], ctx.attr[k])) bad.push(`GetPlayerInfo[chính mình].${k}=${JSON.stringify(a[k])} (thật ${JSON.stringify(ctx.attr[k])})`);
    }
    if (d.player && Number(d.player.team_lv) !== Number(ctx.attr.team_lv)) bad.push(`GetPlayerInfo[chính mình].player.team_lv=${d.player.team_lv} (thật ${ctx.attr.team_lv})`);
    return bad;
  },
  // "Đã nạp lần đầu": tài khoản mới chưa nạp ⇒ cả 2 mốc nạp đều 0 (không phải "hôm qua").
  Get: (d) => rechargeBad(d),
  MidnightGet: (d) => rechargeBad(d),
  // Qua nap/VIP (recharge_gifts.vipGiftState): tai khoan moi chua nap => chua nhan qua lan dau,
  // khong bac VIP nao da nhan (claimed), du van du dong bac de client ve.
  VipGiftInfo: (d) => {
    const bad = [];
    if ((d.first || {}).claimed) bad.push(`first.claimed=${d.first.claimed} (ky vong false)`);
    const claimed = (Array.isArray(d.tiers) ? d.tiers : []).filter((t) => t && t.claimed).map((t) => t.tier);
    if (claimed.length) bad.push(`tiers da nhan=${claimed.join(",")} (ky vong khong bac nao)`);
    return bad;
  },
  PlayerLuckyInfo: (d) => Object.entries(d).filter(([, v]) => Number(v)).map(([k, v]) => `lượt quay ${k}=${v} (chưa quay)`),
  SignInInfo: (d) => (emptyArr(d.days) ? [] : ["điểm danh days=" + JSON.stringify(d.days) + " (chưa điểm danh)"]),
  GetLvRewardInfo: (d) => {
    const bad = [];
    if (!emptyArr(d.rewards)) bad.push("rewards=" + JSON.stringify(d.rewards).slice(0, 200));
    if (!emptyArr(d.lv_rewards)) bad.push("lv_rewards=" + JSON.stringify(d.lv_rewards).slice(0, 200));
    return bad;
  },
  BattlePassInfo: (d) => {
    const bad = [];
    if (Number(d.level) !== 1) bad.push("level=" + d.level + " (kỳ vọng 1)");
    if (Number(d.xp) !== 40) bad.push("xp=" + d.xp + " (kỳ vọng 40 = nhiệm vụ Dấu chân nhẫn giả)");
    if (Number(d.premium)) bad.push("premium=" + d.premium + " (chưa mua)");
    return bad;
  },
  // Điểm kỹ năng: tài khoản mới đúng BẰNG trần VIP (hero_growth.md: VIP 8 → 53), không hơn.
  SkillUpgradeInfo: (d, ctx) => {
    const cap = capOf(ctx.attr);
    return Number(d.leftCount) === cap ? [] : ["leftCount=" + d.leftCount + " (kỳ vọng đúng trần VIP = " + cap + ")"];
  },
  // Lượt mua/ngày: mọi bộ đếm = 0 (trừ ARENA_BEAST_RANK = hạng đấu trường hiện tại của mock).
  DailyInfo: (d) => Object.entries(d.dailyCount || {})
    .filter(([k, v]) => k !== "ARENA_BEAST_RANK" && Number(v))
    .map(([k, v]) => `dailyCount.${k}=${v} (kỳ vọng 0)`),
  DailyGet: (d) => (Number(d.value) ? ["value=" + d.value + " (bộ đếm ngày phải 0)"] : []),
  ShopInfo: (d) => {
    let info = {};
    try { info = JSON.parse((d.playerShop || {}).info || "{}"); } catch (e) { return ["playerShop.info hỏng"]; }
    return Object.entries(info).filter(([, v]) => Number(v) !== 1).map(([k, v]) => `shop ${k}=${v} (chưa mua ô nào)`);
  },
  TaskInfo: (d) => {
    const bad = [];
    if (Number(d.today_count)) bad.push("today_count=" + d.today_count);
    if (Number(d.gold_refresh_count)) bad.push("gold_refresh_count=" + d.gold_refresh_count);
    return bad;
  },
  GetLastGuide: (d) => (Number(d.lastGuideId) ? ["lastGuideId=" + d.lastGuideId + " (tài khoản mới bắt đầu tutorial từ 0)"] : []),
  GetAllEventsProcess: (d) => receivedBad(d),
  GetEventProcess: (d) => receivedBad(d),
  // Học viện: mock đặt sẵn 5 khoá (hoc_vien.md: ô 1 luôn có khoá, mặc định 1101; mock chưa có lệnh mở
  // khoá mới) — KHÔNG phải seed của tài khoản mới, nhưng mọi khoá phải là id CÓ trong config.school.
  PlayerSchoolInfo: (d) => {
    const s = d.playerSchool || {};
    const bad = [];
    if (!Number(s.school_1)) bad.push("school_1 rỗng (hoc_vien.md: ô 1 luôn có một khoá)");
    for (let i = 1; i <= 5; i++) {
      const id = Number(s["school_" + i]);
      if (id && !SCHOOL_IDS.has(id)) bad.push(`school_${i}=${id} không có trong config.school`);
    }
    return bad;
  },
  RaidInfo: (d) => (d.room ? ["room=" + JSON.stringify(d.room).slice(0, 200) + " (chưa vào phòng RAID)"] : []),
  PlayerTreasure: (d) => (emptyArr(d.treasures) ? [] : ["treasures=" + JSON.stringify(d.treasures).slice(0, 200)]),
  GetAllHeroStatus: (d, ctx) => (d.heros || []).filter((h) => ctx.heroes[h.hero_id] && Number(h.status)).map((h) => `${h.hero_id}.status=${h.status} (chưa xuất chiến)`) ,
  // Đội hình thủ của đối thủ bóng tối (NPC): chỉ kiểm dữ liệu có thật trong config, không phải seed của
  // tài khoản mới (id lạ đã bị handler từ chối — xem zzz_record_fixes.js).
  PlayerDarkArenaInfo: (d) => {
    const bad = [];
    for (const k of ["def_heros_1", "def_heros_2", "def_heros_3"]) {
      const ids = heroIdsIn(d[k]);
      for (const id of ids) if (!HERO_Q[id]) bad.push(`${k} có hero_id ${id} không có trong config.hero_quality`);
      if (!ids.length) bad.push(`${k} rỗng (đối thủ bóng tối phải có đội hình)`);
    }
    return bad;
  },
  GetHeroAwakeTasks: (d) => Object.entries(d || {}).filter(([, v]) => Number(v)).map(([k]) => "nhiệm vụ thức tỉnh đã xong " + k),
  // Một ninja: cùng kỳ vọng như GetHeros (lv 1, chưa mặc gì, chưa có tool, Bát Môn 0, kỹ năng 2..12 = 0).
  Hero: (d, ctx) => {
    const h = d.hero || {};
    const id = Number(h.hero_id);
    if (!ctx.heroes[id]) return ["ninja " + id + " không có trong tài khoản"];
    return heroBad(h);
  },
  // Push name (client không gửi): không được tự mang sẵn state nào.
  PlayerAttr: (d) => (emptyObj(d) ? [] : ["PlayerAttr trả sẵn: " + JSON.stringify(d).slice(0, 200)]),
  // Thể lực: đúng INIT/cấp 1 (level[1].init_sp) — không được đầy hơn trần.
  SpInfo: (d, ctx) => (Number(d.sp) === Number(ctx.attr.sp) ? [] : ["sp=" + d.sp + " (kỳ vọng " + ctx.attr.sp + ")"]),
  LuckyLogs: (d) => (emptyArr(d.logs) ? [] : ["logs=" + JSON.stringify(d.logs).slice(0, 200)]),
  GetPlayerId: (d, ctx) => (Number(d.playerId) === Number(ctx.me) ? [] : ["playerId=" + d.playerId + " (id nhân vật " + ctx.me + ")"]),
  GetLastDialog: (d) => (Number(d.lastDialogId) ? ["lastDialogId=" + d.lastDialogId + " (chưa xem hội thoại)"] : []),
  // J268 skin: tài khoản mới chưa nâng/mở/mặc skin nào — chỉ có ô "Mặc định" (skin_id 0) và 0 Đá Skin.
  SkinInfo: (d) => {
    const bad = [];
    if (Number(d.hero_id) !== Number(oracle.STARTER_HEROES[0])) bad.push("hero_id=" + d.hero_id + " (kỳ vọng " + oracle.STARTER_HEROES[0] + ")");
    if (Number(d.wear)) bad.push("wear=" + d.wear + " (kỳ vọng 0 = skin Mặc định)");
    if (Number(d.default_lv) !== 0 || Number(d.stone) !== 0) bad.push("default_lv=" + d.default_lv + " stone=" + d.stone + " (kỳ vọng 0/0)");
    if (!emptyArr(d.owned)) bad.push("owned=" + JSON.stringify(d.owned) + " (kỳ vọng chưa mở skin nào)");
    const slots = d.slots || [];
    if (!slots.length || Number(slots[0].skin_id) !== 0) bad.push("slots=" + JSON.stringify(slots).slice(0, 200) + " (ô 1 phải là skin Mặc định 0)");
    return bad;
  },
  // Chiến dịch (ninja fight): chưa đánh, chưa thuê ninja nào.
  NinjaFightInfo: (d) => {
    const f = d.ninjaFight || {};
    const bad = [];
    if (Number(f.difficult) !== 1) bad.push("difficult=" + f.difficult + " (kỳ vọng 1)");
    if (Number(f.current_wave) !== 1) bad.push("current_wave=" + f.current_wave + " (kỳ vọng 1)");
    if (f.hire_info) bad.push("hire_info=" + JSON.stringify(f.hire_info) + " (chưa thuê)");
    if (Number(f.hire_key)) bad.push("hire_key=" + f.hire_key + " (chưa thuê)");
    return bad;
  },
  // Chiến lực hàng của CHÍNH mình trong bảng xếp hạng phải là chiến lực thật của ninja trong đội thủ.
  ArenaRank: (d, ctx) => {
    const mine = (d.ranks || []).find((r) => Number(r.player_id) === Number(ctx.me) || Number(r.fighter_id) === Number(ctx.me));
    if (!mine) return ["không có hàng của mình trong ArenaRank"];
    const want = heroIdsIn(mine.def_heros).reduce((sum, id) => sum + (ctx.heroes[id] ? heroPower(ctx.heroes[id]) : 0), 0);
    return Number(mine.fight_value) === want ? [] : [`hàng của mình fight_value=${mine.fight_value} (chiến lực thật của đội thủ = ${want})`];
  },
};

function defLineupBad(name, d) {
  const bad = [];
  const rank = d.rank || {};
  for (const k of ["def_heros_1", "def_heros_2", "def_heros_3"]) {
    if (!(k in rank)) bad.push(`${name}.rank.${k} thiếu (client đọc .length)`);
    else if (!(rank[k] === "" || emptyArr(rank[k]))) bad.push(`${name}.rank.${k} có sẵn đội hình thủ: ` + String(rank[k]).slice(0, 120));
  }
  return bad;
}
// lineup của lệnh bang chiến: có server trả {lineup:{def_heros|heros}} (g1..g4), có nơi trả mảng.
function lineupArr(d) {
  const l = d.lineup;
  if (Array.isArray(l)) return l;
  if (!l) return undefined;
  // UnionWarView đọc `heros`; CrossMyItemRender đọc `def_heros1..5` (mỗi đội một chuỗi JSON, "" = chưa có).
  if (l.def_heros !== undefined) return l.def_heros;
  if (l.heros !== undefined) return l.heros;
  return l.def_heros1;
}
function lineupBad(name, arr, ctx) {
  if (arr === undefined || arr === null) return ["thiếu danh sách"];
  const ids = Array.isArray(arr) ? arr.map((x) => (typeof x === "object" ? Number(x.hero_id) : Number(x))) : heroIdsIn(arr);
  return ids.filter((id) => !ctx.heroes[id] || Number(ctx.heroes[id].lv) !== 1)
    .map((id) => `${name}: ninja ${id} không có trong tài khoản (hoặc lv > 1)`);
}
function rechargeBad(d) {
  if (!["LAST_RECHARGE_TIME", "DAILY_RECHARGE"].includes(String(d.key))) return [];
  return Number(d.value) ? [`${d.key}=${d.value} (tài khoản mới chưa nạp lần nào)`] : [];
}
function receivedBad(d) {
  return (d.process_list || []).filter((p) => Number(p.has_received)).map((p) => `event ${p.event_id} đã nhận thưởng`);
}

// ------------------------------------------------------------------ NOT_OWN: không phải state của tài khoản mới
// Mỗi nhóm kèm lý do; lệnh nằm trong các nhóm này KHÔNG bị kiểm "phải trống" vì reply mô tả NPC, cấu
// hình, hay trạng thái chung của server chứ không phải thứ tài khoản mới được cho.
const NOT_OWN = {
  "trạng thái Đấu Trường Giới Hạn của chính người chơi (tài khoản mới chưa đấu, mua lượt, xoá CD)": ["LimitedArenaInfo"],
  "dữ liệu NPC/đối thủ hoặc bảng xếp hạng (không phải state của tài khoản mới)": [
    "XmasRace",   // J366: BXH tuần Đua Tuyết (người khác + quà hạng chung server)
    "GetLbRewardTable",   // J360: bảng quà BXH chung server
    "LimitedArenaOpponents", "LimitedArenaRank", "LimitedArenaHistory", "LimitedArenaPlayerInfo",
    "ArenaFightHistory", "ArenaFightHistoryInfo", "MatchFighters",
    "CrossArenaAllRankInfo", "CrossArenaFightHistory", "CrossArenaFightHistoryInfo", "CrossArenaRank",
    "CrossBossRank", "CrossDarkArenaAllRankInfo", "CrossDarkArenaFightHistory",
    "CrossDarkArenaFightHistoryInfo", "CrossDarkArenaRank", "CrossMatcDarkhFighters", "CrossMatchArenaFighters",
    "CrossPlayerArenaInfo", "CrossPlayerDarkArenaInfo", "CrossReceiceDarkArenaRecordPoint", "CsGroupRank", "CsGroupSeasonRank", "DarkArenaFightHistory",
    "DarkArenaFightHistoryInfo", "DarkArenaRank", "GroupRank", "LuckyInfo", "MatcDarkhFighters",
    "NoEndTowerRank", "OpponentInfo", "CsOpponentInfo", "PlunderHistoryInfo", "PlunderHistorys",
    "SearchTreasure", "GetTowerLayer", "GetTreasureDropMulti",
    "GetChatFightData", "GetGroupFighter", "CsGetGroupFighter",
  ],
  "lịch sử đấu / nhật ký bang (rỗng với tài khoản mới nhưng là bản ghi, không phải thứ được cho)": [
    "AduitGroupApplyLog", "GroupApplyLogList", "GroupEventLogs", "GroupFightHistoryInfo", "GroupFightHistorys",
    "GroupFightStatus", "CsGroupFightHistoryInfo", "CsGroupFightHistorys", "CsGroupFightStatus",
    "BestMatchGroups", "SearchGroup",
  ],
  "cấu hình/cửa hàng/sự kiện của server (client tự tra config, không phải state nhân vật)": [
    "GetAllEvents", "GetFaceBookUrl", "GoodsInfo", "GetSoulShopInfo", "CrossServerStatus",
    "HasSepcialChapterOpenInEvent", "GetChapterPerDayCountMulti", "GuildGrowthInfo", "GetNinjaPassData",
    "Lantern", "LanternInfo", "CheckTowerTime", "Connected", "ServerInfo", "Time", "GroupSetting",
    "GroupStatus", "GetGroupResource", "LsvChatHistory", "ChatMessage",
  ],
};

// Lệnh đọc có model nhưng TÍNH NĂNG chưa có trong bản test (bảng T1c3 mục "chưa model"): trả lỗi
// tiếng Việt là đúng, không phải seed — chỉ cần không giả thành công và không trả dữ liệu.
const UNMODELED = {
  // TreasureInfo chỉ trả cứ điểm CÓ THẬT (mỏ của mình hoặc mỏ địch vừa SearchTreasure); tài khoản mới
  // chưa có mỏ nào nên id lạ phải trả lỗi thay vì bịa một cứ điểm NPC (#57).
  TreasureInfo: "chưa có cứ điểm nào để xem — id lạ phải báo lỗi, không bịa mỏ",
  GetGroupInfo: "thông tin bang hội chưa model",
  GetLvReward: "quà cấp chưa model",
  GetWorShipGold: "thờ thần chưa model",
  // #182 (J118): bang chiến cần trận do server thật chạy lại; listener JoinWarView/CrossJoinWarView đọc
  // thẳng `group.icon|name|id` + `.opponent.length` nên `{}` làm văng "Có lỗi khi hiển thị dữ liệu" —
  // trả lỗi tiếng Việt rõ (errors.js E.unsupported) mới là dạng client chịu được.
  GroupFightInfo: "bang chiến chưa model — trả lỗi tiếng Việt thay vì {} gây lỗi listener",
  CsGroupFightInfo: "bang chiến liên server chưa model — trả lỗi tiếng Việt thay vì {}",
  BattleInfo: "dữ liệu trận bang chiến chưa model — trả lỗi tiếng Việt thay vì {}",
  CsBattleInfo: "dữ liệu trận bang chiến liên server chưa model — trả lỗi tiếng Việt thay vì {}",
};

// Lệnh đọc mà tài khoản MỚI phải bị TỪ CHỐI kèm đúng lý do (không phải lỗi của mock).
// GetPlayerId tra tên trong danh bạ tên của server (server/name_index.js): tài khoản mới CHƯA đặt tên
// nên tên trống, mà luật chat là "tên trống/tên lạ -> lỗi" (T12, chat_store.js + tests/t11g_chat.js) —
// trả id bừa như bản cũ mới là seed. Kiểm cả chiều ngược: tên của chính mình phải ra đúng id.
const REFUSED = {
  GetPlayerId: (e) => (Number((e || {}).code) === 43003 && /chưa nhập tên/.test(String((e || {}).msg || ""))
    ? [] : ["phải là lỗi 'chưa nhập tên' (tài khoản chưa đặt tên): " + JSON.stringify(e)]),
};

// ------------------------------------------------------------------ chạy
(async () => {
  const { ws, send, me } = await connect();
  const handlers = require(path.join(__dirname, "../server/rpc_handlers")).loadHandlers();
  const paramsOf = {};
  for (const e of rpc.READ_ONLY) {
    const name = typeof e === "string" ? e : e.cmd;
    // Chỉ nhận params TĨNH (mảng). delta_audit có entry params là HÀM (tính lại sau restore(), vd
    // PlayerArenaInfo lấy đối thủ từ MatchFighters in-process) — hàm đó chạy trong TIẾN TRÌNH NÀY, không
    // phải mock đang kiểm, nên không dùng được ở đây; các lệnh cần tham số có nhánh riêng bên dưới.
    if (e && Array.isArray(e.params)) paramsOf[name] = e.params;
  }
  const readSet = new Set(rpc.READ_ONLY.map((e) => (typeof e === "string" ? e : e.cmd)));
  for (const name of Object.keys(handlers)) if (/^Get|Info$|List$/.test(name)) readSet.add(name);

  // Mọi lệnh đọc phải nằm trong đúng MỘT nhóm (như delta_audit): lệnh mới không thể lọt.
  const notOwn = new Map();
  for (const [reason, list] of Object.entries(NOT_OWN)) for (const n of list) notOwn.set(n, reason);
  // ctx.heroes/attr phải có trước khi kiểm các lệnh khác (đội hình, chiến lực, ...), nên chạy 3 lệnh
  // nạp state trước rồi mới tới phần còn lại (vẫn là TOÀN BỘ readSet, chỉ khác thứ tự gọi).
  // `ArenaInfo` phải chạy TRƯỚC `PlayerArenaInfo`: đúng luồng người chơi (mở màn Đấu trường thì server mới
  // cấp hạng lần đầu, arena_ladder.ensureRank); chưa vào đấu trường lần nào thì `PlayerArenaInfo [mình]`
  // trả 20003 là ĐÚNG (foeRow → rankOf = 0), không phải seed.
  const FIRST = ["PlayerInfo", "BagInfo", "GetHeros", "ArenaInfo"];
  const order = FIRST.filter((n) => readSet.has(n)).concat([...readSet].sort().filter((n) => !FIRST.includes(n)));
  const ctx = { me, heroes: {}, attr: {} };
  let checked = 0;
  for (const name of order) {
    const inRules = !!RULES[name] || !!REFUSED[name];
    const inNotOwn = notOwn.has(name) || !!UNMODELED[name];
    if (inRules === inNotOwn) { fail(`${name} — ${inRules ? "nằm ở cả RULES và NOT_OWN/UNMODELED" : "chưa phân loại (thêm RULES/NOT_OWN)"}`); continue; }
    // J268: SkinInfo cần hero_id của ninja MỚI (delta_audit đặt id của state audit, không dùng được ở đây).
    const params = name === "SkinInfo" ? [oracle.STARTER_HEROES[0]] : (paramsOf[name] || (name === "PlayerArenaInfo" || name === "GetPlayerInfo" ? [me]
      : name === "PlayerDarkArenaInfo" ? [800001] : name === "Hero" ? [oracle.STARTER_HEROES[0]] : []));
    const r = await send(name, params);
    if (r.timeout) { fail(`${name} — không trả lời`); continue; }
    if (r.error) {
      if (UNMODELED[name]) { checked++; ok(`${name} — lỗi đúng (${UNMODELED[name]})`); continue; }
      if (REFUSED[name]) {
        checked += 1;
        const bad = REFUSED[name](r.error);
        if (bad.length) fail(`${name} — ${bad.join("; ")}`); else ok(`${name} — từ chối đúng lý do`);
        continue;
      }
      fail(`${name} — trả lỗi: ${JSON.stringify(r.error)}`); continue;
    }
    const d = r.data && typeof r.data === "object" ? r.data : {};
    checked++;
    // UNMODELED: tính năng chưa có thì phải trả LỖI (như delta_audit errorOnly). Trả thành công nghĩa là
    // đang giả thành công bằng dữ liệu gì đó — kiểm tiếp như lệnh thường.
    if (UNMODELED[name]) { fail(`${name} — phải trả lỗi (${UNMODELED[name]}) nhưng lại thành công: ` + JSON.stringify(d).slice(0, 160)); continue; }
    if (!inRules) continue; // NOT_OWN: dữ liệu NPC/cấu hình, chỉ cần trả lời được
    ctx.params = params;
    // REFUSED mà lại thành công (tài khoản có tên): vẫn kiểm bằng RULES nếu có, không tự cho qua.
    const bad = RULES[name] ? RULES[name](d, ctx) : [];
    if (bad.length) fail(`${name} — ` + bad.join("; "));
  }
  console.log(`\nđã gọi ${checked}/${readSet.size} lệnh đọc trạng thái (${Object.keys(RULES).length} lệnh có kỳ vọng riêng, ${notOwn.size} lệnh dữ liệu NPC/cấu hình)`);

  // ---- Phần 1b: lệnh đọc CẦN THAM SỐ ----------------------------------------------------------
  // Gọi với id THẬT (từng ninja khởi đầu, từng vật phẩm/nhẫn trong túi) chứ không chỉ []: handler kiểu
  // `Item [id]`/`Equip [id]`/`NinjaTool [id]` trả 0 khi thiếu tham số, nên gọi [] thì seed "thừa vật phẩm"
  // sẽ luôn PASS giả.
  const starterItems = Object.keys(NEW.items).map(Number);
  const starterEquips = Object.keys(NEW.equips).map(Number);
  const otherItem = CONF.item.map((r) => Number(r.id)).find((id) => !(id in NEW.items));
  const otherEquip = CONF.equip.map((r) => Number(r.id)).find((id) => !(id in NEW.equips));
  const anyTool = Number((CONF.ninja_tool[0] || {}).id);
  const amountBad = (label, got, want, key) => (Number(got) === Number(want) ? [] : [`${label}.${key}=${got} (kỳ vọng ${want})`]);
  const extra = [];
  for (const id of oracle.STARTER_HEROES) extra.push({ cmd: "Hero", params: [id], check: (d) => (d.hero ? heroBad(d.hero) : ["không trả record ninja"]) });
  for (const id of starterItems) extra.push({ cmd: "Item", params: [id], check: (d) => amountBad(`Item[${id}]`, (d.item || {}).amount, NEW.items[id], "amount") });
  for (const id of starterEquips) extra.push({ cmd: "Equip", params: [id], check: (d) => amountBad(`Equip[${id}]`, (d.equip || {}).amount, NEW.equips[id], "amount") });
  if (otherItem) extra.push({ cmd: "Item", params: [otherItem], check: (d) => amountBad(`Item[${otherItem}]`, (d.item || {}).amount, 0, "amount") });
  if (otherEquip) extra.push({ cmd: "Equip", params: [otherEquip], check: (d) => amountBad(`Equip[${otherEquip}]`, (d.equip || {}).amount, 0, "amount") });
  if (anyTool) extra.push({ cmd: "NinjaTool", params: [anyTool], check: (d) => amountBad(`NinjaTool[${anyTool}]`, (d.ninja_tool || {}).amount, 0, "amount") });
  // Lượt mua: MỌI loại shop phải còn đủ hàng (1 = còn), và mọi bộ đếm lượt mua goods2 phải = 0.
  const shopTypes = [...new Set(CONF.shop.map((r) => Number(r.shop_type)))].sort((a, b) => a - b);
  for (const t of shopTypes) {
    extra.push({
      cmd: "ShopInfo", params: [t],
      check: (d) => {
        let info = {};
        try { info = JSON.parse((d.playerShop || {}).info || "{}"); } catch (e) { return [`ShopInfo[${t}] playerShop.info hỏng`]; }
        return Object.entries(info).filter(([, v]) => Number(v) !== 1).map(([k, v]) => `shop ${t} ô ${k}=${v} (chưa mua ô nào)`);
      },
    });
  }
  for (const id of [1001, 2001, 3001, 9101]) {
    extra.push({
      cmd: "DailyGet", params: ["PLAYER_GOODS2_COUNT_ID_" + id],
      check: (d) => (Number(d.value) ? [`DailyGet[goods2 ${id}]=${d.value} (chưa mua lượt nào)`] : []),
    });
  }
  let extraPass = 0;
  for (const e of extra) {
    const r = await send(e.cmd, e.params);
    if (r.timeout) { fail(`${e.cmd} ${JSON.stringify(e.params)} — không trả lời`); continue; }
    if (r.error) { fail(`${e.cmd} ${JSON.stringify(e.params)} — trả lỗi: ${JSON.stringify(r.error)}`); continue; }
    const bad = e.check(r.data && typeof r.data === "object" ? r.data : {});
    if (bad.length) fail(`${e.cmd} ${JSON.stringify(e.params)} — ` + bad.join("; "));
    else extraPass++;
  }
  console.log(`đã gọi ${extraPass}/${extra.length} lệnh đọc CẦN THAM SỐ (từng ninja, từng vật phẩm/nhẫn trong túi)`);

  // Ninja DUY NHẤT của tài khoản mới (global_var.INIT_HEROS = Rock Lee; Naruto/Tenten đến từ 2 rương hướng dẫn).
  const BEAST_HERO = 10070;
  // ---- Phần 2: luật mở Vĩ thú (beast.md) — không hồn thì không mở được, đủ hồn thì mở ĐÚNG 1 con.
  const beastTry = async (label, expectOk, expectCount) => {
    const r = await send("UnlockBreast", [BEAST_HERO]);
    const list = (r.data && r.data.Beasts && r.data.Beasts[BEAST_HERO]) || [];
    if (expectOk && r.error) return fail(`${label} — mở Vĩ thú phải thành công nhưng lỗi: ${JSON.stringify(r.error)}`);
    if (!expectOk && !r.error) return fail(`${label} — mở Vĩ thú phải bị từ chối nhưng thành công`);
    if (expectOk && list.length !== expectCount) return fail(`${label} — mở được ${list.length} vĩ thú (kỳ vọng ${expectCount})`);
    ok(label + " — " + (r.error ? JSON.stringify(r.error.msg) : `mở ${list.length} vĩ thú`));
  };
  await beastTry("mở Vĩ thú khi chưa có hồn", false);
  const buy = await send("BuySoulShopItem", [BEAST_HERO, 1]);
  if (buy.error) fail("mua 20 hồn Rock Lee ở shop Bó Ren: " + JSON.stringify(buy.error));
  // ---- Phần 2b: dữ liệu "của CHÍNH mình" sinh ra khi thao tác (không phải reply đọc) cũng phải thật.
  // Cứ điểm: DugTreasure [type, heroIds] trả bản ghi mỏ của mình — trước T4c mock ghi cứng
  // player_name "Admin", player_lv 50, fight_value 200000 và đội thủ lv 100/quality 7.
  const myIds = Object.keys(ctx.heroes).slice(0, 3).join(",");
  const dig = await send("DugTreasure", [1, myIds]);
  const mine = (dig.data || {}).treasure || {};
  if (dig.error) fail("DugTreasure — trả lỗi: " + JSON.stringify(dig.error));
  else {
    const dfd = JSON.parse(mine.heros || "[]");
    const power = dfd.reduce((sum, h) => sum + heroPower(ctx.heroes[h.hero_id] || {}), 0);
    if (String(mine.player_name) === "Admin") fail('DugTreasure — tự nhận tên "Admin" cho tài khoản chưa đặt tên');
    if (Number(mine.player_lv) !== 1) fail("DugTreasure.player_lv=" + mine.player_lv + " (kỳ vọng 1)");
    if (Number(mine.fight_value) !== power) fail("DugTreasure.fight_value=" + mine.fight_value + " (chiến lực thật của ninja thủ = " + power + ")");
    const badLv = dfd.filter((h) => Number(h.lv) !== 1 || Number(h.quality) !== 1);
    if (badLv.length) fail("DugTreasure.heros có ninja không phải Lv.1/quality 1: " + JSON.stringify(badLv).slice(0, 160));
    if (!dig.error && !badLv.length && Number(mine.player_lv) === 1 && Number(mine.fight_value) === power && String(mine.player_name) !== "Admin") {
      ok("DugTreasure — cứ điểm của mình: tên thật, lv 1, chiến lực " + power + ", đội thủ Lv.1");
    }
  }

  // 2c. Chat thế giới của CHÍNH mình: tên/cấp/VIP phải là thật (trước T4c mock ghi "Admin"/cấp 50/VIP 15).
  const chat = await send("LsvChatSend", ["chào mọi người"]);
  const row = (chat.data || {}).chat || {};
  if (chat.error) fail("LsvChatSend — trả lỗi: " + JSON.stringify(chat.error));
  else {
    const bad = [];
    if (String(row.player_name) === "Admin") bad.push('player_name tự nhận "Admin" cho tài khoản chưa đặt tên');
    if (Number(row.player_lv) !== 1) bad.push("player_lv=" + row.player_lv + " (kỳ vọng 1)");
    if (Number(row.player_vip) !== Number(ctx.attr.vip_lv) && Number(row.vip_lv) !== Number(ctx.attr.vip_lv)) {
      bad.push("vip=" + (row.player_vip ?? row.vip_lv) + " (kỳ vọng " + ctx.attr.vip_lv + ")");
    }
    if (bad.length) fail("LsvChatSend — " + bad.join("; "));
    else ok("LsvChatSend — dòng chat của mình: tên thật, lv 1, VIP " + ctx.attr.vip_lv);
  }

  await beastTry("mở Vĩ thú với 20 hồn", true, 1);
  await beastTry("mở Vĩ thú thứ 2 khi chỉ còn 20 hồn (cần 40)", false);
  const info = await send("BeastInfo", []);
  const after = (((info.data || {}).Beasts || {})[BEAST_HERO]) || [];
  if (after.length !== 1 || Number(after[0].beast_id) !== 30001) fail("BeastInfo sau khi mở = " + JSON.stringify(after));
  else ok("BeastInfo sau khi mở: đúng 1 vĩ thú 30001");

  ws.close();
  console.log("\nnew_account_audit: " + (fails.length ? fails.length + " FAIL" : "PASS — tài khoản mới không có seed nào"));
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error("new_account_audit lỗi: " + (e && e.stack || e)); process.exit(1); });
