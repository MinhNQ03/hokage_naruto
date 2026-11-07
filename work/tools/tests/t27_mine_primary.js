// T27 / #163 — thu hoạch + cướp cứ điểm: túi nhận ĐÚNG số client hứa, cả 3 loại mỏ.
//
// Số hứa tính lại độc lập theo client (MineralItemRender.js:427-470, PlunderVo.js MineralData), KHÔNG
// gọi yieldOf của server. Ảnh client: Cảng "#item_1002.jpg" = icon_id 1002 = item 10020 Động Lực; Rừng
// "#item_6001.jpg" = icon_id 6001 = item 60010 Xương Thú Nhỏ (tra bằng item.icon_id trong config).
// Cột ba "#icon_money2.png" cùng hình item_1021 = item 10210 Kẹo (#164). Khi cướp, client tính theo thời
// gian đã khai thác tới lúc vào trận (MineralTeamSet.js:749), không phải cả 4 giờ (#165).
//
// Chạy: MOCK_PORT=<cổng> PGDATABASE=ninja_test node work/tools/tests/t27_mine_primary.js
const path = require("path");
const { execFileSync } = require("child_process");
const PORTS = require(path.join(__dirname, "../ports"));
const WSC = require(path.join(__dirname, "../ws_client"));
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));
const ROOT = path.join(__dirname, "../..");
const CONF = require(path.join(ROOT, "decoded/res_vn/res/ConfigData.json"));

