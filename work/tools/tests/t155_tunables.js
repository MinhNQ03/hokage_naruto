// J155 — THÔNG SỐ chỉnh được từ console admin cho (1) Kẹo khai thác Cứ Điểm, (2) Kẹo cướp được,
// (3) vàng/kim cương quyên góp Phát triển bang.
//
// Trước J155 cả ba số là hằng số trong code nên admin không chỉnh được:
//   · work/server/mineral_state.js:39-48 yieldOf() — `cards: 5 * Math.floor(units / 20)`;
//   · work/server/handlers/zz_modes.js:783 — `tg_num = yieldOf(..., full, true).cards`;
//   · work/server/guild_store.js:60-63 DONATIONS gold.cost=100000/limit=5, diamond.cost=100/limit=3.
// Sau J155 chúng là tunable `mine.candy_per_period`, `mine.candy_plunder_pct`, `guild.donate_gold_cost`,
// `guild.donate_stone_cost`, `guild.donate_gold_limit`, `guild.donate_stone_limit`; code đọc TUNE.get
// MỖI LẦN dùng nên đổi ở console admin là áp ngay (không restart).
//
// Test này chạy ĐÚNG đường người chơi (WebSocket) + đổi số qua ĐÚNG API admin (/api/tunables):
//   A. Mặc định ⇒ số CŨ: Kẹo khai thác 4 giờ = 20, cướp = 10 (nửa kỳ), quyên góp 100.000 vàng / 100 KC.
//   B. Đổi khoá ⇒ số MỚI ở cả 3 chỗ (thu hoạch, AfterPlunderTreasure, GuildDonate + GuildGrowthInfo).
//   C. Trả về mặc định ⇒ số CŨ trở lại.
//   N. Đối chứng âm: nạp NGUYÊN VĂN mineral_state.js + guild_store.js của master trước khi sửa và chứng
//      minh cùng phép kiểm đó ĐỎ (code cũ bỏ qua tunable).
//
// Chạy: MOCK_PORT=9155 PGDATABASE=ninja_test node work/tools/tests/t155_tunables.js
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");

const REPO = path.join(__dirname, "../../..");
const ROOT = path.join(REPO, "work");
const SERVER = path.join(ROOT, "server");
const ADMIN_DIR = path.join(ROOT, "admin");
const PORTS = require(path.join(__dirname, "../ports"));

const SCHEMA = PORTS.schema("t155");
process.env.PGDATABASE = PORTS.testDatabase();
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));
const MINERAL = require(path.join(SERVER, "mineral_state"));
const TUNE = require(path.join(SERVER, "tunables"));
const G = require(path.join(SERVER, "guild_store"));
const adjust = require(path.join(ADMIN_DIR, "api/adjust"));

const H = new Harness({
  schema: SCHEMA,
  mockPort: PORTS.mockPort(0, "T155_MOCK_PORT"),
  adminPort: PORTS.adminPort(0, "T155_ADMIN_PORT"),
});
const check = (ok, msg) => H.check(msg, ok);
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const CANDY = 10210;  // item "Kẹo" (mineral_state.CANDY_ITEM)
const TICKET = 40010; // item "Thẻ Càn Quét"

const bagOf = async (ws) => {
  const out = {};
  for (const it of Object.values(D(await H.rpc("BagInfo", [], ws)).items || {})) out[Number(it.item_id)] = Number(it.amount);
  return out;
};
const attrOf = async (ws) => D(await H.rpc("PlayerInfo", [], ws)).player_attr || {};
const heroIds = async (ws) => Object.keys(D(await H.rpc("GetHeros", [], ws)).heros || {}).map(Number);

