// T12p — kiểm rương mốc sao của chương bằng CLICK THẬT trên client (bug #123).
//
//   node work/tools/t12p_click.js prep        dựng tài khoản: chương 4 đủ 72 sao (3 độ khó × 8 ải × 3 sao)
//                                             rồi in tài khoản/mật khẩu ra reports/T12p/click_acc.json
//   node work/tools/t12p_click.js click <tag> đăng nhập bằng click, mở Cốt Truyện → chương 4 → bấm rương
//                                             mốc 72 sao, chụp ảnh `reports/T12p/click_<tag>_*.png`
//
// Chỉ dùng /ui, /click, /key, /type, /shot của player.js (work/tools/player.js, cổng của job) — không gọi
// JS của game để hành động. Dựng số sao thì đánh ải THẬT qua WS (BeforeFight/AfterFight), không ghi DB.
const path = require("path");
const http = require("http");
const fs = require("fs");
const { execFileSync } = require("child_process");
const WebSocket = require(path.join(__dirname, "../server/node_modules/ws"));
const CONF = require(path.join(__dirname, "../decoded/res_vn/res/ConfigData.json"));
const { makeNav, wait, openFromHome } = require("./screen_nav");

const MOCK_PORT = Number(process.env.MOCK_PORT || 0);
const PLAYER = String(process.env.PLAYER_PORT || 9346);
const OUT = path.join(__dirname, "reports", "T12p");
const ACC_FILE = path.join(OUT, "click_acc.json");
if (!MOCK_PORT) { console.error("cần MOCK_PORT (cổng mock của job)"); process.exit(2); }
if (!/_test$/.test(String(process.env.PGDATABASE || ""))) { console.error("cần PGDATABASE=*_test"); process.exit(2); }

// Chương 4 = 8 ải × 3 độ khó chính (Thường/Tinh Anh/Anh Hùng); id theo công thức của bản đồ:
// ải thuộc chương q (1..16) là id = mod*100 + 10q + 1 … + 8, mod = 500/510/520 (MapMain.updateStar: `id % mod`).
const CHAPTER = 4;
const PAGES = [
  { difficult: 1, mod: 500, label: "Thường" },
  { difficult: 2, mod: 510, label: "Tinh Anh" },
  { difficult: 3, mod: 520, label: "Anh Hùng" },
];
const stageIds = (p, chapter) => [1, 2, 3, 4, 5, 6, 7, 8].map((k) => p.mod * 100 + 10 * chapter + k);

const auth = (api, args) => new Promise((res) => {
  const r = http.request({ host: "127.0.0.1", port: MOCK_PORT, path: "/auth?api=" + api, method: "POST" }, (x) => {
    let d = ""; x.on("data", (c) => (d += c)); x.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
  });
  r.on("error", () => res(null));
  r.end(JSON.stringify(args));
});
const PUSH = ["PlayerAttr", "Item", "Equip", "Hero", "Hero2Soul", "NinjaTool", "Beast", "LanternInfo"];
const connect = () => new Promise((res) => {
  const ws = new WebSocket("ws://127.0.0.1:" + MOCK_PORT);
  let pending = null;
  ws.on("message", (m) => { const p = JSON.parse(m.toString()); if (PUSH.indexOf(p.func_name) >= 0) return; if (pending) { const f = pending; pending = null; f(p); } });
  ws.on("open", () => res({
    ws,
    ask: (fn, par) => new Promise((r2) => { const t = setTimeout(() => { pending = null; r2({ timeout: true }); }, 8000); pending = (p) => { clearTimeout(t); r2(p); }; ws.send(JSON.stringify({ func_name: fn, params: par })); }),
  }));
});
const D = (r) => (r && r.data) || {};
// Bỏ hậu tố tên làng ("S1 Làng Lá" → "S1") để so server.
const castN = (t) => String(t || "").split(" ")[0];
const errOf = (r) => (r && r.error) || null;

