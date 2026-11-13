// J167 — Tranh Bá 2.0 (SERVER): độ khó 4 "Địa Ngục" / 5 "Ác Mộng", Quyển Trục 10130, càn quét mọi độ khó,
// thêm lượt "Bắt đầu lại" cho VIP10. Luật (người dùng chốt 13/11) ghi ở docs/game_spec/tranh_ba.md
// §Tranh Bá 2.0; test này kiểm đúng các luật đó ở tầng handler (không cần mock/WS: cùng handler mà
// index.js gọi, xem t11/t70).
//   MOCK_PORT=53720 PGDATABASE=ninja_test node work/tools/tests/t_tb2_hard.js
// (schema riêng `j167`, tự tạo + migrate; MOCK_PORT chỉ để không đụng schema/cổng job khác.)
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");

const SCHEMA = process.env.TB2_SCHEMA || "j167";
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
const APPLE = 10130;
// Quyển Trục phải là Ô RIÊNG trên ExpeditionBoxView (client gộp theo box_id — ExpeditionBoxView.js:43-75) nên
// server đặt box_id riêng, không đụng 60201-60215 / 62011-62154.
const APPLE_BOX = 990001;

(async () => {
  // Schema riêng + migrate (test tự dựng, chạy lại được nhiều lần).
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(__dirname, "../../server/db/migrate.js")], { env: process.env, stdio: "pipe" });

  // Giờ Vàng: hôm nay có thể là CN/khung giờ ⇒ tắt hẳn để các phép kiểm SỐ TUYỆT ĐỐI (Quyển Trục, điểm) ổn định.
  // (Bội số Giờ Vàng vẫn được kiểm ở t70; ở đây chỉ cần đúng luật J167.)
  GH.bonusDrops = () => [[]];  // [runs] = 1 lượt, không có đồ thêm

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
  //    làm tròn xuống, áp TRƯỚC bội số VIP; Quyển Trục 10130 rơi ở đợt 5/10/15.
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
  check(apple === 1, "d4 đợt 5 (VIP0): Quyển Trục 10130 = 1 (nhận " + apple + ")");
  check((o.items || []).some((x) => Number(x.type) === 1 && Number(x.item_id) === APPLE && Number(x.box_id) === APPLE_BOX),
    "Quyển Trục có box_id riêng " + APPLE_BOX + " (client vẽ ô riêng — ExpeditionBoxView.js:43-75)");
  let gold5 = sumOf((o.items || []), (x) => Number(x.type) === 4);
  check(gold5 === 21000, "d4 đợt 5: vàng = floor(15000 × 1,4) = 21000 (nhận " + gold5 + ")");
  winN(10);
  o = boxOf(15);
  reconcile("d4 đợt 15", o.items, o.before);
  let point15 = sumOf((o.items || []), (x) => Number(x.type) === 8);
  check(point15 === 420, "d4 đợt 15: điểm Tranh Bá = floor(300 × 1,4) = 420 (nhận " + point15 + ")");
  apple = sumOf((o.items || []), (x) => Number(x.type) === 1 && Number(x.item_id) === APPLE);
  check(apple === 1, "d4 đợt 15: Quyển Trục = 1 (nhận " + apple + ")");
  check(S.misc.ninja.cleared[4] === 1, "thắng đủ 15 đợt d4 ⇒ cleared[4] = 1");

  // 6. Đã thông quan d4 ⇒ càn quét ở d4 ĐƯỢC, và càn quét dùng CHUNG hàm quà với mở rương tay
  //    (Quyển Trục + hệ số độ khó phải có trong allItems — MopupView.js:75-79 in đúng danh sách này).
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
  check(swApple === 3, "càn quét d4 (VIP0): Quyển Trục 3 quả = đợt 5 + 10 + 15 (nhận " + swApple + ")");
  // Điểm Tranh Bá có ở các đợt 3/6/9/12/15 (100/150/200/250/300) ⇒ cả lượt d4 = floor(mỗi số × 1,4)
  // = 140+210+280+350+420 = 1400 (cùng hàm ninjaWaveDrops với mở rương tay, không công thức riêng).
  const swPoint = sumOf(flat, (x) => Number(x.type) === 8);
  check(swPoint === 1400, "càn quét d4 (VIP0): tổng điểm Tranh Bá cả lượt = 1400 (nhận " + swPoint + ")");

  // 7. Đã qua d4 ⇒ bắt đầu lại độ khó 5 (Ác Mộng). Rương d5 = rương d3 × 2; Quyển Trục = 2 × bội số VIP
  //    (VIP0 ×1, VIP9 ×2, VIP11 ×3 — ShopStone.js:867/907).
  S.attr.vip_lv = 0;
  nextDay();
  r = reset(5);
  check(!isErr(r) && Number(r.ninjaFight.difficult) === 5,
    "đã qua Địa Ngục ⇒ bắt đầu lại độ khó 5 (Ác Mộng) được (difficult=" + ((r.ninjaFight || {}).difficult) + ")");
  winN(5);
  o = boxOf(5);
  reconcile("d5 đợt 5 (VIP0)", o.items, o.before);
  apple = sumOf((o.items || []), (x) => Number(x.type) === 1 && Number(x.item_id) === APPLE);
  check(apple === 2, "d5 đợt 5 (VIP0): Quyển Trục = 2 (nhận " + apple + ")");
  check(sumOf((o.items || []), (x) => Number(x.type) === 4) === 30000,
    "d5 đợt 5: vàng = floor(15000 × 2) = 30000 (nhận " + sumOf((o.items || []), (x) => Number(x.type) === 4) + ")");
  winN(10);
  o = boxOf(15);
  reconcile("d5 đợt 15 (VIP0)", o.items, o.before);
  check(sumOf((o.items || []), (x) => Number(x.type) === 8) === 600,
    "d5 đợt 15 (VIP0): điểm = 300 × 2 = 600 (nhận " + sumOf((o.items || []), (x) => Number(x.type) === 8) + ")");
  check(sumOf((o.items || []), (x) => Number(x.type) === 1 && Number(x.item_id) === APPLE) === 2,
    "d5 đợt 15 (VIP0): Quyển Trục = 2");
  check(S.misc.ninja.cleared[5] === 1, "thắng đủ 15 đợt d5 ⇒ cleared[5] = 1");

  // 8. Bội số VIP áp SAU hệ số độ khó: VIP9 (×2) ⇒ Quyển Trục đợt 10 = 4; VIP11 (×3) ⇒ Quyển Trục đợt 15 = 6, điểm = 1800.
  nextDay();
  r = reset(5);
  check(!isErr(r), "lượt d5 thứ hai (kiểm bội số VIP): " + JSON.stringify((r && r.error) || "ok"));
  S.attr.vip_lv = 9;
  winN(10);
  o = boxOf(10);
  reconcile("d5 đợt 10 (VIP9)", o.items, o.before);
  apple = sumOf((o.items || []), (x) => Number(x.type) === 1 && Number(x.item_id) === APPLE);
  check(apple === 4, "d5 đợt 10 (VIP9, ×2): Quyển Trục = 2 × 2 = 4 (nhận " + apple + ")");
  S.attr.vip_lv = 11;
  winN(5);
  o = boxOf(15);
  reconcile("d5 đợt 15 (VIP11)", o.items, o.before);
  apple = sumOf((o.items || []), (x) => Number(x.type) === 1 && Number(x.item_id) === APPLE);
  check(apple === 6, "d5 đợt 15 (VIP11, ×3): Quyển Trục = 2 × 3 = 6 (nhận " + apple + ")");
  point15 = sumOf((o.items || []), (x) => Number(x.type) === 8);
  check(point15 === 1800, "d5 đợt 15 (VIP11): điểm = (300 × 2) × 3 = 1800 — hệ số độ khó áp TRƯỚC VIP (nhận " + point15 + ")");

  // 9. VIP10 được THÊM 1 lượt "Bắt đầu lại"/ngày (LANSTR.RuleView_05 "VIP10 trở lên sẽ được thêm lượt",
  //    tunable ninja_hard.vip10_extra): resetTotal 2, lượt thứ 3 bị chặn; VIP9 vẫn 1.
  S.attr.vip_lv = 10;
  nextDay();
  inf = info();
  check(Number(inf.ninjaFight.resetTotal) === 2, "VIP10: ninjaFight.resetTotal = 2 (nhận " + inf.ninjaFight.resetTotal + ")");
  r = reset(5);
  check(!isErr(r), "VIP10 lượt bắt đầu lại 1/2: " + JSON.stringify((r && r.error) || "ok"));
  r = reset(5);
  check(!isErr(r), "VIP10 lượt bắt đầu lại 2/2: " + JSON.stringify((r && r.error) || "ok"));
  r = reset(5);
  check(isErr(r) && Number(r.error.code) === 45012,
    "VIP10 lượt bắt đầu lại thứ 3 trong ngày bị chặn: " + JSON.stringify((r && r.error) || r).slice(0, 90));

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
    const out = { lv: Number(f.npc_lv), q: Number(f.npc_quality), ids: String(f.npc || "").split(",").filter(Boolean) };
    S.misc.ninja = JSON.parse(JSON.stringify(saved));
    return out;
  };
  const nn = (d, w) => CONF.ninja_npc.find((x) => Number(x.difficult) === d && Number(x.wave) === w) || {};
  const w1 = lineupAt(1, 1), h4 = lineupAt(4, 1), h5 = lineupAt(5, 1);
  check(h4.lv === w1.lv + Number(nn(3, 1).lv_change) - Number(nn(1, 1).lv_change) + 5,
    "d4 đợt 1: cấp địch = độ khó 3 cùng đợt + 5 (được " + h4.lv + ", d1 " + w1.lv + ")");
  check(h5.lv === h4.lv + 5, "d5 đợt 1: cấp địch = d4 + 5 (được " + h5.lv + " so với d4 " + h4.lv + ")");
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
  check(lineupAt(4, 15).ids.length === 5, "d4 đợt 15 vẫn đủ 5 id (không có boss)");

  console.log(fails === 0 ? "KẾT QUẢ: PASS (0 FAIL)" : "KẾT QUẢ: FAIL " + fails);
  process.exit(fails === 0 ? 0 : 1);
})().catch((e) => { console.error("t_tb2_hard lỗi: " + ((e && e.stack) || e)); process.exit(1); });
