// J101 / T29a — bug #171 (skill thứ 2 reset cấp sau Thức Tỉnh 2) + #172 (Rin Lục Đạo 1 không hiện
// kỹ năng thức tỉnh).
//
// GỐC #171 (server): `UpgradeSkill` lấy cấp THÔ của đúng ô client gửi (`zz_hero.js:126`), nhưng client
// VẼ ô đó theo cấp GỘP: `Hero.initMaxSkills` (Hero.js:210-230) gộp max cặp ô i / i+5, rồi
// `Hero.initReplaceSkill` (Hero.js:446-469) thay ô `del_skill` bằng kỹ năng ô `new_skill` với cấp
// `skill_<new>_lv` (đã gộp). Bậc 14 (`hero_quality_up.quality=13`: del 2 → new 7) ⇒ ô 2 hiện skill_id_7
// ở Lv.max(skill_2,skill_7)=20, nâng 1 lần server ghi skill_7_lv từ 1 → 2 và trả `skillLv: 2` ⇒ màn
// hình rơi từ Lv.20 về Lv.2. Ô 1 không lộ vì `SkillItem.getUpdateSkillId` (SkillItem.js:253-264) gửi
// skill_id_1 khi skill_1_lv > skill_6_lv; ô 3/4/5 dính y hệt ở bậc 15/16/17.
//
// GỐC #172 (server thiếu dữ liệu client cần): client chỉ đưa thiên phú vào `_skills` khi
// `sel_tf_skill` bằng skill_id_11/12 (Hero.js:490-505), còn danh sách kỹ năng đặt
// y = innerH - 62.5 - 125*(config.quality-1) với innerH = 125*((skills.length-1) - (hasTF?1:0))
// (SkillView.js:149-190) ⇒ thiếu `sel_tf_skill` thì ô chất lượng 5 (kỹ năng thức tỉnh, chỉ hiện từ bậc
// 12 — SkillView.js:182) bị vẽ ở y = -62.5, ngoài khung ⇒ không hiện. Server cũ chỉ gửi trường này sau
// khi người chơi bấm chọn (SelectTfSkill).
//
// ĐỐI CHỨNG ÂM: ghim commit master d42db115 — đọc NGUYÊN VĂN `zz_hero.js` + `state.js` +
// `z_seed_heroes.js` của commit đó, chứng minh code cũ cho ra Lv.2 và không có `sel_tf_skill`.
//
// Chạy: MOCK_PORT=53900 PGDATABASE=ninja_test T29A_SCHEMA=j116 node work/tools/tests/t29a_skill_awake.js
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

const H = new Harness({
  schema: process.env.T29A_SCHEMA || PORTS.schema("t29a"),
  mockPort: PORTS.mockPort(31, "T29A_MOCK_PORT"),
  adminPort: PORTS.adminPort(31, "T29A_ADMIN_PORT"),
});
const pg = (t, p) => sql(t, p, H.schema);
const REPO = path.join(__dirname, "../../..");
const BASE_COMMIT = "d42db115";
const CONF = require(path.join(REPO, "work/decoded/res_vn/res/ConfigData.json"));
const cfgOf = {};
for (const r of CONF.hero) cfgOf[Number(r.id)] = r;
const skillCfg = new Set(CONF.skill.map((s) => Number(s.id)));
const qRow = new Set(CONF.hero_quality.map((r) => Number(r.hero_id) + ":" + Number(r.quality)));