async function prep() {
  const stamp = Date.now();
  const user = "t12p_click_" + stamp, pw = "pw" + stamp;
  const up = await auth("signup", [user, pw]);
  if (!Array.isArray(up)) throw new Error("signup lỗi: " + JSON.stringify(up));
  const s = await connect();
  const login = await s.ask("Login", [up[0], up[1], 1]);
  if (errOf(login)) throw new Error("Login lỗi: " + JSON.stringify(errOf(login)));
  const me = Number(D(login).player_id);
  await s.ask("PlayerInfo", []);
  const heroIds = Object.keys(D(await s.ask("GetHeros", [])).heros || {}).join(",");
  // Cấp đội đủ ải chương 4 (lv_limit của ải cao nhất) — đường GM của console quản trị, như test WS.
  // Đánh TRỌN chương 1..4 (mọi độ khó) như người chơi thật: bản đồ chỉ mở trang của chương đã tới
  // (MapMain dựng trang theo tiến độ), nên chỉ cày chương 4 thì bản đồ không có trang chương 4.
  const chs = [];
  for (let q = 1; q <= CHAPTER; q += 1) chs.push(q);
  const lvNeed = Math.max.apply(null, PAGES.flatMap((p) => chs.flatMap((q) => stageIds(p, q).map((id) => Number((CONF.chapter.find((c) => Number(c.id) === id) || {}).lv_limit) || 0))));
  const adjust = require(path.join(__dirname, "../admin/api/adjust"));
  // GM "Tiền & Thể lực" cần một tài khoản quản trị trong schema của lần chạy (như tests/t11d_guild.js).
  execFileSync(process.execPath, [path.join(__dirname, "../admin/create_admin.js"), "t12p_owner_" + stamp, "owner"], {
    env: Object.assign({}, process.env, { ADMIN_PASSWORD: "t12p-owner-pass" }), encoding: "utf8", timeout: 60000,
  });
  const { Client: Pg } = require(path.join(__dirname, "../server/node_modules/pg"));
  const dbcfg = require(path.join(__dirname, "../server/db/config"));
  const sch = (String(process.env.PGOPTIONS || "").match(/search_path=([A-Za-z0-9_]+)/) || [])[1] || "public";
  const c = new Pg({ host: dbcfg.cfg.PGHOST || "127.0.0.1", port: Number(dbcfg.cfg.PGPORT) || 5432, database: dbcfg.cfg.PGDATABASE, user: dbcfg.cfg.PGUSER, password: dbcfg.cfg.PGPASSWORD, options: "-c search_path=" + sch + ",public" });
  await c.connect();
  let adminId;
  const rows = (await c.query("SELECT id FROM admin_users ORDER BY id LIMIT 1")).rows;
  adminId = rows.length ? Number(rows[0].id) : 0;
  await c.end();
  await adjust.adjust({ params: [me], body: { level: lvNeed - 1, sp: 60000, reason: "T12p: dựng cấp đội để chơi thử rương mốc sao chương 4" }, admin: { id: adminId }, ip: "127.0.0.1" });
  await wait(1200);
  const attr = D(await s.ask("PlayerInfo", [])).player_attr || {};
  let fought = 0;
  for (const p of PAGES) {
    for (const q of chs) for (const id of stageIds(p, q)) {
      const bf = await s.ask("BeforeFight", [id, p.difficult, heroIds]);
      if (errOf(bf)) throw new Error("BeforeFight " + id + " (độ khó " + p.difficult + "): " + JSON.stringify(errOf(bf)));
      const af = await s.ask("AfterFight", [D(bf).sign, 1, 3]);
      if (errOf(af)) throw new Error("AfterFight " + id + ": " + JSON.stringify(errOf(af)));
      fought += 1;
    }
  }
  // Kiểm lại bằng chính gói bản đồ dùng (ChapterInfo) — 24 ải × 3 sao.
  const ch = D(await s.ask("ChapterInfo", [])).chapters || {};
  const stars = PAGES.reduce((a, p) => a + stageIds(p, CHAPTER).reduce((b, id) => {
    const r = (ch[String(p.difficult)] || []).find((x) => Number(x.chapter_id) === id);
    return b + (r ? Number(r.star) || 0 : 0);
  }, 0), 0);
  const box = CONF.achievement.filter((r) => Number(r.target_type) === 8 && Number(r.target_quality) === CHAPTER)
    .sort((a, b) => Number(a.target_count) - Number(b.target_count))[3 - 1];
  // Rương mốc 72 sao (mốc cao nhất của chương) — đúng cái người dùng bấm.
  const box72 = CONF.achievement.find((r) => Number(r.target_type) === 8 && Number(r.target_quality) === CHAPTER && Number(r.target_count) === 72);
  // Hướng dẫn tân thủ đã xong (đúng lệnh client dùng khi đi hết hướng dẫn) để màn chơi thử mở thẳng vào làng.
  await s.ask("SetLastGuide", [999]);
  s.ws.close();
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(ACC_FILE, JSON.stringify({ user, pass: pw, server: 1, chapter: CHAPTER, stars, box72: Number(box72.id), level: Number(attr.team_lv) }, null, 2));
  console.log("PASS  dựng tài khoản " + user + ": cấp đội " + attr.team_lv + ", chương " + CHAPTER + " = " + stars +
    " sao (" + fought + " ải), rương mốc 72 sao = " + box72.id);
  if (stars !== 72) { console.log("FAIL  số sao của chương " + CHAPTER + " phải là 72, đang " + stars); process.exit(1); }
  process.exit(0);
}

