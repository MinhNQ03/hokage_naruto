// J231 — shop, d4 VIP0, forge balance, RuleText/slot và IPA atlas.
// MOCK_PORT=63600 PGDATABASE=ninja_test node work/tools/tests/t231_gem_economy.js
"use strict";
const path = require("path");
const fs = require("fs");
const os = require("os");
const vm = require("vm");
const { execFileSync } = require("child_process");
process.env.MOCK_PORT = process.env.MOCK_PORT || "63600";
const PORTS = require("../ports");
process.env.PGDATABASE = PORTS.testDatabase("ninja_test");
const SCHEMA = PORTS.schema("t231", process.env.T231_SCHEMA);
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql } = require("../t7b_harness");
const ROOT = path.join(__dirname, "../.."), SERVER = path.join(ROOT, "server"), REPO = path.join(ROOT, "..");
const TUNE = require(path.join(SERVER, "tunables"));
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(231, "T231_MOCK_PORT"), adminPort: PORTS.adminPort(231, "T231_ADMIN_PORT") });
const D = (r) => (r && r.data) || {}, ERR = (r) => r && r.error;
const check = (ok, name, detail) => H.check(name, ok, detail);
const SHOPS = { 156: [5, "ninja_point", 2000, 40403, 75628], 157: [4, "arena_point", 800, 40503, 75629], 158: [6, "group_point", 1000, 40603, 75630] };
const oldSource = (rel) => execFileSync("git", ["show", "5716f81a:work/" + rel], { cwd: REPO, encoding: "utf8" });
const localTune = (vals) => TUNE.reload({ query: async () => ({ rows: Object.entries(vals).map(([key, value]) => ({ key, value: String(value) })) }) });
async function auth(api, args) { return (await fetch(H.mock + "/auth?api=" + api, { method: "POST", body: JSON.stringify(args) })).json(); }
async function login(user, pass) {
  const a = await auth("signin", [user, pass]);
  if (!Array.isArray(a)) throw Error("signin " + JSON.stringify(a));
  const ws = await H.connect(), r = await H.rpc("Login", [Number(a[0]), a[1], 1], ws);
  if (ERR(r) || !D(r).player_id) throw Error("Login " + JSON.stringify(r));
  await H.rpc("PlayerInfo", [], ws); return { user, pass, ws, charId: Number(D(r).player_id) };
}
async function account() {
  const u = "t231_" + Date.now().toString(36) + Math.floor(Math.random() * 9999), pass = "pw_t231_1234";
  if (!Array.isArray(await auth("signup", [u, pass]))) throw Error("signup");
  const a = await login(u, pass); a.ws.close(); await H.sleep(800);
  const row = (await sql("SELECT data FROM characters WHERE id=$1", [a.charId], SCHEMA))[0];
  const data = Object.assign({}, row.data || {});
  data.attr = Object.assign({}, data.attr || {}, { ninja_point: 100000, arena_point: 100000, group_point: 100000 });
  await sql("UPDATE characters SET data=$2 WHERE id=$1", [a.charId, JSON.stringify(data)], SCHEMA);
  return login(u, pass);
}
const rpc = (a, f, p) => H.rpc(f, p || [], a.ws);
const attr = async (a, k) => Number((D(await rpc(a, "PlayerInfo")).player_attr || {})[k] || 0);
const gems = async (a, id) => (D(await rpc(a, "GetSecrets")).secrets || []).filter((x) => Number(x.equip_id) === id).length;
async function shopKeys(a, type) {
  const r = await rpc(a, "ShopInfo", [type, 1]);
  if (ERR(r) || !D(r).playerShop) throw Error("ShopInfo " + JSON.stringify(r));
  return Object.keys(JSON.parse(D(r).playerShop.info)).map((x) => Number(x.split("_")[0]));
}
async function setTune(key, value) {
  const r = await H.api.post("/api/tunables", { key, value, reason: "J231 " + key });
  if (r.status !== 200) throw Error("tunable " + r.status); await H.sleep(700);
}
async function shopSection() {
  await setTune("gems.new_enabled", 0);
  const a = await account();
  for (const [id, s] of Object.entries(SHOPS)) {
    const before = await attr(a, s[1]);
    check(!(await shopKeys(a, s[0])).includes(Number(id)), "tắt: ShopInfo " + id + " ẩn");
    const r = await rpc(a, "BuyShopGoods", [Number(id), s[0], s[4]]);
    check(!!ERR(r) && (await attr(a, s[1])) === before && (await gems(a, s[3])) === 0, "tắt: mua " + id + " không trừ/trao");
  }
  await setTune("gems.new_enabled", 1);
  for (const [id, s] of Object.entries(SHOPS)) {
    check((await shopKeys(a, s[0])).includes(Number(id)), "bật: ShopInfo hiện " + id);
    const p0 = await attr(a, s[1]), n0 = await gems(a, s[3]);
    a.ws.messages = a.ws.messages.filter((m) => m.func_name !== "Secret");
    const r = await rpc(a, "BuyShopGoods", [Number(id), s[0], s[4]]);
    const n1 = await gems(a, s[3]);
    const promised = (D(r).items || []).filter((x) => Number(x.item_id) === s[3]).reduce((n, x) => n + Number(x.amount), 0);
    check(!ERR(r) && (await attr(a, s[1])) === p0 - s[2] && n1 - n0 === 1 && promised === n1 - n0,
      "mua thật " + id + ": trừ " + s[2] + " " + s[1] + ", kho +" + s[3] + " đúng số hứa");
    check(a.ws.messages.some((m) => m.func_name === "Secret" && Number((D(m).secret || {}).equip_id) === s[3]), "mua " + id + " đẩy Secret đúng đá");
  }
  a.ws.close();
}
async function localSections() {
  const S = require(path.join(SERVER, "state"));
  const GH = require(path.join(SERVER, "golden_hour")), bonus = GH.bonusDrops;
  GH.bonusDrops = () => [[]];
  try {
    S.makeState(); global.__player = S.attr; S.attr.team_lv = 60; S.attr.vip = 0;
    const handlers = require(path.join(SERVER, "rpc_handlers")).loadHandlers();
    handlers.DailyInfo([]);
    const gemCount = (id) => (S.misc.secrets || []).filter((x) => Number(x.equip_id) === id).length;
    const open = async (enabled, drop) => {
      await localTune({ "gems.new_enabled": enabled, "gems.tb_d4_drop": drop });
      S.misc.ninja = { difficult: 4, cleared: {}, waves: [{ wave: 5, is_win: 1, has_pick: 0, npc_info: "" }] };
      const before = gemCount(40401), apple0 = Number(S.items[10040] || 0);
      const r = handlers.OpenNinjaFightBox([5]);
      return { r, got: gemCount(40401) - before, apples: Number(S.items[10040] || 0) - apple0, items: (r && r.items) || [] };
    };
    for (const amount of [TUNE.DEFS["gems.tb_d4_drop"].def, 3]) {
      const on = await open(1, amount);
      check(!ERR(on.r) && on.got === amount && on.items.filter((x) => Number(x.type) === 2 && Number(x.item_id) === 40401).reduce((n, x) => n + Number(x.amount), 0) === amount,
        "d4 VIP0 apple_waves wave5: tb_d4_drop=" + amount + " ⇒ misc.secrets +" + amount);
    }
    const off = await open(0, 3);
    check(!ERR(off.r) && off.got === 0 && !off.items.some((x) => Number(x.item_id) === 40401) && off.apples > 0 && off.items.some((x) => Number(x.item_id) === 10040), "tắt cùng wave: không đá nhưng Mật Quyển vẫn vào túi");
    await localTune({ "gems.new_enabled": 1 });
    const rows = require(path.join(SERVER, "balance_patch.json")).rows_add.equip.filter((x) => Number(x.id) >= 40401 && Number(x.id) <= 40410).sort((a, b) => a.id - b.id);
    check(rows.length === 10 && rows.every((x, i) => Number(x.id) === 40401 + i && Number(x.forge_id) === (i === 9 ? 0 : 40402 + i)), "forge 40401..40410 nối đúng tới max");
    for (const row of rows.slice(0, 9)) {
      S.misc.secrets = []; S.misc.secretSeq = { next: 1 };
      S.addSecret(Number(row.id), Number(row.forge_amount));
      const g0 = Number(row.forge_coin) + 1000; S.attr.gold = g0;
      if (row.forge_item_id) S.items[row.forge_item_id] = Number(row.forge_item_amount);
      const r = handlers.UpgradeGem([Number(row.id), 0]);
      check(!ERR(r) && gemCount(Number(row.id)) === 0 && gemCount(Number(row.forge_id)) === 1 && S.attr.gold === g0 - Number(row.forge_coin) && (!row.forge_item_id || S.items[row.forge_item_id] === 0), "forge " + row.id + " tiêu forge_amount/forge_coin/forge_item đúng balance_patch");
    }
    S.misc.secrets = []; S.addSecret(40410, 4); const maxGold = S.attr.gold;
    check(!!ERR(handlers.UpgradeGem([40410, 0])) && gemCount(40410) === 4 && S.attr.gold === maxGold, "40410 max không tiêu đá/vàng");
    let need = 1, gold = 0; const materials = {};
    for (let i = rows.length - 2; i >= 0; i--) {
      const row = rows[i]; gold += need * Number(row.forge_coin);
      if (row.forge_item_id) materials[row.forge_item_id] = (materials[row.forge_item_id] || 0) + need * Number(row.forge_item_amount);
      need *= Number(row.forge_amount);
    }
    const drop = Number(TUNE.DEFS["gems.tb_d4_drop"].def), chests = Math.ceil(need / drop);
    check(need === 262144 && chests * drop >= need && (chests - 1) * drop < need, "VIP0 lv1→max: " + need + " đá = " + chests + " rương d4 wave apple; vàng=" + gold + ", liệu=" + JSON.stringify(materials));
    await localTune({ "gems.new_enabled": 0 });
    const old = S.CONFIG.equip.find((x) => Number(x.id) === 40101);
    S.misc.secrets = []; S.addSecret(40101, Number(old.forge_amount)); S.attr.gold = Number(old.forge_coin) + 1000;
    check(!ERR(handlers.UpgradeGem([40101, 0])) && gemCount(40102) === 1 && gemCount(40101) === 0 && S.attr.gold === 1000, "đối chứng âm: tắt đá mới, 40101 vẫn ghép và trừ phí cũ");
  } finally { GH.bonusDrops = bonus; await localTune({ "gems.new_enabled": 0 }); }
}
function ruleTextSection() {
  function run(rule, partner) {
    const listeners = {}, labels = [], prompts = [];
    const sb = { cc: { log() {} }, LANSTR: { language: "vn" }, ConfigGlobalVar: { GEM_SLOT456_OPEN_LV: 90 }, gamePlayer: { team_lv: 85 },
      Netty: { shared: () => ({ sendPackage() {} }) }, EventDispatcher: { shared: () => ({ addListener: (k, f) => { listeners[k] = f; } }) }, pkgReader: { getPkgError: () => null },
      BaseLayer: { extend: (x) => x }, Tactic: { getGemsByHeroId: () => [] },
      NumUnit: { initLabel: (...args) => { labels.push(args[4]); return { width: 0 }; }, prompts: (s) => prompts.push(s) } };
    vm.createContext(sb); vm.runInContext(rule + "\nthis.RT=RuleText;", sb); sb.RT.install();
    listeners.RuleVars("RuleVars", { data: { gems_slot456_lv: 77 } }); const wired = Number(sb.ConfigGlobalVar.GEM_SLOT456_OPEN_LV) === 77;
    vm.runInContext(partner + "\nthis.PG=PartnerGem;", sb);
    const obj = Object.assign({}, sb.PG, { _hero: { id: 10070 }, gemList: {} });
    for (let i = 1; i <= 6; i++) obj.gemList[i] = { width: 100, height: 100, removeAllChildren() {} };
    sb.ConfigGlobalVar.GEM_SLOT456_OPEN_LV = 90; obj.refreshGems();
    const slots = !obj.gemList[3].locked && obj.gemList[4].locked;
    sb.ConfigGlobalVar.GEM_SLOT456_OPEN_LV = 99; labels.length = 0; obj.refreshGems(); obj.onUnEquipGen({ locked: true });
    return { wired, slots, text: labels.includes("Cấp 99 mở") && prompts.includes("Đạt cấp đội 99 để khảm đá ô này") };
  }
  const relRule = "client/src/mainCtrl/RuleText.js", relPartner = "client/src/modules/ninjas/PartnerGem.js";
  const now = run(fs.readFileSync(path.join(ROOT, relRule), "utf8"), fs.readFileSync(path.join(ROOT, relPartner), "utf8"));
  check(now.wired && now.text, "RuleText listener cập nhật ngưỡng; PartnerGem nhãn/prompt dùng cùng ngưỡng");
  check(now.slots, "PartnerGem lv85: slot3 mở, slot4 khoá (index1..6)");
  const old = run(oldSource(relRule), oldSource(relPartner));
  check(!old.wired && !old.slots && !old.text, "ĐỐI CHỨNG ÂM 5716f81a: RuleText/slot3/nhãn ghim90 đều bị bắt");
}
function packSection() {
  const make = (text, expect) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "j231-pack-"));
    try {
      const app = path.join(tmp, "Payload/Ninja Rebirth: Monster Reborn.app");
      fs.mkdirSync(path.join(app, "res"), { recursive: true }); fs.writeFileSync(path.join(app, "main.js"), "main");
      const zip = path.join(tmp, "in.ipa"); execFileSync("zip", ["-q", "-r", zip, "Payload"], { cwd: tmp });
      const stage = path.join(tmp, "stage"); fs.mkdirSync(path.join(stage, "src"), { recursive: true }); fs.writeFileSync(path.join(stage, "main.js"), "main");
      const start = text.indexOf("build_ipa() {"), end = text.indexOf('  fix_manifests "$d/$APP"', start);
      if (start < 0 || end < 0) throw Error("không tìm thấy build_ipa prefix");
      const quote = (s) => "'" + s.replace(/'/g, "'\\''") + "'";
      const script = ["set -eu", "ROOT=" + quote(REPO), "WORK=" + quote(tmp), "STAGE=" + quote(stage), "IPA_IN=" + quote(zip),
        "APP='Payload/Ninja Rebirth: Monster Reborn.app'", "BRAND_FILES=''", "OVERLAY=''", "UI_RES_DIRS='gem_new'", "log(){ :; }", "patched_assets(){ :; }",
        text.slice(start, end) + "\n}\nbuild_ipa", "test -f \"$WORK/ipa/$APP/res/gem_new/gem_new.plist\" || exit 42", "test -f \"$WORK/ipa/$APP/res/gem_new/gem_new.png\" || exit 42"].join("\n");
      let status = 0, output = "";
      try { execFileSync("bash", ["-c", script], { encoding: "utf8", stdio: "pipe", timeout: 10000 }); } catch (e) { status = e.status; output = String(e.stderr || "").slice(-200); }
      check(expect ? status === 0 : status === 42, expect ? "build_ipa copy thật gem_new trước manifest" : "ĐỐI CHỨNG ÂM 5716f81a: thiếu atlas ⇒ exit42", output);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  };
  make(fs.readFileSync(path.join(ROOT, "tools/pack/pack.sh"), "utf8"), true);
  make(oldSource("tools/pack/pack.sh"), false);
}
(async () => {
  try { await H.prepare(); await H.startAdmin(); await H.startMock(); await H.loginAdmin(); await shopSection(); await localSections(); ruleTextSection(); packSection(); }
  catch (e) { check(false, "test chạy hết", e.stack || String(e)); }
  finally {
    try { if (H.api && H.adminSvc) await setTune("gems.new_enabled", 0); } catch (e) { check(false, "cleanup tune0", e.message); }
    await localTune({ "gems.new_enabled": 0 });
    try { await H.finish(); } catch (e) { console.error(e.stack || e); process.exit(1); }
  }
})();