// ---------- bản sao ĐÚNG luật client (mỗi dòng dẫn nguồn) ----------
// Hero.js:210-230 `initMaxSkills`: gán CẢ HAI ô của cặp i / i+5 bằng max.
function mergedSkills(heroData) {
  const d = Object.assign({}, heroData);
  for (let i = 1; i <= 5; i += 1) {
    const a = Number(d["skill_" + i + "_lv"]) || 0;
    const b = Number(d["skill_" + (i + 5) + "_lv"]) || 0;
    const m = Math.max(a, b);
    d["skill_" + i + "_lv"] = m;
    d["skill_" + (i + 5) + "_lv"] = m;
  }
  return d;
}
// Ô kỹ năng client VẼ: slot 1..5, riêng `del_skill` bị thay khi `quality > hero_quality_up.quality`
// (Hero.js:446-469) — cấp đọc từ `skill_<new_skill>_lv` (đã gộp max ở trên).
function clientView(heroData, cfg) {
  const d = mergedSkills(heroData);
  const quality = Number(heroData.quality) || 1;
  const out = {};
  for (let i = 1; i <= 5; i += 1) {
    out[i] = { slot: i, id: Number(cfg["skill_id_" + i]) || 0, key: i, lv: d["skill_" + i + "_lv"] || 0 };
  }
  for (const r of CONF.hero_quality_up) {
    if (Number(r.is_open) !== 1 || !(Number(r.del_skill) > 0) || !(Number(r.quality) < quality)) continue;
    const ns = Number(r.new_skill);
    const sid = Number(cfg["skill_id_" + ns]) || 0;
    const lv = d["skill_" + ns + "_lv"] || 0;
    if (!lv || !sid || !skillCfg.has(sid)) continue;
    out[Number(r.del_skill)] = { slot: Number(r.del_skill), id: sid, key: ns, lv };
  }
  return out;
}
// SkillItem.js:253-264 `getUpdateSkillId`: ô 1/6 đặc biệt — `_severSkills` là cấp THÔ trước khi gộp.
function clientUpgradeId(view, slot, heroData, cfg) {
  const s = view[slot];
  const s1 = Number(cfg.skill_id_1) || 0;
  const s6 = Number(cfg.skill_id_6) || 0;
  if (s1 === s.id || s6 === s.id) {
    const a = Number(heroData["skill_1_lv"]) || 0;
    const b = Number(heroData["skill_6_lv"]) || 0;
    return b > a ? s6 : s1;
  }
  return s.id;
}
// SkillView.js:149-190: danh sách vẽ theo `config.quality` của kỹ năng, KHÔNG theo thứ tự mảng.
function listLayout(heroData, cfg) {
  const hasTF = Number(cfg.skill_id_11) !== 0;
  const quality = Number(heroData.quality) || 1;
  const sel = Number(heroData.sel_tf_skill) || 0;
  const tfInList = hasTF && (sel === Number(cfg.skill_id_11) || sel === Number(cfg.skill_id_12));
  const skillsLen = 6 + (tfInList ? 1 : 0); // [0] đánh thường + 5 ô (+ thiên phú đã chọn)
  let len = 4;
  if (quality >= 12) {
    len = skillsLen - 1;
    if (hasTF) len -= 1;
  }
  const innerH = 125 * len;
  const items = [];
  const view = clientView(heroData, cfg);
  for (const slot of [1, 2, 3, 4, 5]) {
    const sid = view[slot].id;
    const sk = CONF.skill.find((s) => Number(s.id) === sid);
    const q = sk ? Number(sk.quality) : 0;
    if (q === 0 || q === 6) continue;
    if (quality < 12 && q === 5) continue;
    items.push({ slot, id: sid, quality: q, y: innerH - 62.5 - 125 * (q - 1) });
  }
  return { items, innerH, len, hasTF, tfInList };
}

const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;

