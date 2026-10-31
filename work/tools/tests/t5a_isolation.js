// T5a — kiểm tra cách ly dữ liệu giữa các người chơi / giữa các server (NGUYÊN TẮC SỐ 1: dữ liệu
// người này lẫn sang người khác). Hai tài khoản trên cùng server S1 chạy XEN KẼ các lệnh đổi state
// (điểm kỹ năng, đánh ải, nâng kỹ năng, nuôi vĩ thú, mua shop, làm mới shop, mua vàng, đội hình, danh
// sách đen, bang) rồi kiểm dữ liệu mỗi người độc lập; cùng lúc kiểm 1 tài khoản ở S1 vs S2 độc lập, và
// dữ liệu chung theo server (chat thế giới, quỹ bang) chỉ chung trong cùng server. Chạy: MOCK_PORT=8898 PGDATABASE=ninja_test node tests/t5a_isolation.js.
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const PORT = process.env.MOCK_PORT || 8899;
const HTTP = `http://127.0.0.1:${PORT}`;
const WSURL = `ws://127.0.0.1:${PORT}/rpc`;

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass += 1; console.log("PASS  " + name + (detail ? " — " + detail : "")); }
  else { fail += 1; console.log("FAIL  " + name + (detail ? " — " + detail : "")); }
}

