// CLICK KIT — dựng MỘT tài khoản theo HỒ SƠ bằng một lệnh (Verify mode: trạng thái bằng script).
//
//   node work/tools/click/fixture.js --slot 1 --lv 30 --gold 1e6 --stone 1e4 --vip 8 \
//        --items 10210:5 --guide done --arena
//   → in ra (và ghi --out nếu có): user / pass / id nhân vật + id tài khoản
//
// Đường đi (KHÔNG click gì): POST /auth?api=signup → WS Login → console GM "Tiền & Thể lực"
// (work/admin/api/adjust.js, gọi thẳng lõi — không cần web admin chạy) → "Thêm đồ & ninja"
// (adjust.grantBag) → SetLastGuide (xong hướng dẫn tân thủ) → CreateRole nếu chưa có tên làng.
//
// Tuỳ chọn:
//   --slot N            môi trường của env.sh (mặc định CLICK_SLOT hoặc 1)
//   --user U --pass P    tài khoản (mặc định click_<slot>_<thời gian>)
//   --server N           server trong game (mặc định = server Chrome tự vào: phần tử CUỐI của
//                        get_server_list, xem lib.defaultServer — lệch server là Chrome tạo nhân vật mới)
//   --lv N --gold N --stone N --sp N --vip N   đặt ĐÚNG mức (không phải cộng thêm)
//   --items id:count[,id:count…]               thêm vật phẩm vào túi (cùng dùng được cho equip/tool/hero)
//   --heroes id,id,…                            thêm ninja + đặt đội hình đánh (Đấu trường) từ chính ninja đó
//   --kind item|equip|tool   loại cho --items (mặc định item)
//   --guide done|N       đặt bước hướng dẫn (done = 999 = đã xong, như đi hết tutorial)
//   --name "Tên"         đặt tên làng (bắt buộc có để màn Đấu trường không chèn popup tạo tên)
//   --arena              chuẩn bị Đấu trường: ArenaInfo + MatchFighters (đăng ký hạng, lấy đối thủ)
//   --dark                chuẩn bị Lôi Đài Kage: cần --heroes ≥15, lưu CẢ 3 đội công + 3 đội thủ để màn
//                        đội hình mở ra là có quân (điều 3: 3 đội, mỗi đội ≥1 ninja)
//   --hero-lv N           đặt cấp cho ninja ĐÃ THÊM (ghi character_heroes.data, phẩm cao nhất của ninja
//                        đó) — để trận Lôi Đài thắng được khi click kiểm; làm sau khi phiên fixture đóng
//   --mines              chuẩn bị Cứ Điểm: mỏ của CHÍNH tài khoản đã khai thác ĐỦ 4 giờ (Làng, Cảng,
//                        Rừng — mỏ Rừng `status 2` = đã bị cướp) ghi đúng key state server đọc
//                        (`misc.treasures`, server/mineral_state.js `myMines()`); số mỏ ĐANG GIỮ không
//                        vượt `holdCap` = 2 + floor(vip/6) của hồ sơ (--vip ≥ 6 ⇒ đủ 3 mỏ)
//   --out file.json      ghi hồ sơ tài khoản ra file để kịch bản khác dùng lại
//   --json               chỉ in JSON
const path = require("path");
const fs = require("fs");

const args = process.argv.slice(2);
function opt(name, def) {
  const i = args.findIndex((a) => a === "--" + name);
  if (i < 0) return def;
  const v = args[i + 1];
  return v === undefined || String(v).startsWith("--") ? true : v;
}
const flag = (name) => !!opt(name, false);
// 1e6 / 1_000_000 / 1000000 → số
function num(v, def) {
  if (v === undefined || v === true || v === null || v === "") return def;
  const s = String(v).replace(/_/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n) : def;
}

const lib = require("./lib");

// Một món trong hồ sơ: [kind:]id:count   (vd 10210:5, equip:20001:30, hero:10010:1, secret:40101:8)
// kind mặc định lấy từ --kind (item). `secret` = bí kíp/NGỌC (equip.type 2/3) — game giữ ở
// `misc.secrets`, không ở túi trang bị (J112).
function pairs(v) {
  if (!v || v === true) return [];
  return String(v).split(",").map((s) => s.trim()).filter(Boolean).map((s) => {
    const m = /^(?:(item|equip|tool|hero|secret):)?(\d+)\s*[:x*]\s*(\d+(?:e\d+)?)$/i.exec(s);
    if (!m) throw new Error("--items phải là [kind:]id:count (vd 10210:5, equip:20001:30), nhận: " + s);
    return { kind: m[1] ? m[1].toLowerCase() : null, id: Number(m[2]), count: num(m[3], 1) };
  });
}

