// T3q7 — bug class "vật phẩm không về túi / client không thấy ngay".
//
// Ba tầng gây ra hành vi "nhận thưởng mà túi không tăng / túi tăng mà màn hình không thấy":
//   1. hàm trao thưởng BỎ QUA loại thưởng (bảng số hiệu thưởng của client thiếu type) -> mất đồ im lặng;
//   2. server cộng vào túi nhưng KHÔNG đẩy push (hoặc push sai tên/sai dạng) -> màn hình không đổi;
//   3. handler tự ghi túi/tiền riêng, không đi qua hàm trao thưởng chung -> đường mới dễ quên push.
// Audit này tự LIỆT KÊ, không danh sách chọn tay:
//   A. Quét TĨNH mọi file handler: chỗ nào tự cộng túi/tiền (S.items[..] =, attr.gold += ...) ngoài
//      work/server/state.js = FAIL (phải đi qua hàm trao thưởng chung).
//   B. Danh sách lệnh = bảng handler thật ∪ lệnh client gửi. Mỗi lệnh gọi với bộ tham số lấy TỪ CONFIG
//      (id vật phẩm/trang bị/ninja/tool/rương/ải/nhiệm vụ/thành tựu/goods2/shop). Khi gọi: chụp túi +
//      tiền trước/sau và ghi lại push nhận được. FAIL khi:
//        · túi tăng một id mà KHÔNG có push đúng loại (Item/Equip/NinjaTool/Hero) cho id đó;
//        · tiền/điểm/cấp đổi mà KHÔNG có push PlayerAttr;
//        · push có tên client không hề nghe (addListener) hoặc sai dạng field client đọc.
//   C. Bảng thưởng theo CONFIG: mọi `type` xuất hiện trong config (sign_in.item_type, daily_task/
//      task.award_type_*, achievement.item*_type, box_drop.type) và trong data/events.json phải được
//      hàm trao thưởng tương ứng trao THẬT (state đổi); type nào bị bỏ qua = mất đồ.
//
// Chạy: MOCK_PORT=8907 node reward_audit.js   (regress.sh gọi; exit != 0 khi có FAIL)
// Bằng chứng: work/tools/reports/T3q17/reward_audit.json
const path = require("path");
const fs = require("fs");
const http = require("http");
const WebSocket = require(path.join(__dirname, "../server/node_modules/ws"));
const SERVER = path.join(__dirname, "../server");
const OUT_DIR = path.join(__dirname, "reports", "T3q17");
const PORT = Number(process.env.MOCK_PORT || 8899);

let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log("FAIL  " + msg); } };
const evidence = { fails: 0, staticWrites: [], rewardTypes: [], commandPushes: [], missingPush: [], badPush: [] };

// ---------- A. quét tĩnh chỗ tự ghi túi/tiền ----------
const BAG_FIELD = /\b(?:items|equips|tools|heroes)\s*\[[^\]]+\]\s*(?:\+|-)?=(?!=)/;
const MONEY_ADD = /\b(?:attr|__player|\bp\b|player)\s*\.\s*(gold|stone|sp|arena_point|ninja_point|dark_arena_point|group_point|cs_group_point|cs_dark_arena_point|vip_exp|team_exp|skillPoint)\s*\+=/;
// state.js giữ MỘT hàm trao thưởng (helper) nên được ghi; mọi file khác phải đi qua nó.
const GRANT_ALLOW = new Set(["state.js", "db/persist.js"]);
function scanDirectWrites() {
  const out = [];
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      const st = fs.statSync(p);
      if (st.isDirectory()) { if (f !== "node_modules" && f !== "migrations") walk(p); continue; }
      if (!f.endsWith(".js")) continue;
      const rel = path.relative(SERVER, p);
      const base = rel.split(path.sep).pop();
      // db/* nạp/ghi state từ Postgres (không phải trao thưởng cho người chơi) — bỏ qua.
      if (GRANT_ALLOW.has(base) || rel.startsWith("db" + path.sep) || base === "battlepass_state.js") continue;
      const lines = fs.readFileSync(p, "utf8").split("\n");
      lines.forEach((line, i) => {
        const code = line.replace(/\/\/.*$/, "");
        if (/^\s*\*/.test(code)) return;
        if (BAG_FIELD.test(code) || MONEY_ADD.test(code)) {
          out.push({ where: rel + ":" + (i + 1), code: line.trim().slice(0, 120) });
        }
      });
    }
  };
  walk(SERVER);
  return out;
}

