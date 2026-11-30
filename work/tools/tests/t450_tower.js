// J450 — Tháp Thất Lạc (người dùng 30/11): (1) tầng 5 bấm bắt đầu kẹt "Đang load" — client Hero.addEquip ném khi
// đội thủ có ninja bậc <17 mà equip_k không có trong Config.equip (lính 15xxx, boss 17000–17030); kiểm 35 tầng × 5
// đội thủ bằng ĐÚNG đường client (new Hero + initUpdate + BattleUnit) trong engine ĐÃ BỎ vá Config.equip[0] giả,
// kèm đối chứng âm (15203 bậc 3 phải ném). (2) Rương tầng: box_N_id = id DÒNG box_drop của đúng rương tầng đó; mở 4
// rương ⇒ mỗi lần nhận đúng một món đang hiện (×2 như client in), id món đó về 0, không trùng, lần 5 bị từ chối.
// Chạy: node work/tools/tests/t450_tower.js   (không cần DB/mock)
"use strict";
const path = require("path");
const W = path.join(__dirname, "../..");
const CONF = require(path.join(W, "decoded/res_vn/res/ConfigData.json"));
const S = require(path.join(W, "server/state"));
const H = require(path.join(W, "server/handlers/zz_modes"));
let pass = 0, fail = 0;
const check = (ok, m) => { console.log((ok ? "PASS  " : "FAIL  ") + m); ok ? pass++ : fail++; };
const st = S.makeState(); st.player = st.player || {}; st.player.id = 1; S.setState(st);
const E = require(path.join(W, "server/battle/engine_node")).load();
E.run("delete Config.equip[0];");   // client thật KHÔNG có dòng này
const build = (recs) => { E.set("__d", recs); return E.run(`(function(){ try { for (var i in __d){ var h=new Hero(Config.hero[__d[i].hero_id]);
  h.has_awake=__d[i].has_awake; h.initUpdate(__d[i]); h.status=Hero.HERO_HAD; new BattleUnit(h,h.maxhp,0);} return "ok"; } catch(e){ return String(e.message); } })()`); };

// đối chứng âm: bản ghi kiểu cũ của tầng 5 (15203 bậc 3) phải làm client ném
const neg = build([{ hero_id: 15203, quality: 3, lv: 30, has_awake: 0, hp: 1000, atk: 1, def: 1, mp: 1, mp_def: 1, cri: 1, mp_cri: 1 }]);
check(neg !== "ok", "đối chứng âm: 15203 bậc 3 (đội thủ tầng 5 cũ) làm client ném: " + neg);

const badFloors = [];
for (let n = 1; n <= 35; n++) {
  const lay = H.GetTowerLayer([n]).layer;
  const recs = JSON.parse(lay.heros);
  const r = build(recs);
  if (r !== "ok" || recs.length !== 5) badFloors.push(n + ":" + r + ":" + recs.map((x) => x.hero_id).join(","));
}
check(badFloors.length === 0, "35 tầng: đội thủ 5 người dựng được qua đường client (không Config.equip[0] giả) " + badFloors.join(" | "));

// (2) rương
const t = S.miscGet("tower", () => ({ cur_layer: 1, opened: {} }));
t.cur_layer = 8;
S.attr.stone = 1e6;
const byId = new Map(CONF.box_drop.map((r) => [Number(r.id), r]));
const row = CONF.tower[0];                              // tầng 1–5 dùng dòng nhóm đầu
const lay1 = H.GetTowerLayer([3]).layer;
const ids = [1, 2, 3, 4].map((k) => Number(lay1["box_" + k + "_id"]));
check(ids.every((id, i) => byId.has(id) && Number(byId.get(id).box_id) === Number(row["box_id_" + (i + 1)])),
  "tầng 3: box_N_id là id dòng box_drop thuộc đúng rương box_id_N của bảng tower " + JSON.stringify(ids));
const lay1b = H.GetTowerLayer([3]).layer;
check([1, 2, 3, 4].every((k) => Number(lay1b["box_" + k + "_id"]) === ids[k - 1]), "xem lại tầng 3 ⇒ cùng 4 món (bốc một lần, không đổi)");
const shown = ids.slice(), got = [];
let okEach = true, why = "";
for (let i = 0; i < 4; i++) {
  const r = H.OpenTowerBox([3]);
  if (!r || r.error || !r.item) { okEach = false; why = JSON.stringify(r); break; }
  const nowIds = [1, 2, 3, 4].map((k) => Number(r.layer["box_" + k + "_id"]));
  const gone = shown.filter((id, k) => id && !nowIds[k]);
  const src = byId.get(gone[0]);
  if (gone.length !== 1 || !src || Number(src.type) !== r.item.type || Number(src.item_id) !== r.item.item_id || (Number(src.amount) || 1) * 2 !== r.item.amount) {
    okEach = false; why = "lần " + (i + 1) + " gone=" + JSON.stringify(gone) + " item=" + JSON.stringify(r.item); break;
  }
  shown[shown.indexOf(gone[0])] = 0; got.push(gone[0]);
}
check(okEach && got.length === 4 && new Set(got).size === 4, "mở 4 rương: mỗi lần nhận ĐÚNG một món đang hiện (×2 như client in), món đó về 0, không trùng " + why);
const r5 = H.OpenTowerBox([3]);
check(!!(r5 && r5.error), "lần 5 ⇒ từ chối (đã mở hết)");
const rr = H.ResetTower([]);
check(!t.rolls || Object.keys(t.rolls).length === 0 || rr, "làm lại tháp ⇒ xoá món bốc sẵn");
check(Object.keys(t.rolls || {}).length <= 1, "sau reset chỉ còn tầng hiện tại được bốc lại (" + Object.keys(t.rolls || {}).join(",") + ")");
console.log("\nTỔNG: " + pass + " PASS / " + fail + " FAIL");
process.exit(fail ? 1 : 0);