// Đổi thông số qua ĐÚNG API admin (route POST /api/tunables — work/admin/server.js:74).
async function setTune(key, value) {
  const r = await H.api.post("/api/tunables", { key, value, reason: "T155 kiểm thông số " + key });
  if (r.status !== 200) throw new Error("đặt " + key + "=" + value + " lỗi " + r.status + ": " + JSON.stringify(r.body));
  await H.sleep(600); // NOTIFY → mock nạp lại giá trị
  return r.body;
}
async function tuneValues() {
  const r = await H.api.get("/api/tunables");
  const out = {};
  for (const row of (r.body && r.body.rows) || []) out[row.key] = row;
  return out;
}

// Mỏ "đã đào đủ giờ" của nhân vật ĐANG OFFLINE (sửa DB rồi đăng nhập lại — như t14c E).
async function ripen(accId, back) {
  return sql(`update characters set data = jsonb_set(data, '{misc,treasures}', (
      select jsonb_agg(jsonb_set(jsonb_set(t, '{create_time}', to_jsonb((t->>'create_time')::bigint - $2)),
                                         '{plunder_time}', to_jsonb((t->>'plunder_time')::bigint - $2)))
      from jsonb_array_elements(data->'misc'->'treasures') t))
    where account_id=$1`, [accId, back]);
}
async function relogin(p) {
  const reg = await (await fetch(H.mock + "/auth?api=signin", {
    method: "POST", body: JSON.stringify([p.username, p.password]),
  })).json();
  const key = Array.isArray(reg) ? reg[1] : p.sessionKey;
  if (p.ws) { try { p.ws.close(); } catch (e) { /* đã đóng */ } }
  for (let i = 0; i < 80; i += 1) {
    const rows = await sql("select online_at from characters where account_id=$1", [p.accountId]);
    if (rows.length && !rows[0].online_at) break;
    await H.sleep(150);
  }
  const ws = await H.connect();
  const lg = await H.rpc("Login", [p.accountId, key, 1], ws);
  if (errOf(lg)) throw new Error("Login lại lỗi: " + JSON.stringify(errOf(lg)));
  await H.rpc("PlayerInfo", [], ws);
  p.ws = ws;
  return ws;
}

// Khai thác 1 cứ điểm rồi thu hoạch: trả {cards, candyDelta, ticketDelta, err}.
async function digRipHarvest(p, types, back) {
  const ws = p.ws;
  const hero = (await heroIds(ws))[0];
  const dug = await H.rpc("DugTreasure", [types, String(hero)], ws);
  check(!errOf(dug), "chiếm cứ điểm types=" + types + " (DugTreasure)");
  const ws2 = await relogin(p);
  await ripen(p.accountId, back);
  const ws3 = await relogin(p);
  const list = D(await H.rpc("PlayerTreasure", [], ws3)).treasures || [];
  const t = list.find((x) => Number(x.types) === Number(types)) || list[0];
  const b0 = await bagOf(ws3);
  const rv = await H.rpc("ReviceTreasure", [t ? t.id : 0], ws3);
  const b1 = await bagOf(ws3);
  return {
    err: errOf(rv), cards: Number(D(rv).cards) || 0,
    candyDelta: (b1[CANDY] || 0) - (b0[CANDY] || 0), ticketDelta: (b1[TICKET] || 0) - (b0[TICKET] || 0),
  };
}

// Cướp cứ điểm thắng: tìm mỏ địch rồi mở/đóng trận như client (MineralTeamSet.js:743, FightScene.js:1072).
async function plunder(p) {
  const ws = p.ws;
  const s = await H.rpc("SearchTreasure", [], ws);
  if (errOf(s)) return { err: errOf(s) };
  const found = D(s).treasure || {};
  const bf = await H.rpc("BeforePlunderTreasure", [found.player_id, found.id, String((await heroIds(ws))[0])], ws);
  if (errOf(bf)) return { err: errOf(bf) };
  const af = await H.rpc("AfterPlunderTreasure", [D(bf).sign, 1, ""], ws);
  return { err: errOf(af), tg_num: Number(D(af).tg_num) || 0, tickets: Number(D(af).tickets) || 0 };
}

