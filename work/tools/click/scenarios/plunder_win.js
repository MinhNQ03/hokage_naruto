// J94 (#166) — màn THẮNG trận cướp Cứ Điểm phải hiện ĐÚNG đồ cướp được.
//
// Gốc: `AfterPlunderTreasure` (work/server/handlers/zz_modes.js) trả `items` theo NUMBERING ActiveItem
// (3 = vàng, 4 = KC) nhưng màn thắng vẽ ô quà theo BẢNG SỐ HIỆU BOXDROPTYPE: FightScene.js:1124-1127
// đưa thẳng `fightEnd.setDrop(data.data.items)` + `setGold(data.data.gold)`, rồi
// FightEndDropBoxItem.js:22-65 tra ảnh qua `Activity.getItemIcon(..., "box")`
// (baseModel/Activity.js:160-163, baseConfig/ConfigBoxDrop.js:7-16: 1 vật phẩm, 3 ninja, 4 VÀNG, 5 KC).
// Vì vậy KC hiện ô VÀNG, tài nguyên chính của LÀNG (vàng) hiện ô NINJA; vàng còn hiện 2 lần.
//
// Kịch bản (click thật, không sửa client): tài khoản B có 3 mỏ đủ 4 giờ (`--mines`), mỏ CẢNG cấp 30 =
// 1/2 của 4 giờ ⇒ 40 Động Lực (item 10020), 30 KC, 10 Kẹo (10210), 5 Thẻ Càn Quét (40010).
// A mở Cứ Điểm → ô trống: bấm nút "cướp" (icon, không nhãn) để tìm cứ điểm → tới khi trúng mỏ Cảng
// của B → bấm khung mỏ ("Có thể cướp:") → "Cướp" → màn đội hình → nút bắt đầu (ảnh, không nhãn) →
// trận chạy thật (tăng tốc) → màn THẮNG: nhãn số ở ô quà phải đúng 40/30/10/5.
//
//   node work/tools/click/scenarios/plunder_win.js --slot 1
//   … --shots work/tools/reports/T27
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const HERO_LINEUP = "10010,10020,10030,10040,10250";
// Nút bắt đầu trận của MineralTeamSet là nút ẢNH: cc.Menu ở (WINSIZE.width-130, y=100)
// (MineralTeamSet.js:146-148); PkTeamSet cùng kiểu nút ở y=80 ứng với [1003,575] (arena_flow.js).
const START_PLUNDER = [1003, 555];
const HOLD_GANG = 2;                        // MineralData.HOLD_GANG (PlunderVo.js:82)
// Số client hứa cho mỏ Cảng cấp 30 đã khai thác đủ 4 giờ, cướp = 1/2 (MineralItemRender.js:427-470,
// cùng công thức tests/t27_mine_primary.js `clientPromise`): units = floor(14400/180)/2 = 40,
// res = 1+floor(30/10) = 4 ⇒ 5*floor(40*4/20) = 40; KC 5*floor(40*3/20) = 30;
// Kẹo 5*floor(40/20) = 10; Thẻ = floor(10/2) = 5.
const WANT = { 10020: 40, 10210: 10, 40010: 5, stone: 30 };

const enc = encodeURIComponent;
const evalJs = (c, js) => lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + enc(js));
const num = (v) => Number(String(v).replace(/[.,]/g, ""));

// Mỏ server đã chốt cho lượt cướp kế tiếp (`mine.searched`, mineral_state.js `bag()`), đọc từ state đã
// lưu — đây đúng là thứ client vừa TÌM được bằng cú bấm, không phải state tự dựng.
async function searchedType(c, id) {
  for (let i = 0; i < 10; i += 1) {
    const rows = lib.dbSql(c, "SELECT data->'misc'->'minerals'->'searched'->>'types' AS t FROM characters WHERE id = $1", [id]);
    const t = Number((rows && rows[0] && rows[0].t) || 0);
    if (t) return t;
    await lib.sleep(300);
  }
  return 0;
}

// Ô trống của Cứ Điểm: 2 nút ảnh cỡ 257×257 "chiếm" (trái) và "cướp" (phải) — MineralItemRender.js:49-58
// `initSelect`; không nhãn chữ nên lấy node bấm được từ buttons() của kit.
async function plunderIcon(c) {
  const list = (await lib.nav(c).buttons()).filter((b) => b.enabled !== false && b.w > 150 && b.w < 350 && b.h > 150 && b.h < 350);
  const pick = list.sort((a, b) => b.x - a.x)[0];
  return pick ? [pick.x, pick.y] : [732, 298];
}

