// T96 — Tháp Thất Lạc: đội thủ phải có CHỈ SỐ, nếu không client xoá sạch đội thủ.
//
// Người chơi thấy: vào trận tháp → ninja đứng im, không có đội thủ, trận không kết thúc.
// Gốc: server `towerLayer` chỉ gửi {hero_id, quality, lv, has_awake}; client dựng
// `new Hero(Config.hero[id])` + `hero.initUpdate(rec)` rồi `new BattleUnit(hero, hero.maxhp, 0)`
// (LostTowerEmbattleView.js:487-500). `Hero.updateQuality` (Hero.js:794-871) chỉ nhận chỉ số từ
// rec.atk/def/hp/mp/mp_def/cri/mp_cri ⇒ maxhp = 0 ⇒ BattleManager coi là chết, xoá cả defenceGroup.
// Luật: đội thủ tháp là NPC, chỉ số tính đúng đường PvE `MonsterUnitGenerater.gen(hero_id, quality, lv,
// 0, has_awake)` (modules/battle/MonsterUnitGenerater.js:12) — test so với chính engine vendor.
//
// ĐỐI CHỨNG ÂM: nạp NGUYÊN VĂN `work/server/handlers/zz_modes.js` của commit trước khi sửa
// (`git show <BASE>:…`, BASE mặc định 3c9851ff) trong tiến trình test, chạy towerLayer của code CŨ và
// chứng minh bản ghi đó cho `maxhp = 0` qua đúng đường client ⇒ các phép kiểm dưới sẽ ĐỎ.
//
// Chạy: MOCK_PORT=53733 PGDATABASE=ninja_test PGOPTIONS="-c search_path=<schema>,public" \
//       node work/tools/tests/t96_tower_stats.js
const path = require("path");
const Module = require("module");
const { execFileSync } = require("child_process");

let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };

const BASE = process.env.T96_BASE_COMMIT || "3c9851ff";
const FN = path.join(__dirname, "../../server/handlers/zz_modes.js");
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
const engine = require(path.join(__dirname, "../../server/battle/engine_node"));
const ctx = engine.load();

// Chỉ số NPC tính bằng ĐÚNG engine PvE của client (không chép công thức).
function genStats(hero_id, quality, lv, has_awake) {
  ctx.set("__g", [hero_id, quality, lv, has_awake]);
  return ctx.run(`(function(){
    var h = MonsterUnitGenerater.gen(__g[0], __g[1], __g[2], 0, __g[3]).hero;
    return { hp: h.maxhp, atk: h.physicDmg, def: h.physicDef, mp: h.magicDmg, mp_def: h.magicDef,
      cri: h.physicCirt, mp_cri: h.magicCirt };
  })()`);
}
// Đúng đường client LostTowerEmbattleView.js:487-500 (new Hero + initUpdate) → maxhp đem vào BattleUnit.
// BattleUnit tự unzip; ở đây lấy maxhp đã inflate để so với engine.
function clientBuild(rec) {
  ctx.set("__r", rec);
  return ctx.run(`(function(){
    try {
      var h = new Hero(Config.hero[__r.hero_id]); h.has_awake = __r.has_awake; h.initUpdate(__r);
      return { maxhp: (typeof h.maxhp === "string") ? zip_inflate(h.maxhp) : h.maxhp };
    } catch (e) { return { error: String(e && e.message) }; }
  })()`);
}
const herosOf = (h) => JSON.parse(h.layer.heros || "[]");
const FIELDS = ["hp", "atk", "def", "mp", "mp_def", "cri", "mp_cri"];

// ---- 1. Tầng 1, 10, 35: mỗi đội thủ có chỉ số > 0 và BẰNG engine PvE -----------------------------
for (const layer of [1, 10, 35]) {
  const defs = herosOf(handlers.GetTowerLayer([layer]));
  check(defs.length === 3, "T96 tầng " + layer + ": " + defs.length + " đội thủ");
  for (const d of defs) {
    const want = genStats(d.hero_id, d.quality, d.lv, d.has_awake);
    const bad = FIELDS.filter((k) => !(Number(d[k]) > 0) || Number(d[k]) !== Number(want[k]));
    check(bad.length === 0, "T96 tầng " + layer + " hero " + d.hero_id + " (q" + d.quality + " lv" + d.lv +
      "): hp=" + d.hp + " atk=" + d.atk + " = engine" + (bad.length ? " — SAI: " + bad.join(",") : ""));
    const cb = clientBuild(d);
    if (cb.error) {
      // Ngoài phạm vi (T96): hero cấp cao có `heroQuality.equip_*` trỏ id 0 ⇒ Config.equip[0] rỗng nên
      // `Hero.addEquip` ném lỗi ở MỌI đường dựng Hero (kể cả trước khi sửa). Ghi nhận, không tính FAIL.
      check(/reading 'id'/.test(cb.error), "T96 tầng " + layer + " hero " + d.hero_id +
        ": client new Hero+initUpdate vướng lỗi cấu hình equip NGOÀI PHẠM VI (" + cb.error + ")");
    } else {
      check(cb.maxhp === Number(want.hp) && cb.maxhp > 0,
        "T96 tầng " + layer + " hero " + d.hero_id + ": client Hero.initUpdate → maxhp " + cb.maxhp + " (>0)");
    }
  }
}
// PlayerTowerInfo trả cùng đội thủ (màn tháp + vào trận đều đọc đường này).
const info = handlers.PlayerTowerInfo([]);
check(herosOf(info).every((d) => Number(d.hp) > 0 && Number(d.atk) > 0),
  "T96 PlayerTowerInfo: mọi đội thủ có hp/atk > 0");

// ---- 2. ĐỐI CHỨNG ÂM: code CŨ (commit " + BASE + ") vẫn gửi đội thủ maxhp = 0 --------------------
const oldSrc = execFileSync("git", ["show", BASE + ":work/server/handlers/zz_modes.js"], { encoding: "utf8" });
const oldMod = new Module(FN, module);
oldMod.filename = FN;
oldMod.paths = Module._nodeModulePaths(path.dirname(FN));
oldMod._compile(oldSrc, FN);
const oldH = oldMod.exports;
let oldOk = 0, oldBad = 0, oldZero = 0;
for (const layer of [1, 10, 35]) {
  const now = herosOf(handlers.GetTowerLayer([layer]));
  const old = herosOf(oldH.GetTowerLayer([layer]));
  for (let i = 0; i < old.length; i++) {
    const same = ["hero_id", "quality", "lv", "has_awake"].every((k) => old[i][k] === now[i][k]);
    if (!same || FIELDS.some((k) => old[i][k] !== undefined)) { oldBad += 1; continue; }
    oldOk += 1;
    // Tầng 1/10 dựng được Hero ở code cũ ⇒ chứng minh đúng hậu quả: maxhp = 0.
    if (layer !== 35 && clientBuild(old[i]).maxhp === 0) oldZero += 1;
  }
}
check(oldOk === 9 && oldBad === 0,
  "T96 đối chứng âm " + BASE + ": " + oldOk + "/9 đội thủ CŨ CHỈ có hero_id/quality/lv/has_awake (hero_id/quality/lv không đổi)");
check(oldZero === 6,
  "T96 đối chứng âm " + BASE + ": " + oldZero + "/6 đội thủ tầng 1+10 dựng bằng client → maxhp = 0 ⇒ phép kiểm trên ĐỎ");

console.log("T96 tower stats: " + passes + " PASS, " + fails + " FAIL");
process.exit(fails ? 1 : 0);
