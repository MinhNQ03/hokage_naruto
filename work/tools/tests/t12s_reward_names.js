// T12s — bug #125 (major hiển thị, phát hiện khi click kiểm 1.0.3): màn "Hành trình Nhẫn Giả" (Battle Pass,
// tab PHẦN THƯỞNG) vẽ 10/10 ô thưởng là TIỀN TỆ (vàng ×10000/×30000/×50000, cao cấp ×50000…×250000) mà
// KHÔNG có hình và tên in ra chữ "undefined" (ảnh reports/T12o/A_03_pass_undefined.png của job J40).
//
// LOẠI LỖI (hành vi người chơi thấy): "ô thưởng trong một danh sách thưởng hiện ra KHÔNG có tên và/hoặc
// KHÔNG có hình" — người chơi không biết mình được nhận gì. Ba tầng có thể gây ra hành vi đó:
//   1. màn hình đọc CHỮ/hình từ một trường của gói tin mà server KHÔNG gửi (⇒ undefined);
//   2. màn hình tra bảng config bằng một số hiệu/id mà config không có (⇒ ô trống, hoặc ném lỗi và cả
//      danh sách trắng);
//   3. số hiệu thưởng trong dữ liệu không thuộc bảng số hiệu mà màn hình đó hiểu (TaskReward / ActiveItem /
//      BOXDROPTYPE khác nhau ở các type 3/4/5/8/9/10 — xem state.giveRewards).
//
// GỐC ĐÃ TÌM (bằng chứng ở reports/T12s.md):
//   · server: handlers/z_seed_battlepass.js trả `tiers[i].{free,premium} = {kind,amount,itemId}` — một từ
//     vựng `kind` riêng, KHÔNG phải bảng số hiệu nào của client;
//   · client: MainScene.js rewardSlot đọc `reward.name` (server không hề gửi) và tra
//     `Config.item[reward.itemId]` với itemId = 0 ⇒ cfg undefined ⇒ không có ảnh (bắt trong try/catch).
//
// CÁCH KIỂM (tự liệt kê, không danh sách chọn tay):
//   A. TĨNH trên client: không màn nào lấy chữ của dòng thưởng từ gói tin (A1), không màn nào tra
//      `Config.item[<dòng>.itemId]` (A2), ô thưởng dùng bảng tra CHUNG Activity.getRewardName/getItemIcon
//      (A3), và số hiệu thưởng của ô thưởng danh sách rơi phải phủ MỌI type có trong box_drop (A4).
//   B. WS: walk reply của MỌI lệnh trong rpc_handlers.loadHandlers(); mỗi node có dạng dòng thưởng
//      ({type|item_type|kind} + amount) phải tra ra TÊN và ẢNH THẬT (khung ảnh có trong atlas) bằng
//      CHÍNH code client (nạp Activity.js + ConfigData + language/vn.json trong sandbox vm);
//      thêm B2: mọi dòng thưởng trong CONFIG (sign_in / daily_task / achievement / box_drop / events.json)
//      mà các màn hình vẽ ra cũng phải có tên + hình; B3: không reply nào chứa chuỗi "undefined".
//   C. ĐỐI CHỨNG ÂM: bản client CŨ (OLD_REF) phải FAIL A1/A2/A3, dòng thưởng kiểu CŨ {kind,…} phải FAIL
//      phần tra tên/hình, và renderer cũ của danh sách rơi phải FAIL A4.
//
// Chạy: MOCK_PORT=26701 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j85,public" \
//        node work/tools/tests/t12s_reward_names.js
const path = require("path");
const fs = require("fs");
const http = require("http");
const vm = require("vm");
const { execFileSync } = require("child_process");
const SERVER = path.join(__dirname, "../../server");
const CLIENT = path.join(__dirname, "../../client");
const S = require(path.join(SERVER, "state"));
const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();
const WebSocket = require(path.join(SERVER, "node_modules/ws"));