// ---------- C. bảng thưởng theo config ----------
const S = require(path.join(SERVER, "state"));
global.__currency = S.currency;
global.__player = S.attr;
const CONF = S.CONFIG;

function snapMoney() {
  const out = {};
  for (const k of Object.keys(S.attr)) if (typeof S.attr[k] === "number") out["attr." + k] = S.attr[k];
  for (const [id, n] of Object.entries(S.items)) out["item." + id] = n;
  for (const [id, n] of Object.entries(S.equips)) out["equip." + id] = n;
  for (const [id, n] of Object.entries(S.tools)) out["tool." + id] = n;
  for (const id of Object.keys(S.heroes)) out["hero." + id] = 1;
  return out;
}
function changed(before, after) {
  const out = [];
  for (const k of Object.keys(after)) if (before[k] !== after[k]) out.push(k);
  return out;
}
// id hợp lệ theo từng loại thưởng (lấy từ config, không bịa)
const idOf = {
  1: () => Number(CONF.item[0].id),
  2: () => Number((CONF.equip.find((r) => Number(r.quality) >= 1) || CONF.equip[0]).id),
  12: () => Number(CONF.ninja_tool[0].id),
  3: () => Number(CONF.hero[0].id), // BOXDROPTYPE 3 = ninja mới (hoặc hồn nếu đã có)
};
function deliverable(numbering, type, amount) {
  const before = snapMoney();
  const r = { type, amount };
  if (numbering === "task") {
    // TaskReward: 1 item, 2 equip, 6 soul(item), 7 debris(item) -> đều là item/equip id theo config
    if (type === 1 || type === 6 || type === 7) r.item_id = Number(CONF.item[0].id);
    else if (type === 2) r.item_id = idOf[2]();
    S.grantTask([r]);
  } else if (numbering === "active") {
    if (type === 1) r.item_id = idOf[1]();
    else if (type === 2) r.item_id = idOf[2]();
    else if (type === 12) r.item_id = idOf[12]();
    S.grantActive([r]);
  } else {
    r.item_id = type === 2 ? idOf[2]() : type === 13 ? idOf[12]() : type === 3 ? idOf[3]() : idOf[1]();
    S.grant(r);
  }
  S.takePushes();
  return changed(before, snapMoney()).length > 0;
}
// Các loại thưởng client BIẾT (đọc từ chính source client) — không chọn tay: nếu client thêm một loại
// thưởng mà hàm trao thưởng chung không xử lý thì audit đỏ.
function clientRewardTypes() {
  const src = path.join(__dirname, "../client/src");
  const out = [];
  const ed = fs.readFileSync(path.join(src, "modules/active/ActiveItem.js"), "utf8");
  for (const m of ed.matchAll(/ActiveItem\.TYPE_\w+\s*=\s*(\d+)/g)) out.push({ numbering: "active", type: Number(m[1]), source: "ActiveItem.js" });
  const rp = fs.readFileSync(path.join(src, "modules/honor/RewardPopup.js"), "utf8");
  for (const m of rp.matchAll(/TYPE_\w+\s*:\s*(\d+)/g)) out.push({ numbering: "task", type: Number(m[1]), source: "RewardPopup.js" });
  return out;
}
function collectConfigTypes() {
  const out = clientRewardTypes();
  const add = (numbering, type, source) => { if (type > 0) out.push({ numbering, type, source }); };
  for (const r of CONF.sign_in || []) add("task", Number(r.item_type), "sign_in.item_type");
  for (const r of CONF.daily_task || []) {
    for (const c of ["award_type_1", "award_type_2", "award_type_3"]) add("task", Number(r[c]), "daily_task." + c);
  }
  for (const r of CONF.task || []) {
    for (const c of ["award_type_1", "award_type_2", "award_type_3"]) add("task", Number(r[c]), "task." + c);
  }
  for (const r of CONF.achievement || []) {
    for (const c of ["item1_type", "item2_type", "item3_type"]) add("task", Number(r[c]), "achievement." + c);
  }
  for (const r of CONF.box_drop || []) add("box", Number(r.type), "box_drop.type");
  try {
    const ev = JSON.parse(fs.readFileSync(path.join(SERVER, "data/events.json"), "utf8"));
    for (const e of ev.events || []) for (const r of e.rewards || []) add("active", Number(r.type), "events.json reward");
  } catch (e) { /* thiếu file thì bỏ qua, regress sẽ báo */ }
  // gộp theo (cách đánh số, type)
  const map = new Map();
  for (const t of out) {
    const key = t.numbering + ":" + t.type;
    if (!map.has(key)) map.set(key, { numbering: t.numbering, type: t.type, sources: new Set() });
    map.get(key).sources.add(t.source);
  }
  return [...map.values()];
}