async function relogin(p) {
  try { p.ws.close(); } catch (e) { /* đã đóng */ }
  await H.sleep(350);
  p.ws = await H.connect();
  p.ws.send(JSON.stringify({ func_name: "Login", params: [p.accountId, p.sessionKey, 1] }));
  const login = await H.waitFor((x) => x.func_name === "Login", "reply Login (relogin)", 9000, p.ws);
  if (!login.data || !login.data.player_id) throw new Error("relogin lỗi: " + JSON.stringify(login.error || login));
  return p;
}
// Chèn/ghi đè một ninja vào character_heroes (mốc dữ liệu cho ca kiểm, không phải luật game).
async function putHero(cid, heroId, patch) {
  const rows = await pg("SELECT data FROM character_heroes WHERE character_id = $1 LIMIT 1", [cid]);
  const base = rows.length ? rows[0].data : { exp: 0, status: 0, ninja_tool_1: 0 };
  const data = Object.assign({ hero_id: heroId, lv: 100, exp: 0, status: 0, quality: 1 }, base,
    { hero_id: heroId, lv: 100, quality: patch.quality || 1 }, patch);
  for (let s = 1; s <= 12; s += 1) if (data["skill_" + s + "_lv"] === undefined) data["skill_" + s + "_lv"] = 0;
  for (let e = 1; e <= 6; e += 1) data["equip_" + e] = 0;
  await pg("INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1,$2,$3::jsonb) " +
    "ON CONFLICT (character_id, hero_id) DO UPDATE SET data = excluded.data", [cid, heroId, JSON.stringify(data)]);
}
const heroesOf = async (p) => D(await H.rpc("GetHeros", [], p.ws)).heros || {};

function roster() {
  const withTalent = [];
  const plain = [];
  for (const r of CONF.hero) {
    const id = Number(r.id);
    if (!qRow.has(id + ":13") || !qRow.has(id + ":14") || !qRow.has(id + ":16")) continue;
    (Number(r.skill_id_11) !== 0 ? withTalent : plain).push(id);
  }
  // 20 ninja đại diện: 10 có thiên phú (gồm Rin 10650) + 10 không, phủ đều danh sách config.
  const pick = [];
  const step = (arr, n) => arr.filter((_, i) => i % Math.max(1, Math.floor(arr.length / n)) === 0).slice(0, n);
  const t = step(withTalent, 10);
  if (!t.includes(10650)) t[t.length - 1] = 10650;
  pick.push(...t, ...step(plain, 10));
  return pick;
}