// Nhân vật có online không (cửa sổ isOnline của console) — quyết định admin ghi thẳng DB hay xếp hàng.
function adminCtx(adminId) { return { params: [], body: {}, admin: { id: adminId }, ip: "127.0.0.1" }; }

async function ensureAdmin(c) {
  // console GM cần một dòng admin_users cho admin_audit_log.admin_id (env.sh up đã tạo `click_owner`;
  // nếu dùng môi trường cũ chưa có thì tạo tại đây — vẫn là đường chính thức của console).
  const rows = lib.dbSql(c, "SELECT id FROM admin_users ORDER BY id LIMIT 1");
  if (rows.length) return Number(rows[0].id);
  const { execFileSync } = require("child_process");
  execFileSync(process.execPath, [path.join(lib.WORK, "admin/create_admin.js"), "click_owner", "owner"], {
    env: Object.assign({}, process.env, {
      PGDATABASE: c.db || "ninja_test", PGOPTIONS: "-c search_path=" + c.schema + ",public",
      ADMIN_PASSWORD: (c.owner && c.owner.pass) || "click-owner-pass",
    }), encoding: "utf8", timeout: 60000,
  });
  const again = lib.dbSql(c, "SELECT id FROM admin_users ORDER BY id LIMIT 1");
  if (!again.length) throw new Error("không tạo được tài khoản quản trị trong schema " + c.schema);
  return Number(again[0].id);
}

// Chờ hàng đợi admin_pending_changes được game áp xong (online → áp ngay qua NOTIFY).
async function waitApplied(c, characterId, timeoutMs) {
  const end = Date.now() + (timeoutMs || 15000);
  let last = null;
  while (Date.now() < end) {
    const rows = lib.dbSql(c,
      "SELECT status, count(*)::int AS n FROM admin_pending_changes WHERE character_id = $1 GROUP BY status",
      [characterId]);
    last = rows;
    const bad = rows.find((r) => r.status !== "applied");
    if (!bad) return rows;
    await lib.sleep(250);
  }
  throw new Error("hàng đợi GM chưa áp xong: " + JSON.stringify(last));
}

