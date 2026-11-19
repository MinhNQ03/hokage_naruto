// J167 — Tranh Bá 2.0 (SERVER): độ khó 4 "Địa Ngục" / 5 "Ác Mộng", Mật Quyển 10040, càn quét mọi độ khó,
// thêm lượt "Bắt đầu lại" cho VIP10. Luật (người dùng chốt 13/11) ghi ở docs/game_spec/tranh_ba.md
// §Tranh Bá 2.0; test này kiểm đúng các luật đó ở tầng handler (không cần mock/WS: cùng handler mà
// index.js gọi, xem t11/t70).
//   MOCK_PORT=53720 PGDATABASE=ninja_test node work/tools/tests/t_tb2_hard.js
// (schema riêng `PORTS.schema("t_tb2_hard")`, tự tạo + migrate; MOCK_PORT chỉ để không đụng schema/cổng job khác.)
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");

const SCHEMA = process.env.TB2_SCHEMA || PORTS.schema("t_tb2_hard");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const { sql } = require("../t7b_harness");
const S = require(path.join(__dirname, "../../server/state"));
const SIDE = require(path.join(__dirname, "../../server/side_effects"));
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));
const GH = require(path.join(__dirname, "../../server/golden_hour"));

let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails++; };
const MAX_WAVE = 15;
const APPLE = 10040;
// Mật Quyển phải là Ô RIÊNG trên ExpeditionBoxView (client gộp theo box_id — ExpeditionBoxView.js:43-75) nên
// server đặt box_id riêng, không đụng 60201-60215 / 62011-62154.
const APPLE_BOX = 990001;