async function click(tag) {
  const acc = JSON.parse(fs.readFileSync(ACC_FILE, "utf8"));
  const nav = makeNav(PLAYER, OUT);
  await nav.get("/reload");
  await wait(3000);
  for (let i = 0; i < 90; i++) {
    const ui = await nav.ui().catch(() => []);
    if (ui.some((n) => n.type === "editbox")) break;
    await wait(2000);
  }
  await nav.hook();
  // Đăng nhập bằng click thật (ô tài khoản / mật khẩu / nút "Lập tức đăng nhập" / "Vào game").
  const boxes = (await nav.ui()).filter((n) => n.type === "editbox");
  if (boxes.length >= 2) {
    await nav.click(boxes[0].x, boxes[0].y);
    await nav.key("ctrl+a,Backspace");
    await nav.get("/type?text=" + encodeURIComponent(acc.user));
    await nav.click(boxes[1].x, boxes[1].y);
    await nav.key("ctrl+a,Backspace");
    await nav.get("/type?text=" + encodeURIComponent(acc.pass));
    await wait(400);
    let sent = false;
    for (let i = 0; i < 4 && !sent; i++) {
      const btn = (await nav.ui("Lập tức đăng nhập"))[0];
      if (!btn) break;
      await nav.click(btn.x, btn.y);
      await wait(3500);
      // Đã sang màn chọn server (có nhãn "Vào game" / "Server N") là đăng nhập xong.
      const all = await nav.ui();
      sent = all.some((n) => n.type === "label" && (n.text === "Vào game" || /^Server \d+/.test(n.text)));
    }
  }
  // Chọn ĐÚNG server của nhân vật: client đứng ở server đã chọn lần cuối (thường S3), nên phải bấm
  // "Đổi server" → chọn dòng "S<server> …" trong danh sách → "Vào game". Sai server ⇒ tài khoản có nhân
  // vật MỚI cấp 1 ở server đó và rơi vào trận hướng dẫn tân thủ (không phải lỗi #123).
  const serverLabels = (all) => all.filter((n) => n.type === "label" && /^S\d+ /.test(n.text || ""));
  const mineTxt = "S" + acc.server + " ";
  let entered = false;
  for (let i = 0; i < 24 && !entered; i++) {
    const all = await nav.ui();
    const go = all.find((n) => n.type === "label" && n.text === "Vào game");
    const change = all.find((n) => n.type === "label" && n.text === "Đổi server");
    const servers = serverLabels(all);
    const mine = servers.find((n) => String(n.text).indexOf(mineTxt) === 0);
    const listOpen = servers.filter((n) => castN(n.text) !== castN(mineTxt)).length > 0 && !!go && servers.length >= 2;
    if (listOpen && mine) { await nav.click(mine.x, mine.y); await wait(1800); continue; }
    if (listOpen) { console.log("      danh sách server: " + JSON.stringify(servers.map((n) => n.text))); await wait(1500); continue; }
    const cur = servers[0];   // ô server đang chọn ở thanh trên
    if (go && (!cur || String(cur.text).indexOf(mineTxt) === 0)) { await nav.click(go.x, go.y); await wait(9000); entered = true; break; }
    if (change) { await nav.click(change.x, change.y); await wait(1800); continue; }
    if (go) { await nav.click(go.x, go.y); await wait(9000); entered = true; break; }
    await wait(1500);
  }
  if (!entered) throw new Error("không vào được game (chọn server)");
  for (let i = 0; i < 24; i++) {
    if (await nav.atHome()) break;
    const skip = (await nav.ui("Bỏ qua"))[0] || (await nav.ui("OK"))[0] || (await nav.ui("Nhận"))[0];
    if (skip) await nav.click(skip.x, skip.y); else await nav.click(877, 533);
    await wait(2500);
  }
  // Intro/hướng dẫn còn sót: bấm "Bỏ qua" ở góc phải trên vài lần.
  for (let i = 0; i < 8 && !(await nav.atHome()); i++) {
    await nav.click(986, 38);
    await wait(1200);
  }
  if (!await nav.atHome()) throw new Error("không về được màn làng");
  await nav.shot("click_" + tag + "_0_lang.png");

  // Bản đồ: mở bằng nhãn toà nhà "Cốt Truyện" trên màn làng.
  const open = await openFromHome(nav, "Cốt Truyện");
  if (!open.ok) throw new Error("không mở được bản đồ: " + open.why);
  await wait(1500);
  await nav.shot("click_" + tag + "_1_band_o.png");

  // Sang chương 4: bản đồ là một PageView (mỗi chương một trang), mũi tên vàng hai bên chuyển trang
  // (MapMain.onPreMap/onNextMap). Trang đang mở đọc bằng GET chỉ-đọc /eval (tiêu đề chương là ảnh bitmap
  // nên /ui không đọc được chữ); đi bằng CLICK vào mũi tên, không gọi hàm của game.
  const PAGE_JS = `(function(){var res=-1;function walk(n){if(!n)return;if(n.getCurrentPageIndex&&typeof n.getCurrentPageIndex==="function"){try{res=n.getCurrentPageIndex();}catch(e){}}if(n.children)for(var i=0;i<n.children.length;i++)walk(n.children[i]);}walk(cc.director.getRunningScene());return res;})()`;
  const pageIdx = async () => Number(await nav.ev(PAGE_JS));
  let cur = await pageIdx();
  console.log("      trang bản đồ đang mở: chỉ số " + cur + " (chương " + (cur + 1) + ")");
  for (let i = 0; i < 20 && cur > acc.chapter - 1; i++) {
    await nav.click(100, 365);            // mũi tên trái = chương trước
    await wait(1400);
    cur = await pageIdx();
  }
  for (let i = 0; i < 20 && cur < acc.chapter - 1; i++) {
    await nav.click(975, 365);            // mũi tên phải = chương sau
    await wait(1400);
    cur = await pageIdx();
  }
  if (cur !== acc.chapter - 1) throw new Error("không sang được Chương " + acc.chapter + " (đang ở trang " + cur + ")");
  console.log("      đã ở Chương " + acc.chapter);
  await nav.shot("click_" + tag + "_2_chuong" + acc.chapter + ".png");
  // Rương mốc 72 sao: ba rương nằm trên thanh mốc sao ở đầu màn bản đồ (MapMain._btn_box01..03).
  const marks = (await nav.ui()).filter((n) => n.type === "label" && /^\d+$/.test(String(n.text || "")) && n.y === 167);
  console.log("      mốc sao trên màn: " + JSON.stringify(marks.map((n) => [n.text, n.x, n.y])));
  const top = marks.sort((a, b) => Number(a.text) - Number(b.text)).pop();
  const boxX = top ? top.x : 1030;
  await nav.click(boxX, 167);
  await wait(1800);
  await nav.shot("click_" + tag + "_3_ruong_mo.png");
  // Bấm "Nhận" trong hộp thoại rương.
  const get = (await nav.ui("Nhận")).find((n) => n.type === "label" && n.text === "Nhận");
  if (!get) throw new Error("không thấy nút nhận thưởng trong hộp thoại rương");
  const sendAt = (await nav.take()).cmds.length;
  await nav.click(get.x, get.y);
  await wait(2500);
  const after = await nav.take();
  console.log("      lệnh gửi khi bấm Nhận: " + JSON.stringify(after.cmds));
  console.log("      toast: " + JSON.stringify(after.toasts));
  await nav.shot("click_" + tag + "_4_sau_nhan.png");
  // Đóng hộp thoại rồi chụp màn bản đồ (KC/thẻ ninja trên HUD đổi ngay khi nhận được).
  await nav.click(775, 118);
  await wait(1200);
  await nav.shot("click_" + tag + "_5_band_o_sau.png");
  void sendAt;
  const st = await nav.ev("(function(){ return (window.gamePlayer&&gamePlayer.stone)||0; })()");
  console.log("      KC trên model client sau khi nhận: " + st);
  console.log("      toast cuối: " + JSON.stringify((await nav.take()).toasts));
  console.log("      màn hiện tại: " + (await nav.where()));
  process.exit(0);
}

const mode = process.argv[2];
(async () => {
  if (mode === "prep") await prep();
  else if (mode === "click") await click(process.argv[3] || "run");
  else { console.error("usage: node work/tools/t12p_click.js prep|click <tag>"); process.exit(2); }
})().catch((e) => { console.log("FAIL  " + ((e && e.message) || e)); process.exit(1); });