(async () => {
  const S = await common.prepare({
    name: "plunder_win",
    fixture: { lv: 30, gold: 1000000, stone: 10000, vip: 8, heroLv: 60, heroes: HERO_LINEUP },
  });
  const { c, acc, shots, result } = S;
  const nav = lib.nav(c);

  // 1. Tài khoản B: 3 mỏ đủ 4 giờ (Làng/Cảng/Rừng), rồi mới đăng nhập WS và GIỮ MỞ — SearchTreasure chỉ
  // tìm mỏ của người đang online (zz_modes.js `searchTarget`).
  const fixture = require("../fixture");
  const accB = await fixture.build({
    slot: c.slot, lv: 30, mines: true, heroes: HERO_LINEUP, name: "J94 B " + c.slot,
    out: path.join(shots, "acc_b.json"),
  });
  // Mỏ của B cần 1 ninja thủ để trận có đối thủ (PlunderVo.js:61-71 đọc `treasure.heros`): lấy đúng bản
  // ghi ninja của B trong `character_heroes`, gắn vào mỏ Cảng trước khi B đăng nhập.
  const heroRows = lib.dbSql(c, "SELECT hero_id, data FROM character_heroes WHERE character_id = $1 LIMIT 1", [accB.character_id]);
  if (heroRows.length) {
    const rows = lib.dbSql(c, "SELECT data FROM characters WHERE id = $1", [accB.character_id]);
    const data = rows.length ? (typeof rows[0].data === "string" ? JSON.parse(rows[0].data) : rows[0].data) : {};
    const gang = ((data.misc && data.misc.treasures) || []).find((m) => Number(m.types) === HOLD_GANG);
    if (gang) {
      const h = heroRows[0];
      const rec = typeof h.data === "string" ? JSON.parse(h.data) : h.data;
      gang.heros = JSON.stringify([Object.assign({ hero_id: Number(h.hero_id) }, rec)]);
      lib.dbSql(c, "UPDATE characters SET data = $1::jsonb WHERE id = $2", [JSON.stringify(data), accB.character_id]);
    }
  }
  const b = await lib.wsLogin(c, accB);
  const bMines = ((await b.conn.ask("PlayerTreasure", [])).data || {}).treasures || [];
  const bGang = bMines.find((m) => Number(m.types) === HOLD_GANG) || {};
  result.check("B có mỏ Cảng đủ giờ để cướp (id " + bGang.id + ", Lv" + bGang.player_lv + ")", Number(bGang.id) > 0);

  // 2. Đội cướp của A: client lấy từ `gameArmy.mineral_str` (MineralTeamSet.js:52-62) — đặt bằng ninja
  // đang có của A (script dựng state, không sửa client).
  const hj = await evalJs(c, "(function(){try{return (gamePlayer.getHeros||[]).map(function(h){return Number(h.id);}).slice(0,5);}catch(e){return [];}})()");
  const heroIds = (hj && hj.value) || [];
  await evalJs(c, "(function(){try{gameArmy.mineral_str=" + JSON.stringify(heroIds.join(",")) + ";return gameArmy.mineral_str;}catch(e){return String(e);}})()");
  result.check("A có ninja cho đội cướp (" + heroIds.join(",") + ")", heroIds.length >= 1);

  // 3. Mở Cứ Điểm.
  const r0 = await openMod.open(c, "mineral", {});
  result.check("mở được màn Cứ Điểm", r0.ok, r0.how + (r0.why ? " — " + r0.why : ""));
  if (!r0.ok) { b.conn.close(); result.summary(); process.exit(1); }

  // 4. Tìm cứ điểm: lần đầu bấm nút ẢNH "cướp" của ô trống, các lần sau bấm "Tìm lại" (nút chỉ hiện khi
  // trang đang là mỏ địch — MineralView.js:514-521). Dừng khi server chốt mỏ CẢNG của B.
  let target = 0;
  let found = false;
  let first = true;
  for (let i = 0; i < 6 && !found; i += 1) {
    const s = first
      ? await act.click(c, "", { at: await plunderIcon(c), label: "nút cướp ô trống", wait: 2600 })
      : await act.click(c, "Tìm lại", { wait: 2600 });
    first = false;
    result.check("bấm tìm cứ điểm (lần " + (i + 1) + ")", s.ok && s.reaction !== "dead", s.reaction || s.why);
    if (!s.ok) break;
    target = await searchedType(c, acc.character_id);
    found = target === HOLD_GANG;
    if (!found) await lib.sleep(500);
  }
  result.check("tìm được cứ điểm CẢNG của B (types = " + target + ")", found);
  await lib.shot(c, path.join(shots, "win_0_tim_thay.png"));

  // 5. Khung mỏ địch ("Có thể cướp:") → panel đội địch → "Cướp" → màn đội hình (tab "Lính" chỉ màn
  // cướp mới có — MineralTeamSet.js:47-51).
  await act.click(c, "Có thể cướp", { byLabel: true, wait: 2500 });
  const cuop = await act.click(c, "Cướp", { wait: 2500, shot: path.join(shots, "win_1_doi_hinh.png") });
  result.check("mở được panel địch và bấm 'Cướp'", cuop.ok && cuop.reaction !== "dead", cuop.reaction || cuop.why);
  const teamSet = await lib.waitFor(async () => (await common.labels(c)).some((t) => t === "Lính"), "màn đội hình", 8000);
  result.check("mở được màn đội hình cướp", !!teamSet, (await common.labels(c)).filter((t) => /Lính|Toàn|Trước/.test(t)).join(" / "));

  // 6. Nút bắt đầu trận là nút ẢNH (không nhãn) ⇒ bấm theo toạ độ của kit.
  await act.click(c, "", { at: START_PLUNDER, label: "bắt đầu cướp", wait: 4000, shot: path.join(shots, "win_2_bam_bat_dau.png") });
  const inFight = await lib.waitFor(async () => (/FightScene/.test(String(await nav.where())) ? "FightScene" : null), "vào trận", 25000);
  result.check("vào được cảnh trận cướp", !!inFight, String(inFight || "").slice(0, 40));
  await act.setTimeScale(c, 12);            // fast_fight: chỉ trong Verify mode
  await lib.shot(c, path.join(shots, "win_3_trong_tran.png"));

  // 7. Trận kết thúc = màn kết quả hiện (scene vẫn là FightScene).
  const ended = await lib.waitFor(async () => {
    const l = await common.labels(c);
    return l.some((t) => /Dữ liệu/i.test(t)) || l.some((t) => /Chiến thắng|Thắng/i.test(t)) ? "kết quả" : null;
  }, "màn thắng", 90000);
  await act.setTimeScale(c, 1);
  await lib.sleep(1500);                     // để nhãn số của ô quà vẽ xong
  const winLabels = await common.labels(c);
  await lib.shot(c, path.join(shots, "win_4_man_thang.png"));
  result.check("trận kết thúc, hiện màn THẮNG", !!ended, winLabels.slice(0, 8).join(" / "));

  // 8. Ô quà: mỗi món server trao phải có ĐÚNG nhãn số trên màn (số <= 1 thì client ẩn nhãn —
  // FightEndDropBoxItem.js:67-69). Trước #166 KC (type 5) bị trả thành type 4 nên vẽ ô VÀNG.
  const nums = winLabels.map(num).filter((x) => Number.isFinite(x));
  result.check("ô quà có " + WANT[10020] + " Động Lực (item 10020)", nums.includes(WANT[10020]), "số trên màn: " + nums.join(","));
  result.check("ô quà có " + WANT.stone + " KC (type 5 = BOXDROPTYPE_COIN, không phải ô vàng)", nums.includes(WANT.stone));
  result.check("ô quà có " + WANT[10210] + " Kẹo (item 10210)", nums.includes(WANT[10210]));
  result.check("ô quà có " + WANT[40010] + " Thẻ Càn Quét (item 40010)", nums.includes(WANT[40010]));

  // 9. Đối chiếu với ĐÚNG những gì server trao: ledger AfterPlunderTreasure của A (cùng nguồn với `items`
  // của reply) — vàng Làng chỉ nằm ở `gold`, KC ở dòng KC.
  await lib.sleep(1200);
  const led = lib.dbSql(c, "SELECT ref_id, sum(delta)::int AS d FROM ledger WHERE character_id = $1 AND cmd = 'AfterPlunderTreasure' AND kind = 'item' GROUP BY ref_id", [acc.character_id]);
  const got = {};
  (led || []).forEach((x) => { got[Number(x.ref_id)] = Number(x.d); });
  result.check("ledger AfterPlunderTreasure khớp ô quà", (got[10020] || 0) === WANT[10020] && (got[10210] || 0) === WANT[10210] && (got[40010] || 0) === WANT[40010],
    JSON.stringify(got));

  const bad = await common.problems(c);
  result.check("không lỗi JS/listener", bad.length === 0, bad.slice(0, 3).join(" | "));

  b.conn.close();
  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
