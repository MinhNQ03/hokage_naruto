// T12p — RƯƠNG MỐC SAO CỦA CHƯƠNG (bug #123, major): bản đồ ải đã FULL sao mà bấm rương mốc sao
// ("Chưa đáp ứng đủ điều kiện của thành tựu này") — ải/chương NÀO cũng bị.
//
// LUẬT LẤY TỪ ĐÂU (không đoán):
//  · Client gửi yêu cầu: MapBoxRewardView.js:83-103 — điều kiện `this._starNum >= this._curBox.target_count`,
//    rồi `ReceiveAchievement [this._curBox.id]`; rương là DÒNG THÀNH TỰU target_type = 8.
//  · Rương thuộc chương nào: MapMain.js:822-833 — dòng target_type 8 có `target_quality` = SỐ CHƯƠNG
//    (1..16), `target_count` = mốc sao (24/48/72 = 1/2/3 độ khó đủ 3 sao).
//  · Sao đếm thế nào: MapMain.updateStar:794-836 — `_starNum` = TỔNG sao của chương đó trên CẢ 4 trang
//    bản đồ chính; trang nào chứa ải nào tính bằng `parseInt((id % mod) / 10) - 1` (mod = 500/510/520/530
//    cho Thường/Tinh Anh/Anh Hùng/Ác Mộng). Mỗi ải 3 sao, mỗi chương 8 ải ⇒ 24 sao / độ khó.
//  · Nguồn sao: ChapterInfo (z_seed_fight.chapterInfo) đọc `S.misc.fightProgress[<độ khó>][<ải>]` — test
//    này lấy CÙNG nguồn đó (đánh ải thật qua BeforeFight/AfterFight), không dựng số bằng tay.
//
// Test TỰ SINH từ config: mọi chương × mọi độ khó có rương (PAGES × `achievement` target_type 8):
//   chưa đủ sao ⇒ từ chối (và KHÔNG trao gì) · đủ sao ⇒ nhận đúng quà của dòng config · nhận lần 2 ⇒ đã
//   nhận · rương của chương KHÁC vẫn bị từ chối (không đếm lẫn chương) · các target_type khác không vỡ.
// Đối chứng âm: chạy nguyên test này trên code CŨ (target_type 8 hiểu `target_quality` là ĐỘ KHÓ nên
// cộng sao của mọi chương trong một độ khó) → mọi mốc "đủ sao" đều FAIL.
//
// Cấp đội: ải chương 12-16 đòi Lv95 (lv_limit trong config), không cày được trong một test ⇒ dùng đúng
// đường GM có sẵn của console quản trị (work/admin/api/adjust.js — "Tiền & Thể lực"), như t11d_guild.js.
//
// Chạy: MOCK_PORT=22701 PGDATABASE=ninja_test PGOPTIONS="-c search_path=t22701_t12p,public" \
//       node work/tools/tests/t12p_chapter_box.js
const path = require("path");
const http = require("http");
const { execFileSync } = require("child_process");

const SERVER = path.join(__dirname, "../../server");
const ADMIN_DIR = path.join(__dirname, "../../admin");
const WebSocket = require(path.join(SERVER, "node_modules/ws"));
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const PORT = Number(process.env.MOCK_PORT || 8899);
if (!/_test$/.test(String(process.env.PGDATABASE || ""))) {
  console.log("FAIL  PGDATABASE phải là DB *_test (đặt PGDATABASE=ninja_test) — test không chạm DB thật");
  process.exit(1);
}

let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };

