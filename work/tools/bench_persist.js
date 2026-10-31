// Cost of the per-command persistence snapshot (T5b review point 2): capture()/serialize() run on
// every RPC command, so a heavy bag must not cost the player milliseconds. Measures the snapshot of
// the default new character and of a "full bag" character (every hero at max level, every item,
// every equip, every ninja tool) and prints ms per command.
//
//   node work/tools/bench_persist.js
const path = require("path");
const SERVER = path.join(__dirname, "../server");
const S = require(path.join(SERVER, "state"));
const persist = require(path.join(SERVER, "db/persist"));

function fillBag(st) {
  for (const h of S.CONFIG.hero) st.heroes[h.id] = S.npcHero(h.id, 100);
  for (const i of S.CONFIG.item) st.items[i.id] = 999;
  for (const e of S.CONFIG.equip) st.equips[e.id] = 9;
  for (const t of S.CONFIG.ninja_tool) st.tools[t.id] = 5;
  st.guide.step = 12;
  st.misc.school = { school_1: 1101 };
  st.arena.lineups[1] = [[10070]];
  st.attr.gold = 12345678;
  return st;
}

function bench(label, st, n) {
  // warm up so the JIT does not show up in the numbers
  for (let i = 0; i < 200; i++) persist.capture(st);
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < n; i++) persist.capture(st);
  const t1 = process.hrtime.bigint();
  const ms = Number(t1 - t0) / 1e6 / n;
  const ser = persist.capture(st);
  console.log(
    label.padEnd(26) + " " + ms.toFixed(4) + " ms/lệnh   (heroes " + ser.ser.heroes.length +
    ", items " + ser.ser.items.length + ", equips " + ser.ser.equips.length +
    ", json " + Math.round(ser.json.length / 1024) + " KB)"
  );
  return ms;
}

const fresh = S.makeState();
const full = fillBag(S.makeState());
const N = 2000;
const a = bench("nhân vật mới:", fresh, N);
const b = bench("túi đầy:", full, N);
const limit = 2;
console.log("");
if (a <= limit && b <= limit) {
  console.log("KẾT LUẬN: PASS — capture() dưới " + limit + " ms/lệnh cho cả nhân vật mới và túi đầy");
  process.exit(0);
}
console.log("KẾT LUẬN: FAIL — capture() vượt " + limit + " ms/lệnh (túi đầy " + b.toFixed(3) + " ms)");
process.exit(1);
