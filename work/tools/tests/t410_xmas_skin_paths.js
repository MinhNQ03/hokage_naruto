// J410 — 3 đường skin Lễ Hội: mua skin bằng Tất / Băng Tinh ở Tiệm (server chặn mua lại, thiếu tiền không trừ gì) +
// hook Băng Tinh của Huyết Nguyệt (bossIceCells: tiêu chìa thắng, trần 3/ngày, mức 9 = 2, tắt = 0, sang ngày đếm lại).
// Chạy trong tiến trình như t366_xmas_core (MOCK_TEST=1 BATTLE_SYNC_REPLY=1 MOCK_RESET=1).
const path = require("path"), fs = require("fs");
const S = require(path.join(__dirname, "../../server/state"));
const TUNE = require(path.join(__dirname, "../../server/tunables"));
const X = require(path.join(__dirname, "../../server/xmas"));
const handlers = require(path.join(__dirname, "../../server/rpc_handlers")).loadHandlers();
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (!ok) fails += 1; };
global.__player = S.attr;
const setTune = (v) => TUNE.reload({ query: async () => ({ rows: Object.entries(v).map(([key, value]) => ({ key, value: String(value) })) }) });
const bag = (id) => Number(S.items[id]) || 0;
const at = (y, m, d, h) => { const t = new Date(y, m - 1, d, h === undefined ? 12 : h).getTime(); Date.now = () => t; };
const isErr = (r) => !!(r && r.error);
const SOCK = 10190, ICE = X.DATA.ice_id, CHOCO = 10160;
(async () => {
  S.attr.team_lv = 60; delete S.misc.xmas;
  await setTune({ "xmas.enabled": 1, "skin.enabled": 1, "skin.star_max": 5 });
  // Dòng skin thử (catalog thật do worktree khác thêm; ở đây chỉ chèn tạm vào bộ nhớ nếu thiếu)
  const rows = require(path.join(__dirname, "../../server/data/hero_skins.json"));
  for (const [h, n] of [[10710, "Toneri Tuyết Rơi"], [11000, "Boruto Băng Tuyết"]]) {
    if (!rows.find((r) => r.hero_id === h && r.skin_id === 1)) rows.push({ hero_id: h, skin_id: 1, name: n, rarity: 3, theme: "", event: "", source_text: "", bonus: { hp: 1, atk: 1, def: 0, mp: 0, mp_def: 0, cri: 0, mp_cri: 0 }, card: "", preview: "", enabled: true });
    S.heroes[h] = S.heroes[h] || { id: h, lv: 1 };
  }
  const K = require(path.join(__dirname, "../../server/skin_store"));
  const owned = (h) => K.record(S.getState(), h).owned.includes(1);
  at(2026, 12, 14, 12);
  handlers.XmasInfo();
  S.addItem(SOCK, 2199);
  let r = handlers.XmasShopBuy([9, 1]);
  check(isErr(r) && bag(SOCK) === 2199 && !owned(10710), "thiếu Tất (2199/2200) ⇒ từ chối, không trừ, không cấp skin");
  S.addItem(SOCK, 1);
  r = handlers.XmasShopBuy([9, 1]);
  check(!isErr(r) && bag(SOCK) === 0 && owned(10710) && r.skin === 1, "đủ 2200 Tất ⇒ trừ đúng 2200, cấp skin Toneri");
  S.addItem(SOCK, 2000);
  r = handlers.XmasShopBuy([9, 1]);
  check(isErr(r) && bag(SOCK) === 2000, "mua lần 2 bị chặn, không trừ Tất");
  const it = handlers.XmasInfo().shop.find((s) => s.id === 9);
  check(it && it.owned === true && it.left === 0, "info: mục hiện đã sở hữu");
  S.addItem(SOCK, -2000);
  // Băng Tinh
  S.addItem(ICE, 79);
  r = handlers.XmasShopBuy([10, 1]);
  check(isErr(r) && bag(ICE) === 79 && !owned(11000), "79/80 Băng Tinh ⇒ từ chối, không trừ gì");
  S.addItem(ICE, 1);
  r = handlers.XmasShopBuy([10, 1]);
  check(!isErr(r) && bag(ICE) === 0 && owned(11000), "80 Băng Tinh ⇒ trừ 80, cấp skin Boruto");
  S.addItem(ICE, 5);
  check(isErr(handlers.XmasShopBuy([10, 1])) && bag(ICE) === 5, "Boruto đã có ⇒ không mua lại");
  r = handlers.XmasShopBuy([11, 2]);
  check(!isErr(r) && bag(ICE) === 3 && bag(CHOCO) >= 2, "Chocolate: 1 Băng Tinh/viên (đổi 2 ⇒ -2 Băng Tinh, +2 Chocolate)");
  S.addItem(ICE, -3);
  const c0 = bag(CHOCO);
  check(isErr(handlers.XmasShopBuy([11, 1])) && bag(CHOCO) === c0, "hết Băng Tinh ⇒ không đổi được Chocolate");
  // Hook Huyết Nguyệt
  const src = fs.readFileSync(path.join(__dirname, "../../server/coboss.js"), "utf8");
  check(/bossIceCells\(/.test(src) && /job\.win && o\.unlock && r\.mode === "reward"/.test(src), "coboss.js có hook: chỉ trận THẮNG + chế độ thưởng (tiêu chìa)");
  const st = {}; const amt = (c) => c.reduce((a, x) => a + (x.item_id === ICE ? x.amount : 0), 0);
  at(2026, 12, 15, 12);
  const got = [1, 2, 3, 4].map(() => amt(X.bossIceCells(st, 7, 5, Date.now() / 1000)));
  check(got.join() === "1,1,1,0", "4 trận thắng/ngày mức 5 ⇒ +3 (trần): " + got);
  check(amt(X.bossIceCells(st, 8, 4, Date.now() / 1000)) === 0, "mức 4 (<5) ⇒ +0");
  const st2 = {}; check(amt(X.bossIceCells(st2, 9, 9, Date.now() / 1000)) === 2 && amt(X.bossIceCells(st2, 9, 9, Date.now() / 1000)) === 1, "mức 9 ⇒ +2; lần sau chỉ còn 1 (trần 3)");
  at(2026, 12, 16, 12);
  check(amt(X.bossIceCells(st, 7, 5, Date.now() / 1000)) === 1, "sang ngày mới ⇒ đếm lại");
  await setTune({ "xmas.enabled": 0 });
  check(amt(X.bossIceCells({}, 11, 9, Date.now() / 1000)) === 0, "sự kiện tắt ⇒ +0");
  console.log(fails ? "\nT410 FAIL " + fails : "\nT410 PASS"); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("T410 CRASH", e && e.stack || e); process.exit(2); });