// ------------------------------------------------------------------ mô hình bản đồ, sinh từ config
// MapMain.updateStar:794-836 — 4 trang bản đồ chính, mỗi trang một dải id (mod) và một độ khó.
const PAGES = [
  { difficult: 1, mod: 500, label: "Thường" },
  { difficult: 2, mod: 510, label: "Tinh Anh" },
  { difficult: 3, mod: 520, label: "Anh Hùng" },
  { difficult: 16, mod: 530, label: "Ác Mộng" },
];
const chapterNoOf = (id, mod) => Math.floor((Number(id) % mod) / 10); // 1..16 (0 = ải mở đầu)
// stages[difficult][chapterNo] = [id ải …] — đúng những ải client đem cộng vào cửa sổ sao của chương.
const stages = {};
for (const p of PAGES) {
  const byChapter = (stages[p.difficult] = {});
  for (const r of CONF.chapter) {
    if (Number(r.difficult) !== p.difficult) continue;
    const q = chapterNoOf(r.id, p.mod);
    (byChapter[q] = byChapter[q] || []).push(Number(r.id));
  }
  for (const q of Object.keys(byChapter)) byChapter[q].sort((a, b) => a - b);
}
// Rương mốc sao = dòng thành tựu target_type 8, gom theo SỐ CHƯƠNG (target_quality).
const boxesByChapter = {};
for (const r of CONF.achievement) {
  if (Number(r.target_type) !== 8) continue;
  (boxesByChapter[Number(r.target_quality)] = boxesByChapter[Number(r.target_quality)] || []).push(r);
}
for (const q of Object.keys(boxesByChapter)) boxesByChapter[q].sort((a, b) => Number(a.target_count) - Number(b.target_count));
const boxChapters = Object.keys(boxesByChapter).map(Number).sort((a, b) => a - b);
const achById = {};
for (const r of CONF.achievement) achById[Number(r.id)] = r;