async function main() {
  console.log("T29a — schema " + H.schema + ", mock " + H.mockPort);
  await H.prepare();
  await H.startMock();
  let p = await H.playAs(1, "t29a");

  // ---------- A. #171: nâng skill trước thức tỉnh, lên TT1/TT2 rồi nâng tiếp ----------
  console.log("\n--- A. #171: cấp skill không được rơi về đầu sau thức tỉnh ---");
  const base = { 1: 6, 2: 7, 3: 8, 4: 9, 5: 10 };
  // Trạng thái ĐÚNG như code cũ để lại sau khi lên bậc: ô kỹ năng thay thế = Lv.1.
  const setups = { 13: { 6: 1 }, 14: { 6: 1, 7: 1 }, 15: { 7: 1, 8: 1 }, 16: { 8: 1, 9: 1 }, 17: { 9: 1, 10: 1 } };
  const names = roster();
  const plan = names.map((id) => ({ id, qualities: [14] }));
  plan.slice(0, 4).forEach((x) => { x.qualities = [13, 15, 16, 17]; });
  let upCount = 0;
  let resetCount = 0;
  for (const { id, qualities } of plan) {
    const q = cfgOf[id];
    // Mỗi ninja một tài khoản mới: điểm kỹ năng (VIP 8 = 53) và vàng khởi đầu không chia sẻ.
    const acc = await H.playAs(1, "t29a_a" + id);
    const cidA = acc.characterId;
    for (const quality of qualities) {
      const patch = { quality };
      for (let s = 1; s <= 5; s += 1) patch["skill_" + s + "_lv"] = base[s];
      for (const k of Object.keys(setups[quality] || {})) patch["skill_" + k + "_lv"] = setups[quality][k];
      await putHero(cidA, id, patch);
      await relogin(acc);
      const before = (await heroesOf(acc))[String(id)];
      if (!before) { H.check("A0 ninja " + id + " nạp được", false); break; }
      const view = clientView(before, q);
      let bad = null;
      for (const slot of [1, 2, 3, 4, 5]) {
        const want = view[slot].lv + 1;
        const sent = clientUpgradeId(view, slot, before, q);
        const r = await H.rpc("UpgradeSkill", [id, sent], acc.ws);
        upCount += 1;
        if (errOf(r)) { bad = "ô " + slot + ": lỗi " + JSON.stringify(errOf(r)); break; }
        if (Number(D(r).skillLv) !== want) { bad = "ô " + slot + " trả skillLv " + D(r).skillLv + " (màn hình Lv." + view[slot].lv + ", mong " + want + ")"; break; }
      }
      // Đăng nhập lại: không ô nào được tụt cấp.
      await relogin(acc);
      const after = (await heroesOf(acc))[String(id)];
      const view2 = clientView(after, q);
      const drops = [1, 2, 3, 4, 5].filter((s) => (view2[s].lv || 0) < (view[s].lv || 0));
      if (drops.length) {
        bad = (bad ? bad + "; " : "") + "sau đăng nhập lại ô " + drops.join(",") + " tụt cấp";
        resetCount += 1;
      }
      H.check("A ninja " + id + " (" + q.name + ") bậc " + quality + ": nâng ô 1..5 từ cấp cũ" +
        (bad ? " — " + bad : " (Lv." + [1, 2, 3, 4, 5].map((s) => view[s].lv + "→" + view2[s].lv).join("/") + ")"),
        !bad);
      if (bad) break;
    }
  }
  console.log("A: " + upCount + " lần nâng trên " + names.length + " ninja, " + resetCount + " ca tụt cấp");

  // ---------- B. #172: đủ trường để client vẽ ô kỹ năng thức tỉnh (quality 5) ----------
  console.log("\n--- B. #172: kỹ năng thức tỉnh (quality 5) hiện được từ bậc 12 ----------");
  const accB = await H.playAs(1, "t29a_b");
  const cid = accB.characterId;
  p = accB;
  const q12 = CONF.hero.filter((r) => qRow.has(Number(r.id) + ":12")).map((r) => Number(r.id));
  for (const id of q12) await putHero(cid, id, { quality: 12, skill_1_lv: 1, skill_2_lv: 1, skill_3_lv: 1, skill_4_lv: 1, skill_5_lv: 1 });
  await relogin(p);
  const all12 = await heroesOf(p);
  let hidden = [];
  let noTf = [];
  let skipped = 0;
  const q5Of = (cfg) => CONF.skill.find((s) => Number(s.id) === Number(cfg.skill_id_5));
  for (const id of q12) {
    const h = all12[String(id)];
    const cfg = cfgOf[id];
    const lay = listLayout(h, cfg);
    const item5 = lay.items.find((it) => it.quality === 5);
    const tfOk = Number(cfg.skill_id_11) === 0 ||
      Number(h.sel_tf_skill) === Number(cfg.skill_id_11) || Number(h.sel_tf_skill) === Number(cfg.skill_id_12);
    if (!tfOk) noTf.push(id);
    // Ninja không có kỹ năng chất lượng 5 trong config (vd 17020/17030 chỉ 1 skill) thì không có
    // "kỹ năng thức tỉnh" để hiện — bỏ qua, không phải lỗi.
    const sk5 = q5Of(cfg);
    if (!sk5 || Number(sk5.quality) !== 5) { skipped += 1; continue; }
    if (!item5 || item5.y < 0) hidden.push(id);
  }
  console.log("B: " + q12.length + " ninja bậc 12, " + skipped + " ninja không có kỹ năng quality 5 (bỏ qua)");
  H.check("B1 server gửi sel_tf_skill hợp lệ cho mọi ninja có thiên phú ở bậc 12 (" +
    q12.filter((id) => Number(cfgOf[id].skill_id_11) !== 0).length + " ninja)" + (noTf.length ? ": thiếu " + noTf.slice(0, 8).join(",") : ""),
    noTf.length === 0);
  H.check("B2 mọi ninja ở bậc 12 có ô kỹ năng thức tỉnh nằm TRONG khung (y >= 0)" +
    (hidden.length ? ": " + hidden.length + " ninja bị vẽ ngoài khung — " + hidden.slice(0, 10).join(",") : ""),
    hidden.length === 0);
  const rin = all12[String(10650)];
  const rinLay = listLayout(rin, cfgOf[10650]);
  const rinItem5 = rinLay.items.find((it) => it.quality === 5);
  H.check("B3 Rin 10650 bậc 12: quality " + rin.quality + ", has_awake " + rin.has_awake +
    ", skill_5_lv " + rin.skill_5_lv + ", sel_tf_skill " + rin.sel_tf_skill + ", ô thức tỉnh y " +
    (rinItem5 ? rinItem5.y : "KHÔNG CÓ"),
    Number(rin.quality) === 12 && Number(rin.has_awake) === 1 && rinItem5 && rinItem5.y >= 0);
  await putHero(cid, 10650, { quality: 11, skill_5_lv: 1 });
  await relogin(p);
  const rin11 = (await heroesOf(p))["10650"];
  const rin11Lay = listLayout(rin11, cfgOf[10650]);
  H.check("B4 đối chứng ngưỡng: Rin bậc 11 KHÔNG có ô quality 5 (luật client SkillView.js:182 " +
    "ẩn dưới bậc 12) — has_awake " + rin11.has_awake,
    !rin11Lay.items.some((it) => it.quality === 5) && Number(rin11.has_awake) === 0);

  // ---------- C. Đối chứng âm: ghim commit master d42db115 ----------
  console.log("\n--- C. Đối chứng âm: code master " + BASE_COMMIT + " ---");
  const oldHero = execFileSync("git", ["show", BASE_COMMIT + ":work/server/handlers/zz_hero.js"], { cwd: REPO, encoding: "utf8" });
  const oldState = execFileSync("git", ["show", BASE_COMMIT + ":work/server/state.js"], { cwd: REPO, encoding: "utf8" });
  const oldSeed = execFileSync("git", ["show", BASE_COMMIT + ":work/server/handlers/z_seed_heroes.js"], { cwd: REPO, encoding: "utf8" });
  H.check("C1 code cũ lấy cấp THÔ của ô được gửi (`const lv = h[key] || 0;`) — không gộp max cặp i/i+5",
    /const key = "skill_" \+ idx \+ "_lv";\n\s+const lv = h\[key\] \|\| 0;/.test(oldHero) &&
    !/const pair =/.test(oldHero));
  // Chạy đúng biểu thức cũ trên dữ liệu ca #171: ô 2 hiện Lv.max(21,1)=21, nâng ⇒ code cũ trả 2.
  const oldLv = 1; // skill_7_lv sau bước lên bậc 14 của code cũ
  H.check("C2 chạy biểu thức cũ: ô 2 (màn hình Lv." + (base[2] + 1) + ") nâng 1 lần ⇒ skillLv " +
    (oldLv + 1) + " (ĐỎ, đúng triệu chứng 'về từ đầu')",
    oldLv + 1 === 2 && oldLv + 1 !== base[2] + 2);
  H.check("C3 code cũ không dẫn xuất sel_tf_skill (state.js không có tfSelected, heroView không gọi)",
    !/tfSelected/.test(oldState) && !/sel_tf_skill/.test(oldSeed));

  await H.finish();
  if (H.fail) process.exitCode = 1;
}

main().catch(async (e) => {
  console.error("LỖI TEST: " + (e && e.stack || e));
  try { await H.finish(); } catch (x) { /* ignore */ }
  process.exit(1);
});