const H = new Harness({
  schema: PORTS.schema("t27mine", process.env.T27_SCHEMA),
  mockPort: PORTS.mockPort(4, "T27_MOCK_PORT"),
  adminPort: PORTS.adminPort(4, "T27_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0; let fail = 0;
const check = (ok, msg) => { if (ok) { pass += 1; console.log("PASS  " + msg); } else { fail += 1; console.log("FAIL  " + msg); } };
const D = (r) => (r && r.data) || {};

// --- Công thức client, chép độc lập ---
function clientPromise(types, lv0, secs, plundered) {
  const lv = lv0 > 40 ? 40 : lv0;
  let times = Math.floor(secs / 180);
  if (plundered) times /= 2;
  const res = types === 1 ? 3000 + lv * 100 : 1 + Math.floor(lv / 10);
  return { primary: 5 * Math.floor(times * res / 20), stone: 5 * Math.floor(times * (3 / 20)), cards: 5 * Math.floor(times * (1 / 20)) };
}
const byIcon = (icon) => CONF.item.find((r) => String(r.icon_id) === String(icon));
const ITEM = { 2: byIcon(1002).id, 3: byIcon(6001).id };
const CARD = byIcon(1021).id;
const TICKET = 40010;

const bag = async (c) => {
  const out = {};
  for (const it of Object.values(D(await c.ask("BagInfo", [])).items || {})) out[Number(it.item_id)] = Number(it.amount) || 0;
  return out;
};
const attr = async (c) => D(await c.ask("PlayerInfo", [])).player_attr || {};
const snap = async (c) => { const a = await attr(c); return { gold: Number(a.gold), stone: Number(a.stone), lv: Number(a.team_lv), exp: Number(a.team_exp), bag: await bag(c) }; };
const n = (o, id) => Number(o[id]) || 0;

let acct = null; let cid = 0;
async function signup() {
  const u = "t27_" + Date.now() + "_" + Math.floor(Math.random() * 1e4);
  const reg = await (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([u, "pw" + u]) })).json();
  acct = { id: Number(reg[0]), key: reg[1] };
  return login();
}
async function login() {
  const c = await WSC.connect(H.mockPort);
  const l = await c.ask("Login", [acct.id, acct.key, 1], 10000);
  if (!D(l).player_id) throw new Error("Login lỗi " + JSON.stringify(l.error || l));
  cid = Number(D(l).player_id);
  await c.ask("PlayerInfo", []);
  return c;
}
async function offline(c) {
  c.close();
  for (let i = 0; i < 100; i += 1) {
    const r = await pg("SELECT online_at FROM characters WHERE id = $1", [cid]);
    if (r.length && !r[0].online_at) break;
    await sleep(100);
  }
  await sleep(300);
}
async function setMines(mines) {
  await pg("UPDATE characters SET data = jsonb_set(data, '{misc,treasures}', $2::jsonb, true) WHERE id = $1", [cid, JSON.stringify(mines)]);
}
function mine(id, types, status, lv, secs) {
  const now = Math.floor(Date.now() / 1000);
  return { id, player_id: cid, player_name: "", player_lv: lv, player_icon: 10010, fight_value: 0, types, status, has_pick: 0,
    create_time: now - secs - 5, plunder_time: now - 5, hero_ids: "", heros: "[]" };
}
const FULL = 4 * 3600;

async function harvestCase(c, id, types, status, lv, secs) {
  const label = "loại " + types + " status " + status + " cấp " + lv + " khai thác " + Math.round(secs / 3600) + "h";
  const want = clientPromise(types, lv, secs, status === 2);
  const wantTicket = Math.floor(want.cards / 2);
  const a = await snap(c);
  const r = await c.ask("ReviceTreasure", [id]);
  const b = await snap(c);
  check(!r.error, label + ": thu hoạch thành công");
  check(b.gold - a.gold === (types === 1 ? want.primary : 0), label + ": vàng +" + (b.gold - a.gold) + ", hứa " + (types === 1 ? want.primary : 0));
  check(b.lv === a.lv && b.exp === a.exp, label + ": không cộng exp đội thay cho vật phẩm");
  if (types !== 1) {
    check(n(b.bag, ITEM[types]) - n(a.bag, ITEM[types]) === want.primary,
      label + ": item " + ITEM[types] + " +" + (n(b.bag, ITEM[types]) - n(a.bag, ITEM[types])) + ", hứa " + want.primary);
  }
  check(b.stone - a.stone === want.stone, label + ": KC +" + (b.stone - a.stone) + ", hứa " + want.stone);
  check(n(b.bag, CARD) - n(a.bag, CARD) === want.cards, label + ": Kẹo +" + (n(b.bag, CARD) - n(a.bag, CARD)) + ", hứa " + want.cards);
  // Thẻ Càn Quét = floor(Kẹo/2): 4 giờ đủ → 10 thẻ, bị cướp → 5 thẻ, mới 1 giờ → 2 thẻ.
  check(n(b.bag, TICKET) - n(a.bag, TICKET) === wantTicket,
    label + ": Thẻ Càn Quét +" + (n(b.bag, TICKET) - n(a.bag, TICKET)) + ", hứa " + wantTicket + " (= floor(" + want.cards + "/2))");
  const items = (D(r).items || []);
  const said = (itemId) => { const it = items.find((x) => Number(x.item_id) === Number(itemId)); return it ? Number(it.amount) : 0; };
  check(said(CARD) === want.cards && said(TICKET) === wantTicket,
    label + ": reply items khớp đúng đã trao (Kẹo " + said(CARD) + ", Thẻ " + said(TICKET) + ")");
  const again = await c.ask("ReviceTreasure", [id]);
  check(!!again.error, label + ": thu lần 2 bị từ chối");
  return { want, wantTicket };
}

(async () => {
  try {
    await H.prepare();
    await H.startMock();

    check(ITEM[2] === 10020 && ITEM[3] === 60010 && CARD === 10210, "icon_id tra đúng: 1002 = 10020, 6001 = 60010, 1021 = 10210");

    let c = await signup();
    const totals = { 10020: 0, 60010: 0, 10210: 0, 40010: 0 };
    const start = await snap(c);
    await offline(c);
    // 3 loại mỏ × status 1 (bình thường) / 2 (đã bị cướp) × khai thác đủ 4 giờ / mới 1 giờ (+ ca cấp 83
    // để kiểm chặn trên 40). Số hứa lấy từ công thức client chép lại ở `clientPromise`.
    const H1 = 3600;
    const cases = [];
    for (const t of [1, 2, 3]) for (const st of [1, 2]) for (const secs of [FULL, H1]) cases.push([t, st, secs === FULL ? 40 : 15, secs]);
    cases.push([3, 1, 83, FULL]);
    await setMines(cases.map(([t, st, lv, secs], i) => mine(9100 + i, t, st, lv, secs)));
    c = await login();
    for (let i = 0; i < cases.length; i += 1) {
      const [t, st, lv, secs] = cases[i];
      const w = await harvestCase(c, 9100 + i, t, st, lv, secs);
      if (t !== 1) totals[ITEM[t]] += w.want.primary;
      totals[10210] += w.want.cards;
      totals[40010] += w.wantTicket;
    }
    check(clientPromise(3, 83, FULL, false).primary === 100 && clientPromise(3, 83, FULL, false).cards === 20,
      "mỏ Rừng cấp 40+ hứa 100 tài nguyên chính + 20 Kẹo (chủ game xác nhận 20 Kẹo/mỏ)");
    check(clientPromise(2, 40, FULL, true).cards === 10 && clientPromise(2, 40, H1, false).cards === 5,
      "mỏ bị cướp đủ 4 giờ hứa 10 Kẹo/5 thẻ, mới 1 giờ hứa 5 Kẹo/2 thẻ");

    // Đăng nhập lại: đồ đã vào DB, không phải chỉ trong RAM.
    await sleep(500);
    await offline(c);
    c = await login();
    const after = await bag(c);
    check(n(after, 10020) - n(start.bag, 10020) === totals[10020], "login lại: Động Lực đủ " + totals[10020]);
    check(n(after, 60010) - n(start.bag, 60010) === totals[60010], "login lại: Xương Thú Nhỏ đủ " + totals[60010]);
    check(n(after, 10210) - n(start.bag, 10210) === totals[10210] && n(after, 40010) - n(start.bag, 40010) === totals[40010],
      "login lại: Kẹo đủ " + totals[10210] + ", Thẻ Càn Quét đủ " + totals[40010]);
    const rows = await pg("SELECT ref_id, sum(delta)::int AS d FROM ledger WHERE character_id = $1 AND cmd = 'ReviceTreasure' AND kind = 'item' GROUP BY ref_id", [cid]);
    const led = {}; for (const r of rows) led[Number(r.ref_id)] = r.d;
    check(led[10020] === totals[10020] && led[60010] === totals[60010], "ledger khớp: " + JSON.stringify(led));
    check(led[10210] === totals[10210] && led[40010] === totals[40010] && totals[10210] > 0 && totals[40010] > 0,
      "ledger có dòng 10210 (" + led[10210] + ") và 40010 (" + led[40010] + ") đúng số đã trao");

    // Cướp thắng: mỏ đích NPC loại 1 + seq % 3, đi qua loại 2 và 3.
    const heroes = Object.keys(D(await c.ask("GetHeros", [])).heros || {});
    let done = { 2: false, 3: false };
    const plunderTotals = { 10210: 0, 40010: 0 };
    for (let i = 0; i < 6 && !(done[2] && done[3]); i += 1) {
      const t = D(await c.ask("SearchTreasure", [])).treasure || {};
      const ty = Number(t.types);
      if (!(ty === 2 || ty === 3) || done[ty]) continue;
      const fullSecs = Number(t.plunder_time) - Number(t.create_time);
      const lv = Number(t.player_lv);
      const wantCandy = clientPromise(ty, lv, fullSecs, true).cards;
      const wantTicket = Math.floor(wantCandy / 2);
      const a = await snap(c);
      const t0 = Math.floor(Date.now() / 1000);
      const bf = await c.ask("BeforePlunderTreasure", [t.player_id, t.id, String(heroes[0]), ""]);
      const t1 = Math.floor(Date.now() / 1000);
      // Server chốt mốc vào trận ở `BeforePlunderTreasure` ⇒ chấp nhận cả hai đầu [t0, t1].
      const cand = [t0, t1].map((x) => clientPromise(ty, lv, Math.min(fullSecs, x - Number(t.create_time)), true));
      const af = await c.ask("AfterPlunderTreasure", [D(bf).sign, 1]);
      const b = await snap(c);
      const dPrimary = n(b.bag, ITEM[ty]) - n(a.bag, ITEM[ty]);
      const dStone = b.stone - a.stone;
      const dCandy = n(b.bag, CARD) - n(a.bag, CARD);
      const dTicket = n(b.bag, TICKET) - n(a.bag, TICKET);
      check(!af.error, "cướp thắng mỏ loại " + ty + " thành công " + JSON.stringify(af.error || ""));
      check(cand.some((w) => w.primary === dPrimary),
        "cướp loại " + ty + ": item " + ITEM[ty] + " +" + dPrimary + ", hứa " + cand[0].primary);
      check(b.lv === a.lv && b.exp === a.exp, "cướp loại " + ty + ": không cộng exp đội");
      check(cand.some((w) => w.stone === dStone), "cướp loại " + ty + ": KC +" + dStone + ", màn hình hiện " + cand[0].stone);
      check(dCandy === wantCandy && Number(D(af).tg_num) === wantCandy,
        "cướp loại " + ty + ": Kẹo +" + dCandy + ", tg_num " + D(af).tg_num + ", hứa " + wantCandy);
      check(dTicket === wantTicket && Number(D(af).tickets) === wantTicket,
        "cướp loại " + ty + ": Thẻ Càn Quét +" + dTicket + ", hứa " + wantTicket + " (= floor(" + wantCandy + "/2))");
      // #166: `items` của reply là ĐỒ VẼ Ở Ô QUÀ màn thắng — client đưa thẳng items vào
      // fightEnd.setDrop (FightScene.js:1124-1127) và vẽ theo BẢNG SỐ HIỆU BOXDROPTYPE
      // (FightEndDropBoxItem.js:22-65, ConfigBoxDrop.js:7-16): 1 vật phẩm, 4 VÀNG, 5 KC. Vì vậy items
      // chỉ được chứa type 1/5 (KC trước đây là 4 ⇒ hiện ô VÀNG) và tổng theo item_id phải bằng đúng
      // delta túi/KC, nếu không ô quà vẽ số khác số đã trao.
      const rep = D(af).items || [];
      const sumItems = {};
      for (const x of rep) sumItems[Number(x.item_id)] = (sumItems[Number(x.item_id)] || 0) + Number(x.amount || 0);
      check(rep.length > 0 && rep.every((x) => Number(x.type) === 1 || Number(x.type) === 5),
        "cướp loại " + ty + ": mọi items có type ∈ {1,5} = BOXDROPTYPE (nhận được " + JSON.stringify(rep.map((x) => Number(x.type))) + ")");
      check((sumItems[Number(ITEM[ty])] || 0) === dPrimary && (sumItems[0] || 0) === dStone
        && (sumItems[CARD] || 0) === dCandy && (sumItems[TICKET] || 0) === dTicket,
        "cướp loại " + ty + ": tổng items theo item_id = delta túi/KC " + JSON.stringify(sumItems));
      plunderTotals[10210] += dCandy; plunderTotals[40010] += dTicket;
      done[ty] = true;
    }
    check(done[2] && done[3], "đã cướp đủ cả 2 loại mỏ");

    // Cướp THUA: không nhận gì (vàng/KC/Kẹo/Thẻ đứng yên), vẫn mất 1 lượt.
    const lose = D(await c.ask("SearchTreasure", [])).treasure || {};
    const l0 = await snap(c);
    const lbl = await c.ask("BeforePlunderTreasure", [lose.player_id, lose.id, String(heroes[0]), ""]);
    const laf = await c.ask("AfterPlunderTreasure", [D(lbl).sign, 0]);
    const l1 = await snap(c);
    check(!laf.error && Number(D(laf).tg_num) === 0 && (D(laf).items || []).length === 0,
      "cướp thua: reply rỗng (tg_num 0, items 0)");
    check(l1.gold === l0.gold && l1.stone === l0.stone && n(l1.bag, CARD) === n(l0.bag, CARD) && n(l1.bag, TICKET) === n(l0.bag, TICKET),
      "cướp thua: không nhận vàng/KC/Kẹo/Thẻ Càn Quét");

    // persist ghi SAU khi trả lời: chờ hàng đợi ghi xong rồi mới đọc ledger.
    await sleep(1200);
    const pRows = await pg("SELECT ref_id, sum(delta)::int AS d FROM ledger WHERE character_id = $1 AND cmd = 'AfterPlunderTreasure' AND kind = 'item' GROUP BY ref_id", [cid]);
    const pLed = {}; for (const r of pRows) pLed[Number(r.ref_id)] = r.d;
    check(pLed[10210] === plunderTotals[10210] && pLed[40010] === plunderTotals[40010] && plunderTotals[40010] > 0,
      "ledger cướp có 10210 (" + pLed[10210] + ") và 40010 (" + pLed[40010] + ") đúng số đã trao");
    c.close();

    // Đối chứng âm: code cũ (ghim commit trước sửa) không trao item ở Cảng/Rừng.
    const old = execFileSync("git", ["show", "2a4831fb:work/server/mineral_state.js"], { cwd: ROOT, encoding: "utf8" });
    check(/return null;\s*\}\s*\n*\s*\/\/ Một lệnh của A/.test(old) && !/10020|60010/.test(old), "đối chứng âm: payPrimary cũ không có 10020/60010, Rừng trả null");
    check(!/10210|40010|ticketsOf/.test(old), "đối chứng âm: mineral_state cũ không có Kẹo 10210 / Thẻ 40010 / ticketsOf");
    const oldModes = execFileSync("git", ["show", "2a4831fb:work/server/handlers/zz_modes.js"], { cwd: ROOT, encoding: "utf8" });
    check(/item_id: 40010, amount: got\.cards/.test(oldModes) && /const secs = Number\(t\.plunder_time\) - Number\(t\.create_time\);\s*const got = MINERAL\.yieldOf\(t\.types, t\.player_lv, secs, true\)/.test(oldModes),
      "đối chứng âm: code cũ trao 40010 thay cho Kẹo và tính cướp theo cả 4 giờ");
    check(!/ticketsOf|MINERAL\.CANDY_ITEM/.test(oldModes), "đối chứng âm: handler cũ không trao Kẹo/Thẻ Càn Quét theo luật mới (test này sẽ FAIL trên code cũ)");
    // #166: gốc lỗi — items của AfterPlunderTreasure dùng NUMBERING ActiveItem (3 vàng / 4 KC), client
    // vẽ ô quà theo BOXDROPTYPE (4 VÀNG / 5 KC) ⇒ KC hiện thành vàng, vàng Làng hiện thành ninja.
    check(/items\.push\(\{ type: 4, item_id: 0, amount: got\.stone \}\)/.test(oldModes) && /if \(primary\) items\.push\(primary\)/.test(oldModes),
      "đối chứng âm: code cũ đẩy KC type 4 (=VÀNG trong BOXDROPTYPE) và đẩy cả primary Làng type 3 (=ninja) vào items");
    const nowModes = require("fs").readFileSync(path.join(ROOT, "server/handlers/zz_modes.js"), "utf8");
    check(/if \(primary && Number\(primary\.type\) === 1\)/.test(nowModes) && /items\.push\(\{ type: 5, item_id: 0, amount: got\.stone \}\)/.test(nowModes)
      && !/items\.push\(\{ type: 3,/.test(nowModes),
      "AfterPlunderTreasure: KC vào items là type 5, vàng Làng KHÔNG vào items (chỉ còn `gold`)");
  } catch (e) {
    fail += 1; console.log("FAIL  ngoại lệ: " + (e && e.stack || e));
  } finally {
    // Harness.finish() in tổng + thoát theo H.fail nên phải chuyển kết quả sang, nếu không test luôn xanh.
    H.pass = pass; H.fail = fail; H.failures = [];
    await H.finish();
  }
})();