// ---------- B. runtime: bag đổi <=> push ----------
const CANVAS = /[àáâãèéêìíòóôõùúýăđĩũơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;
function auth(api, args) {
  return new Promise((res) => {
    const body = JSON.stringify(args);
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(body);
  });
}
function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + PORT);
  const api = { ws, closed: false, pending: null, pushes: [] };
  ws.on("message", (m) => {
    let pkg; try { pkg = JSON.parse(m.toString()); } catch (e) { return; }
    const slot = api.pending;
    // PlayerAttr được đẩy NGAY SAU reply, lúc đó không còn slot chờ — vẫn phải ghi lại, nếu không
    // audit sẽ tưởng "không có push" (false positive).
    if (!slot || pkg.func_name !== slot.fn) { api.pushes.push(pkg); return; }
    slot.replies.push(pkg);
    slot.finish();
  });
  ws.on("close", (code, reason) => { api.closed = true; console.log("WS CLOSE code=" + code + " reason=" + String(reason) + " sau " + api.lastCmd); if (api.pending) api.pending.finish(); });
  ws.on("error", (e) => console.log("WS ERROR " + e.message));
  api.ask = (fn, params) => new Promise((res) => {
    if (api.closed) return res({ replies: [] });
    const slot = { fn, replies: [], done: false };
    slot.finish = () => {
      if (slot.done) return; slot.done = true; clearTimeout(timer);
      if (api.pending === slot) api.pending = null;
      res({ replies: slot.replies });
    };
    const timer = setTimeout(() => { if (api.pending === slot) api.pending = null; slot.done = true; res({ timeout: true, replies: slot.replies }); }, 5000);
    api.pending = slot;
    api.lastCmd = fn + " " + JSON.stringify(params);
    ws.send(JSON.stringify(params === undefined ? { func_name: fn } : { func_name: fn, params }));
  });
  return new Promise((res) => ws.on("open", () => res(api)));
}
const asRows = (v) => (Array.isArray(v) ? v.filter(Boolean) : Object.values(v || {}).filter(Boolean));
async function snapshot(api) {
  const attr = (await api.ask("PlayerInfo", [])).replies[0] || {};
  const bag = (await api.ask("BagInfo", [])).replies[0] || {};
  const a = attr.data || {}, b = bag.data || {};
  return {
    attr: a.player_attr || {},
    items: new Map(asRows(b.items).map((r) => [Number(r.item_id), Number(r.amount)])),
    equip: new Map(asRows(b.equip).map((r) => [Number(r.equip_id), Number(r.amount)])),
    tools: new Map(asRows(b.ninja_tools).map((r) => [Number(r.ninja_tool_id), Number(r.amount)])),
  };
}
const ATTR_PUSHED = ["gold", "stone", "sp", "arena_point", "ninja_point", "dark_arena_point", "group_point", "cs_group_point", "cs_dark_arena_point", "team_lv", "team_exp", "vip_lv", "vip_exp"];
// Tên + dạng push client thật sự đọc (Player.js:125/135/165, updateItem/updateEquip/updateNinjaTool).
const PUSH_RULES = {
  Item: (p) => p.data && p.data.item && Number(p.data.item.item_id) > 0 && Number(p.data.item.amount) >= 0,
  Equip: (p) => p.data && p.data.equip && Number(p.data.equip.equip_id) > 0,
  NinjaTool: (p) => p.data && p.data.ninja_tool && Number(p.data.ninja_tool.ninja_tool_id) > 0,
  Hero: (p) => p.data && p.data.hero && Number(p.data.hero.hero_id) > 0,
  Hero2Soul: (p) => p.data && Number(p.data.heroId) > 0,
  Beast: (p) => p.data && p.data.beast,
  PlayerAttr: (p) => p.data && ATTR_PUSHED.some((k) => k in p.data),
  // Web admin đẩy chữ chạy / thư mới cho người đang online: client đọc data.data.lanterns (MainScene.js
  // :1566) và data.data.messages (MailView) — tên gói + dạng phải khớp.
  LanternInfo: (p) => p.data && Array.isArray(p.data.lanterns),
  MessageInfo: (p) => p.data && Array.isArray(p.data.messages),
};
// Tên gói push = func_name server gửi. Client đăng ký bằng SVRCMD.<TÊN>, mà Command.js có thể đặt
// TÊN khác giá trị chuỗi, nên phải dịch qua bảng của Command.js trước khi so.
function clientListened() {
  const dir = path.join(__dirname, "../client/src");
  const value = new Map();
  const cmdFile = fs.readFileSync(path.join(dir, "mainCtrl/Command.js"), "utf8");
  for (const line of cmdFile.split("\n")) {
    const m = line.match(/^\s*(\w+)\s*:\s*"(\w+)"/);
    if (m) value.set(m[1], m[2]);
  }
  const names = new Set();
  const walk = (d) => {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      const st = fs.statSync(p);
      if (st.isDirectory()) { walk(p); continue; }
      if (!f.endsWith(".js")) continue;
      const src = fs.readFileSync(p, "utf8");
      for (const m of src.matchAll(/addListener\(\s*SVRCMD\.(\w+)/g)) names.add(value.get(m[1]) || m[1]);
      for (const m of src.matchAll(/addListener\(\s*"(\w+)"/g)) names.add(m[1]);
    }
  };
  walk(dir);
  return names;
}
function paramBattery() {
  const ids = [];
  const push = (v) => { if (Number(v) > 0 && ids.indexOf(Number(v)) < 0) ids.push(Number(v)); };
  push((CONF.item[0] || {}).id); push((CONF.equip[0] || {}).id); push((CONF.hero[0] || {}).id);
  push((CONF.ninja_tool[0] || {}).id); push((CONF.box[0] || {}).id); push((CONF.chapter[0] || {}).id);
  push((CONF.daily_task[0] || {}).task_type); push((CONF.achievement[0] || {}).id);
  push((CONF.goods2[0] || {}).id); push((CONF.shop[0] || {}).id);
  // Bộ tham số: 2 ca cơ bản + mỗi id config một ca 1 tham số và một ca "id, số lượng" (đủ chạm các
  // đường mua/nhận/dùng). Không phải danh sách chọn tay: id lấy từ chính ConfigData.
  const out = [[], [0]];
  for (const id of ids.slice(0, 7)) out.push([id], [id, 1]);
  return out;
}

(async () => {
  // A. quét tĩnh
  evidence.staticWrites = scanDirectWrites();
  for (const w of evidence.staticWrites) {
    check(false, "handler tự ghi túi/tiền (phải qua hàm trao thưởng chung): " + w.where + "  " + w.code);
  }
  console.log("quét tĩnh: " + evidence.staticWrites.length + " chỗ tự ghi túi/tiền ngoài state.js");

  // C. bảng thưởng theo config
  const types = collectConfigTypes();
  for (const t of types) {
    const ok = deliverable(t.numbering, t.type, 5);
    evidence.rewardTypes.push({ numbering: t.numbering, type: t.type, sources: [...t.sources], delivered: ok });
    check(ok, "loại thưởng bị BỎ QUA: " + t.numbering + " type " + t.type + " (" + [...t.sources].join(", ") + ") trao mà túi/tiền không đổi");
  }
  console.log("bảng thưởng: " + types.length + " (cách đánh số, type) từ config + events.json");

  // B. runtime
  const listened = clientListened();
  const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();
  let cmds = Object.keys(handlers).sort();
  try {
    const scan = JSON.parse(fs.readFileSync(path.join(__dirname, "scan_report.json"), "utf8"));
    for (const row of scan) if ((row.sent_from || []).length) cmds.push(row.cmd);
  } catch (e) { /* scanner chưa chạy: vẫn kiểm bảng handler */ }
  cmds = [...new Set(cmds)].filter((c) => c !== "Login");
  if (process.env.REWARD_ONLY) { const re = new RegExp(process.env.REWARD_ONLY); cmds = cmds.filter((c) => re.test(c)); }
  const battery = paramBattery();
  const stamp = Date.now();
  const acc = await auth("signup", ["t3q7_" + stamp, "pw" + stamp]);
  const api = await connect();
  await api.ask("Login", [acc[0], acc[1], 1]);
  await api.ask("SetLastGuide", [12]);
  await api.ask("PlayerInfo", []);
  let cases = 0;
  for (const cmd of cmds) {
    if (process.env.REWARD_VERBOSE) console.log("  · " + cmd);
    for (const params of battery) {
      cases++;
      const before = await snapshot(api);
      api.pushes.length = 0;
      const res = await api.ask(cmd, params);
      await new Promise((r) => setTimeout(r, 60));   // PlayerAttr được đẩy SAU reply
      const pushes = api.pushes.slice(0);
      const reply = res.replies[0];
      if (!reply || reply.error) continue;
      const after = await snapshot(api);
      const tag = cmd + " " + JSON.stringify(params);
      // push hợp lệ theo dạng client đọc
      for (const p of pushes) {
        const rule = PUSH_RULES[p.func_name];
        if (!rule) {
          // Không có luật dạng riêng: vẫn phải là một lệnh client thật sự nghe (nếu không, push này
          // không bao giờ tới màn hình = "client không thấy ngay").
          if (!listened.has(p.func_name)) {
            evidence.badPush.push({ cmd, params, push: p.func_name });
            check(false, tag + " → push '" + p.func_name + "' mà client KHÔNG có listener đọc");
          }
          continue;
        }
        if (rule(p)) continue;
        // PlayerAttr được client chấp nhận cả dạng phẳng (T1c)
        if (p.func_name === "PlayerAttr" && p.data && (p.data.player_attr || p.data.gold !== undefined)) continue;
        evidence.badPush.push({ cmd, params, push: p.func_name, data: p.data });
        check(false, tag + " → push '" + p.func_name + "' SAI DẠNG (client đọc field khác)");
      }
      // túi tăng -> phải có push đúng loại cho đúng id
      const pushItemIds = new Set(pushes.filter((p) => p.func_name === "Item" && p.data && p.data.item).map((p) => Number(p.data.item.item_id)));
      const pushEquipIds = new Set(pushes.filter((p) => p.func_name === "Equip" && p.data && p.data.equip).map((p) => Number(p.data.equip.equip_id)));
      const pushToolIds = new Set(pushes.filter((p) => p.func_name === "NinjaTool" && p.data && p.data.ninja_tool).map((p) => Number(p.data.ninja_tool.ninja_tool_id)));
      const heroPushed = pushes.some((p) => p.func_name === "Hero");
      for (const [id, n] of after.items) {
        if (n > (before.items.get(id) || 0) && !pushItemIds.has(id)) {
          evidence.missingPush.push({ cmd, params, kind: "item", id });
          check(false, tag + " → túi tăng vật phẩm " + id + " (" + (before.items.get(id) || 0) + "->" + n + ") nhưng KHÔNG có push Item");
        }
      }
      for (const [id, n] of after.equip) {
        if (n > (before.equip.get(id) || 0) && !pushEquipIds.has(id)) {
          evidence.missingPush.push({ cmd, params, kind: "equip", id });
          check(false, tag + " → túi tăng trang bị " + id + " nhưng KHÔNG có push Equip");
        }
      }
      for (const [id, n] of after.tools) {
        if (n > (before.tools.get(id) || 0) && !pushToolIds.has(id)) {
          evidence.missingPush.push({ cmd, params, kind: "tool", id });
          check(false, tag + " → túi tăng ninja tool " + id + " nhưng KHÔNG có push NinjaTool");
        }
      }
      // tiền/điểm/cấp đổi -> phải có PlayerAttr
      const moneyChanged = ATTR_PUSHED.some((k) => Number(before.attr[k] || 0) !== Number(after.attr[k] || 0));
      if (moneyChanged && !pushes.some((p) => p.func_name === "PlayerAttr") && !heroPushed) {
        const fields = ATTR_PUSHED.filter((k) => Number(before.attr[k] || 0) !== Number(after.attr[k] || 0)).map((k) => k + " " + (before.attr[k] || 0) + "->" + (after.attr[k] || 0));
        evidence.missingPush.push({ cmd, params, kind: "attr", fields });
        check(false, tag + " → tiền/điểm/cấp đổi nhưng KHÔNG có push PlayerAttr (HUD không đổi): " + fields.join(", "));
      }
      if (api.closed) break;
    }
    if (api.closed) break;
  }
  if (api.closed) check(false, "server đóng socket giữa lúc audit thưởng");
  evidence.cases = cases;
  evidence.fails = fails;
  evidence.clientListenedPushes = ["Item", "Equip", "NinjaTool", "Hero", "Hero2Soul", "Beast", "PlayerAttr"].filter((n) => listened.has(n));
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, "reward_audit.json"), JSON.stringify(evidence, null, 1));
  console.log("reward_audit: " + cmds.length + " lệnh, " + cases + " ca, " + types.length + " loại thưởng, FAIL=" + fails + " → reports/T3q17/reward_audit.json");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL  reward_audit lỗi: " + e.stack); process.exit(1); });