async function build(opts) {
  const o = opts || {};
  const c = lib.cfg(o.slot || o.cfg || undefined);
  const slot = c.slot;
  const stamp = Date.now();
  const user = o.user || "click" + slot + "_" + stamp;
  const pass = o.pass || "pw" + stamp;
  const server = Number(o.server || (await lib.defaultServer(c)));
  const adminId = await ensureAdmin(c);

  // 1. Đăng ký + vào game (tạo nhân vật trong DB).
  const up = await lib.auth(c, "signup", [user, pass]);
  if (!Array.isArray(up) || !up[0]) throw new Error("signup lỗi: " + JSON.stringify(up));
  const conn = await lib.connect(c);
  const login = await conn.ask("Login", [up[0], up[1], server]);
  if (login.timeout || login.error || !login.data || !login.data.player_id) {
    throw new Error("Login lỗi: " + JSON.stringify(login.error || login));
  }
  const characterId = Number(login.data.player_id);
  const accountId = Number(up[0]);
  const info0 = await conn.ask("PlayerInfo", []);
  const attr0 = (info0.data && info0.data.player_attr) || {};

  // 2. Console GM "Tiền & Thể lực" — đặt ĐÚNG mức yêu cầu (delta so với hiện tại).
  const want = {};
  if (o.lv !== undefined) want.level = num(o.lv, 1);
  if (o.gold !== undefined) want.gold = num(o.gold, 0);
  if (o.stone !== undefined) want.stone = num(o.stone, 0);
  if (o.sp !== undefined) want.sp = num(o.sp, 0);
  if (o.vip !== undefined) want.vip = num(o.vip, 0);
  const cur = { level: Number(attr0.team_lv || 1), gold: Number(attr0.gold || 0), stone: Number(attr0.stone || 0), sp: Number(attr0.sp || 0), vip: Number(attr0.vip_lv || 0) };
  const deltas = { reason: "click kit: dựng tài khoản theo hồ sơ" };
  let any = false;
  for (const k of Object.keys(want)) {
    const d = want[k] - cur[k];
    if (d !== 0) { deltas[k] = d; any = true; }
  }
  let adjusted = null;
  if (any) {
    // Nạp lõi console SAU khi đã đặt PG* của slot (lib/db.js đọc env lúc require).
    process.env.PGDATABASE = c.db || "ninja_test";
    process.env.PGOPTIONS = "-c search_path=" + c.schema + ",public";
    if (!process.env.PGAPPNAME) process.env.PGAPPNAME = "click-kit-fixture";
    const adjust = require(path.join(lib.WORK, "admin/api/adjust"));
    const ctx = adminCtx(adminId);
    ctx.params = [characterId];
    ctx.body = deltas;
    adjusted = await adjust.adjust(ctx);
  }

  // 3. Vật phẩm / trang bị / bí kíp / ninja (cùng đường "Thêm / bớt đồ & ninja" của console).
  const items = pairs(o.items).map((it) => Object.assign({}, it, { kind: it.kind || String(o.kind || "item") }));
  if (items.length) {
    const adjust = require(path.join(lib.WORK, "admin/api/adjust"));
    for (const it of items) {
      const ctx = adminCtx(adminId);
      ctx.params = [characterId];
      ctx.body = { kind: it.kind, ref_id: it.id, delta: it.count, reason: "click kit: thêm " + it.kind + " #" + it.id };
      await adjust.grantBag(ctx);
    }
  }
  if (adjusted || items.length) await waitApplied(c, characterId);

  // 3b. Đội hình ninja cho Đấu trường: `--heroes id,id,…` thêm ninja; đội hình đánh (team 1) đặt từ
  // chính danh sách ninja của tài khoản để màn "Khiêu chiến" mở ra là có sẵn đội (không phải click chọn).
  const heroIds = String(o.heroes || "").split(",").map((x) => Number(String(x).trim())).filter(Boolean);
  if (heroIds.length) {
    const adjust = require(path.join(lib.WORK, "admin/api/adjust"));
    for (const hid of heroIds) {
      const ctx = adminCtx(adminId);
      ctx.params = [characterId];
      ctx.body = { kind: "hero", ref_id: hid, delta: 1, reason: "click kit: thêm ninja #" + hid };
      await adjust.grantBag(ctx);
    }
    await waitApplied(c, characterId);
  }
  if (heroIds.length || o.arena || o.dark) {
    const all = lib.dbSql(c, "SELECT hero_id FROM character_heroes WHERE character_id = $1 ORDER BY hero_id", [characterId])
      .map((r) => Number(r.hero_id)).filter(Boolean);
    if (all.length) await conn.ask("SetArenaLineup", [1, all.slice(0, 5).join(",")]);
    // Lôi Đài: 3 đội công + 3 đội thủ. Client tự gửi SetDarkArenaLineup [1, …] trước khi vào trận, nhưng
    // màn đội hình cần `atk_heros_1..3` có sẵn thì mới khỏi phải click chọn 15 ninja.
    if (o.dark && all.length >= 15) {
      const t = [all.slice(0, 5).join(","), all.slice(5, 10).join(","), all.slice(10, 15).join(",")];
      for (const type of [2, 1]) await conn.ask("SetDarkArenaLineup", [type, t[0], t[1], t[2]]);
    }
  }

  // 4. Hướng dẫn tân thủ: done = 999 (như đi hết tutorial) — màn làng không còn mask nuốt click.
  const guide = o.guide === undefined ? "done" : o.guide;
  const guideStep = /^done$/i.test(String(guide)) || guide === true ? 999 : num(guide, 999);
  await conn.ask("SetLastGuide", [guideStep]);

  // 5. Tên làng: tài khoản mới chưa có tên ⇒ màn Đấu trường chèn popup tạo tên (nuốt click).
  const info1 = await conn.ask("PlayerInfo", []);
  const attr1 = (info1.data && info1.data.player_attr) || {};
  let teamName = String(attr1.team_name || "");
  if (!teamName) {
    teamName = String(o.name || ("Thử " + slot + " " + String(characterId)));
    const cr = await conn.ask("CreateRole", [teamName]);
    if (cr.error) teamName = String((attr1.team_name || ""));
  }

  // 6. Đấu trường (tuỳ chọn): đăng ký hạng + lấy đối thủ như mở màn Đấu trường thật.
  let arena = null;
  if (o.arena) {
    const ai = await conn.ask("ArenaInfo", []);
    const mf = await conn.ask("MatchFighters", []);
    const foes = Object.keys((mf && mf.data) || {}).length;
    arena = {
      rank: ai.data && ai.data.rank ? Number(ai.data.rank.rank) : null,
      fightCount: ai.data ? Number(ai.data.fightCount) : null,
      lastFightTime: ai.data ? Number(ai.data.lastFightTime) : null,
      foes,
    };
    if (ai.error) throw new Error("ArenaInfo lỗi: " + JSON.stringify(ai.error));
    if (!foes) throw new Error("MatchFighters không trả đối thủ nào");
  }

  conn.close();

  // 6b. Cấp ninja (tuỳ chọn): ghi thẳng `character_heroes.data` bằng bản ghi `newHero` của CHÍNH server
  // (đủ chỉ số hp/atk/def/micol) SAU khi phiên fixture đóng và persist ghi xong, để lần Login của
  // Chrome nạp đúng. Chỉ dùng cho click kiểm màn cần thắng (Lôi Đài 3 ván); không phải luật game.
  if (o.heroLv !== undefined) {
    for (let i = 0; i < 80; i += 1) {
      const rows = lib.dbSql(c, "SELECT online_at FROM characters WHERE id = $1", [characterId]);
      if (!rows.length || rows[0].online_at === null) break;
      await lib.sleep(200);
    }
    const S = require(path.join(lib.WORK, "server/state"));
    const lv = num(o.heroLv, 52);
    const rows = lib.dbSql(c, "SELECT hero_id FROM character_heroes WHERE character_id = $1", [characterId]);
    for (const row of rows) {
      const hid = Number(row.hero_id);
      const rec = S.npcHeroQ(hid, lv, num(o.heroQ, 10)); // J424: --hero-q (mặc định 10) // phẩm cao nhất ninja đó có; đủ chỉ số để engine dựng unit
      lib.dbSql(c, "UPDATE character_heroes SET data = $1::jsonb WHERE character_id = $2 AND hero_id = $3",
        [JSON.stringify(rec), characterId, hid]);
    }
  }

  // 6c. Cứ Điểm (tuỳ chọn): 3 mỏ của CHÍNH tài khoản đã khai thác ĐỦ 4 giờ, ghi đúng key state mà server
  // đọc (`misc.treasures` — server/mineral_state.js `myMines()`), SAU khi phiên fixture đóng và persist ghi
  // xong để lần Login của Chrome nạp đúng (cùng đường với --hero-lv ở trên).
  // Số client hứa = số server trả (MineralView.js:474-508 + MineralItemRender.js:415-470): 4 giờ = 80 kỳ
  // 3 phút ⇒ 60 KC, 20 Kẹo, 10 Thẻ Càn Quét; mỏ `status 2` (đã bị cướp) còn 1/2 ⇒ 30 / 10 / 5.
  let mines = null;
  let mineCap = null;
  if (o.mines) {
    for (let i = 0; i < 80; i += 1) {
      const rows = lib.dbSql(c, "SELECT online_at FROM characters WHERE id = $1", [characterId]);
      if (!rows.length || rows[0].online_at === null) break;
      await lib.sleep(200);
    }
    const DONE = 4 * 3600;                       // = MINERAL.DIG_SECONDS (TREASURE_FULL_HORE = 4 giờ)
    const nowSec = Math.floor(Date.now() / 1000);
    const lv = Number(attr1.team_lv || cur.level || 1);   // sản lượng tính theo `player_lv` của mỏ
    const spec = [[1, 1], [2, 1], [3, 2]];       // [types, status]: Làng, Cảng, Rừng (mỏ Rừng đã bị cướp)
    // SỐ MỎ KHÔNG ĐƯỢC VƯỢT `holdCap` CỦA HỒ SƠ (J93): holdCap = 2 + floor(vip/6)
    // (server/mineral_state.js:24) = đúng `_hold_max` client hiển thị (MineralView.js:41). Client đếm
    // MỌI mỏ không phải "đi cướp" vào số đang giữ (MineralView.js:164-168: `vo.type != TYPE_PLUNDER`
    // ⇒ `_hold_num++`, kể cả trang đã đủ giờ / đã bị cướp), nên dựng 3 mỏ cho tài khoản VIP thấp là
    // màn ghi "3/2" — trạng thái người chơi không thể có. Giữ 1 mỏ `status 2` khi còn chỗ.
    const cap = 2 + Math.floor((Number(attr1.vip_lv) || 0) / 6);
    mineCap = cap;
    const chosen = cap >= 3 ? spec
      : cap === 2 ? [spec[0], spec[2]]
      : [spec[0]];
    mines = chosen.map(([types, status], i) => {
      const plunder = nowSec - 60;               // đã qua giờ thu hoạch ⇒ `can_pick` = 1
      return {
        id: 700100 + i, player_id: characterId, player_name: teamName, player_lv: lv, player_icon: 10010,
        fight_value: 0, types, status, has_pick: 0,
        create_time: plunder - DONE, plunder_time: plunder, hero_ids: "", heros: "[]",
      };
    });
    const rows = lib.dbSql(c, "SELECT data FROM characters WHERE id = $1", [characterId]);
    const data = rows.length ? (typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data) : {};
    data.misc = data.misc || {};
    data.misc.treasures = mines;
    lib.dbSql(c, "UPDATE characters SET data = $1::jsonb WHERE id = $2", [JSON.stringify(data), characterId]);
  }

  // 6d. Tháp vô hạn (J338, tuỳ chọn): đặt sẵn tiến độ trong `misc.noEnd` — đúng key server đọc
  // (server/handlers/zz_modes.js:687-689 `noEnd()`; hình dạng {layer, max_layer, chest}, :683-684).
  // Ghi SAU khi phiên fixture đóng VÀ persist đã ghi xong (chờ `online_at` về NULL như mục 6b; không
  // chờ thì persist của phiên đóng đè lại, gặp thật ở J338: DB có noEnd nhưng Login nạp lại rỗng).
  if (o.noEnd) {
    for (let i = 0; i < 80; i += 1) {
      const rows = lib.dbSql(c, "SELECT online_at FROM characters WHERE id = $1", [characterId]);
      if (!rows.length || rows[0].online_at === null) break;
      await lib.sleep(200);
    }
    const rows = lib.dbSql(c, "SELECT data FROM characters WHERE id = $1", [characterId]);
    const data = rows.length ? (typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data) : {};
    data.misc = data.misc || {};
    data.misc.noEnd = Object.assign({}, data.misc.noEnd || {}, o.noEnd);
    lib.dbSql(c, "UPDATE characters SET data = $1::jsonb WHERE id = $2", [JSON.stringify(data), characterId]);
  }

  // 7. Đọc lại ĐÚNG những gì DB/state có, để kịch bản biết chắc tài khoản đã đúng hồ sơ.
  const finalInfo = { player_attr: attr1 };
  const out = {
    slot, server, user, pass, account_id: accountId, session: up[1], character_id: characterId,
    name: teamName, guide: guideStep,
    level: Number(attr1.team_lv || cur.level), gold: Number(attr1.gold || 0), stone: Number(attr1.stone || 0),
    sp: Number(attr1.sp || 0), vip: Number(attr1.vip_lv || 0),
    items: items.map((i) => ({ kind: i.kind, id: i.id, count: i.count })),
    arena, mines: mines && mines.map((m) => ({ id: m.id, types: m.types, status: m.status })),
    mineCap, admin_id: adminId,
  };
  if (o.out) {
    fs.mkdirSync(path.dirname(path.resolve(o.out)), { recursive: true });
    fs.writeFileSync(o.out, JSON.stringify(out, null, 2) + "\n");
  }
  return out;
}

