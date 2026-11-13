// J112 / T34 — Đá/ngọc (#181): không hiện trong màn Ngọc, không khảm/gỡ/ghép được, chỉ số ngọc không
// vào chiến lực.
//
// GỐC (đọc từ client + ConfigData, không đoán):
//  · Màn Ngọc (`PartnerGem.js`) đọc danh sách từ `gamePlayer.tactics` (`Tactic.getAllGems`,
//    `Tactic.js:287-305`) — kho đó chỉ nạp bằng push `Secret`/reply `GetSecrets`. Trang bị nằm trong
//    túi (`Equip` push → `gamePlayer.equips`) KHÔNG hiện ở màn Ngọc, nên ngọc phải là BẢN GHI secret
//    (`equip.type = 3`, 30 dòng bảng `equip`; rơi từ `box_drop` id 4139 box 40054 `item_id 40101 type 2`).
//  · Khảm: `PartnerGem.js:441` gửi `WearSecret [heroId, equip.skill_pos + Tactic.gemPosStart(100), gemId]`
//    (`Tactic.js:259`), gỡ `UnWearSecret [gemId]` (`PartnerGem.js:459`). Trước J112 `zzz_secrets.js`
//    trả "chưa hỗ trợ" cho pos > 100.
//  · Ghép: `PartnerGemCompound.js:89` gửi `UpgradeGem [equipId, type]` (0 = một lần, 1 = ghép hết);
//    cần `forge_amount` viên CÙNG id CHƯA khảm (`Tactic.getGemByEquipId`, `Tactic.js:354-368`), phí
//    `forge_coin` vàng hoặc `forge_item_id`×`forge_item_amount`, ra `forge_id`; `forge_id = 0` = trần.
//  · Chiến lực: client cộng `equip_level[lv][quality].fight_value` của ngọc (vòng `_tacticSkills`,
//    `Hero.js:676-696`) + `Hero.getGemStatPower` (`Hero.js:1116-1141`).
//
// Chạy: MOCK_PORT=55000 PGDATABASE=ninja_test T34_SCHEMA=j127 node work/tools/tests/t34_gems.js
const path = require("path");
const fs = require("fs");
const Module = require("module");
const { execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const SERVER = path.join(__dirname, "../../server");
const ROOT = path.join(__dirname, "../..");
const REPO = path.join(ROOT, "..");
const CLIENT = path.join(ROOT, "client/src");
const CONF = require(path.join(ROOT, "decoded/res_vn/res/ConfigData.json"));
const BASE_COMMIT = process.env.T34_BASE_COMMIT || "fc68c993";
const H = new Harness({
  schema: process.env.T34_SCHEMA || PORTS.schema("t34"),
  mockPort: PORTS.mockPort(34, "T34_MOCK_PORT"),
  adminPort: PORTS.adminPort(34, "T34_ADMIN_PORT"),
});
const MOCK = H.mock;
// Harness.check nhận (tên, điều kiện, chi tiết); các phép kiểm dưới đây đọc theo thứ tự (điều kiện, tên).
const check = (cond, name, detail) => H.check(name, cond, detail);

const equipCfg = {};
CONF.equip.forEach((r) => { equipCfg[Number(r.id)] = r; });
const skillCfg = {};
CONF.skill.forEach((r) => { skillCfg[Number(r.id)] = r; });
const equipLevel = {};
CONF.equip_level.forEach((r) => { (equipLevel[Number(r.lv)] = equipLevel[Number(r.lv)] || {})[Number(r.quality)] = Number(r.fight_value) || 0; });

const D = (p) => (p && p.data) || {};
const ERR = (p) => (p && p.error) || null;
const errText = (p) => (p && p.error ? "lỗi " + p.error.code + ": " + p.error.msg : "ok");
const HERO = 10070; // Rock Lee = ninja khởi đầu (STARTER)
const G = { green1: 40101, green2: 40102, blue1: 40301, secret: 30102 };

// Túi ngọc ban đầu: 8 viên Lục ngọc lv1 (ghép được 2 lần), 1 viên Lam ngọc (ô 3), 1 bí kíp (đối chứng ô).
let nid = 1;
const GEMS = [];
for (let i = 0; i < 8; i += 1) GEMS.push({ id: nid++, equip_id: G.green1, lv: 1, exp: 0, pos: 0, status: 0, hero_id: 0 });
GEMS.push({ id: nid++, equip_id: G.blue1, lv: 1, exp: 0, pos: 0, status: 0, hero_id: 0 });
GEMS.push({ id: nid++, equip_id: G.secret, lv: 1, exp: 0, pos: 0, status: 0, hero_id: 0 });

async function auth(api, args) {
  const r = await fetch(MOCK + "/auth?api=" + api, { method: "POST", body: JSON.stringify(args) });
  try { return await r.json(); } catch (e) { return null; }
}
async function login(user, pass) {
  const re = await auth("signin", [user, pass]);
  if (!Array.isArray(re)) throw new Error("signin lỗi: " + JSON.stringify(re));
  const ws = await H.connect();
  const r = await H.rpc("Login", [Number(re[0]), re[1], 1], ws);
  if (ERR(r) || !D(r).player_id) throw new Error("Login: " + JSON.stringify(r.error || r));
  await H.rpc("PlayerInfo", [], ws);
  return { user, pass, ws, charId: Number(D(r).player_id) };
}
async function account(tag) {
  const user = "t34_" + tag + "_" + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  const pass = "pw_t34_1234";
  const reg = await auth("signup", [user, pass]);
  if (!Array.isArray(reg)) throw new Error("signup lỗi: " + JSON.stringify(reg));
  const acc = await login(user, pass);
  acc.accountId = Number(reg[0]);
  return acc;
}
// Fixture (mock nạp lúc Login, giống t28b): cấp đội 80 = mốc mở màn Ngọc (`global_var.GEM_OPEN_LV`
// = 80, `PartnerMain.js:163`), vàng đủ ghép, túi ngọc nằm ở `misc.secrets`.
async function writeFixture(acc) {
  acc.ws.close();
  await H.sleep(800);
  await sql("UPDATE characters SET level = $2, gold = $3, stone = $4 WHERE id = $1",
    [acc.charId, 80, 2000000, 5000], H.schema);
  const row = (await sql("SELECT data FROM characters WHERE id = $1", [acc.charId], H.schema))[0] || {};
  const data = Object.assign({}, row.data || {});
  data.misc = Object.assign({}, data.misc || {}, { secrets: GEMS, secretSeq: { next: nid } });
  data.guide = 999;
  await sql("UPDATE characters SET data = $2 WHERE id = $1", [acc.charId, JSON.stringify(data)], H.schema);
  const hero = { hero_id: HERO, lv: 80, exp: 0, quality: 1, skill_1_lv: 5 };
  const ex = await sql("SELECT 1 FROM character_heroes WHERE character_id = $1 AND hero_id = $2", [acc.charId, HERO], H.schema);
  if (ex.length) await sql("UPDATE character_heroes SET data = $3 WHERE character_id = $1 AND hero_id = $2", [acc.charId, HERO, JSON.stringify(hero)], H.schema);
  else await sql("INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1, $2, $3)", [acc.charId, HERO, JSON.stringify(hero)], H.schema);
  return login(acc.user, acc.pass);
}
const asks = async (acc, fn, params) => H.rpc(fn, params || [], acc.ws);
const secrets = async (acc) => (D(await asks(acc, "GetSecrets", [])).secrets || []);
const pushCount = (ws, name) => ws.messages.filter((p) => p.func_name === name).length;

// Chiến lực client phần NGỌC: `equip_level[lv][quality].fight_value` + `Hero.getGemStatPower`
// (chỉ số gốc `hero` là bản ghi chưa cộng ngọc). Trả phần CHÊNH LỆCH so với không có ngọc.
const STAT = { 3: "maxhp", 4: "magicDmg", 7: "physicDmg", 8: "physicDef", 9: "magicDef" };
const WEIGHT = { maxhp: 0.1, magicDmg: 0.6, physicDmg: 0.6, physicDef: 0.3, magicDef: 0.3 };
function gemPowerDelta(rec, gemEquipIds) {
  const base = { maxhp: Number(rec.hp), magicDmg: Number(rec.mp), physicDmg: Number(rec.atk), physicDef: Number(rec.def), magicDef: Number(rec.mp_def) };
  const v = Object.assign({}, base);
  let fight = 0;
  for (const id of gemEquipIds) {
    const eq = equipCfg[id];
    const sk = skillCfg[Number(eq.skill)];
    fight += Number((equipLevel[1] || {})[Number(sk.quality)]) || 0; // ngọc luôn lv 1
    for (let j = 1; j <= 3; j += 1) {
      const p = "var_" + j + "_";
      const field = STAT[Number(sk[p + "effect"])];
      if (!field) continue;
      const amount = Number(sk[p + "base"]) + 0; // (lv-1)*inc, lv = 1
      if (Number(sk[p + "type"]) === 0) v[field] += amount; else v[field] *= 1 + amount;
    }
  }
  let delta = fight;
  for (const k of Object.keys(WEIGHT)) delta += (v[k] - base[k]) * WEIGHT[k];
  return delta;
}

// ============================================================ A. HỢP ĐỒNG CLIENT (kiểm tĩnh)
function sectionA() {
  const read = (p) => fs.readFileSync(path.join(CLIENT, p), "utf8");
  const gem = read("modules/ninjas/PartnerGem.js");
  const comp = read("modules/ninjas/PartnerGemCompound.js");
  const tactic = read("baseModel/Tactic.js");
  const hero = read("baseModel/Hero.js");
  check(/SVRCMD\.WearSecret, \[this\._hero\.config\.id,[^\]]*Tactic\.gemPosStart/.test(gem)
    && /SVRCMD\.UnWearSecret, \[btn\.gem\.id\]/.test(gem),
    "A1 màn Ngọc gửi WearSecret [heroId, skill_pos+100, gemId] khi khảm và UnWearSecret [gemId] khi gỡ (PartnerGem.js:441,459)");
  check(/Tactic\.gemType = 3/.test(tactic) && /Tactic\.gemPosStart = 100/.test(tactic)
    && /getAllGems = function[\s\S]{0,400}?gamePlayer\.tactics/.test(tactic),
    "A2 ngọc lấy từ `gamePlayer.tactics` (type 3, pos = skill_pos + 100), không lấy từ túi `gamePlayer.equips` (Tactic.js:258-305)");
  check(/sendPackage\(SVRCMD\.UpgradeGem, \[this\.data\.equipId, type\]\)/.test(comp)
    && /forge_amount/.test(comp) && /forge_coin/.test(comp) && /forge_item_id/.test(comp),
    "A3 ghép ngọc gửi UpgradeGem [equipId, type]; client đòi `forge_amount` viên và hiện phí `forge_coin`/`forge_item` (PartnerGemCompound.js:24-89)");
  check(/for \(var i = 0; i < unzipobj\._tacticSkills\.length; i\+\+\)[\s\S]{0,400}?equip_level\[level\]\[quality\]/.test(hero)
    && /getGemStatPower = function[\s\S]{0,1600}?var_/.test(hero),
    "A4 chiến lực client = `equip_level[lv][quality].fight_value` của ngọc + `Hero.getGemStatPower` (Hero.js:676-696,1116-1141)");
}

// ============================================================ B. ĐƯỜNG RƠI NGỌC (đơn vị, cùng code server)
function sectionB() {
  const S = require(path.join(SERVER, "state"));
  S.makeState();
  const st = S.getState();
  st.misc.secrets = [];
  S.grantEquip(G.green1, 3); // đúng đường thưởng BOXDROPTYPE 2 (box_drop id 4139: item_id 40101, type 2)
  const sec = (st.misc.secrets || []).filter((r) => Number(r.equip_id) === G.green1);
  const pushes = st.takePushes();
  check(sec.length === 3, "B1 ngọc rơi vào kho bản ghi `misc.secrets` (3 bản 40101), không mất");
  check(!(st.equips || {})[G.green1], "B2 ngọc KHÔNG vào túi trang bị (`S.equips`), đúng đường client đọc");
  const listGems = (st.misc.secrets || []).filter((r) => {
    const eq = equipCfg[Number(r.equip_id)];
    return eq && Number(eq.type) === 3 && !Number(r.hero_id); // Tactic.getAllGems
  });
  check(listGems.length === 3 && pushes.filter((p) => p.func_name === "Secret" && Number(p.data.secret.equip_id) === G.green1).length === 3,
    "B3 màn Ngọc sẽ thấy đủ 3 viên (Tactic.getAllGems) và nhận push `Secret` cho từng viên");
}

// ============================================================ C. KHẢM / GỠ / GHÉP qua WebSocket
async function snapFight(viewer, acc) {
  const r = await asks(acc, "ArenaInfo", []);
  if (ERR(r)) throw new Error("ArenaInfo(B): " + errText(r));
  const det = await asks(viewer, "PlayerArenaInfo", [acc.charId]);
  if (ERR(det)) throw new Error("PlayerArenaInfo: " + errText(det));
  const def = JSON.parse(D(det).def_heros || "[]");
  return { fight: Number(D(det).fight_value), hero: def[0] || {} };
}

async function sectionC() {
  const B = await writeFixture(await account("b"));
  const A = await account("a");
  await asks(A, "ArenaInfo", []);

  const info = D(await asks(B, "PlayerInfo", []));
  check(Number((info.player_attr || {}).team_lv) >= 80, "C1 cấp đội " + (info.player_attr || {}).team_lv +
    " ≥ GEM_OPEN_LV 80 ⇒ nút/màn Ngọc mở (PartnerMain.js:163)");
  const rec = (D(await asks(B, "GetHeros", [])).heros || {})[String(HERO)] || {};
  check(Number(rec.hero_id) === HERO, "C2 ninja " + HERO + " trong tài khoản");

  const s0 = await secrets(B);
  const bag0 = s0.filter((r) => Number(equipCfg[Number(r.equip_id)].type) === 3 && !Number(r.hero_id));
  check(bag0.length === 9, "C3 GetSecrets trả 9 viên ngọc CHƯA khảm (8 Lục + 1 Lam) → màn Ngọc có danh sách");

  await asks(B, "SetArenaLineup", [2, String(HERO), "", ""]);
  const base = await snapFight(A, B);
  const baseFight = base.fight;

  // --- Khảm: Lục ngọc (skill_pos 1) vào ô 101, Lam ngọc (skill_pos 3) vào ô 103
  const green = bag0.find((r) => Number(r.equip_id) === G.green1);
  const blue = bag0.find((r) => Number(r.equip_id) === G.blue1);
  const w1 = await asks(B, "WearSecret", [HERO, 101, green.id]);
  check(!ERR(w1), "C4 khảm Lục ngọc vào ô 101 thành công (" + errText(w1) + ") — trước J112 báo 'chưa hỗ trợ'");
  const w3 = await asks(B, "WearSecret", [HERO, 103, blue.id]);
  check(!ERR(w3), "C5 khảm Lam ngọc (skill_pos 3) vào ô 103 thành công (" + errText(w3) + ")");
  const s1 = await secrets(B);
  const g1 = s1.find((r) => Number(r.id) === Number(green.id)) || {};
  const b1 = s1.find((r) => Number(r.id) === Number(blue.id)) || {};
  check(Number(g1.pos) === 101 && Number(g1.status) === 1 && Number(g1.hero_id) === HERO
    && Number(b1.pos) === 103 && Number(b1.hero_id) === HERO,
    "C6 bản ghi sau khảm: pos 101/103, status 1, hero_id " + HERO + " ⇒ ngọc RỜI túi (Tactic.getAllGems loại heroId)");
  const stillBag = s1.filter((r) => Number(equipCfg[Number(r.equip_id)].type) === 3 && !Number(r.hero_id));
  check(stillBag.length === 7, "C7 túi ngọc còn 7 viên chưa khảm (9 − 2), đúng danh sách client");
  const onHero = s1.filter((r) => Number(r.hero_id) === HERO && Number(equipCfg[Number(r.equip_id)].type) === 3);
  check(onHero.length === 2, "C8 `Tactic.getGemsByHeroId(" + HERO + ")` = 2 ngọc đang khảm ⇒ màn khảm vẽ 2 ô");

  // --- Chiến lực: ảnh chụp đối thủ mang ngọc + đúng công thức client
  await asks(B, "SetArenaLineup", [2, String(HERO), "", ""]);
  const after = await snapFight(A, B);
  const expectDelta = gemPowerDelta(rec, [G.green1, G.blue1]);
  check(Number(after.hero.gem_1_id) === G.green1 && Number(after.hero.gem_3_id) === G.blue1,
    "C9 ảnh chụp đối thủ có `gem_1_id`/`gem_3_id` = " + after.hero.gem_1_id + "/" + after.hero.gem_3_id);
  check(Math.abs((after.fight - baseFight) - expectDelta) <= 1,
    "C10 chiến lực tăng " + (after.fight - baseFight) + " = công thức client " + expectDelta.toFixed(2) +
    " (fight_value ngọc + getGemStatPower), gốc " + baseFight + " → " + after.fight);

  // --- Gỡ: về túi
  const u1 = await asks(B, "UnWearSecret", [green.id]);
  const s2 = await secrets(B);
  const g2 = s2.find((r) => Number(r.id) === Number(green.id)) || {};
  check(!ERR(u1) && Number(g2.pos) === 0 && Number(g2.status) === 0 && !Number(g2.hero_id),
    "C11 gỡ ngọc: record về pos 0/status 0/hero_id 0 ⇒ lại nằm trong túi ngọc (" + errText(u1) + ")");

  // --- Chặn (câu tiếng Việt): sai ô, ô đã có ngọc, ngọc vào ô bí kíp, bí kíp vào ô ngọc
  const wrongSlot = await asks(B, "WearSecret", [HERO, 102, green.id]);
  check(ERR(wrongSlot) && /ô 2/.test(wrongSlot.error.msg), "C12 chặn khảm sai ô: " + errText(wrongSlot));
  await asks(B, "UnWearSecret", [blue.id]);
  const s3 = await secrets(B);
  const secRec = s3.find((r) => Number(r.equip_id) === G.secret);
  const lock1 = await asks(B, "WearSecret", [HERO, 101, green.id]);
  const green2 = s3.find((r) => Number(r.equip_id) === G.green1 && Number(r.id) !== Number(green.id) && !Number(r.hero_id));
  const lock2 = await asks(B, "WearSecret", [HERO, 101, green2.id]); // ô đã có ngọc
  check(!ERR(lock1) && !ERR(lock2), "C13 ô đã có ngọc thì thay thẳng (T51): " + errText(lock2));
  const gIntoSecret = await asks(B, "WearSecret", [HERO, 1, green.id]);
  check(ERR(gIntoSecret) && /ô bí kíp/.test(gIntoSecret.error.msg), "C14 ngọc không khảm vào ô bí kíp: " + errText(gIntoSecret));
  const secIntoGem = await asks(B, "WearSecret", [HERO, 101, secRec.id]);
  check(ERR(secIntoGem) && /không phải ngọc/.test(secIntoGem.error.msg), "C15 bí kíp không khảm vào ô ngọc: " + errText(secIntoGem));
  // J170: ô 104..106 nay dành cho đá MỚI 404xx-406xx (khi bật); ngọc CŨ 401xx-403xx vẫn không vào 104/105/106.
  const slot4 = await asks(B, "WearSecret", [HERO, 104, green.id]);
  const slot5 = await asks(B, "WearSecret", [HERO, 105, green.id]);
  const slot6 = await asks(B, "WearSecret", [HERO, 106, green.id]);
  check(ERR(slot4) && ERR(slot5) && ERR(slot6), "C16 ngọc CŨ (401xx-403xx) không khảm được ô 104/105/106: " + errText(slot4) + " | " + errText(slot5) + " | " + errText(slot6));

  // --- Ghép: 4 Lục ngọc lv1 + 10.000 vàng → 1 Lục ngọc lv2
  await asks(B, "UnWearSecret", [green.id]);
  await asks(B, "UnWearSecret", [green2.id]); // T51: C13 thay thẳng nên green2 đang khảm ô 101
  const goldBefore = Number((D(await asks(B, "PlayerInfo", [])).player_attr || {}).gold);
  const before = (await secrets(B));
  const n1 = before.filter((r) => Number(r.equip_id) === G.green1 && !Number(r.hero_id)).length;
  const m1 = await asks(B, "UpgradeGem", [G.green1, 0]);
  const after1 = await secrets(B);
  const n2 = after1.filter((r) => Number(r.equip_id) === G.green1 && !Number(r.hero_id)).length;
  const n2x = after1.filter((r) => Number(r.equip_id) === G.green2).length;
  const goldAfter = Number((D(await asks(B, "PlayerInfo", [])).player_attr || {}).gold);
  const cfgG = equipCfg[G.green1];
  check(!ERR(m1) && n2 === n1 - Number(cfgG.forge_amount) && n2x === 1,
    "C17 ghép 1 lần: " + n1 + " → " + n2 + " viên 40101 + " + n2x + " viên 40102 (cần " + cfgG.forge_amount + ") " + errText(m1));
  check(goldBefore - goldAfter === Number(cfgG.forge_coin),
    "C18 trừ đúng phí " + cfgG.forge_coin + " vàng (trước " + goldBefore + " → sau " + goldAfter + ")");
  check(pushCount(B.ws, "DeleteSecret") >= Number(cfgG.forge_amount), "C19 có push `DeleteSecret` cho từng viên bị ăn (" + pushCount(B.ws, "DeleteSecret") + ")");

  // --- Ghép hết (type 1) + thiếu liệu + trần cấp
  const m2 = await asks(B, "UpgradeGem", [G.green1, 1]);
  const after2 = await secrets(B);
  const left = after2.filter((r) => Number(r.equip_id) === G.green1 && !Number(r.hero_id)).length;
  const made2 = after2.filter((r) => Number(r.equip_id) === G.green2).length;
  check(!ERR(m2) && left < Number(cfgG.forge_amount) && made2 === 2,
    "C20 'ghép hết' (type 1): 40101 còn " + left + " viên, 40102 = " + made2 + " " + errText(m2));
  const m3 = await asks(B, "UpgradeGem", [G.green1, 0]);
  check(ERR(m3) && /Không đủ/.test(m3.error.msg), "C21 thiếu đá thì chặn bằng câu tiếng Việt: " + errText(m3));
  const top = await asks(B, "UpgradeGem", [40110, 0]);
  check(ERR(top) && /cao nhất/.test(top.error.msg), "C22 ngọc trần (forge_id 0) bị chặn: " + errText(top));

  // --- Lưu DB: khảm lại 1 viên rồi đăng nhập lại vẫn đúng
  const wLast = await asks(B, "WearSecret", [HERO, 103, blue.id]);
  check(!ERR(wLast), "C23 khảm lại Lam ngọc vào ô 103 trước khi đăng nhập lại (" + errText(wLast) + ")");
  B.ws.close();
  await H.sleep(900);
  const B2 = await login(B.user, B.pass);
  const s4 = await secrets(B2);
  const kept = s4.filter((r) => Number(r.equip_id) === G.green2).length;
  const worn = s4.filter((r) => Number(r.pos) === 103 && Number(r.hero_id) === HERO);
  check(worn.length === 1 && Number(worn[0].equip_id) === G.blue1 && kept === 2,
    "C24 đăng nhập lại: giữ ngọc đang khảm ô 103 + " + kept + " ngọc lv2 trong túi (lưu DB `misc.secrets`)");
  const gold3 = Number((D(await asks(B2, "PlayerInfo", [])).player_attr || {}).gold);
  check(gold3 === goldAfter - (made2 - 1) * Number(cfgG.forge_coin), "C25 vàng sau khi ghép lưu DB = " + gold3);
  B2.ws.close();
  A.ws.close();
}

// ============================================================ D. ĐỐI CHỨNG ÂM (code cũ ở git)
function oldModule(rel, name) {
  const src = execFileSync("git", ["show", BASE_COMMIT + ":work/server/" + rel], { cwd: REPO, encoding: "utf8", maxBuffer: 1 << 26 });
  const file = path.join(SERVER, path.dirname(rel), name);
  const m = new Module(file, null);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(src, file);
  try { fs.unlinkSync(file); } catch (e) { /* không tạo được file */ }
  return m.exports;
}
function sectionD() {
  const S = require(path.join(SERVER, "state"));
  S.makeState();
  const st = S.getState();
  st.misc.secrets = GEMS.map((g) => Object.assign({}, g));
  const gem = st.misc.secrets.find((r) => Number(r.equip_id) === G.green1);
  const OLD_SEC = oldModule("handlers/zzz_secrets.js", "zzz_secrets_T34_old.js");
  const old = OLD_SEC.WearSecret([HERO, 101, gem.id]);
  check(!!(old && old.error) && /chưa hỗ trợ|khảm ngọc/.test(old.error.msg || ""),
    "D1 đối chứng âm: code cũ từ chối khảm ô 101 (" + (old && old.error ? old.error.msg : "không lỗi") + ") ⇒ C4 bắt được lỗi");
  const NEW_SEC = require(path.join(SERVER, "handlers/zzz_secrets.js"));
  const now = NEW_SEC.WearSecret([HERO, 101, gem.id]);
  check(!now.error && Number(gem.pos) === 101, "D2 code MỚI (cùng state) khảm được ô 101");
  const OLD_SNAP = oldModule("hero_snapshot.js", "hero_snapshot_T34_old.js");
  const rec = { hero_id: HERO, lv: 80, quality: 1, hp: 1000, atk: 900, def: 400, mp: 500, mp_def: 200, cri: 1, mp_cri: 1 };
  const oldSnap = OLD_SNAP.snapshot(rec, st.misc.secrets);
  const newSnap = require(path.join(SERVER, "hero_snapshot.js")).snapshot(rec, st.misc.secrets);
  check(oldSnap.gem_1_id === undefined && oldSnap.fight_value < newSnap.fight_value,
    "D3 đối chứng âm: ảnh chụp cũ KHÔNG có `gem_1_id` và chiến lực " + oldSnap.fight_value +
    " < mới " + newSnap.fight_value + " ⇒ C9/C10 bắt được lỗi");
  check(Number(newSnap.gem_1_id) === G.green1 && Math.abs((newSnap.fight_value - oldSnap.fight_value) - gemPowerDelta(rec, [G.green1])) < 1,
    "D4 chênh lệch " + (newSnap.fight_value - oldSnap.fight_value) + " = công thức client, không phải số bịa");
}

(async () => {
  await H.prepare();
  await H.startMock();
  sectionA();
  sectionB();
  await sectionC();
  sectionD();
  await H.finish();
})().catch(async (e) => {
  console.error("LỖI test: " + (e && e.stack || e));
  try { await H.finish(); } catch (e2) { process.exit(1); }
  process.exit(1);
});
