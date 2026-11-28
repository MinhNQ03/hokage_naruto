// Tái hiện lỗi đăng nhập của MỘT người chơi thật: nạp bản chụp (SELECT chỉ đọc từ prod, KHÔNG ghi prod)
// vào DB test rồi đăng nhập bằng client thật, in lỗi listener/toast.
//   node work/tools/click/scenarios/rep_player.js --snap <file.json> [--slot N]
// file.json = {char:{level,vip_lv,gold,stone,sp,data,...}, heroes:[...], equips:[...], items:[...]}
const fs = require("fs");
const path = require("path");
const lib = require("../lib");
const openMod = require("../open");
const { args } = require("./common");

(async () => {
  const { opt } = args();
  const snap = JSON.parse(fs.readFileSync(path.resolve(opt("snap")), "utf8"));
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 1));
  const shots = path.join(lib.DIR, "shots", String(c.slot));
  fs.mkdirSync(shots, { recursive: true });
  const acc = await require("../fixture").build({ slot: c.slot, out: path.join(shots, "acc.json"), lv: 30, guide: "done", name: "Rep" + Date.now() % 1e5 });
  const id = acc.character_id;
  for (let i = 0; i < 80; i += 1) {
    const r = lib.dbSql(c, "SELECT online_at FROM characters WHERE id = $1", [id]);
    if (!r.length || r[0].online_at === null) break;
    await lib.sleep(200);
  }
  process.env.PGDATABASE = "ninja_test";
  process.env.PGOPTIONS = "-c search_path=c" + c.slot;
  const pool = require(path.join(lib.WORK, "server/db/config.js")).pool;
  const q = (sql, a) => pool.query(sql, a);
  const ch = snap.char;
  await q("UPDATE characters SET level=$1, vip_lv=$2, gold=$3, stone=$4, sp=$5, data=$6::jsonb WHERE id=$7",
    [ch.level, ch.vip_lv, ch.gold, ch.stone, ch.sp, JSON.stringify(ch.data), id]);
  for (const t of [["character_heroes", snap.heroes], ["character_equips", snap.equips], ["character_items", snap.items]]) {
    await q("DELETE FROM " + t[0] + " WHERE character_id = $1", [id]);
    for (const row of t[1] || []) {
      const r = Object.assign({}, row, { character_id: id });
      const ks = Object.keys(r);
      await q("INSERT INTO " + t[0] + " (" + ks.join(",") + ") VALUES (" + ks.map((k, i) => "$" + (i + 1)).join(",") + ")",
        ks.map((k) => (r[k] !== null && typeof r[k] === "object" ? JSON.stringify(r[k]) : r[k])));
    }
  }
  console.log("nạp xong char " + id + " heroes=" + (snap.heroes || []).length);
  let home = null;
  try { home = await openMod.ensureHome(c, acc, {}); } catch (e) { home = { ok: false, why: String(e) }; }
  const log = await lib.log(c);
  console.log("HOME " + JSON.stringify(home).slice(0, 200));
  (log.listenerErrors || []).forEach((e) => console.log("LISTENER " + String(e).slice(0, 900)));
  (log.events || []).forEach((e) => console.log("EVENT " + String(e).slice(0, 300)));
  await lib.shot(c, path.join(shots, "rep_player.png")).catch(() => {});
  process.exit(0);
})().catch((e) => { console.log("FAIL " + (e && e.stack || e)); process.exit(1); });
