// Hành trình người chơi mới (TJ bước 1–2) chạy lại hoàn toàn bằng WebSocket, không cần trình duyệt.
// Mỗi bước in PASS/FAIL kèm kỳ vọng (lấy từ work/tools/spec/oracle.js = ConfigData.json) và thực tế.
// Bước nào đang là bug mở thì ghi số bug (playtest_log.md, TJ đánh số #100+):
//   bước 3 = #100 (đổi tên), bước 4 = #22/#28 (túi không có sách EXP, trùng TJ #43 cũ),
//   bước 6 = #17 (bộ đếm điểm danh, trùng TJ #45 cũ), bước 1 = #21 (ninja khởi đầu, trùng TJ #44 cũ).
//   MOCK_PORT=8899 node work/tools/journey/journey.js            # tài khoản mới tj_jr_<giờ>
//   MOCK_PORT=8899 node work/tools/journey/journey.js --name tj_x  # dùng tên cho trước
// Exit code: 0 = mọi bước PASS, 1 = có FAIL.
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const oracle = require(path.join(__dirname, "../spec/oracle.js"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const argName = (process.argv.find((a) => a.startsWith("--name=")) || "").split("=")[1];
const ACC = argName || "tj2_jr_" + String(Date.now()).slice(-6);
const PASSWORD = "123456";

const results = [];
function check(step, name, expected, actual, note) {
  const ok = JSON.stringify(expected) === JSON.stringify(actual);
  results.push({ step, name, expected, actual, ok, note });
  console.log(`${ok ? "PASS" : "FAIL"} [${step}] ${name}` + (ok ? "" : `\n     kỳ vọng: ${JSON.stringify(expected)}\n     thực tế: ${JSON.stringify(actual)}`) + (note ? `\n     ${note}` : ""));
  return ok;
}

const infos = [];
function info(step, name, text) {
  infos.push({ step, name, text });
  console.log(`INFO [${step}] ${name}: ${text}`);
}

// ------------------------------------------------------------------ WS session
function auth(api, body) {
  return fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then((r) => r.json());
}

async function connect(account) {
  const [uid, sess] = await auth("signup", [account, PASSWORD]);
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/rpc`);
  const replies = {};
  const waiting = {};
  const pushes = [];
  ws.on("message", (raw) => {
    const pkg = JSON.parse(raw.toString());
    if (pkg.push || !waiting[pkg.func_name]) pushes.push(pkg);
    if (waiting[pkg.func_name]) {
      const fn = waiting[pkg.func_name];
      delete waiting[pkg.func_name];
      fn(pkg);
    } else {
      replies[pkg.func_name] = pkg;
    }
  });
  await new Promise((res, rej) => {
    ws.on("open", res);
    ws.on("error", rej);
  });
  const send = (name, params = []) =>
    new Promise((res) => {
      const timer = setTimeout(() => {
        delete waiting[name];
        res({ func_name: name, data: null, timeout: true });
      }, 8000);
      waiting[name] = (pkg) => {
        clearTimeout(timer);
        res(pkg);
      };
      ws.send(JSON.stringify({ func_name: name, params }));
    });
  const data = async (name, params = []) => {
    const r = await send(name, params);
    if (r.timeout) throw new Error(`không có trả lời cho ${name}`);
    const out = r.data && typeof r.data === "object" ? r.data : {};
    if (r.error) out.__error = r.error;
    return out;
  };
  const attr = async () => (await data("PlayerInfo", [])).player_attr || {};
  return { ws, send, data, attr, pushes, uid, sess };
}

// Túi: mock trả {items:{idx:{item_id,amount}}, equip:{...}, ninja_tools:{...}}
function bagMap(bag, key, idField) {
  const out = {};
  for (const k of Object.keys(bag[key] || {})) {
    const r = bag[key][k];
    out[r[idField] || k] = (out[r[idField] || k] || 0) + (Number(r.amount) || 0);
  }
  return out;
}
const heroMap = (h) => {
  const out = {};
  for (const k of Object.keys(h.heros || {})) out[k] = { lv: h.heros[k].lv, exp: h.heros[k].exp, quality: h.heros[k].quality };
  return out;
};
const sum = (m) => Object.keys(m).reduce((a, k) => a + m[k], 0);
const pick = (o, keys) => {
  const out = {};
  for (const k of keys) out[k] = o[k];
  return out;
};

(async () => {
  const spec = oracle.newAccountState();
  console.log(`# Hành trình TJ — tài khoản ${ACC} @ ws://127.0.0.1:${PORT}/rpc\n`);
  const S = await connect(ACC);
  await S.data("Login", [S.uid, S.sess, 0]);

  // ---------------------------------------------------------------- bước 1: trạng thái khởi đầu
  const a0 = await S.attr();
  const startKeys = ["team_lv", "team_exp", "vip_lv", "gold", "stone", "sp"];
  check(1, "trạng thái tài khoản mới = oracle.newAccountState()", pick(spec, startKeys), pick(a0, startKeys),
    "nguồn: global_var INIT_*, level[1].init_sp (docs/game_spec/account.md)");

  const heros0 = await S.data("GetHeros", []);
  check(1, "ninja khởi đầu = INIT_HEROS", spec.heroes.map(String), Object.keys(heroMap(heros0)).sort(),
    "nguồn: global_var.INIT_HEROS — bug #21 (trùng TJ #44 cũ)");

  const bag0 = await S.data("BagInfo", []);
  // Kỳ vọng đọc từ work/server/data/starter.json (oracle.STARTER_ARTS) — bảng so ảnh túi mở đầu +
  // người dùng xác nhận 13 nhẫn ×30, có cả 20001 Biến Thân (global_var.INIT_EQUIPS không có 20001).
  check(1, "nhẫn thuật khởi đầu = starter.json ×" + Object.keys(spec.equips).length + " ô", spec.equips, bagMap(bag0, "equip", "equip_id"),
    "nguồn: server/data/starter.json (oracle.STARTER_ARTS) — 13 nhẫn ×30");
  check(1, "vật phẩm tiêu hao khởi đầu = INIT_ITEMS (rỗng)", spec.items, bagMap(bag0, "items", "item_id"),
    "nguồn: global_var.INIT_ITEMS (rỗng)");

  const guide0 = await S.data("GetLastGuide", []);
  check(1, "bước hướng dẫn của tài khoản mới = 0", 0, guide0.lastGuideId, "nguồn: account.md mục Tutorial");

  // ---------------------------------------------------------------- bước 2: rương miễn phí đầu (tutorial)
  const startGold = (await S.attr()).gold;
  const startStone = (await S.attr()).stone;
  const box1 = oracle.boxPrice(1, 1, 0);
  const r1 = await S.data("BuyBox", [1, 1]);
  const a1 = await S.attr();
  check(2, "rương Thiên Đường đầu tiên miễn phí (mở xong vàng không đổi)", box1.amount, startGold - a1.gold,
    "nguồn: oracle.boxPrice(1,1,0) → BOX[FIRST_BRONZE_BOX_ID].open_price");
  const box2 = oracle.boxPrice(2, 1, 0);
  const r2 = await S.data("BuyBox", [2, 1]);
  const a2 = await S.attr();
  check(2, "rương Động Lực đầu tiên miễn phí (mở xong kim cương không đổi)", box2.amount, startStone - a2.stone,
    "nguồn: oracle.boxPrice(2,1,0) → BOX[FIRST_GOLD_BOX_ID].open_price");
  const heroesAfterBox = Object.keys(heroMap(await S.data("GetHeros", []))).map(Number).sort((a, b) => a - b);
  // Hợp (không trùng) ninja khởi đầu + ninja rơi từ 2 rương đầu: 10020 Naruto có thể có ở cả hai nguồn.
  const expectHeroes = [...new Set(spec.heroes.concat(oracle.firstBoxHeroes()))].sort((a, b) => a - b);
  check(2, "sau 2 rương miễn phí có đủ ninja tutorial", expectHeroes, heroesAfterBox,
    "nguồn: oracle.firstBoxHeroes() (box_drop 50013/50023)");

  // ---------------------------------------------------------------- bước 3: đổi tên
  const name0 = (await S.attr()).team_name || "";
  const renameCost = oracle.renameCost(name0);
  const stoneBeforeRename = (await S.attr()).stone;
  try { await S.send("CreateRole", ["TJ_" + ACC.slice(-4)]); } catch (e) { /* lỗi cũng được ghi ở dưới */ }
  const aRename = await S.attr();
  check(3, "đổi tên đổi team_name trên gói nhân vật", true, aRename.team_name !== name0, // bug #100
    `trước: ${JSON.stringify(name0)} sau: ${JSON.stringify(aRename.team_name)}`);
  check(3, "lần đặt tên đầu miễn phí (trừ đúng oracle.renameCost)", renameCost, stoneBeforeRename - aRename.stone,
    "nguồn: global_var.CHANGE_NAME_COST_STONE, CreateRoleView.js:78-84");

  // ---------------------------------------------------------------- bước 4: lên cấp ninja bằng sách EXP
  const bag1 = await S.data("BagInfo", []);
  const items = bagMap(bag1, "items", "item_id");
  const bookId = Object.keys(items).map(Number).find((id) => (oracle.ITEM[id] || {}).add_exp && items[id] > 0);
  const hs1 = heroMap(await S.data("GetHeros", []));
  const heroId = Object.keys(hs1).map(Number).sort((a, b) => a - b)[0];
  if (bookId && heroId) {
    const addExp = Number(oracle.ITEM[bookId].add_exp);
    const before = hs1[heroId];
    const teamLv = (await S.attr()).team_lv;
    const expect = oracle.expectedHeroLevelAfterExp(heroId, before.lv, before.exp, addExp, teamLv);
    await S.send("UseItem", [bookId, heroId, 1]);
    const after = heroMap(await S.data("GetHeros", []))[heroId];
    check(4, "dùng 1 sách EXP: cấp/exp ninja theo oracle", expect, { lv: after.lv, exp: after.exp },
      `sách ${bookId} add_exp=${addExp}, ninja ${heroId}, cấp đội ${teamLv}`);
    const itemsAfter = bagMap(await S.data("BagInfo", []), "items", "item_id");
    check(4, "dùng 1 sách EXP: số sách giảm 1", items[bookId] - 1, itemsAfter[bookId] || 0, "nguồn: bag.md mục 3");
  } else {
    check(4, "dùng sách EXP để lên cấp ninja", "có sách EXP trong túi", "túi không có sách EXP",
      "nguồn: real_bag_all.png (2 sách) + item.add_exp; mock INIT_ITEMS rỗng — bug #22/#28");
  }

  // ---------------------------------------------------------------- bước 5: mua vàng bằng kim cương
  // Giá trị/lượt mua tăng dần theo bộ đếm PLAYER_GOODS2_COUNT_ID_<id> (DailyGet, MainScene.js:1181).
  // Lượt mua vàng có BẠO KÍCH ×2 (`server/gold_crit.js`, #124) nên hệ số THẬT của chính lượt này là
  // thứ server công bố qua push `Goods2Crit {crit}` (tới TRƯỚC reply, client ShopGold.js:80-103) —
  // kỳ vọng vàng = oracle.goods2Gold(value, crit), không lấy `value` trần và không nới thành khoảng.
  const countReply = await S.data("DailyGet", ["PLAYER_GOODS2_COUNT_ID_2001"]);
  const goldBought = Number((countReply || {}).value || countReply || 0) || 0;
  const goodsGold = oracle.goods2Row(2001, goldBought);
  const beforeBuy = await S.attr();
  const pushMark = S.pushes.length;
  await S.send("BuyGoods2", [2001]);
  const critPush = S.pushes.slice(pushMark).filter((p) => p.func_name === "Goods2Crit").pop();
  const crit = critPush ? Number((critPush.data || {}).crit) : 1;
  const afterBuy = await S.attr();
  const currency = { 1: "gold", 2: "stone" }[goodsGold.price_type] || "gold";
  check(5, "mua vàng bằng KC: vàng cộng đúng goods2.value × hệ số bạo kích", oracle.goods2Gold(goodsGold.value, crit),
    afterBuy.gold - beforeBuy.gold,
    `nguồn: bảng goods2 (ConfigGoods2.ID_GOLD=2001) + oracle.goods2Row, lượt đã mua=${goldBought},` +
    ` bạo kích=${critPush ? "×" + crit : "không (không có push Goods2Crit)"} (tỉ lệ ${oracle.goods2CritRate()}%)`);
  check(5, "mua vàng bằng KC: trừ đúng tiền theo price_type/value", goodsGold.price, beforeBuy[currency] - afterBuy[currency],
    `price_type=${goodsGold.price_type} (1 vàng, 2 kim cương)`);

  // ---------------------------------------------------------------- bước 6: điểm danh
  const signInfo = await S.data("SignInInfo", []);
  const signCount = Number(signInfo.sign_count ?? signInfo.count ?? (signInfo.days || []).length ?? -1);
  check(6, "tài khoản mới chưa điểm danh lần nào", 0, signCount, "nguồn: playtest_log #17 (bug #17); SignInInfo (MainScene.js:1262)");
  const beforeSign = await S.attr();
  const signReply = await S.send("SignIn", []);
  const afterSign = await S.attr();
  check(6, "điểm danh không lỗi", false, !!(signReply.error || (signReply.data || {}).error), JSON.stringify(signReply.error || (signReply.data || {}).error || "ok"));
  check(6, "điểm danh đổi ít nhất một loại tiền", true, afterSign.gold !== beforeSign.gold || afterSign.stone !== beforeSign.stone,
    `vàng ${beforeSign.gold}→${afterSign.gold}, KC ${beforeSign.stone}→${afterSign.stone}`);

  // ---------------------------------------------------------------- bước 7: ải 1-1 .. 1-5
  const chapters = [50011, 50012, 50013, 50014, 50015];
  const cleared = {}; // ải đã thắng trong lần chạy này (lần đầu 3 sao trả vàng ×3, team_level.md)
  for (let i = 0; i < chapters.length; i++) {
    const id = chapters[i];
    const cfg = oracle.CONFIG.chapter.find((c) => c.id === id);
    let before = await S.attr();
    if ((before.sp || 0) < cfg.cost_sp) {
      // Người chơi thật bấm "+" cạnh thanh thể lực (ShopSp → BuyGoods2 [ConfigGoods2.ID_SP=1001]).
      const spCount = Number((await S.data("DailyGet", ["PLAYER_GOODS2_COUNT_ID_1001"])).value || 0) || 0;
      const spRow = oracle.goods2Row(1001, spCount);
      const stoneBefore = (await S.attr()).stone;
      await S.send("BuyGoods2", [1001]);
      const afterSp = await S.attr();
      check(`7.${i + 1}`, `mua thể lực (ramen) khi thiếu: +${spRow.value} thể lực`, spRow.value, afterSp.sp - before.sp,
        `lượt mua ${spCount}; trừ ${spRow.price} theo price_type=${spRow.price_type} (KC ${stoneBefore} → ${afterSp.stone})`);
      before = afterSp;
    }
    const bfPack = await S.send("BeforeFight", [id, 1, ""]);
    const bf = bfPack.data || {};
    if (!bf.sign) {
      check(`7.${i + 1}`, `ải ${id} bắt đầu trận`, true, false,
        "BeforeFight không trả sign: " + JSON.stringify(bfPack.error || bf.error || bf));
      break;
    }
    const goldBefore = (await S.attr()).gold;
    const af = await S.data("AfterFight", [bf.sign, 1, 3]);
    const after = await S.attr();
    if (after.team_lv === before.team_lv) {
      check(`7.${i + 1}`, `ải ${id} trừ thể lực đúng cost_sp`, -cfg.cost_sp, after.sp - before.sp,
        `config chapter.cost_sp=${cfg.cost_sp} (sp ${before.sp} → ${after.sp})`);
    } else {
      // Lên cấp đội trong trận: mock cộng thể lực (level[new].init_sp - level[old].init_sp + 10, xem
      // docs/game_spec/team_level.md "Hiện trạng mock"), nên không so được đúng −cost_sp.
      info(`7.${i + 1}`, `ải ${id} thể lực khi lên cấp đội ${before.team_lv}→${after.team_lv}`,
        `sp ${before.sp} → ${after.sp} (trừ ${cfg.cost_sp} rồi cộng thưởng lên cấp; +10 không có nguồn config — team_level.md)`);
    }
    // Lần đầu qua ải với 3 sao trả vàng ×3 (FightEndView "Vàng x 3", team_level.md mục Kỳ vọng).
    const first3 = !cleared[id] && 3 >= 3;
    const expectGold = first3 ? cfg.coin * 3 : cfg.coin;
    check(`7.${i + 1}`, `ải ${id} thưởng vàng = chapter.coin${first3 ? " ×3 (3 sao lần đầu)" : ""}`, expectGold, after.gold - goldBefore,
      `config chapter.coin=${cfg.coin}, reply gold=${(af || {}).gold}`);
    cleared[id] = 3;
    check(`7.${i + 1}`, `ải ${id} thưởng exp đội = chapter.team_exp`, oracle.afterTeamExp(before.team_lv, before.team_exp, cfg.team_exp),
      { team_lv: after.team_lv, team_exp: after.team_exp },
      `config chapter.team_exp=${cfg.team_exp} (trước: cấp ${before.team_lv} exp ${before.team_exp})`);
  }
  const chapterInfo = await S.data("ChapterInfo", []);
  const starRow = JSON.stringify(chapterInfo).match(/"star[a-z_]*":\s*\d+/g) || [];
  // Sao ghi trên ĐÚNG dòng của ải vừa thắng (rows[0] là chapter tutorial 50001 — LoginLogic bỏ qua nó,
  // T4c: dòng đó phải star 0 vì tài khoản mới chưa đánh ải nào).
  const rows1 = (chapterInfo.chapters && chapterInfo.chapters["1"]) || [];
  const wonRow = rows1.find((r) => r.chapter_id === chapters[chapters.length - 1]);
  check(7, "ChapterInfo ghi sao của ải đã thắng", 3, (wonRow && wonRow.star) ?? -1,
    "nguồn: baseModel đọc `.star` (playtest_log #19); " + starRow.slice(0, 3).join(","));
  const tutRow = rows1.find((r) => r.chapter_id === 50001);
  check(7, "ải tutorial 50001 không có sao (chưa đánh)", 0, (tutRow && tutRow.star) ?? -1,
    "T4c: trước đây mock ghi sẵn star 3 = dữ liệu mồi");

  // ---------------------------------------------------------------- bước 8: đấu trường
  const arena = await S.data("ArenaInfo", []);
  const match = await S.data("MatchFighters", []);
  const numeric = Object.keys(match || {}).filter((k) => /^\d+$/.test(k)).map((k) => match[k]);
  const foes = match.fighters || match.targets || match.list || (numeric.length ? numeric : arena.fighters || []);
  check(8, "đấu trường có đối thủ để đánh", true, Array.isArray(foes) && foes.length > 0,
    `ArenaInfo khoá: ${Object.keys(arena).join(",")}; MatchFighters khoá: ${Object.keys(match || {}).join(",")}`);
  if (Array.isArray(foes) && foes.length) {
    const fid = foes[0].fighter_id || foes[0].player_id || foes[0].id;
    const r = await S.send("ArenaFight", [fid, "FIGHT_SCENE", "", 2, Date.now()]);
    check(8, "đánh 1 trận đấu trường không lỗi", false, !!(r.error || (r.data || {}).error),
      JSON.stringify(r.error || (r.data || {}).error || "ok"));
  }

  // ---------------------------------------------------------------- bước 9: mở khoá theo cấp đội
  const lvNow = (await S.attr()).team_lv;
  const unlocks = oracle.teamLevelUnlocks(lvNow);
  const openNow = Object.keys(unlocks).filter((k) => unlocks[k].open);
  check(9, "mở khoá tính năng theo cấp đội đọc từ config", true, openNow.length > 0,
    `cấp ${lvNow}: ${openNow.slice(0, 6).join(",")}... (nguồn: global_var *_OPEN_LV)`);

  // ---------------------------------------------------------------- tổng kết
  const fail = results.filter((r) => !r.ok);
  console.log(`\n# ${results.length - fail.length}/${results.length} PASS, ${fail.length} FAIL`);
  if (fail.length) {
    console.log("# FAIL:");
    for (const f of fail) console.log(`  - [${f.step}] ${f.name}: kỳ vọng ${JSON.stringify(f.expected)} / thực tế ${JSON.stringify(f.actual)}`);
  }
  S.ws.close();
  process.exit(fail.length ? 1 : 0);
})().catch((e) => {
  console.error("LỖI CHẠY:", e && e.stack || e);
  process.exit(2);
});