async function auth(api, params) {
  const res = await fetch(`${HTTP}/auth?api=${api}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(params || []),
  });
  return await res.json();
}

function openWS() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WSURL);
    ws.on("open", () => resolve(ws));
    ws.on("error", reject);
    setTimeout(() => reject(new Error("ws connect timeout")), 5000);
  });
}

function rpc(ws, func_name, params) {
  return new Promise((resolve, reject) => {
    const onMsg = (raw) => {
      const p = JSON.parse(raw.toString());
      if (p.func_name === func_name) { ws.removeListener("message", onMsg); resolve(p); }
    };
    ws.on("message", onMsg);
    ws.send(JSON.stringify({ func_name, params }));
    setTimeout(() => { ws.removeListener("message", onMsg); reject(new Error("timeout " + func_name)); }, 5000);
  });
}

async function login(accountId, sessionKey, serverId) {
  const ws = await openWS();
  const l = await rpc(ws, "Login", [accountId, sessionKey, serverId]);
  if (l.error) throw new Error("Login error: " + JSON.stringify(l.error));
  ws.playerId = l.data.player_id;
  return ws;
}

async function main() {
  const ts = Date.now();
  const A = "isoA_" + ts, B = "isoB_" + ts, PWD = "secret123";
  const upA = await auth("signup", [A, PWD]);
  const upB = await auth("signup", [B, PWD]);
  check("signup 2 tài khoản", Array.isArray(upA) && Array.isArray(upB), "ok");
  const inA = await auth("signin", [A, PWD]);
  const inB = await auth("signin", [B, PWD]);

  const a1 = await login(inA[0], inA[1], 1); // A ở S1
  const b1 = await login(inB[0], inB[1], 1); // B ở S1
  const a2 = await login(inA[0], inA[1], 2); // A ở S2

  // --- 1. nâng điểm kỹ năng (zz_hero pts): BuyGoods2 [9101] cộng điểm, chỉ đổi đúng người ---
  const aPts0 = (await rpc(a1, "SkillUpgradeInfo", [])).data.leftCount;
  const bPts0 = (await rpc(b1, "SkillUpgradeInfo", [])).data.leftCount;
  const a2Pts0 = (await rpc(a2, "SkillUpgradeInfo", [])).data.leftCount;
  const buy9101 = await rpc(a1, "BuyGoods2", [9101]);
  check("nâng điểm kỹ năng A ok", !buy9101.error, JSON.stringify(buy9101.error || buy9101.data));
  const aPts1 = (await rpc(a1, "SkillUpgradeInfo", [])).data.leftCount;
  const bPts1 = (await rpc(b1, "SkillUpgradeInfo", [])).data.leftCount;
  const a2Pts1 = (await rpc(a2, "SkillUpgradeInfo", [])).data.leftCount;
  check("skill: A tăng điểm", aPts1 > aPts0, `A ${aPts0}->${aPts1}`);
  check("skill: B không đổi", bPts1 === bPts0, `B ${bPts0}->${bPts1}`);
  check("skill: A/S2 không đổi", a2Pts1 === a2Pts0, `A/S2 ${a2Pts0}->${a2Pts1}`);

  // --- 2. đánh ải (z_seed_fight progress): A thắng ải 50011 -> sao chỉ ở A ---
  const STARTER = require("../spec/oracle").STARTER_HEROES;
  const bf = await rpc(a1, "BeforeFight", [50011, 1, String(STARTER[0])]);
  check("before fight A ok", !!(bf.data && bf.data.sign), JSON.stringify(bf.data));
  const af = await rpc(a1, "AfterFight", [bf.data.sign, 1, 3]);
  check("after fight A ok", !af.error, JSON.stringify(af.error || af.data));
  const starOf = (ch) => (ch.chapters["1"] || []).some((r) => r.chapter_id === 50011 && (r.star || 0) >= 3);
  const chA = (await rpc(a1, "ChapterInfo", [])).data;
  const chB = (await rpc(b1, "ChapterInfo", [])).data;
  const chA2 = (await rpc(a2, "ChapterInfo", [])).data;
  check("ải: A có sao 50011", starOf(chA), "A có sao");
  check("ải: B không có sao 50011", !starOf(chB), "B chưa đánh");
  check("ải: A/S2 không có sao 50011", !starOf(chA2), "A/S2 chưa đánh");

  // --- 2b. nâng kỹ năng (UpgradeSkill: cấp kỹ năng trên hero + điểm kỹ năng) ---
  const skill1 = CONFIG.hero.find((h) => h.id === STARTER[0]).skill_id_1;
  const skLv = async (ws) => (await rpc(ws, "Hero", [STARTER[0]])).data.hero.skill_1_lv;
  const [aSk0, bSk0, a2Sk0] = [await skLv(a1), await skLv(b1), await skLv(a2)];
  const us = await rpc(a1, "UpgradeSkill", [STARTER[0], skill1]);
  check("nâng kỹ năng A ok", !us.error, JSON.stringify(us.error || us.data));
  check("kỹ năng: A +1 cấp", (await skLv(a1)) === aSk0 + 1, `A ${aSk0}->${await skLv(a1)}`);
  check("kỹ năng: B không đổi", (await skLv(b1)) === bSk0, `B ${bSk0}->${await skLv(b1)}`);
  check("kỹ năng: A/S2 không đổi", (await skLv(a2)) === a2Sk0, `A/S2 ${a2Sk0}->${await skLv(a2)}`);

  // --- 3. nuôi vĩ thú (beast_store beastsByHero): A nuôi Nhất Vĩ của Naruto -> exp chỉ ở A ---
  // Mở Nhất Vĩ đúng luật trước (beast.md: 20 hồn của chính ninja — shop Bó Ren bán 20 hồn/lần), vì tài
  // khoản mới không còn được mở sẵn vĩ thú nào (T4c).
  // Ninja khởi đầu duy nhất (starter.json; game thật: Rock Lee).
  const BH = require(require("path").join(__dirname, "../../server/data/starter.json")).heroes[0].id;
  const soulBuy = await rpc(a1, "BuySoulShopItem", [BH, 1]);
  check("mua 20 hồn Naruto ở A ok", !soulBuy.error, JSON.stringify(soulBuy.error || ""));
  const unlocked = await rpc(a1, "UnlockBreast", [BH]);
  check("mở Nhất Vĩ của A ok", !unlocked.error, JSON.stringify(unlocked.error || ""));
  const beastId = (((unlocked.data || {}).Beasts || {})[BH] || [{}])[0].beast_id;
  const ub = await rpc(a1, "UpgradeBeastByStone", [BH, beastId]);
  check("nuôi vĩ thú A ok", !ub.error, JSON.stringify(ub.error || ""));
  const expOf = (info) => ((info.Beasts || {})[BH] || []).find((x) => x.beast_id === beastId);
  const aB = (await rpc(a1, "BeastInfo", [])).data;
  const bB = (await rpc(b1, "BeastInfo", [])).data;
  const a2B = (await rpc(a2, "BeastInfo", [])).data;
  check("vĩ thú: A exp tăng", (expOf(aB) || {}).exp > 0, "A exp=" + (expOf(aB) || {}).exp);
  // B và A/S2 chưa mở vĩ thú nào (T4c: tài khoản mới 0 vĩ thú) ⇒ không có bản ghi.
  check("vĩ thú: B không có bản ghi", !expOf(bB), "B=" + JSON.stringify(expOf(bB) || null));
  check("vĩ thú: A/S2 không có bản ghi", !expOf(a2B), "A/S2=" + JSON.stringify(expOf(a2B) || null));

  // --- 3b. mua vật phẩm shop (zzz_shop sold): A mua -> ô đó chỉ hết hàng ở A ---
  const offer = async (ws) => JSON.parse((await rpc(ws, "ShopInfo", [1])).data.playerShop.info);
  const offer0 = await offer(a1);
  const key = Object.keys(offer0).find((k) => offer0[k] === 1);
  const [rowId, dropId] = key.split("_").map(Number);
  const bsg = await rpc(a1, "BuyShopGoods", [rowId, 1, dropId]);
  check("mua shop A ok", !bsg.error, JSON.stringify(bsg.error || bsg.data));
  const [oA, oB, oA2] = [await offer(a1), await offer(b1), await offer(a2)];
  check("shop: ô đã mua hết hàng ở A", oA[key] === 0, `A ${key}=${oA[key]}`);
  check("shop: B vẫn còn hàng", oB[key] === 1, `B ${key}=${oB[key]}`);
  check("shop: A/S2 vẫn còn hàng", oA2[key] === 1, `A/S2 ${key}=${oA2[key]}`);

  // --- 4. mua shop (zzz_shop sold/refreshed + goods2Count): A làm mới shop -> B không đổi ---
  const r4001 = await rpc(a1, "BuyGoods2", [4001]);
  check("làm mới shop A ok", !r4001.error, JSON.stringify(r4001.error || ""));
  const shopA = (await rpc(a1, "ShopInfo", [1])).data.playerShop.info;
  const shopB = (await rpc(b1, "ShopInfo", [1])).data.playerShop.info;
  check("shop: A và B khác nhau (refresh chỉ ở A)", shopA !== shopB, "info khác nhau");

  // --- 5. mua vàng (goods2 2001) -> lượt mua chỉ ở A ---
  const g2001 = await rpc(a1, "BuyGoods2", [2001]);
  check("mua vàng A ok", !g2001.error, JSON.stringify(g2001.error || ""));
  const gA = (await rpc(a1, "DailyGet", ["PLAYER_GOODS2_COUNT_ID_2001"])).data.value;
  const gB = (await rpc(b1, "DailyGet", ["PLAYER_GOODS2_COUNT_ID_2001"])).data.value;
  check("shop: A lượt mua=1", gA === 1, "A=" + gA);
  check("shop: B lượt mua=0", gB === 0, "B=" + gB);

  // --- 6. đội hình (SetArenaLineup, xen kẽ): B lưu phòng thủ [ninja đầu], A/S1 lưu phòng thủ rỗng ---
  const defOf = async (ws) => {
    const rows = (await rpc(ws, "ArenaRank", [])).data.ranks;
    return JSON.parse(rows[rows.length - 1].def_heros).map((h) => h.hero_id).join(",");
  };
  const lb = await rpc(b1, "SetArenaLineup", [2, String(STARTER[0])]);
  const la = await rpc(a1, "SetArenaLineup", [2, ""]);
  check("đội hình: lưu ok", !lb.error && !la.error, JSON.stringify(lb.error || la.error || ""));
  const [dA, dB, dA2] = [await defOf(a1), await defOf(b1), await defOf(a2)];
  check("đội hình: A/S1 rỗng", dA === "", "A=" + dA);
  check("đội hình: B giữ " + STARTER[0], dB === String(STARTER[0]), "B=" + dB);
  check("đội hình: A/S2 mặc định 3 ninja khởi đầu", dA2 === STARTER.slice(0, 3).join(","), "A/S2=" + dA2);

  // --- 7. danh sách đen (theo nhân vật) ---
  const ab = await rpc(a1, "AddBlack", [b1.playerId, 10010, 1, "B"]);
  check("danh sách đen: A chặn B ok", !ab.error, JSON.stringify(ab.error || ""));
  const blk = async (ws) => (await rpc(ws, "BlackList", [])).data.blacks.length;
  const [kA, kB, kA2] = [await blk(a1), await blk(b1), await blk(a2)];
  check("danh sách đen: A có 1", kA === 1, "A=" + kA);
  check("danh sách đen: B trống", kB === 0, "B=" + kB);
  check("danh sách đen: A/S2 trống", kA2 === 0, "A/S2=" + kA2);

  // --- 8. chat thế giới: chung trong S1 (B thấy, đúng người gửi), không sang S2 ---
  const msg = "iso-" + ts;
  const cs = await rpc(a1, "LsvChatSend", [msg]);
  check("chat: A gửi ok", !cs.error, JSON.stringify(cs.error || ""));
  const line = async (ws) => (await rpc(ws, "LsvChatHistory", [])).data.chats.find((c) => c.msg === msg);
  const [cB, cA2] = [await line(b1), await line(a2)];
  check("chat: B/S1 thấy tin của A", !!cB && cB.player_id === a1.playerId, cB ? "player_id=" + cB.player_id : "không thấy");
  check("chat: A/S2 không thấy", !cA2, cA2 ? "lọt sang S2" : "không thấy");

  // --- 9. bang: quỹ chung theo server, cống hiến + lượt quyên góp theo nhân vật ---
  const guild = async (ws) => (await rpc(ws, "GuildGrowthInfo", [])).data;
  const [gB0, gA20] = [await guild(b1), await guild(a2)];
  const gd = await rpc(a1, "GuildDonate", ["gold"]);
  check("bang: A quyên góp ok", !gd.error && !gd.data.error, JSON.stringify(gd.error || gd.data.error || ""));
  const [gA1, gB1, gA21] = [await guild(a1), await guild(b1), await guild(a2)];
  check("bang: quỹ S1 tăng cho cả B", gB1.fund > gB0.fund, `B fund ${gB0.fund}->${gB1.fund}`);
  check("bang: cống hiến chỉ của A", gA1.contribution > 0 && gB1.contribution === gB0.contribution, `A=${gA1.contribution} B=${gB1.contribution}`);
  check("bang: lượt quyên góp của B không đổi", gB1.donations.gold.left === gB0.donations.gold.left, `B left ${gB0.donations.gold.left}->${gB1.donations.gold.left}`);
  check("bang: S2 không đổi", gA21.fund === gA20.fund && gA21.contribution === gA20.contribution, `A/S2 fund ${gA20.fund}->${gA21.fund}`);

  for (const ws of [a1, b1, a2]) try { ws.close(); } catch (_) {}
  console.log(`\nKẾT QUẢ: ${pass} PASS, ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.error("TEST ERROR: " + (e && e.stack || e)); process.exit(1); });