const PORT = Number(process.env.MOCK_PORT || 8899);
// Mốc đối chứng âm: bản client/màn hình TRƯỚC khi sửa = commit gốc của nhánh (`main/integ/1.0.3` lúc mở
// job). Ghim hash chứ KHÔNG dùng `HEAD`: commit bản sửa xong là HEAD đổi, đối chứng âm tự "hết đỏ" và
// mất tác dụng.
const OLD_REF = "ee438f2d";
const CONF = S.CONFIG;
const LANG = JSON.parse(fs.readFileSync(path.join(CLIENT, "res_vn/language/vn.json"), "utf8"));

let pass = 0, fail = 0;
function check(ok, name, detail) {
  console.log((ok ? "PASS  " : "FAIL  ") + name + (detail ? " — " + detail : ""));
  if (ok) pass += 1; else fail += 1;
}
const ev = { fails: 0, static: [], wireRows: [], configRows: [], negative: [] };

// ================================================================ Khung ảnh (atlas) — "có hình thật"
// Ảnh của client nằm trong atlas `res_vn/*.plist` (khung) hoặc file rời `res_vn/<tên>`. Một tên ảnh
// không có trong cả hai = ô thưởng sẽ trống trên màn hình.
const FRAMES = new Set();
let frameLoad = 0;
(function loadFrames() {
  const dir = path.join(CLIENT, "res_vn");
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".plist")) continue;
    let txt = "";
    try { txt = fs.readFileSync(path.join(dir, f), "utf8"); } catch (e) { continue; }
    frameLoad += 1;
    const framesAt = txt.indexOf("<key>frames</key>");
    const body = framesAt < 0 ? txt : txt.slice(framesAt);
    for (const m of body.matchAll(/<key>([^<]+\.(?:png|jpg|jpeg))<\/key>\s*<dict>/g)) FRAMES.add(m[1]);
  }
})();
const hasIcon = (file) => {
  if (!file) return false;
  const name = String(file).replace(/^#/, "");
  if (FRAMES.has(name)) return true;
  return fs.existsSync(path.join(CLIENT, "res_vn", name));
};

// ================================================================ Sandbox: nạp CHÍNH code client
// Không chép lại luật tra tên/hình vào test (chép là lại có hai bản luật): nạp UiRes.js,
// ConfigItem.js, ConfigGoods.js, resource.js, ActiveItem.js, Activity.js của client rồi gọi
// Activity.getRewardName / Activity.getItemIcon — đúng hàm mà mọi màn hình gọi.
function clientSandbox() {
  const sandbox = {
    Config: { item: {}, equip: {}, hero: {}, ninja_tool: {}, beast: {} },
    LANSTR: LANG,
    gamePlayer: {},
    NumUnit: {},
    console: { log() {} },
  };
  sandbox.resource_language = [];
  sandbox.cc = {
    Class: { extend: () => ({}) },
    Layer: { extend: () => function () {} },
    sys: { isNative: false },
    log: () => {},
  };
  vm.createContext(sandbox);
  for (const f of ["src/resource.js", "src/resource/UiRes.js", "src/baseConfig/ConfigItem.js",
                   "src/baseConfig/ConfigGoods.js", "src/modules/active/ActiveItem.js",
                   "src/baseModel/Activity.js"]) {
    vm.runInContext(fs.readFileSync(path.join(CLIENT, f), "utf8"), sandbox, { filename: f });
  }
  for (const t of ["item", "equip", "hero", "ninja_tool"]) for (const r of CONF[t] || []) sandbox.Config[t][r.id] = r;
  return sandbox;
}
const SB = clientSandbox();
const describe = (row, numbering) => ({
  name: SB.Activity.getRewardName(row, numbering),
  icon: SB.Activity.getItemIcon(row, numbering),
});
const drawable = (row, numbering) => {
  const d = describe(row, numbering);
  return { ...d, ok: !!d.name && d.name !== "undefined" && hasIcon(d.icon) };
};

// Id MẪU cho các type cần id thật (lấy từ ConfigData: item 10020 "Động Lực", equip 20001 "Biến Thân",
// hero 10250 "Tenten", ninja_tool 100001 "Băng đô", item 20010 hồn, item 30101 mảnh). Type tiền tệ dùng 0.
const SAMPLE = {
  active: { 1: 10020, 2: 20001, 12: 100001 },
  task: { 1: 10020, 2: 20001, 6: 20010, 7: 30101 },
  box: { 1: 10020, 2: 20001, 3: 10250, 6: 20010, 7: 30101, 13: 100001 },
};

// Bảng số hiệu thưởng của client — dùng cho phần CONFIG (dòng thưởng có sẵn trong config) và để kiểm
// chéo hằng số client. active = ActiveItem.js:184-196, task = honor/RewardPopup.js:44-55,
// box = baseConfig/ConfigBoxDrop.js:6-20 (khớp state.giveRewards "active"/"task"/"box").
const NUMBERINGS = ["active", "task", "box"];

// ================================================================ PHẦN A: luật tĩnh trên client
const SRC = path.join(CLIENT, "src");
function clientFiles() {
  const out = [];
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (fs.statSync(p).isDirectory()) { if (f !== "dragonbonesjs") walk(p); continue; }
      if (f.endsWith(".js")) out.push(p);
    }
  };
  walk(SRC);
  return out;
}
const FILES = clientFiles();
const rel = (p) => path.relative(SRC, p);
const read = (p) => fs.readFileSync(p, "utf8");
// Mỗi file = {name, text} để quét được cả file trên đĩa và bản CŨ đọc từ git (không ghi ra đĩa).
const asEntries = (files) => files.map((p) => ({ name: rel(p), text: read(p) }));