(async () => {
  // Schema riêng + migrate (test tự dựng, chạy lại được nhiều lần).
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(__dirname, "../../server/db/migrate.js")], { env: process.env, stdio: "pipe" });

  // Giờ Vàng: hôm nay có thể là CN/khung giờ ⇒ tắt hẳn để các phép kiểm SỐ TUYỆT ĐỐI (Mật Quyển, điểm) ổn định.
  // (Bội số Giờ Vàng vẫn được kiểm ở t70; ở đây chỉ cần đúng luật J167.)
  GH.bonusDrops = () => [[]];  // [runs] = 1 lượt, không có đồ thêm

  const TUNE = require(path.join(__dirname, "../../server/tunables"));
  TUNE.DEFS["ninja_hard.tier_mode"].def = 0;   // 15/11: test kiểm trần cấp/phẩm J238 cũ
  // J197: ghim đúng mốc luật mới (d3=2, d4=3, d5=4 Mật Quyển/đợt) — DB của schema này có thể còn dòng
  // tunables cũ từ lần chạy trước, đọc DB sẽ ra số cũ. reload() tự điền default cho mọi khoá khác.
  await TUNE.reload({ query: async () => ({ rows: [
    { key: "ninja_hard.d3_apple", value: "2" },
    { key: "ninja_hard.d4_apple", value: "3" },
    { key: "ninja_hard.d5_apple", value: "4" },
  ] }) });

  const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
  global.__player = S.attr;
  S.attr.team_lv = 60;

  handlers.DailyInfo([]);
  delete S.misc.ninja;
  S.misc.dayCounts = {};

  const info = () => handlers.NinjaFightInfo([]);
  const reset = (d) => handlers.ResetNinjaFight([d]);
  const passData = () => handlers.GetNinjaPassData([]);
  const isErr = (r) => !!(r && r.error);

  // Sang ngày mới (mốc 05:00 giờ VN do side_effects tự tính) để có lại lượt "Bắt đầu lại".
  let dayOff = 0;
  const nextDay = () => { dayOff += 86400; SIDE.resetIfDue(S.getState(), Math.floor(Date.now() / 1000) + dayOff); };

  // ---- đo túi đúng các kho mà grant() ghi (state.js:680-700): vật phẩm 1/6/7 → S.items, vàng → attr.gold,
  // điểm Tranh Bá (type 8) → attr.ninja_point. Rương ải d3 chỉ có 4 loại này.
  const sumVals = (o) => Object.values(o || {}).reduce((a, v) => a + (Number(v) || 0), 0);
  const snap = () => ({
    item: sumVals(S.items),
    gold: Number(S.attr.gold) || 0,
    point: Number(S.attr.ninja_point) || 0,
  });
  const wanted = (items) => {
    const w = { item: 0, gold: 0, point: 0 };
    for (const r of items || []) {
      const n = Number(r.amount) || 1;
      const t = Number(r.type);
      if (t === 1 || t === 6 || t === 7) w.item += n;
      else if (t === 4) w.gold += n;
      else if (t === 8) w.point += n;
    }
    return w;
  };
  const reconcile = (label, items, before) => {
    const after = snap();
    const w = wanted(items);
    const d = { item: after.item - before.item, gold: after.gold - before.gold, point: after.point - before.point };
    check(d.item === w.item && d.gold === w.gold && d.point === w.point,
      label + ": delta túi/vàng/điểm == danh sách quà server trả (túi " + d.item + "/" + w.item
      + ", vàng " + d.gold + "/" + w.gold + ", điểm " + d.point + "/" + w.point + ")");
  };
  const sumOf = (items, pred) => (items || []).filter(pred).reduce((a, r) => a + (Number(r.amount) || 1), 0);

  const winWave = () => {
    const bf = handlers.BeforeNinjaFight([{}, ""]);
    if (!bf || !bf.sign) throw new Error("BeforeNinjaFight không trả sign: " + JSON.stringify(bf));
    return handlers.AfterNinjaFight([bf.sign, 1]);
  };
  const winN = (n) => { for (let i = 0; i < n; i += 1) winWave(); };
  const openBox = (w) => {
    const before = snap();
    const r = handlers.OpenNinjaFightBox([w]);
    if (r && r.error) return { error: r.error };
    return { items: r.items || [], before };
  };

  // =============================================================================================
  // 1. Chưa thông quan độ khó 3 ⇒ KHÔNG được "Bắt đầu lại" ở d4/d5 (lỗ cũ: nhận thẳng 1..3, và d4/d5
  //    không hề bị kiểm). Nguồn: ExpeditionAgainView.js:71-84 chặn theo GetNinjaPassData[k], và luật
  //    "mở dần" của người dùng 13/11 cho d4/d5.
  let r = reset(4);
  check(isErr(r) && Number(r.error.code) === 43003,
    "bắt đầu lại độ khó 4 (Địa Ngục) khi CHƯA qua Tra tấn bị từ chối: " + JSON.stringify((r && r.error) || r).slice(0, 90));
  r = reset(5);
  check(isErr(r) && Number(r.error.code) === 43003,
    "bắt đầu lại độ khó 5 (Ác Mộng) khi CHƯA qua Địa Ngục bị từ chối: " + JSON.stringify((r && r.error) || r).slice(0, 90));
  r = reset(2);
  check(isErr(r), "bắt đầu lại độ khó 2 khi chưa qua Dễ vẫn bị từ chối (luật cũ không nới): " + JSON.stringify((r && r.error) || r).slice(0, 80));

  // 2. SetNinjaFightDifficult chỉ được GIẢM (1 ≤ d < đang chơi); TĂNG ⇒ lỗi (trước J167 nhận mọi 1..3
  //    ⇒ nhảy cóc độ khó, bỏ qua lượt "Bắt đầu lại" và điều kiện thông quan).
  r = handlers.SetNinjaFightDifficult([2]);
  check(isErr(r) && Number(r.error.code) === 43003,
    "SetNinjaFightDifficult TĂNG (đang Dễ → gửi [2]) bị từ chối: " + JSON.stringify((r && r.error) || r).slice(0, 90));
  r = handlers.SetNinjaFightDifficult([3]);
  check(isErr(r), "SetNinjaFightDifficult TĂNG (đang Dễ → gửi [3]) bị từ chối");
  let inf = info();
  check(Number(inf.ninjaFight.difficult) === 1, "các lệnh bị từ chối trên KHÔNG đổi độ khó (đang " + inf.ninjaFight.difficult + ")");

  // 3. Thông quan độ khó 1 → 2 → 3 bằng đường thật (thắng đủ 15 đợt mỗi lượt).
  let pd = passData();
  check("1" in pd && "2" in pd && "3" in pd && "4" in pd,
    "GetNinjaPassData trả đủ 4 khoá độ khó (nhận " + JSON.stringify(pd) + ")");
  check(Number(pd["3"]) === 0 && Number(pd["4"]) === 0, "tài khoản mới: data[\"3\"]=0, data[\"4\"]=0");
  check(Number(info().hasPassCur) === 0, "tài khoản mới: hasPassCur = 0 (chưa thông quan độ khó đang chơi)");
  winN(MAX_WAVE);
  pd = passData();
  check(Number(pd["1"]) === 1 && Number(pd["2"]) === 0, "thắng 15 đợt độ khó 1 ⇒ data[\"1\"]=1, data[\"2\"]=0");
  check(Number(info().hasPassCur) === 1 && Number(info().hasPass3) === 0,
    "sau khi qua độ khó 1: hasPassCur=1, hasPass3 vẫn 0");

  nextDay();
  r = reset(2);
  check(!isErr(r) && Number(r.ninjaFight.difficult) === 2, "đã qua Dễ ⇒ bắt đầu lại độ khó 2 được (difficult=" + ((r.ninjaFight || {}).difficult) + ")");
  winN(MAX_WAVE);

  nextDay();
  r = reset(3);
  check(!isErr(r) && Number(r.ninjaFight.difficult) === 3, "đã qua Bình thường ⇒ bắt đầu lại độ khó 3 được (difficult=" + ((r.ninjaFight || {}).difficult) + ")");
  winN(MAX_WAVE);
  pd = passData();
  check(Number(pd["3"]) === 1 && Number(pd["4"]) === 0,
    "thắng 15 đợt độ khó 3 ⇒ data[\"3\"]=1, data[\"4\"]=0 (nhận " + JSON.stringify(pd) + ")");
  check(Number(info().hasPass3) === 1, "hasPass3 = 1 sau khi qua độ khó 3 (client mở nút Càn quét)");

  // 4. Đã qua độ khó 3 ⇒ bắt đầu lại được độ khó 4; CHƯA thông quan d4 ⇒ càn quét ở d4 bị từ chối.
  nextDay();
  r = reset(4);
  check(!isErr(r) && Number(r.ninjaFight.difficult) === 4,
    "đã qua Tra tấn ⇒ bắt đầu lại độ khó 4 (Địa Ngục) được (difficult=" + ((r.ninjaFight || {}).difficult) + ")");
  check(Number((r.ninjaFight || {}).resetTotal) === 1, "VIP0: ninjaFight.resetTotal = 1 lượt/ngày (nhận " + (r.ninjaFight || {}).resetTotal + ")");
  r = handlers.SweepNinja([]);
  check(isErr(r), "càn quét ở độ khó 4 khi CHƯA thông quan d4 bị từ chối: " + JSON.stringify((r && r.error) || r).slice(0, 90));

  // 5. Rương d4 = rương d3 (60201-60215) × hệ số ninja_hard.d4_mul (1.4) cho VÀNG (type 4) + ĐIỂM (type 8),
  //    làm tròn xuống, áp TRƯỚC bội số VIP; Mật Quyển 10040 rơi ở đợt 5/10/15.
  const boxOf = (w) => openBox(w);
  winN(1);
  let o = boxOf(1);
  check(!o.error, "mở rương d4 đợt 1: " + JSON.stringify((o && o.error) || "ok"));
  reconcile("d4 đợt 1", o.items, o.before);
  let gold15 = sumOf((o.items || []), (x) => Number(x.type) === 4);
  check(gold15 === 14000, "d4 đợt 1: vàng = floor(10000 × 1,4) = 14000 (nhận " + gold15 + ")");
  winN(4);
  o = boxOf(5);
  reconcile("d4 đợt 5", o.items, o.before);
  let apple = sumOf((o.items || []), (x) => Number(x.type) === 1 && Number(x.item_id) === APPLE);
  check(apple === 3, "d4 đợt 5 (VIP0): Mật Quyển 10040 = 3 (nhận " + apple + ")");
  check((o.items || []).some((x) => Number(x.type) === 1 && Number(x.item_id) === APPLE && Number(x.box_id) === APPLE_BOX),
    "Mật Quyển có box_id riêng " + APPLE_BOX + " (client vẽ ô riêng — ExpeditionBoxView.js:43-75)");
  let gold5 = sumOf((o.items || []), (x) => Number(x.type) === 4);
  check(gold5 === 21000, "d4 đợt 5: vàng = floor(15000 × 1,4) = 21000 (nhận " + gold5 + ")");
  winN(10);
  o = boxOf(15);
  reconcile("d4 đợt 15", o.items, o.before);
  let point15 = sumOf((o.items || []), (x) => Number(x.type) === 8);
  check(point15 === 420, "d4 đợt 15: điểm Tranh Bá = floor(300 × 1,4) = 420 (nhận " + point15 + ")");
  apple = sumOf((o.items || []), (x) => Number(x.type) === 1 && Number(x.item_id) === APPLE);
  check(apple === 3, "d4 đợt 15: Mật Quyển = 3 (nhận " + apple + ")");
  check(S.misc.ninja.cleared[4] === 1, "thắng đủ 15 đợt d4 ⇒ cleared[4] = 1");

  // 6. Đã thông quan d4 ⇒ càn quét ở d4 ĐƯỢC, và càn quét dùng CHUNG hàm quà với mở rương tay
  //    (Mật Quyển + hệ số độ khó phải có trong allItems — MopupView.js:75-79 in đúng danh sách này).
  nextDay();
  r = reset(4);
  check(!isErr(r) && Number(r.ninjaFight.difficult) === 4, "qua d4 rồi ⇒ lượt d4 mới mở được (difficult=" + ((r.ninjaFight || {}).difficult) + ")");
  const beforeSweep = snap();
  const swept = handlers.SweepNinja([]);
  check(!isErr(swept), "càn quét d4 sau khi đã thông quan: " + JSON.stringify((swept && swept.error) || "ok"));
  const flat = (swept && swept.allItems ? swept.allItems : []).flatMap((x) => x || []);
  check(Array.isArray(swept && swept.allItems) && swept.allItems.length === MAX_WAVE,
    "càn quét trả allItems đủ " + MAX_WAVE + " đợt (nhận " + ((swept || {}).allItems || []).length + ")");
  reconcile("càn quét d4", flat, beforeSweep);
  const swApple = sumOf(flat, (x) => Number(x.type) === 1 && Number(x.item_id) === APPLE);
  check(swApple === 9, "càn quét d4 (VIP0): Mật Quyển 9 quả = 3 × đợt 5 + 10 + 15 (nhận " + swApple + ")");
  // Điểm Tranh Bá có ở các đợt 3/6/9/12/15 (100/150/200/250/300) ⇒ cả lượt d4 = floor(mỗi số × 1,4)
  // = 140+210+280+350+420 = 1400 (cùng hàm ninjaWaveDrops với mở rương tay, không công thức riêng).
  const swPoint = sumOf(flat, (x) => Number(x.type) === 8);
  check(swPoint === 1400, "càn quét d4 (VIP0): tổng điểm Tranh Bá cả lượt = 1400 (nhận " + swPoint + ")");

  // 7. Đã qua d4 ⇒ bắt đầu lại độ khó 5 (Ác Mộng). Vàng/điểm rương d5 = d3 × 2;
  //    Mật Quyển cố định theo tunable d5_apple, không nhân VIP/Giờ Vàng (luật 15/11).
  S.attr.vip_lv = 0;
  nextDay();
  r = reset(5);
  check(!isErr(r) && Number(r.ninjaFight.difficult) === 5,
    "đã qua Địa Ngục ⇒ bắt đầu lại độ khó 5 (Ác Mộng) được (difficult=" + ((r.ninjaFight || {}).difficult) + ")");
  winN(5);
  o = boxOf(5);
  reconcile("d5 đợt 5 (VIP0)", o.items, o.before);
  apple = sumOf((o.items || []), (x) => Number(x.type) === 1 && Number(x.item_id) === APPLE);
  check(apple === 4, "d5 đợt 5 (VIP0): Mật Quyển = 4 (nhận " + apple + ")");
  check(sumOf((o.items || []), (x) => Number(x.type) === 4) === 30000,
    "d5 đợt 5: vàng = floor(15000 × 2) = 30000 (nhận " + sumOf((o.items || []), (x) => Number(x.type) === 4) + ")");
  winN(10);
  o = boxOf(15);
  reconcile("d5 đợt 15 (VIP0)", o.items, o.before);
  check(sumOf((o.items || []), (x) => Number(x.type) === 8) === 600,
    "d5 đợt 15 (VIP0): điểm = 300 × 2 = 600 (nhận " + sumOf((o.items || []), (x) => Number(x.type) === 8) + ")");
  check(sumOf((o.items || []), (x) => Number(x.type) === 1 && Number(x.item_id) === APPLE) === 4,
    "d5 đợt 15 (VIP0): Mật Quyển = 4");
  check(S.misc.ninja.cleared[5] === 1, "thắng đủ 15 đợt d5 ⇒ cleared[5] = 1");

  // 8. Luật 15/11: Mật Quyển cố định theo tunable, không nhân VIP; điểm vẫn nhân VIP (VIP11 = 1800).
  nextDay();
  r = reset(5);
  check(!isErr(r), "lượt d5 thứ hai (kiểm bội số VIP): " + JSON.stringify((r && r.error) || "ok"));
  S.attr.vip_lv = 9;
  winN(10);
  o = boxOf(10);
  reconcile("d5 đợt 10 (VIP9)", o.items, o.before);
  apple = sumOf((o.items || []), (x) => Number(x.type) === 1 && Number(x.item_id) === APPLE);
  check(apple === 4, "d5 đợt 10 VIP9: Mật Quyển cố định = 4 (nhận " + apple + ")");
  S.attr.vip_lv = 11;
  winN(5);
  o = boxOf(15);
  reconcile("d5 đợt 15 (VIP11)", o.items, o.before);
  apple = sumOf((o.items || []), (x) => Number(x.type) === 1 && Number(x.item_id) === APPLE);
  check(apple === 4, "d5 đợt 15 VIP11: Mật Quyển cố định = 4 (nhận " + apple + ")");
  point15 = sumOf((o.items || []), (x) => Number(x.type) === 8);
  check(point15 === 1800, "d5 đợt 15 (VIP11): điểm = (300 × 2) × 3 = 1800 — hệ số độ khó áp TRƯỚC VIP (nhận " + point15 + ")");

  // 9. T306 (người dùng 19/11): mọi người 1 lượt/ngày (client gốc totalCount = 1); chỉ NGÀY lên VIP10 được
  //    thêm ninja_hard.vip10_extra lượt: resetTotal 2, lượt thứ 3 bị chặn; hôm sau VIP10 về 1.
  S.attr.vip_lv = 9;
  nextDay();
  info();
  S.attr.vip_lv = 10;
  inf = info();
  check(Number(inf.ninjaFight.resetTotal) === 2, "VIP10: ninjaFight.resetTotal = 2 (nhận " + inf.ninjaFight.resetTotal + ")");
  r = reset(5);
  check(!isErr(r), "VIP10 lượt bắt đầu lại 1/2: " + JSON.stringify((r && r.error) || "ok"));
  r = reset(5);
  check(!isErr(r), "VIP10 lượt bắt đầu lại 2/2: " + JSON.stringify((r && r.error) || "ok"));
  r = reset(5);
  check(isErr(r) && Number(r.error.code) === 45012,
    "VIP10 lượt bắt đầu lại thứ 3 trong ngày bị chặn: " + JSON.stringify((r && r.error) || r).slice(0, 90));

  nextDay();
  check(Number(info().ninjaFight.resetTotal) === 1, "T306 hôm sau VIP10 về 1 lượt (nhận " + info().ninjaFight.resetTotal + ")");
  S.attr.vip_lv = 9;
  nextDay();
  check(Number(info().ninjaFight.resetTotal) === 1, "VIP9: resetTotal = 1 (nhận " + info().ninjaFight.resetTotal + ")");
  r = reset(5);
  check(!isErr(r), "VIP9 lượt 1: " + JSON.stringify((r && r.error) || "ok"));
  r = reset(5);
  check(isErr(r) && Number(r.error.code) === 45012, "VIP9 lượt 2 trong ngày bị chặn: " + JSON.stringify((r && r.error) || r).slice(0, 90));
  S.attr.vip_lv = 0;

  // 10. Địch d4/d5: dùng dòng ninja_npc của độ khó 3 cùng đợt CỘNG biến thiên tunable
  //     (ninja_hard.d4_lv=5 / d5_lv=10, d4_q=1 / d5_q=2), đội 5 id không trùng; đợt 15 d5 có boss.
  const saved = JSON.parse(JSON.stringify(S.misc.ninja));
  const lineupAt = (d, w) => {
    S.misc.ninja = { difficult: d, cleared: {}, waves: [{ wave: w, is_win: 0, has_pick: 0, npc_info: "" }] };
    const f = (handlers.NinjaFightInfo([]).fightWaves || [])[0] || {};
    const out = { lv: Number(f.npc_lv), q: Number(f.npc_quality), ids: String(f.npc || "").split(",").filter(Boolean),
      mul: f.npc_mul === undefined ? 1 : Number(f.npc_mul) };
    S.misc.ninja = JSON.parse(JSON.stringify(saved));
    return out;
  };
  const nn = (d, w) => CONF.ninja_npc.find((x) => Number(x.difficult) === d && Number(x.wave) === w) || {};
  const rawP = (x) => x.ids.reduce((s, id) => s + S.heroPower(S.npcHeroQ(id, x.lv, x.q)), 0);
  const npcP = (x) => rawP(x) * x.mul;
  const w1 = lineupAt(1, 1), low4 = lineupAt(4, 1), low5 = lineupAt(5, 1);
  const legacyLv = w1.lv + Number(nn(3, 1).lv_change) - Number(nn(1, 1).lv_change)
    + Math.min(Number(TUNE.get("ninja_hard.d4_lv")), Number(TUNE.get("ninja_hard.d5_lv")));
  check(low4.lv === Math.min(S.attr.team_lv + 10, legacyLv),
    "d4 đợt 1: sàn cấp cũ kẹp team_lv+10 (được " + low4.lv + ", legacy " + legacyLv + ")");
  // J234d: mul chỉ bù depth, không bù 52000 legacy. Giữ riêng ca đội thấp để lộ giới hạn thật.
  const lowQ = Math.max(1, ...Object.values(S.heroes).map((h) => Number(h.quality) || 1));
  const lowCeiling = rawP({ ...low5, lv: Math.min(270, S.attr.team_lv + 10),
    q: Math.min(lowQ + 2, ...low5.ids.map((id) => Math.max(...S.heroQualities[id]))) });
  check(low5.lv <= S.attr.team_lv + 10 && low5.q <= lowQ + 2 && rawP(low5) === lowCeiling && low5.mul === 1,
    "J238 đội depth thấp: legacy52000 chạm trần raw " + lowCeiling + ", cấp≤team+10/phẩm≤myQ+2, mul=1 không bù legacy");
  // Fixture thật gồm 12 ninja sở hữu + trang bị: đẩy depth target trên 52000, không giả target/handler.
  const savedHeroes = { ...S.heroes };
  const SNAP = require("../../server/hero_snapshot");
  for (const id of Object.keys(S.heroes)) delete S.heroes[id];
  const owned = S.NPC_IDS.filter((id) => (S.heroQualities[id] || []).includes(12)).slice(0, 12);
  for (const id of owned) {
    const h = S.newHero(id, 60, 12);
    for (let e = 1; e <= 6; e++) h["equip_" + e] = 20000 + e;
    S.refreshStats(h);
    S.heroes[id] = h;
  }
  S.misc.ninjaHard = { ...(S.misc.ninjaHard || {}), k4: 1, k5: 1 };
  const cfg = (key) => Number(TUNE.get("ninja_hard." + key));
  const powers = cfg("depth_pmode") === 1 ? Object.values(S.heroes).map((h) => S.heroPower(h))
    : SNAP.snapshotTeam(Object.values(S.heroes), S.misc.secrets || [], S.getState()).map((h) => SNAP.heroPower(h));
  const depth = powers.sort((a, b) => b - a).slice(0, cfg("depth_n")).reduce((a, b) => a + b, 0);
  // Hệ số hợp lệ là dữ liệu fixture, đủ vượt 52000 nhưng dưới mul_max thực tế.
  const depthRatio = 60000 / depth;
  const rewardRows = [3, 4, 5].map((d) => ({ key: "ninja_hard.d" + d + "_apple", value: String(d - 1) }));
  await TUNE.reload({ query: async () => ({ rows: rewardRows.concat([
    { key: "ninja_hard.d4_depth_ratio_start", value: depthRatio / 2 },
    { key: "ninja_hard.d5_depth_ratio_start", value: depthRatio }]) }) });
  const target = depth * Number(TUNE.get("ninja_hard.d5_depth_ratio_start"));
  const h4 = lineupAt(4, 1), h5 = lineupAt(5, 1);
  check(owned.length === 12 && target >= 52000 && npcP(h5) >= 52000,
    "d5 đợt 1: 12 ninja thật, depth target " + Math.round(target) + "≥52000 và lực chiến hiệu dụng " + npcP(h5) + "≥52000");
  const ceiling = rawP({ ...h5, lv: 70, q: Math.min(14, ...h5.ids.map((id) => Math.max(...S.heroQualities[id]))) });
  const mul = Math.min(Number(TUNE.get("ninja_hard.mul_max")), Math.max(1, Math.round(target / ceiling * 100) / 100));
  check(h5.lv <= 70 && h5.q <= 14 && h5.mul > 1 && Math.abs(h5.mul - mul) < 1e-9
    && npcP(h5) >= 0.995 * Math.min(target, ceiling * mul) && npcP(h5) <= 1.005 * Math.max(target, ceiling * mul),
    "J238 d5: capped raw " + rawP(h5) + " × mul " + h5.mul + " = " + npcP(h5) + "; depth hiệu dụng trong ±0,5%, cấp≤70/phẩm≤14");
  check(npcP(h5) > npcP(h4), "d5 đợt 1 mạnh hơn d4 đợt 1 theo hiệu dụng (" + npcP(h5) + " > " + npcP(h4) + ")");
  check(h4.ids.length === 5 && h5.ids.length === 5 && new Set(h5.ids).size === 5,
    "d4/d5 đợt 1 có đúng 5 id địch không trùng (d4 " + h4.ids.length + ", d5 " + h5.ids.length + ")");
  check([h4, h5].every((x) => Number.isFinite(x.q) && x.q >= 1),
    "phẩm địch d4/d5 hợp lệ (d4 " + h4.q + ", d5 " + h5.q + ")");
  const bossOn = [11000, 11040, 11060].every((id) => (S.heroQualities[id] || []).length > 0);
  const b15 = lineupAt(5, 15);
  if (bossOn) {
    check([11000, 11040, 11060].every((id) => b15.ids.map(Number).includes(id)),
      "d5 đợt 15 có đủ boss Boruto 11000 / Isshiki 11040 / Baryon Naruto 11060 (nhận " + b15.ids.join(",") + ")");
  } else {
    console.log("SKIP  d5 đợt 15: S.heroQualities THIẾU phẩm cho boss 11000/11040/11060 ⇒ server bỏ boss (báo cáo J167)");
  }
  const d415 = lineupAt(4, 15);
  check(d415.ids.length === 5, "d4 đợt 15 vẫn đủ 5 id (không có boss)");
  check([h4, h5, d415, b15].every((x) => x.lv <= 70 && x.q <= 14
    && x.ids.every((id) => (S.heroQualities[id] || []).includes(x.q))),
    "J238 d4/d5 đợt1/15 kể cả boss: cấp≤70/phẩm≤14 và phẩm hợp lệ cả đội");
  for (const id of Object.keys(S.heroes)) delete S.heroes[id];
  Object.assign(S.heroes, savedHeroes);
  await TUNE.reload({ query: async () => ({ rows: rewardRows }) });

  // =============================================================================================
  // 11. Ca đối chứng bổ sung (dùng đúng helper ở trên). Mỗi ca mở ngày mới + VIP0 để không lệch lượt.
  const apples = () => Number(S.items[APPLE]) || 0;
  const hasApple = (items) => (items || []).some((x) => Number(x.item_id) === APPLE || Number(x.box_id) === APPLE_BOX);
  const pointsOf = (items) => sumOf(items, (x) => Number(x.type) === 8);
  const sameSnap = (a, b) => a.item === b.item && a.gold === b.gold && a.point === b.point;

  // A. d5 đã đánh đợt 1-2, mở rương 1 ⇒ không được giảm độ khó; trạng thái giữ nguyên (15/11).
  S.attr.vip_lv = 0;
  nextDay();
  r = reset(5);
  check(!isErr(r) && Number(r.ninjaFight.difficult) === 5, "A: bắt đầu lại d5 để có tình huống (" + JSON.stringify((r && r.error) || "ok").slice(0, 80) + ")");
  winN(2);
  check(S.misc.ninja.waves[S.misc.ninja.waves.length - 1].wave === 3, "A: đang ở d5 đợt 3 (đợt cuối = " + S.misc.ninja.waves[S.misc.ninja.waves.length - 1].wave + ")");
  o = boxOf(1);
  check(!o.error, "A: mở rương d5 đợt 1 (đã thắng) trước khi đổi độ khó");
  check(isErr(handlers.SetNinjaFightDifficult([5])), "A: SetNinjaFightDifficult [5] khi đang d5 ⇒ lỗi");
  check(isErr(handlers.SetNinjaFightDifficult([6])), "A: SetNinjaFightDifficult [6] ⇒ lỗi");
  check(isErr(handlers.SetNinjaFightDifficult([0])), "A: SetNinjaFightDifficult [0] ⇒ lỗi");
  // [0] có thể (lỗi server) đã đổi độ khó xuống 1 ⇒ dựng lại đúng tình huống d5 đợt 3 cho ca [4] (độc lập).
  nextDay();
  r = reset(5);
  winN(2);
  o = boxOf(1);
  check(!o.error && S.misc.ninja.waves[S.misc.ninja.waves.length - 1].wave === 3 && Number(S.misc.ninja.difficult) === 5,
    "A: dựng lại d5 đợt 3 (rương đợt 1 đã mở) cho ca [4]");
  const ninjaBeforeLower = JSON.stringify(S.misc.ninja);
  const bagBeforeLower = snap();
  r = handlers.SetNinjaFightDifficult([4]);
  check(isErr(r), "A: d5 đã đánh ⇒ không được giảm xuống d4 (luật 15/11)");
  check(JSON.stringify(S.misc.ninja) === ninjaBeforeLower && sameSnap(bagBeforeLower, snap()),
    "A: giảm d5 bị từ chối giữ nguyên độ khó, tiến độ, rương và túi");
  const beforeA = snap();
  o = boxOf(1);
  check(!!o.error, "A: OpenNinjaFightBox đợt 1 ở lượt mới ⇒ lỗi (chưa thắng ở lượt này)");
  check(sameSnap(beforeA, snap()), "A: lần mở bị lỗi không cộng túi/vàng/điểm (không nhận quà 2 lần)");

  // B. Mở rương CÙNG đợt 5 hai lần liền (d5 VIP0): lần 1 có Mật Quyển 2; lần 2 lỗi, Mật Quyển không đổi.
  S.attr.vip_lv = 0;
  nextDay();
  r = reset(5);
  winN(5);
  const a0 = apples();
  o = boxOf(5);
  check(!o.error && sumOf(o.items, (x) => Number(x.item_id) === APPLE) === 4 && apples() - a0 === 4,
    "B: mở rương d5 đợt 5 lần 1 ⇒ Mật Quyển +4 (đối chứng; nhận " + (apples() - a0) + ")");
  const a1 = apples(), s1 = snap();
  o = boxOf(5);
  check(!!o.error, "B: mở rương d5 đợt 5 lần 2 liền ⇒ lỗi");
  check(apples() === a1, "B: lần 2 Mật Quyển không đổi (" + a1 + " → " + apples() + ")");
  check(sameSnap(s1, snap()), "B: lần 2 không cộng túi/vàng/điểm");

  // C. d5 KHÔNG càn quét: lượt mới hoặc đã thắng hết đều lỗi, không trừ thẻ/kim cương (15/11).
  S.attr.vip_lv = 0;
  nextDay();
  r = reset(5);
  S.items[40010] = 5;
  S.attr.stone = 100;
  const cardBefore = Number(S.items[40010]) || 0, stoneBefore = Number(S.attr.stone) || 0;
  const ninjaBeforeSweep = JSON.stringify(S.misc.ninja), bagBeforeSweep = snap();
  const sw1 = handlers.SweepNinja([]);
  check(isErr(sw1) && Number(sw1.error.code) === 43003,
    "C: d5 không càn quét kể cả đã thông quan và vừa bắt đầu lượt mới");
  check((Number(S.items[40010]) || 0) === cardBefore && (Number(S.attr.stone) || 0) === stoneBefore &&
    JSON.stringify(S.misc.ninja) === ninjaBeforeSweep && sameSnap(bagBeforeSweep, snap()),
    "C: càn quét d5 bị từ chối không trừ thẻ/kim cương, không đổi tiến độ hay quà");
  nextDay();
  r = reset(5);
  winN(MAX_WAVE);
  S.items[40010] = 5;
  S.attr.stone = 100;
  const card2 = Number(S.items[40010]) || 0, stone2 = Number(S.attr.stone) || 0;
  const sw2 = handlers.SweepNinja([]);
  check(isErr(sw2), "C: càn quét khi đã thắng hết 15 đợt ⇒ lỗi (" + JSON.stringify((sw2 && sw2.error) || sw2).slice(0, 80) + ")");
  check((Number(S.items[40010]) || 0) === card2 && (Number(S.attr.stone) || 0) === stone2,
    "C: lỗi không trừ Thẻ Càn Quét (" + card2 + " → " + (Number(S.items[40010]) || 0) + ") / kim cương (" + stone2 + " → " + (Number(S.attr.stone) || 0) + ")");

  // D. ResetNinjaFight tham số rác: không crash, độ khó luôn trong [1,5], không mở d4/d5 lậu.
  //    Trạng thái: CHƯA qua d4 (cleared 1-3 only) ⇒ [99] (=d5) phải bị từ chối; các giá trị rác khác ⇒ về d1.
  const keepNinja = JSON.parse(JSON.stringify(S.misc.ninja));
  S.attr.vip_lv = 0;
  for (const arg of ["abc", null, -1, 99]) {
    nextDay();
    S.misc.ninja = { difficult: 1, cleared: { 1: 1, 2: 1, 3: 1 }, waves: [{ wave: 1, is_win: 0, has_pick: 0, npc_info: "" }] };
    let thrown = null, rr = null;
    try { rr = handlers.ResetNinjaFight([arg]); } catch (e) { thrown = e; }
    const dd = Number(S.misc.ninja.difficult);
    const label = JSON.stringify(arg);
    check(!thrown, "D: ResetNinjaFight [" + label + "] không crash" + (thrown ? " (" + thrown.message + ")" : ""));
    check(dd >= 1 && dd <= 5 && dd === 1, "D: [" + label + "] độ khó vẫn 1 (trong [1,5], không lậu d4/d5) (nhận " + dd + ")");
    if (arg === 99) check(isErr(rr), "D: [99] ⇒ d5 chưa mở (chưa qua d4) bị từ chối");
    else check(!isErr(rr), "D: [" + label + "] ⇒ coi như độ khó 1 (được, không lỗi)");
  }
  S.misc.ninja = keepNinja;

  // E. d1-d2 KHÔNG có Mật Quyển; d3 CÓ (J197: ninja_hard.d3_apple = 2/đợt) — điểm Tranh Bá đợt 15 = đúng
  //    config, không × hệ số. Nguồn: ConfigData chapter_box/box_drop — rương đợt 15 của d1/d2/d3 là box
  //    60154 / 61154 / 62154 (type 8: 200 / 250 / 300). d4 đợt 15 = 300 × 1,4 = 420 (đối chứng: ca 4/5 trên).
  const PT15 = { 1: 200, 2: 250, 3: 300 };
  for (const d of [1, 2, 3]) {
    S.attr.vip_lv = 0;
    nextDay();
    r = reset(d);
    check(!isErr(r) && Number(r.ninjaFight.difficult) === d, "E: bắt đầu lại d" + d + " được");
    winN(MAX_WAVE);
    const got = [5, 10, 15].map((w) => boxOf(w).items || []);
    if (d <= 2) check(!got.some(hasApple), "E d" + d + ": rương đợt 5/10/15 KHÔNG có Mật Quyển 10040 / box 990001");
    else check(got.every((items) => sumOf(items, (x) => Number(x.type) === 1 && Number(x.item_id) === APPLE) === 2),
      "E d3 (J197): mỗi đợt 5/10/15 có 2 Mật Quyển 10040 (nhận " +
      got.map((items) => sumOf(items, (x) => Number(x.type) === 1 && Number(x.item_id) === APPLE)).join("/") + ")");
    check(pointsOf(got[2]) === PT15[d], "E d" + d + ": điểm Tranh Bá đợt 15 = " + PT15[d] + " (không nhân hệ số) (nhận " + pointsOf(got[2]) + ")");
  }

  console.log(fails === 0 ? "KẾT QUẢ: PASS (0 FAIL)" : "KẾT QUẢ: FAIL " + fails);
  process.exit(fails === 0 ? 0 : 1);
})().catch((e) => { console.error("t_tb2_hard lỗi: " + ((e && e.stack) || e)); process.exit(1); });
