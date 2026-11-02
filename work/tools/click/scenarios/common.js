// Phần dùng chung của 3 kịch bản mẫu: đọc tham số → (dựng tài khoản bằng fixture nếu cần) → bảo đảm
// Chrome đang ở màn làng ĐÚNG nhân vật của hồ sơ → chạy kịch bản → in PASS/FAIL + ảnh.
//
// Mỗi kịch bản chạy độc lập:
//   node work/tools/click/scenarios/arena_flow.js --slot 1                 (dựng tài khoản mới)
//   node work/tools/click/scenarios/arena_flow.js --slot 1 --acc acc.json  (dùng lại hồ sơ đã có)
//   … --shots work/tools/reports/T12v/shots                                (nơi ghi ảnh)
const fs = require("fs");
const path = require("path");
const lib = require("../lib");
const openMod = require("../open");

function args() {
  const a = process.argv.slice(2);
  const opt = (name, def) => {
    const i = a.indexOf("--" + name);
    if (i < 0) return def;
    const v = a[i + 1];
    return v === undefined || String(v).startsWith("--") ? true : v;
  };
  return { opt, flag: (n) => opt(n, false) === true };
}

// fixture mặc định của mọi kịch bản: tối thiểu để màn cần kiểm mở được (không click dựng state).
const BASE_FIXTURE = { lv: 30, gold: 1000000, stone: 10000, vip: 8, guide: "done" };

async function prepare(opts) {
  const o = opts || {};
  const { opt, flag } = args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 1));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  fs.mkdirSync(shots, { recursive: true });

  const accFile = opt("acc");
  let acc = null;
  if (accFile && accFile !== true) acc = JSON.parse(fs.readFileSync(path.resolve(accFile), "utf8"));
  if (!acc || flag("fresh")) {
    const fixture = require("../fixture");
    acc = await fixture.build(Object.assign({ slot: c.slot, out: path.join(shots, "acc.json") }, BASE_FIXTURE, o.fixture || {}));
  }
  const home = await openMod.ensureHome(c, acc, {});
  if (!home.ok) throw new Error("không vào được màn làng: " + home.why);
  return { c, acc, shots, result: new lib.Result(o.name || "kịch bản") };
}

// Nhãn đang hiện (đã bỏ nhãn rỗng) — đơn vị kiểm của cả 3 kịch bản.
async function labels(c) {
  return (await lib.labels(c)).map((t) => String(t || "").trim()).filter(Boolean);
}

// Số trên HUD tại một ô (kim cương/vàng/thể lực): đọc nhãn GẦN toạ độ nhất — kiểm đúng con số
// NGƯỜI CHƠI NHÌN THẤY, không phải state trong RAM.
async function hudNumber(c, x, y, radius) {
  const r = radius || 26;
  const nodes = await lib.findNodes(c, "");
  const hit = (nodes || []).filter((n) => n.type === "label" && Math.abs(n.x - x) <= r && Math.abs(n.y - y) <= r)
    .sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
  if (!hit) return null;
  const n = Number(String(hit.text || "").replace(/[.,]/g, ""));
  return Number.isFinite(n) ? n : null;
}
const HUD_STONE = [857, 36];   // ô kim cương trên thanh tài nguyên (MainScene)

// Toast + lỗi listener + lỗi JS tích luỹ từ đầu bước — trả chuỗi rỗng nếu sạch.
async function problems(c) {
  const log = await lib.log(c);
  const out = [];
  (log.events || []).forEach((e) => out.push(String(e).slice(0, 160)));
  (log.listenerErrors || []).forEach((e) => out.push("LISTENER " + String(e).slice(0, 160)));
  return out;
}

module.exports = { args, prepare, labels, problems, hudNumber, HUD_STONE, BASE_FIXTURE };