// A1. Không màn nào lấy CHỮ của dòng thưởng từ gói tin (gốc #125: `reward.name`).
const ROW_NAME = /\b(reward|rewards|rw|drop|drops|award|awards|slot|tier|tiers)\s*(?:\[[^\]]*\])?\s*\.\s*name\b(?!\s*:)/;
function scanRowNames(entries) {
  const hits = [];
  for (const { name, text } of entries) {
    text.split("\n").forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, "").replace(/^\s*\*.*$/, "");
      if (ROW_NAME.test(code)) hits.push(name + ":" + (i + 1) + "  " + line.trim().slice(0, 110));
    });
  }
  return hits;
}
// A2. Dòng thưởng của server khoá id bằng `item_id` (chữ thường, đúng tên trường trong ConfigData); màn nào
// đọc `.itemId` là đang đọc một trường KHÔNG có trong gói tin — trước đây đúng dòng này làm ô vàng mất
// hình vì `Config.item[undefined]` ⇒ cfg undefined. (Không quét `Config.item[<dòng>.item_id]`: đó là cách
// đúng, đã có nhánh theo `type` như LotteryView/MailReward.)
const ROW_ITEMID = /\.\s*itemId\b/;
function scanItemLookup(entries) {
  const hits = [];
  for (const { name, text } of entries) {
    text.split("\n").forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, "");
      if (ROW_ITEMID.test(code)) hits.push(name + ":" + (i + 1) + "  " + line.trim().slice(0, 110));
    });
  }
  return hits;
}

function staticChecks(files, label) {
  const entries = asEntries(files);
  const names = scanRowNames(entries);
  check(names.length === 0, "[" + label + ".A1] không màn nào lấy CHỮ của dòng thưởng từ gói tin (…reward.name …)",
    names.length ? names.slice(0, 3).join(" | ") : FILES.length + " file client");
  const lookups = scanItemLookup(entries);
  check(lookups.length === 0, "[" + label + ".A2] không màn nào đọc trường .itemId của dòng thưởng (gói tin chỉ có item_id)",
    lookups.length ? lookups.slice(0, 3).join(" | ") : "0 chỗ");
  ev.static.push({ label, rowNames: names, itemLookups: lookups });
  return names.length === 0 && lookups.length === 0;
}