module.exports = { build };

if (require.main === module) {
  (async () => {
    const o = {
      slot: opt("slot", process.env.CLICK_SLOT || 1),
      user: opt("user"), pass: opt("pass"), server: opt("server", undefined),
      lv: opt("lv"), gold: opt("gold"), stone: opt("stone"), sp: opt("sp"), vip: opt("vip"),
      items: opt("items"), kind: opt("kind", "item"), heroes: opt("heroes"), guide: opt("guide", "done"),
      name: opt("name"), arena: flag("arena"), dark: flag("dark"), heroLv: opt("hero-lv"),
      mines: flag("mines"), out: opt("out"),
    };
    const res = await build(o);
    if (flag("json")) {
      process.stdout.write(JSON.stringify(res) + "\n");
    } else {
      console.log("PASS  tài khoản sẵn sàng: " + res.user + " / " + res.pass +
        " · id nhân vật " + res.character_id + " (tài khoản " + res.account_id + ")" +
        " · cấp " + res.level + " · vàng " + res.gold + " · KC " + res.stone + " · VIP " + res.vip +
        (res.arena ? " · đấu trường hạng " + res.arena.rank + " (" + res.arena.foes + " đối thủ)" : "") +
        (res.mines ? " · " + res.mines.length + " mỏ cứ điểm đủ giờ (holdCap " + res.mineCap + ")" : ""));
      process.stdout.write(JSON.stringify(res) + "\n");
    }
    process.exit(0);
  })().catch((e) => { console.error("LỖI fixture: " + (e && e.message)); process.exit((e && e.exitCode) || 1); });
}
