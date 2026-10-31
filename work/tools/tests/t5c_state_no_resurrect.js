// T5c (review điểm 1) — LOẠI lỗi: "state mặc định của makeState() nằm DƯỚI state nạp từ DB".
//
// Người chơi thấy: món/ninja đã tiêu (dùng, ghép, tiến giai, xoá…) lại xuất hiện sau khi đăng nhập
// lại, và ví/túi lệch với ledger vì RAM có thêm thứ mà DB+ledger không có.
//
// Test kiểm CẢ LOẠI chứ không một trường: tạo một nhân vật thật (characters.getOrCreate), rồi sửa DB
// cho DB có ÍT HƠN / KHÁC bộ khởi đầu (xoá 1 vật phẩm, 1 nhẫn cụ, 1 ninja; thêm món/ninja mới; đặt
// lại arena/goods2Count/boxDraws/guide/attr/tools/misc) và nạp lại. Nhân vật nạp lại phải:
//   - KHÔNG có phần tử đã bị xoá khỏi DB (không "mọc" lại từ starter.json)
//   - CÓ đúng phần tử DB thêm vào
//   - mọi tập hợp bằng ĐÚNG DB (không trộn), chỉ bộ đếm/đội hình thiếu khoá mới dùng mặc định rỗng/0.
//
// In PASS/FAIL từng tập hợp, exit code ≠ 0 nếu còn phần tử mọc lại.
const path = require("path");
const { pool } = require(path.join(__dirname, "../../server/db/config"));
const accounts = require(path.join(__dirname, "../../server/db/accounts"));
const characters = require(path.join(__dirname, "../../server/db/characters"));
const S = require(path.join(__dirname, "../../server/state"));

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sorted = (o) => {
  const out = {};
  for (const k of Object.keys(o || {}).sort()) out[k] = o[k];
  return out;
};