// A3. Ô thưởng phải vẽ qua bảng chung: màn Battle Pass và ô thưởng danh sách rơi gọi Activity.getRewardName /
// Activity.getItemIcon; bảng tra phải nằm ở MỘT chỗ (Activity.js) và phủ đủ 12 số hiệu ActiveItem.
function sharedTableChecks() {
  const main = read(path.join(SRC, "MainScene.js"));
  const slot = main.slice(main.indexOf("rewardSlot:function"), main.indexOf("renderMissions:function"));
  check(/Activity\.getRewardName\s*\(\s*reward\s*,/.test(slot) && /Activity\.getItemIcon\s*\(\s*reward\s*,/.test(slot),
    "[A3] ô thưởng Battle Pass vẽ tên+hình qua bảng chung (Activity.getRewardName/getItemIcon)",
    slot.length ? "rewardSlot " + slot.split("\n").length + " dòng" : "KHÔNG tìm thấy rewardSlot (màn đổi tên hàm?)");

  const dropCell = read(path.join(SRC, "modules/battle/FightEndDropBoxItem.js"));
  check(/Activity\.getItemIcon\s*\(/.test(dropCell) && !/BOXDROPTYPE_GOLD\s*\)\s*\/\/[^\n]*\n\s*\{[^}]*UiRes\.icon_gold/.test(dropCell),
    "[A3b] ô thưởng danh sách rơi (FightEndDropBoxItem) dùng bảng chung, không tự liệt kê từng loại",
    "gọi bảng chung: " + /Activity\.getItemIcon\s*\(/.test(dropCell));

  // Bảng số hiệu phải phủ ĐỦ mọi type của cả ba bảng (ActiveItem 12, TaskReward 10, BOXDROPTYPE 13):
  // mỗi type phải ra TÊN và ẢNH THẬT với một id mẫu lấy từ ConfigData.
  const kinds = {};
  for (const n of NUMBERINGS) {
    const max = { active: 12, task: 10, box: 13 }[n];
    const bad = [];
    for (let t = 1; t <= max; t++) {
      const d = drawable({ type: t, item_id: SAMPLE[n][t] || 0, amount: 1 }, n);
      if (!d.ok) bad.push("type " + t + " → name=" + JSON.stringify(d.name) + " icon=" + d.icon);
    }
    kinds[n] = (max - bad.length) + "/" + max;
    check(bad.length === 0, "[A3c] bảng số hiệu " + n + " phủ đủ type 1.." + max + " (tên + ảnh thật)",
      bad.length ? bad.slice(0, 3).join(" | ") : kinds[n]);
  }
  ev.static.push({ shared: kinds });
}

// A4. Ô thưởng danh sách rơi phải vẽ được MỌI type có trong box_drop: quét config, type nào không ra
// ảnh = người chơi thấy ô trống/cả danh sách lỗi.
function dropCellCoverage() {
  const types = [...new Set(CONF.box_drop.map((r) => Number(r.type)))].sort((a, b) => a - b);
  const missing = [];
  for (const t of types) {
    // id thật của type đó trong config (để tra ảnh đúng bảng)
    const row = CONF.box_drop.find((r) => Number(r.type) === t && Number(r.item_id) > 0) ||
                CONF.box_drop.find((r) => Number(r.type) === t);
    if (!drawable(row, "box").ok) missing.push("type " + t + " (box_drop id " + row.item_id + ")");
  }
  check(missing.length === 0, "[A4] box_drop có " + types.length + " loại thưởng, mọi loại đều tra được tên+hình",
    missing.length ? missing.join(", ") : types.join(","));
  ev.static.push({ boxDropTypes: types, missing });
}

// ================================================================ PHẦN B: WS — reply của MỌI lệnh
function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}
const PUSH = ["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast"];
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  let pending = null;
  ws.on("message", (m) => {
    const pkg = JSON.parse(m.toString());
    if (PUSH.indexOf(pkg.func_name) >= 0) return;
    if (pending) { const f = pending; pending = null; f(pkg); }
  });
  const api = {
    ws,
    ask: (fn, params) => new Promise((res) => {
      const t = setTimeout(() => { pending = null; res({ timeout: true, func_name: fn }); }, 2500);
      pending = (pkg) => { clearTimeout(t); res(pkg); };
      ws.send(JSON.stringify({ func_name: fn, params }));
    }),
    close: () => ws.close(),
  };
  return new Promise((res) => ws.on("open", () => res(api)));
}

// Node nào là "dòng thưởng": có số lượng + một trường số hiệu (type | item_type | kind).
const isRow = (o) => o && typeof o === "object" && !Array.isArray(o)
  && o.amount !== undefined && o.amount !== null && Number.isFinite(Number(o.amount))
  && (o.type !== undefined || o.item_type !== undefined || o.kind !== undefined);
function walkRows(node, where, out) {
  if (Array.isArray(node)) { node.forEach((v, i) => walkRows(v, where + "[" + i + "]", out)); return; }
  if (!node || typeof node !== "object") return;
  if (isRow(node)) out.push({ where, row: node });
  for (const k of Object.keys(node)) walkRows(node[k], where + "." + k, out);
}
function findUndefined(node, where, out) {
  if (typeof node === "string") { if (node === "undefined" || /\bundefined\b/.test(node)) out.push(where + " = " + node.slice(0, 60)); return; }
  if (Array.isArray(node)) { node.forEach((v, i) => findUndefined(v, where + "[" + i + "]", out)); return; }
  if (!node || typeof node !== "object") return;
  for (const k of Object.keys(node)) findUndefined(node[k], where + "." + k, out);
}

// Số hiệu thưởng của từng lệnh, theo ĐÚNG màn hình client đọc reply đó (không đoán: mỗi dòng ghi nguồn).
//   · Battle Pass: MainScene.js rewardSlot (Activity *, bảng ActiveItem) — chính là lỗi #125;
//   · danh sách rơi (AfterFight/Sweep/School/Task/BuyBox): dựng từ dòng `box_drop` ⇒ BOXDROPTYPE;
//   · điểm danh / nhiệm vụ ngày / thành tựu: TaskReward (RewardPopup.getIcon, zz_events.grantTask).
const DECLARED = {
  BattlePassInfo: "active",
  BattlePassClaim: "active",
  BattlePassRedeem: "active",
  SweepNinja: "box",
  TaskSweep: "box",
  FiveStar: "box",
  BuyBox: "box",
  CompleteSchoolWithoutFight: "box",
  SchoolSweep: "box",
  SignInInfo: "task",
};

async function wireChecks() {
  const stamp = Date.now();
  const up = await auth("signup", ["t12s_rn_" + stamp, "pw" + stamp]);
  if (!up || !up[0]) { check(false, "[B0] không tạo được tài khoản trên mock " + PORT + " (mock có chạy?)"); return; }
  const s = await connect();
  await s.ask("Login", [up[0], up[1], 1]);
  await s.ask("PlayerInfo", []);

  const cmds = Object.keys(handlers).sort();
  const paramSets = [[], [1], [1, 1], ["free"]];
  const rows = [], undefinedHits = [];
  const ambiguous = [];
  let cmdsWithRows = 0;
  for (const cmd of cmds) {
    let got = null;
    for (const params of paramSets) {
      const r = await s.ask(cmd, params);
      if (!r || r.timeout) continue;
      findUndefined(r, cmd, undefinedHits);
      if (r.error) continue;
      const out = [];
      walkRows(r.data, "", out);
      if (out.length) { got = { cmd, params, out }; break; }
    }
    if (!got) continue;
    cmdsWithRows += 1;
    for (const { where, row } of got.out) {
      const declared = DECLARED[cmd];
      const tries = declared ? [declared] : NUMBERINGS;
      const resolved = tries.map((n) => ({ n, ...drawable(row, n) }));
      const okOne = resolved.filter((x) => x.ok);
      const good = declared ? resolved[0].ok : okOne.length > 0;
      if (!declared && okOne.length !== 1) ambiguous.push(cmd + where + " → " + okOne.map((x) => x.n + ":" + x.name).join(" / "));
      if (!good) {
        rows.push({ cmd, where, row, declared: declared || "(chưa khai báo)", tries: resolved });
        check(false, "[B1] " + cmd + " " + where + " = " + JSON.stringify(row).slice(0, 90) +
          " ⇒ KHÔNG có tên/hình (" + (declared ? declared : "mọi bảng số hiệu") + ")",
          resolved.map((x) => x.n + ":name=" + JSON.stringify(x.name) + " icon=" + x.icon).join(" · "));
      } else {
        ev.wireRows.push({ cmd, where, row, numbering: declared || okOne[0].n, name: okOne[0].name, icon: okOne[0].icon });
      }
    }
  }
  check(rows.length === 0, "[B1] mọi dòng thưởng trong reply của " + cmdsWithRows + " lệnh đều có tên + hình thật",
    rows.length + " dòng hỏng");
  check(undefinedHits.length === 0, "[B3] không reply nào chứa chuỗi 'undefined'",
    undefinedHits.length ? undefinedHits.slice(0, 3).join(" | ") : cmds.length + " lệnh");
  if (ambiguous.length) console.log("      (ghi chú: " + ambiguous.length + " dòng khai báo số hiệu chưa rõ, đã kiểm theo nghĩa rộng) " + ambiguous.slice(0, 2).join(" | "));

  // B2 (riêng #125): 30 cấp × 2 track của Battle Pass — đủ tên + hình, và tên đúng nghĩa của số hiệu.
  const bp = ((await s.ask("BattlePassInfo", [])).data) || {};
  const tiers = bp.tiers || [];
  const bad = [];
  for (let i = 0; i < tiers.length; i++) {
    for (const track of ["free", "premium"]) {
      const row = (tiers[i] || {})[track];
      const d = drawable(row, "active");
      if (!d.ok) bad.push("cấp " + (i + 1) + "/" + track + " " + JSON.stringify(row) + " → name=" + JSON.stringify(d.name) + " icon=" + d.icon);
    }
  }
  check(tiers.length === 30 && bad.length === 0, "[B2] Battle Pass: 30 cấp × 2 track đều có tên + hình (60 ô)",
    bad.length ? bad.slice(0, 3).join(" | ") : "vàng/thể lực theo ConfigGoods2 + LANSTR");
  const freeNames = tiers.slice(0, 4).map((t) => describe(t.free, "active").name);
  check(freeNames.every((n) => n && n !== "undefined"), "[B2b] tên ô thưởng free cấp 1-4 = " + JSON.stringify(freeNames), "");
  s.close();
}

// Chỗ hở của config GỐC (ConfigData.json — dữ liệu game thật, KHÔNG được bịa id): 4 dòng box_drop
// type 7 (mảnh) trỏ item_id 30902, mà 30902 chỉ là id KỸ NĂNG (`skill` 30902 "Amenohimuro+"), không có
// trong Config.item lẫn Config.equip. 4 rương 97421/97431/97441/97521 chỉ được bảng `task` (nhiệm vụ
// thức tỉnh) trao, và mock chưa model nhiệm vụ thức tỉnh ⇒ dòng thưởng này KHÔNG tới được màn hình.
// Test vẫn ĐỎ nếu con số này tăng (dòng hỏng mới) — xem reports/T12s.md mục "Chưa làm".
const KNOWN_GAPS = {
  box_drop: {
    count: 14,
    ids: ["7:30902", "13:111202", "13:111203", "13:111204", "13:111205", "13:111206",
          "13:121202", "13:121203", "13:121204", "13:121205", "13:121206"],
    why: "config gốc: 4 dòng type 7 trỏ 30902 và 10 dòng type 13 trỏ các id KỸ NĂNG (skill 30902/1112xx/1212xx) " +
         "— không có trong item/equip/ninja_tool; rương 9742x/9743x/9744x/9752x (nhiệm vụ thức tỉnh, mock chưa model) " +
         "và 1412xx/1512xx (nhẫn cụ di sản) không được bảng nào trao",
  },
};

// ================================================================ PHẦN B2: dòng thưởng trong CONFIG
// Các bảng config mà màn hình vẽ thành danh sách thưởng (không đi qua reply): điểm danh, nhiệm vụ ngày,
// thành tựu, danh sách rơi của rương/ải, và items của sự kiện (data/events.json).
function configChecks() {
  const groups = [
    { table: "sign_in", rows: CONF.sign_in.map((r) => ({ row: { type: r.item_type, item_id: r.item_id, amount: r.amount }, at: "day " + r.day + " tháng " + r.month })), numbering: "task", src: "ConfigSignIn/SignInView.js, zz_events.grantTask" },
    { table: "daily_task", rows: [], numbering: "task", src: "zz_events.js:391 grantTask" },
    { table: "achievement", rows: [], numbering: "task", src: "zzz_achievements.js" },
    { table: "box_drop", rows: CONF.box_drop.map((r) => ({ row: { type: r.type, item_id: r.item_id, amount: r.amount }, at: "box " + r.box_id })), numbering: "box", src: "FightEndDropBoxItem (BOXDROPTYPE)" },
  ];
  for (const t of CONF.daily_task) {
    for (const i of [1, 2, 3]) {
      const type = Number(t["award_type_" + i]) || 0;
      if (!type) continue;
      groups[1].rows.push({ row: { type, item_id: Number(t["award_id_" + i]) || 0, amount: Number(t["award_amount_" + i]) || 0 }, at: t.name + " #" + i });
    }
  }
  for (const a of CONF.achievement) {
    for (const i of [1, 2, 3]) {
      const type = Number(a["item" + i + "_type"]) || 0;
      if (!type) continue;
      groups[2].rows.push({ row: { type, item_id: Number(a["item" + i + "_id"]) || 0, amount: Number(a["item" + i + "_count"]) || 0 }, at: a.name + " #" + i });
    }
  }
  for (const g of groups) {
    const bad = [];
    for (const { row, at } of g.rows) {
      if (!drawable(row, g.numbering).ok) bad.push(at + " " + JSON.stringify(row));
    }
    // Chỗ HỞ ĐÃ BIẾT của config GỐC (không phải mock): ghi rõ lý do + bằng chứng, và test vẫn ĐỎ nếu
    // xuất hiện dòng hỏng MỚI (số dòng hỏng vượt số đã biết).
    const known = KNOWN_GAPS[g.table] || { count: 0, ids: [] };
    const unknown = bad.filter((b) => {
      const m = /\{"type":(\d+),"item_id":(\d+)/.exec(b);
      return !m || known.ids.indexOf(m[1] + ":" + m[2]) < 0;
    });
    if (bad.length > known.count) unknown.push("số dòng hỏng " + bad.length + " > đã biết " + known.count);
    check(unknown.length === 0, "[B2." + g.table + "] " + g.rows.length + " dòng thưởng (số hiệu " + g.numbering + ") đều có tên + hình" +
      (known.count ? " — trừ " + known.count + " dòng config gốc đã biết: " + known.why : ""),
      unknown.length ? unknown.slice(0, 3).join(" | ") : g.src);
    ev.configRows.push({ table: g.table, numbering: g.numbering, rows: g.rows.length, bad: bad.slice(0, 10), knownGap: known.count });
  }
  // Sự kiện (chuỗi "type,item_id,amount-type,item_id,amount") — zz_events.js:55-56 đọc theo ActiveItem.
  let evRows = 0;
  const evBad = [];
  try {
    const data = JSON.parse(fs.readFileSync(path.join(SERVER, "data/events.json"), "utf8"));
    for (const group of Object.keys(data)) {
      for (const e of data[group] || []) {
        for (const spec of String(e.items || "").split("-").filter(Boolean)) {
          const [type, item_id, amount] = spec.split(",").map(Number);
          if (!type) continue;
          evRows += 1;
          const row = { type, item_id: item_id || 0, amount: amount || 0 };
          if (!drawable(row, "active").ok) evBad.push("#" + e.id + " " + spec);
        }
      }
    }
  } catch (e) { /* chưa có events.json */ }
  check(evBad.length === 0, "[B2.events] " + evRows + " dòng thưởng của sự kiện (data/events.json) đều có tên + hình",
    evBad.length ? evBad.slice(0, 3).join(" | ") : "số hiệu ActiveItem");
}

// ================================================================ PHẦN C: đối chứng âm
function negativeControls() {
  // C1. Client CŨ (OLD_REF) phải bị A1/A2 bắt — đọc thẳng từ git, không ghi ra đĩa.
  try {
    const root = path.join(__dirname, "../../..");
    const list = execFileSync("git", ["-C", root, "ls-tree", "-r", "--name-only", OLD_REF, "work/client/src"],
      { encoding: "utf8" }).split("\n").filter((x) => x.endsWith(".js") && x.indexOf("dragonbonesjs") < 0);
    const entries = list.map((f) => ({
      name: f.replace("work/client/src/", ""),
      text: execFileSync("git", ["-C", root, "show", OLD_REF + ":" + f], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }),
    }));
    const oldNames = scanRowNames(entries);
    const oldLookups = scanItemLookup(entries);
    check(oldNames.length > 0 && oldLookups.length > 0, "[C1] đối chứng âm: client CŨ (" + OLD_REF + ") bị A1+A2 bắt",
      "A1 " + oldNames.length + " chỗ (" + (oldNames[0] || "").slice(0, 70) + ") · A2 " + oldLookups.length + " chỗ");
    ev.negative.push({ oldRowNames: oldNames, oldItemLookups: oldLookups });
  } catch (e) {
    check(false, "[C1] không đọc được client cũ từ git " + OLD_REF + ": " + e.message);
  }

  // C2. Dòng thưởng KIỂU CŨ {kind:'gold', amount, itemId:0} phải KHÔNG tra ra tên/hình ⇒ đúng là gốc #125.
  const oldRow = { kind: "gold", amount: 10000, itemId: 0 };
  const d = drawable({ type: oldRow.kind, item_id: oldRow.itemId, amount: oldRow.amount }, "active");
  check(!d.ok, "[C2] đối chứng âm: dòng thưởng kiểu cũ (kind/itemId) không tra được tên+hình", "name=" + JSON.stringify(d.name) + " icon=" + d.icon);

  // C3. Ô thưởng danh sách rơi KIỂU CŨ chỉ vẽ 5 loại box_drop ⇒ phải bị A4 bắt (đo trên bản code cũ).
  try {
    const oldCell = execFileSync("git", ["-C", path.join(__dirname, "../.."), "show", OLD_REF + ":work/client/src/modules/battle/FightEndDropBoxItem.js"], { encoding: "utf8" });
    const covered = new Set();
    for (const m of oldCell.matchAll(/BOXDROPTYPE_([A-Z_]+)/g)) covered.add(m[1]);
    const map = { ITEM: 1, EQUIP: 2, GOLD: 4, SOUL: 6, CHIP: 7 };
    const types = [...new Set(CONF.box_drop.map((r) => Number(r.type)))].sort((a, b) => a - b);
    const uncovered = types.filter((t) => !Object.values(map).includes(t) || !covered.has(Object.keys(map).find((k) => map[k] === t)));
    check(uncovered.length > 0, "[C3] đối chứng âm: ô thưởng danh sách rơi CŨ bỏ " + uncovered.length + "/" + types.length + " loại box_drop",
      "thiếu type " + uncovered.join(",") + " (cũ chỉ có " + [...covered].join(",") + ")");
  } catch (e) {
    check(false, "[C3] không đọc được FightEndDropBoxItem cũ: " + e.message);
  }
}

(async () => {
  console.log("== T12s — tên + hình của MỌI dòng thưởng (bug #125) — mock " + PORT + ", " + FRAMES.size +
    " khung ảnh từ " + frameLoad + " atlas ==");
  staticChecks(FILES, "A");
  sharedTableChecks();
  dropCellCoverage();
  await wireChecks();
  configChecks();
  negativeControls();
  ev.fails = fail;
  const out = path.join(__dirname, "../reports/T12s");
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "t12s_reward_names.json"), JSON.stringify(ev, null, 1));
  console.log("PASS " + pass + " / FAIL " + fail);
  process.exit(fail ? 1 : 0);
})();