// ------------------------------------------------------------------ khung WS
function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}
const PUSH = ["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast", "LanternInfo"];
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (PUSH.indexOf(pkg.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  return new Promise((res) => ws.on("open", () => res({
    ws,
    ask: (fn, params) => new Promise((res2) => {
      const t = setTimeout(() => { pending = null; res2({ timeout: true, func_name: fn }); }, 8000);
      pending = (pkg) => { clearTimeout(t); res2(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => { try { ws.close(); } catch (e) { /* đã đóng */ } },
  })));
}
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const attrOf = async (s) => D(await s.ask("PlayerInfo", [])).player_attr || {};

// ------------------------------------------------------------------ Postgres (chỉ để đặt cấp đội qua GM)
const { Client: PgClient } = require(path.join(SERVER, "node_modules/pg"));
const dbcfg = require(path.join(SERVER, "db/config"));
const schemaOf = () => {
  const m = String(process.env.PGOPTIONS || "").match(/search_path=([A-Za-z0-9_]+)/);
  return m ? m[1] : "public";
};
async function sql(text, params) {
  const cfg = {
    host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432,
    database: dbcfg.cfg.PGDATABASE || "ninja_test", user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD,
    options: "-c search_path=" + schemaOf() + ",public",
  };
  const c = new PgClient(cfg);
  await c.connect();
  try { return (await c.query(text, params)).rows; } finally { await c.end(); }
}

async function newPlayer(tag) {
  const stamp = Date.now();
  const user = "t12p_" + tag + "_" + stamp + Math.floor(Math.random() * 900 + 100);
  const pw = "pw_" + stamp;
  const up = await auth("signup", [user, pw]);
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const s = await connect();
  const login = await s.ask("Login", [up[0], up[1], 1]);
  if (errOf(login)) throw new Error("Login lỗi: " + JSON.stringify(errOf(login)));
  await s.ask("PlayerInfo", []);
  return { s, me: Number(D(login).player_id), user, pw };
}

// GM "Tiền & Thể lực" (work/admin/api/adjust.js): cấp cấp đội + thể lực như khi GM đền bù cho người chơi.
// Console nhận DELTA (`level`/`sp` là số cộng thêm), nên đổi số muốn có thành hiệu số so với hiện tại.
let adminId = 0;
async function gmSet(p, want) {
  const adjust = require(path.join(ADMIN_DIR, "api/adjust"));
  const now = await attrOf(p.s);
  const body = { reason: "T12p: dựng cấp đội/thể lực để kiểm rương mốc sao (bug #123)" };
  if (want.level) body.level = Number(want.level) - (Number(now.team_lv) || 0);
  if (want.sp) body.sp = Number(want.sp) - (Number(now.sp) || 0);
  const out = await adjust.adjust({
    params: [p.me], body, admin: { id: adminId }, ip: "127.0.0.1",
  });
  // Nhân vật đang online ⇒ admin xếp hàng, mock áp vào RAM rồi đẩy PlayerAttr; chờ đúng số mới.
  const end = Date.now() + 8000;
  while (Date.now() < end) {
    const a = await attrOf(p.s);
    const lvOk = !want.level || Number(a.team_lv) >= Number(want.level);
    const spOk = !want.sp || Number(a.sp) >= Number(want.sp) - 1000;
    if (lvOk && spOk) return a;
    await new Promise((r) => setTimeout(r, 80));
  }
  return attrOf(p.s);
}

// Đánh THẬT từng ải của chương q ở một trang bản đồ, mỗi ải 3 sao (AfterFight [sign, 1, 3]).
async function clearPage(s, q, page, heroIds) {
  const ids = (stages[page.difficult] || {})[q] || [];
  for (const id of ids) {
    const bf = await s.ask("BeforeFight", [id, page.difficult, heroIds]);
    if (errOf(bf)) return { ok: false, id, err: errOf(bf) };
    const af = await s.ask("AfterFight", [D(bf).sign, 1, 3]);
    if (errOf(af)) return { ok: false, id, err: errOf(af) };
  }
  return { ok: true, n: ids.length };
}

// Quà của MỘT dòng thành tựu, đọc theo bảng số hiệu TaskReward (state.giveRewards numbering "task").
// Ô thứ ba dùng khoá `item_3_count` (thiếu chữ "3") — đúng như client đọc (baseModel/Honor.js:39).
function rewardsOf(row) {
  const out = [];
  const counts = { 1: row.item1_count, 2: row.item2_count, 3: row.item_3_count };
  for (const i of [1, 2, 3]) {
    const type = Number(row["item" + i + "_type"]) || 0;
    if (!type) continue;
    out.push({
      type,
      item_id: Number(row["item" + i + "_id"]) || 0,
      amount: Number(counts[i]) || 0,
    });
  }
  return out;
}
// Ảnh chụp số liệu mà quà có thể đổi: KC / vàng / thể lực / exp đội / vật phẩm trong túi.
// Túi đọc bằng BagInfo — KHÔNG dùng lệnh `Item` vì `Item` cũng là một gói PUSH của server (gói đẩy
// không có `reply` riêng nên `ask` sẽ chờ mãi).
async function snapshot(s, rows) {
  const a = await attrOf(s);
  const bag = D(await s.ask("BagInfo", [])).items || {};
  const items = {};
  for (const r of rows) for (const w of rewardsOf(r)) {
    if ([1, 6, 7].indexOf(w.type) >= 0 && w.item_id) {
      let n = 0;
      for (const k of Object.keys(bag)) if (Number((bag[k] || {}).item_id) === Number(w.item_id)) n += Number(bag[k].amount) || 0;
      items[w.item_id] = n;
    }
  }
  return { stone: Number(a.stone) || 0, gold: Number(a.gold) || 0, sp: Number(a.sp) || 0, exp: Number(a.team_exp) || 0, lv: Number(a.team_lv) || 0, items };
}
// Bảng cấp đội (config.level): exp đội nhận vào có thể LÊN CẤP — lúc đó state.addTeamExp trừ exp theo
// mốc `upg_exp` và cộng thêm thể lực (`init_sp` chênh + 10), nên "quà đúng" phải so với phép tính đó
// chứ không phải exp cộng thẳng.
const LEVEL = {};
for (const r of CONF.level) LEVEL[Number(r.level)] = { upg: Number(r.upg_exp) || 0, sp: Number(r.init_sp) || 0 };
function predictTeam(lv, exp, gain) {
  let l = Number(lv) || 1, e = (Number(exp) || 0) + (Number(gain) || 0), sp = 0;
  while (LEVEL[l + 1] && e >= LEVEL[l].upg) {
    e -= LEVEL[l].upg;
    l += 1;
    sp += LEVEL[l].sp - LEVEL[l - 1].sp + 10;
  }
  return { lv: l, exp: e, sp };
}
// Kiểm quà đã trao ĐÚNG dòng config. `rows` rỗng = kỳ vọng KHÔNG trao gì (bị từ chối).
function diffRewards(before, after, rows) {
  const want = { stone: 0, gold: 0, sp: 0, exp: 0, items: {} };
  for (const r of rows) for (const w of rewardsOf(r)) {
    if (w.type === 5) want.stone += w.amount;
    else if (w.type === 4) want.gold += w.amount;
    else if (w.type === 8) want.sp += w.amount;
    else if (w.type === 3) want.exp += w.amount;
    else if ([1, 6, 7].indexOf(w.type) >= 0) want.items[w.item_id] = (want.items[w.item_id] || 0) + w.amount;
  }
  const team = predictTeam(before.lv, before.exp, want.exp);
  const itemsOk = Object.keys(want.items).every((id) => (after.items[id] || 0) - (before.items[id] || 0) === want.items[id]);
  const got = {
    stone: after.stone - before.stone, gold: after.gold - before.gold, sp: after.sp - before.sp,
    exp: after.exp - before.exp, lv: after.lv - before.lv,
    items: Object.keys(want.items).map((id) => id + ":" + ((after.items[id] || 0) - (before.items[id] || 0))).join(","),
  };
  return {
    ok: got.stone === want.stone && got.gold === want.gold &&
      after.lv === team.lv && after.exp === team.exp && got.sp === want.sp + team.sp && itemsOk,
    want, got,
  };
}

(async () => {
  console.log("== mock=" + PORT + " · schema=" + schemaOf() + " · " + boxChapters.length + " chương có rương sao ==");

  // ---------------------------------------------------------------- GM: tạo owner trong schema của lần chạy
  const adminUser = "t12p_owner_" + Date.now();
  execFileSync(process.execPath, [path.join(ADMIN_DIR, "create_admin.js"), adminUser, "owner"], {
    env: Object.assign({}, process.env, { ADMIN_PASSWORD: "t12p-owner-pass" }), encoding: "utf8", timeout: 60000,
  });
  adminId = Number((await sql("SELECT id FROM admin_users WHERE username = $1", [adminUser]))[0].id);

  const p = await newPlayer("box");
  const s = p.s;
  const heroIds = Object.keys(D(await s.ask("GetHeros", [])).heros || {}).join(",");
  // Cấp đội: đủ cho ải cao nhất trong 3 độ khó đánh được (chương 16 đòi Lv95; trang Ác Mộng đòi Lv999
  // nên chỉ đối chiếu chứ không đánh). Thể lực: đủ 384 lượt ải.
  const needLv = Math.max.apply(null, Object.keys(boxesByChapter).flatMap((q) =>
    PAGES.slice(0, 3).flatMap((pg) => ((stages[pg.difficult] || {})[q] || []).map((id) => Number((CONF.chapter.find((c) => Number(c.id) === id) || {}).lv_limit) || 0))));
  const a0 = await gmSet(p, { level: needLv, sp: 90000 });
  check(Number(a0.team_lv) >= needLv && Number(a0.sp) >= 80000,
    "GM đặt cấp đội " + a0.team_lv + " (ải cao nhất cần " + needLv + "), thể lực " + a0.sp);

  // ---------------------------------------------------------------- 0. chưa có sao: MỌI rương bị từ chối
  let rejectedAll = 0, grantedNone = true;
  for (const q of boxChapters) {
    for (const row of boxesByChapter[q]) {
      const before = await snapshot(s, [row]);
      const r = await s.ask("ReceiveAchievement", [Number(row.id)]);
      const after = await snapshot(s, [row]);
      // Bị từ chối thì KHÔNG được trao gì ⇒ so với "không có quà nào".
      if (errOf(r)) rejectedAll += 1;
      if (!diffRewards(before, after, []).ok) grantedNone = false;
    }
  }
  check(rejectedAll === boxChapters.length * 3 && grantedNone,
    "chương chưa có sao: CẢ " + (boxChapters.length * 3) + " rương mốc sao bị từ chối và không trao gì (" + rejectedAll + " từ chối)");

  // ---------------------------------------------------------------- 1. từng chương: đủ sao mới nhận được
  let starSteps = 0, starFails = 0;
  const claimedBoxes = new Set();
  const detail = [];
  for (const q of boxChapters) {
    const pages = PAGES.filter((pg) => (stages[pg.difficult] || {})[q]);
    let stars = 0;
    for (let i = 0; i < pages.length && i < 3; i += 1) {   // 3 độ khó đầu = 24/48/72 sao (mốc của rương)
      const pg = pages[i];
      const cleared = await clearPage(s, q, pg, heroIds);
      if (!cleared.ok) { starFails += 1; detail.push("chương " + q + " " + pg.label + ": không đánh được ải " + cleared.id + " (" + JSON.stringify(cleared.err) + ")"); break; }
      stars += cleared.n * 3;
      // Rương dưới mốc ⇒ phải bị từ chối (không trao gì); rương đúng mốc ⇒ nhận được, quà đúng config.
      // Rương đã nhận ở mốc trước thì lần này phải báo "đã nhận" (không trao lại) — kiểm ở mục 2.
      for (const row of boxesByChapter[q]) {
        const need = Number(row.target_count);
        const before = await snapshot(s, [row]);
        const r = await s.ask("ReceiveAchievement", [Number(row.id)]);
        const after = await snapshot(s, [row]);
        starSteps += 1;
        if (claimedBoxes.has(Number(row.id))) {
          if ((errOf(r) || {}).code !== 24001 || !diffRewards(before, after, []).ok) {
            starFails += 1;
            detail.push("chương " + q + " rương " + row.id + " đã nhận rồi mà lần này " + JSON.stringify(errOf(r) || "nhận lại được"));
          }
          continue;
        }
        if (stars >= need) {
          const d = diffRewards(before, after, [row]);
          if (errOf(r) || !d.ok) {
            starFails += 1;
            detail.push("chương " + q + " mốc " + need + " sao (đang có " + stars + "): " + (errOf(r) ? JSON.stringify(errOf(r)) : "quà sai " + JSON.stringify(d.got) + " ≠ " + JSON.stringify(d.want)));
          } else claimedBoxes.add(Number(row.id));
        } else {
          const d = diffRewards(before, after, []);
          if (!errOf(r) || !d.ok) {
            starFails += 1;   // nhận được khi CHƯA đủ sao = trao thưởng sai
            detail.push("chương " + q + " mốc " + need + " sao khi mới có " + stars + ": đáng lẽ bị từ chối, lại " +
              (errOf(r) ? "TRAO THƯỞNG " + JSON.stringify(d.got) : "nhận được"));
          }
        }
      }
    }
    // Rương của chương KHÁC không được hưởng sao của chương này.
    const other = boxChapters.find((x) => x !== q && (stages[1] || {})[x]);
    if (other && stars > 0) {
      const row = boxesByChapter[other][0];
      const r = await s.ask("ReceiveAchievement", [Number(row.id)]);
      starSteps += 1;
      if (!errOf(r)) { starFails += 1; detail.push("chương " + q + " đủ " + stars + " sao lại mở được rương của chương " + other); }
    }
  }
  check(starFails === 0, "mọi chương (" + boxChapters.length + ") × mốc sao 24/48/72: chưa đủ sao ⇒ từ chối, đủ sao ⇒ nhận đúng quà config [" + starSteps + " phép kiểm]");
  if (detail.length) detail.slice(0, 12).forEach((d) => console.log("      · " + d));

  // ---------------------------------------------------------------- 2. nhận lần hai = đã nhận, không cộng thêm
  const dupRow = boxesByChapter[boxChapters[0]][2];
  const before2 = await snapshot(s, [dupRow]);
  const dup = await s.ask("ReceiveAchievement", [Number(dupRow.id)]);
  const after2 = await snapshot(s, [dupRow]);
  check((errOf(dup) || {}).code === 24001 && diffRewards(before2, after2, []).ok,
    "nhận lại rương " + dupRow.id + " (chương " + dupRow.target_quality + ", " + dupRow.target_count + " sao) = lỗi 24001 'đã nhận', không trao thêm: " + JSON.stringify(errOf(dup)));

  // ---------------------------------------------------------------- 3. target_type khác không vỡ
  // Mỗi loại còn lại trong bảng `achievement` (1, 3, 4, 5, 6, 7) phải vẫn đúng luật của nó.
  const a = await attrOf(s);
  const lv = Number(a.team_lv) || 0;
  const t1 = CONF.achievement.find((r) => Number(r.target_type) === 1 && Number(r.id) < 10003);
  const own1 = await s.ask("ReceiveAchievement", [Number(t1.id)]);
  check(!errOf(own1), "target_type 1 (đã qua ải " + t1.target_id + "): nhận được " + t1.id + " — " + JSON.stringify(errOf(own1) || "ok"));
  const t3ok = CONF.achievement.find((r) => Number(r.target_type) === 3 && Number(r.target_count) <= lv && !Number(r.pre_id));
  const t3bad = CONF.achievement.find((r) => Number(r.target_type) === 3 && Number(r.target_count) > lv && !Number(r.pre_id));
  const r3ok = t3ok ? await s.ask("ReceiveAchievement", [Number(t3ok.id)]) : null;
  const r3bad = t3bad ? await s.ask("ReceiveAchievement", [Number(t3bad.id)]) : null;
  check((!t3ok || !errOf(r3ok)) && (!t3bad || !!errOf(r3bad)),
    "target_type 3 (cấp đội " + lv + "): " + (t3ok ? t3ok.id + " cần " + t3ok.target_count + " ⇒ " + JSON.stringify(errOf(r3ok) || "ok") : "-") +
    ", " + (t3bad ? t3bad.id + " cần " + t3bad.target_count + " ⇒ " + JSON.stringify(errOf(r3bad) || "ok (SAI)") : "-"));
  const heroes = Object.keys(D(await s.ask("GetHeros", [])).heros || {}).length;
  const t4bad = CONF.achievement.find((r) => Number(r.target_type) === 4 && Number(r.target_count) > heroes);
  const r4bad = t4bad ? await s.ask("ReceiveAchievement", [Number(t4bad.id)]) : null;
  check(!t4bad || !!errOf(r4bad), "target_type 4 (số ninja " + heroes + " < " + (t4bad ? t4bad.target_count : "?") + "): bị từ chối — " + JSON.stringify(errOf(r4bad) || "ok (SAI)"));
  const ownHeroes = D(await s.ask("GetHeros", [])).heros || {};
  const t5bad = CONF.achievement.find((r) => Number(r.target_type) === 5 && !ownHeroes[r.target_id]);
  const r5bad = t5bad ? await s.ask("ReceiveAchievement", [Number(t5bad.id)]) : null;
  check(!t5bad || !!errOf(r5bad), "target_type 5 (chưa có ninja " + (t5bad ? t5bad.target_id : "?") + "): bị từ chối — " + JSON.stringify(errOf(r5bad) || "ok (SAI)"));
  const t6bad = CONF.achievement.find((r) => Number(r.target_type) === 6 && !Number(r.pre_id));
  const r6bad = t6bad ? await s.ask("ReceiveAchievement", [Number(t6bad.id)]) : null;
  check(!t6bad || !!errOf(r6bad), "target_type 6 (cần " + (t6bad ? t6bad.target_count + " ninja tiến giai tới bậc " + t6bad.target_id : "?") + "): bị từ chối — " + JSON.stringify(errOf(r6bad) || "ok (SAI)"));
  const t7bad = CONF.achievement.find((r) => Number(r.target_type) === 7);
  const r7bad = t7bad ? await s.ask("ReceiveAchievement", [Number(t7bad.id)]) : null;
  check(!t7bad || !!errOf(r7bad), "target_type 7 (hạng đấu trường chưa đạt / pre_id " + (t7bad ? t7bad.pre_id : "?") + "): bị từ chối — " + JSON.stringify(errOf(r7bad) || "ok (SAI)"));

  // ---------------------------------------------------------------- 4. mọi dòng thành tựu đều được hiểu (không loại nào rơi vào "không hiểu")
  const types = [...new Set(CONF.achievement.map((r) => Number(r.target_type)))].sort((x, y) => x - y);
  const mod = require(path.join(SERVER, "achievement_rules"));
  const unknown = types.filter((t) => !mod.knows(t));
  check(unknown.length === 0, "mọi target_type trong bảng `achievement` (" + types.join(",") + ") đều được server hiểu" + (unknown.length ? " — CHƯA HIỂU: " + unknown.join(",") : ""));

  s.close();
  console.log("\n== TỔNG: PASS " + passes + " · FAIL " + fails + " ==");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  CRASH " + e.message + "\n" + (e.stack || "").split("\n").slice(1, 3).join("\n")); process.exit(1); });