(async () => {
  const tmp = [];
  try {
    await H.prepare();
    await H.startAdmin();
    await H.startMock();
    await H.loginAdmin();
    const adminId = Number((await sql("SELECT id FROM admin_users WHERE username=$1", [H.ownerUser]))[0].id);

    // ---------- A. MẶC ĐỊNH (console hiện đúng giá trị code cũ) ----------
    const t0 = await tuneValues();
    const DEFAULTS = {
      "mine.candy_per_period": 5, "mine.candy_plunder_pct": 100,
      "guild.donate_gold_cost": 5000000, "guild.donate_stone_cost": 5000,   // 16/11 người dùng: bang cấp 1–6 = 5tr vàng / 5000 KC
      "guild.donate_gold_limit": 5, "guild.donate_stone_limit": 3,
    };
    for (const k of Object.keys(DEFAULTS)) {
      check(!!t0[k] && Number(t0[k].def) === DEFAULTS[k] && Number(t0[k].value) === DEFAULTS[k],
        "A1 console admin thấy khoá " + k + " mặc định " + DEFAULTS[k] + " (def=" + (t0[k] && t0[k].def) + ")");
    }
    check(t0["mine.candy_per_period"] && /MineralItemRender\.js:469/.test(String(t0["mine.candy_per_period"].warn || "")),
      "A2 khoá Kẹo có warn: client tự tính số cũ (MineralItemRender.js:469)");

    // 4 lượt cướp trong test ⇒ nới lượt cướp/ngày bằng chính tunable có sẵn (không đổi luật khác).
    await setTune("mineral.plunder_cap_base", 20);

    const p = await H.playAs(1, "t155");
    await adjust.adjust({
      params: [p.characterId],
      body: { level: 29, gold: 20000000, stone: 5000, reason: "T155 dựng Lv30 + tiền để kiểm quyên góp bang" },
      admin: { id: adminId }, ip: "127.0.0.1",
    });
    let attr = {};
    for (let i = 0; i < 40; i += 1) {
      attr = await attrOf(p.ws);
      if (Number(attr.team_lv) >= 30 && Number(attr.gold) >= 200000) break;
      await H.sleep(200);
    }
    check(Number(attr.team_lv) >= 30, "A3 GM cấp cấp đội 30 (thấy " + attr.team_lv + ")");

    const m1 = await digRipHarvest(p, 1, 15000);
    check(!m1.err && m1.cards === 20 && m1.candyDelta === 20 && m1.ticketDelta === 10,
      "A4 khai thác 4 giờ mặc định: Kẹo=" + m1.cards + " (delta túi " + m1.candyDelta + "), thẻ=" + m1.ticketDelta + " — đúng code cũ 5×floor(80/20)=20");

    const pl1 = await plunder(p);
    check(!pl1.err && pl1.tg_num === 10 && pl1.tickets === 5,
      "A5 cướp mặc định: tg_num=" + pl1.tg_num + ", thẻ=" + pl1.tickets + " — đúng code cũ 5×floor(40/20)=10");

    // ---------- B. ĐỔI KHOÁ QUA ADMIN ⇒ SỐ MỚI ----------
    await setTune("mine.candy_per_period", 10);
    const m2 = await digRipHarvest(p, 2, 15000);
    check(!m2.err && m2.cards === 40 && m2.candyDelta === 40 && m2.ticketDelta === 20,
      "B1 mine.candy_per_period=10 ⇒ khai thác ra Kẹo=" + m2.cards + " (delta túi " + m2.candyDelta + "), thẻ=" + m2.ticketDelta + " — áp ngay, không restart");

    const pl2 = await plunder(p);
    check(!pl2.err && pl2.tg_num === 20 && pl2.tickets === 10,
      "B2 cùng hệ số 10 ⇒ cướp ra tg_num=" + pl2.tg_num + ", thẻ=" + pl2.tickets + " (gấp đôi 10)");

    await setTune("mine.candy_plunder_pct", 50);
    const pl3 = await plunder(p);
    check(!pl3.err && pl3.tg_num === 10 && pl3.tickets === 5,
      "B3 mine.candy_plunder_pct=50 ⇒ cướp còn tg_num=" + pl3.tg_num + " (nửa của 20), thẻ=" + pl3.tickets + " = floor(Kẹo/2)");

    // ---------- C. TRẢ VỀ MẶC ĐỊNH ⇒ SỐ CŨ ----------
    await setTune("mine.candy_per_period", 5);
    await setTune("mine.candy_plunder_pct", 100);
    const m3 = await digRipHarvest(p, 3, 15000);
    check(!m3.err && m3.cards === 20 && m3.candyDelta === 20,
      "C1 trả mặc định ⇒ khai thác lại ra Kẹo=" + m3.cards + " (delta " + m3.candyDelta + ")");
    const pl4 = await plunder(p);
    check(!pl4.err && pl4.tg_num === 10 && pl4.tickets === 5,
      "C2 trả mặc định ⇒ cướp lại ra tg_num=" + pl4.tg_num + ", thẻ=" + pl4.tickets);

    // ---------- D. PHÁT TRIỂN BANG: VÀNG / KIM CƯƠNG ----------
    const created = await H.rpc("CreateGroup", ["BangT155", 20806], p.ws);
    check(!errOf(created), "D0 tạo bang (Lv30, 1000 KC) để kiểm quyên góp: " + JSON.stringify(errOf(created) || {}));
    const g0 = D(await H.rpc("GuildGrowthInfo", [], p.ws)).donations || {};
    check(Number((g0.gold || {}).cost) === 5000000 && Number((g0.gold || {}).limit) === 5
      && Number((g0.diamond || {}).cost) === 5000 && Number((g0.diamond || {}).limit) === 3,
      "D1 GuildGrowthInfo mặc định: vàng cost=" + (g0.gold || {}).cost + " limit=" + (g0.gold || {}).limit
      + ", KC cost=" + (g0.diamond || {}).cost + " limit=" + (g0.diamond || {}).limit);

    let a0 = await attrOf(p.ws);
    const dg1 = await H.rpc("GuildDonate", ["gold"], p.ws);
    let a1 = await attrOf(p.ws);
    const g1 = D(dg1).donations || {};
    check(!errOf(dg1) && Number(a0.gold) - Number(a1.gold) === 5000000 && Number((g1.gold || {}).cost) === 5000000
      && Number((g1.gold || {}).left) === 4,
      "D2 GuildDonate vàng mặc định: trừ " + (Number(a0.gold) - Number(a1.gold)) + " (cần 5000000), còn "
      + (g1.gold || {}).left + "/" + (g1.gold || {}).limit);

    await setTune("guild.donate_gold_cost", 5000);
    await setTune("guild.donate_gold_limit", 2);
    const g2 = D(await H.rpc("GuildGrowthInfo", [], p.ws)).donations || {};
    check(Number((g2.gold || {}).cost) === 5000 && Number((g2.gold || {}).limit) === 2,
      "D3 đổi cost=5000/limit=2 ⇒ GuildGrowthInfo hiện cost=" + (g2.gold || {}).cost + " limit=" + (g2.gold || {}).limit);
    a0 = await attrOf(p.ws);
    const dg2 = await H.rpc("GuildDonate", ["gold"], p.ws);
    a1 = await attrOf(p.ws);
    check(!errOf(dg2) && Number(a0.gold) - Number(a1.gold) === 5000,
      "D4 GuildDonate vàng theo số mới: trừ " + (Number(a0.gold) - Number(a1.gold)) + " (cần 5000)");
    const dg3 = await H.rpc("GuildDonate", ["gold"], p.ws);
    check(!!errOf(dg3), "D5 limit=2 ⇒ lượt thứ 2 (đã dùng 2) bị từ chối: " + JSON.stringify(errOf(dg3) || {}));

    await setTune("guild.donate_stone_cost", 40);
    a0 = await attrOf(p.ws);
    const dd = await H.rpc("GuildDonate", ["diamond"], p.ws);
    a1 = await attrOf(p.ws);
    const gd = D(dd).donations || {};
    check(!errOf(dd) && Number(a0.stone) - Number(a1.stone) === 40 && Number((gd.diamond || {}).cost) === 40,
      "D6 GuildDonate KC theo số mới: trừ " + (Number(a0.stone) - Number(a1.stone)) + " KC (cần 40), reply cost="
      + (gd.diamond || {}).cost);

    await setTune("guild.donate_gold_cost", 5000000);
    await setTune("guild.donate_gold_limit", 5);
    await setTune("guild.donate_stone_cost", 5000);
    const g3 = D(await H.rpc("GuildGrowthInfo", [], p.ws)).donations || {};
    check(Number((g3.gold || {}).cost) === 5000000 && Number((g3.gold || {}).limit) === 5
      && Number((g3.diamond || {}).cost) === 5000,
      "C3 trả mặc định ⇒ GuildGrowthInfo lại 100000/5 và 100 (KC)");

    // ---------- N. ĐỐI CHỨNG ÂM: code master trước khi sửa KHÔNG đọc tunable ----------
    const base = process.env.T155_BASE_COMMIT
      || (process.env.T155_BASE_BRANCH && execFileSync("git", ["rev-parse", process.env.T155_BASE_BRANCH], { cwd: REPO, encoding: "utf8" }).trim())
      // 23/11: ref cũ "main/master" (remote đã bỏ) ⇒ test chết. Ghim cha-1 của merge T155 c8aaa72e = master ngay TRƯỚC T155.
      || "aa0d6ab9832f42e5752ba7d41e2e4a3bba27eb47";
    const oldFiles = { mineral_state: path.join(SERVER, ".t155old_mineral_state.js"), guild_store: path.join(SERVER, ".t155old_guild_store.js") };
    for (const [name, file] of Object.entries(oldFiles)) {
      fs.writeFileSync(file, execFileSync("git", ["show", base + ":work/server/" + name + ".js"], { cwd: REPO, encoding: "utf8" }));
      tmp.push(file);
    }
    const OLD_M = require(oldFiles.mineral_state);
    const OLD_G = require(oldFiles.guild_store);
    await TUNE.reload({ query: async () => ({ rows: [
      { key: "mine.candy_per_period", value: "10" },
      { key: "mine.candy_plunder_pct", value: "50" },
      { key: "guild.donate_gold_cost", value: "5000" },
    ] }) });
    const oldCards = OLD_M.yieldOf(1, 20, 14400, false).cards;
    const newCards = MINERAL.yieldOf(1, 20, 14400, false).cards;
    check(oldCards === 20 && newCards === 40,
      "N1 đối chứng âm (" + base.slice(0, 8) + "): code cũ cards=" + oldCards + " (bỏ qua tunable 10) ⇒ phép kiểm B1 ĐỎ; code mới=" + newCards);
    check(Number(OLD_M.plunderCandy ? 0 : 1) === 1 && OLD_M.yieldOf(1, 20, 14400, true).cards === 10,
      "N2 code cũ không có plunderCandy: cướp luôn = 10, không đọc mine.candy_plunder_pct");
    check(Number(OLD_G.DONATIONS.gold.cost) === 100000 && Number(G.DONATIONS.gold.cost) === 5000,
      "N3 đối chứng âm: DONATIONS.gold.cost cũ=" + OLD_G.DONATIONS.gold.cost + " (hằng số) ⇒ D2/D3 ĐỎ; mới=" + G.DONATIONS.gold.cost);
    TUNE.resetCache();

    for (const f of tmp) { try { fs.unlinkSync(f); } catch (e) { /* đã xoá */ } }
    tmp.length = 0;
  } catch (e) {
    console.log("FAIL  ngoại lệ: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
    H.fail += 1;
  } finally {
    for (const f of tmp) { try { fs.unlinkSync(f); } catch (e) { /* đã xoá */ } }
    await H.finish();
  }
})();