(async () => {
  const stamp = Date.now();
  const username = "t5c_nr_" + stamp;
  const acc = await accounts.signup(username, "pw" + stamp);
  check(!!acc.id, "tạo tài khoản " + username);

  // 1. Nhân vật MỚI: đúng bộ khởi đầu (một nguồn: data/starter.json).
  const first = (await characters.getOrCreate(acc.id, 1, username)).state;
  const cid = Number(first.player.id);
  const starterHeroes = Object.keys(first.heroes).map(Number);
  const starterItems = Object.keys(first.items).map(Number);
  const starterEquips = Object.keys(first.equips).map(Number);
  check(cid > 0 && starterHeroes.length >= 1 && starterItems.length >= 1 && starterEquips.length >= 1,
    "nhân vật mới (id " + cid + "): " + starterHeroes.length + " ninja, " + starterItems.length + " vật phẩm, " +
    starterEquips.length + " nhẫn cụ");

  // 2. Sửa DB: DB có ÍT HƠN bộ khởi đầu + vài thứ KHÔNG có trong starter.
  const goneItem = starterItems[0];
  const goneEquip = starterEquips[0];
  const goneHero = starterHeroes[0];
  const NEW_ITEM = 30102, NEW_EQUIP = 20020, NEW_HERO = 10250, NEW_TOOL = 1001;
  const dbArena = { fight_count: 7, lineups: { 1: [[10020]], 2: [[10030]] }, dark_lineups: {} };
  const dbGoods = { 2001: 3 };
  const dbBox = { 1: 9, 2: 4 };
  const dbGuide = 7;
  const dbIcon = 10011;
  const dbTool = { [NEW_TOOL]: 2 };
  const dbMisc = { evMails: [], blacks: [], fightProgress: { chapter: { 50011: 3 } }, spTime: 12345 };
  {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("DELETE FROM character_items WHERE character_id = $1 AND item_id = $2", [cid, goneItem]);
      await c.query("DELETE FROM character_equips WHERE character_id = $1 AND equip_id = $2", [cid, goneEquip]);
      await c.query("DELETE FROM character_heroes WHERE character_id = $1 AND hero_id = $2", [cid, goneHero]);
      await c.query("INSERT INTO character_items (character_id, item_id, amount) VALUES ($1,$2,5)", [cid, NEW_ITEM]);
      await c.query("INSERT INTO character_equips (character_id, equip_id, amount) VALUES ($1,$2,2)", [cid, NEW_EQUIP]);
      await c.query("INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1,$2,$3)",
        [cid, NEW_HERO, JSON.stringify({ hero_id: NEW_HERO, lv: 40, exp: 5, quality: 3, status: 0, has_awake: 0 })]);
      const data = Object.assign({}, (first && {}) || {}, {
        attr: { team_exp: 42, vip_exp: 0, icon: dbIcon, arena_point: 0, group_point: 0, cs_group_point: 0,
          ninja_point: 0, dark_arena_point: 0, cs_dark_arena_point: 0, had_recharge_gift: 0, card_time: 0, is_card_forever: 0 },
        guide: dbGuide, arena: dbArena, goods2Count: dbGoods, boxDraws: dbBox, tools: dbTool, misc: dbMisc,
      });
      await c.query("UPDATE characters SET data = $2 WHERE id = $1", [cid, JSON.stringify(data)]);
      await c.query("COMMIT");
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  }
  check(true, "sửa DB: xoá " + goneItem + "/" + goneEquip + "/ninja " + goneHero + ", thêm " + NEW_ITEM +
    "/" + NEW_EQUIP + "/ninja " + NEW_HERO + ", đặt lại arena/goods2Count/boxDraws/guide/attr/tools/misc");

  // 3. Nạp lại từ DB (đường Login).
  const st = (await characters.getOrCreate(acc.id, 1, username)).state;

  // ---- mọi TẬP HỢP: đúng DB, không trộn bộ khởi đầu ----
  check(st.items[goneItem] === undefined,
    "vật phẩm đã xoá khỏi DB (" + goneItem + ") KHÔNG mọc lại (state: " + JSON.stringify(st.items[goneItem]) + ")");
  check(st.items[NEW_ITEM] === 5, "vật phẩm mới trong DB (" + NEW_ITEM + " x5) có trong state");
  check(st.equips[goneEquip] === undefined,
    "nhẫn cụ đã xoá khỏi DB (" + goneEquip + ") KHÔNG mọc lại");
  check(st.equips[NEW_EQUIP] === 2, "nhẫn cụ mới trong DB (" + NEW_EQUIP + " x2) có trong state");
  check(st.heroes[goneHero] === undefined,
    "ninja đã xoá khỏi DB (" + goneHero + ") KHÔNG mọc lại (starter.json không được hồi sinh)");
  check(st.heroes[NEW_HERO] && st.heroes[NEW_HERO].lv === 40 && st.heroes[NEW_HERO].exp === 5,
    "ninja mới trong DB (" + NEW_HERO + " lv40/exp5) có trong state");
  const dbCounts = await pool.query(
    `SELECT (SELECT count(*) FROM character_items WHERE character_id = $1)::int AS items,
            (SELECT count(*) FROM character_equips WHERE character_id = $1)::int AS equips,
            (SELECT count(*) FROM character_heroes WHERE character_id = $1)::int AS heroes`, [cid]);
  const dbc = dbCounts.rows[0];
  check(Object.keys(st.items).length === dbc.items && Object.keys(st.equips).length === dbc.equips,
    "túi/nhẫn cụ = ĐÚNG DB (" + Object.keys(st.items).length + "/" + dbc.items + " vật phẩm, " +
    Object.keys(st.equips).length + "/" + dbc.equips + " nhẫn cụ)");
  check(Object.keys(st.heroes).length === dbc.heroes,
    "tập ninja = ĐÚNG DB (" + Object.keys(st.heroes).length + "/" + dbc.heroes + " ninja)");
  check(eq(sorted(st.tools), sorted(dbTool)), "ninja tool = ĐÚNG data.tools (" + JSON.stringify(st.tools) + ")");
  check(eq(sorted(st.arena), sorted(Object.assign({}, dbArena, { cross_lineups: {}, cross_dark_lineups: {} }))),
    "arena = ĐÚNG data.arena (đội hình + fight_count)");
  check(eq(sorted(st.goods2Count), sorted(dbGoods)), "goods2Count = ĐÚNG data.goods2Count");
  check(eq(sorted(st.boxDraws), sorted(dbBox)), "boxDraws = ĐÚNG data.boxDraws");
  check(st.guide.step === dbGuide, "guide.step = data.guide (" + st.guide.step + ")");
  check(Number(st.attr.icon) === dbIcon, "attr.icon = data.attr.icon (" + st.attr.icon + ")");
  check(Number(st.attr.team_exp) === 42, "attr.team_exp = data.attr.team_exp (" + st.attr.team_exp + ")");
  // misc chứa THƯ (evMails), danh sách đen, tiến trình ải, đồng hồ thể lực…: DB là duy nhất.
  check(eq(sorted(st.misc), sorted(dbMisc)), "misc = ĐÚNG data.misc (thư/danh sách đen/tiến trình/đồng hồ thể lực)");

  // ---- bộ đếm thiếu khoá: mặc định rỗng/0 là hợp lệ (và có ghi lý do trong characters.js) ----
  {
    const c = await pool.connect();
    try {
      await c.query("UPDATE characters SET data = data - 'arena' - 'boxDraws' - 'goods2Count' WHERE id = $1", [cid]);
    } finally { c.release(); }
  }
  const st2 = (await characters.getOrCreate(acc.id, 1, username)).state;
  check(eq(st2.arena, { fight_count: 0, lineups: {}, dark_lineups: {}, cross_lineups: {}, cross_dark_lineups: {} }),
    "thiếu data.arena: bộ đếm/đội hình về rỗng (không có đội hình nào mọc thêm)");
  check(eq(st2.boxDraws, { 1: 0, 2: 0 }), "thiếu data.boxDraws: bộ đếm pity về 0");
  check(eq(st2.goods2Count, {}), "thiếu data.goods2Count: chưa mua lượt nào");
  check(st2.items[goneItem] === undefined && st2.heroes[goneHero] === undefined,
    "nạp lần 3: món/ninja đã xoá vẫn KHÔNG mọc lại");

  // dọn dẹp (regress reset DB ở đầu mỗi lần chạy, nhưng test tự dọn để không để lại rác)
  await pool.query("DELETE FROM characters WHERE id = $1", [cid]);
  await pool.query("DELETE FROM accounts WHERE id = $1", [acc.id]);

  console.log(fails ? "T5C STATE NO-RESURRECT: FAIL (" + fails + ")" : "T5C STATE NO-RESURRECT: PASS");
  await pool.end().catch(() => {});
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("CRASH " + (e && e.stack || e)); process.exit(2); });
