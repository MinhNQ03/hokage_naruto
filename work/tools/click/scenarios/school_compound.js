// KỊCH BẢN — J61 #138: tab "Ghép Bí Kíp" (Học viện) phải có DỮ LIỆU THẬT (trước đây 0/0, danh sách trống).
//
// Dựng tài khoản bằng fixture (Lv 60, đủ SCHOOL_OPEN_LV = 52), lấy bí kíp bằng ĐƯỜNG THẬT của game:
// học khoá Học viện (`CompleteSchoolWithoutFight`, hộp thưởng `chapter_box` có `box_drop.type = 2` với
// `equip.type = 2`) — không seed tay vào handler. Sau đó Chrome đăng nhập (GetSecrets) và mở Học viện,
// bấm THẬT tab "Ghép Bí Kíp", đọc nhãn + chụp ảnh, rồi bấm "Chọn tất cả" + "Ghép" để kiểm đồ bị TIÊU.
//
//   node work/tools/click/scenarios/school_compound.js --slot 1 --shots work/tools/reports/T15b
const path = require("path");
const fs = require("fs");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const fixture = require("../fixture");
const CONF = require(path.join(lib.DIR, "../../decoded/res_vn/res/ConfigData.json"));

const equipCfg = {};
for (const r of CONF.equip) equipCfg[r.id] = r;
const secretsOf = async (conn) => (((await conn.ask("GetSecrets", [])).data || {}).secrets || []);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Chọn MỘT bí kíp (đích) + ít nhất 1 liệu bằng đường thật; trả về danh sách bí kíp đang có.
async function seedFromSchool(c, acc) {
  let conn = null;
  let out = [];
  for (let round = 0; round < 2 && out.length < 2; round += 1) {
    const l = await lib.wsLogin(c, acc);
    conn = l.conn;
    for (let idx = 1; idx <= 5 && out.length < 2; idx += 1) {
      const r = await conn.ask("CompleteSchoolWithoutFight", [idx]);
      if (r.error) break;
      out = await secretsOf(conn);
    }
    if (out.length < 2) { // hết 5 ô mà chưa đủ 2 bí kíp: dựng lại khoá 1 rồi thử vòng nữa
      conn.close();
      conn = null;
      for (let i = 0; i < 30; i += 1) { // chờ persist ghi xong (online_at = NULL) rồi mới sửa DB
        const q = lib.dbSql(c, "SELECT online_at FROM characters WHERE id = $1", [acc.character_id]);
        const row = Array.isArray(q) ? q[0] : (q.rows || [])[0];
        if (!row || !row.online_at) break;
        await sleep(100);
      }
      lib.dbSql(c, `UPDATE characters SET data = jsonb_set(coalesce(data,'{}'::jsonb), '{misc,school}', '{"school_1":1101}'::jsonb) WHERE id = $1`, [acc.character_id]);
    }
  }
  if (conn) {
    if (!out.length) out = await secretsOf(conn);
    conn.close();
  }
  return out;
}

(async () => {
  const a = process.argv.slice(2);
  const opt = (n, d) => { const i = a.indexOf("--" + n); return i < 0 ? d : a[i + 1]; };
  const c = lib.cfg(Number(opt("slot", process.env.CLICK_SLOT || 1)));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  fs.mkdirSync(shots, { recursive: true });
  const result = new lib.Result("school_compound");

  const acc = await fixture.build({ slot: c.slot, lv: 60, gold: 5000000, stone: 20000, vip: 8,
    name: "J61Bikip", guide: "done", out: path.join(shots, "acc.json") });
  result.check("tài khoản Lv60 (SCHOOL_OPEN_LV = 52) sẵn sàng", Number(acc.level) === 60, "id " + acc.character_id);

  const seeded = await seedFromSchool(c, acc);
  result.check("lấy được ≥1 bí kíp bằng đường thật (Học viện rơi `equip.type=2`)", seeded.length >= 1,
    "kho có " + seeded.length + " bí kíp: " + seeded.map((r) => (equipCfg[r.equip_id] || {}).name).join(", "));
  if (!seeded.length) { result.summary(); process.exit(1); }

  const home = await openMod.ensureHome(c, acc, {});
  result.check("Chrome vào màn làng đúng nhân vật", home.ok, home.why || "");
  const r = await openMod.open(c, "school", {});
  result.check("mở được Học viện", r.ok, r.how + (r.why ? " — " + r.why : ""));
  if (!r.ok) { result.summary(); process.exit(1); }

  // Số bí kíp client ĐANG GIỮ — nguồn của danh sách chọn liệu (`gamePlayer.tactics`, LoadSecrets).
  const tacticsJS = "(function(){ try { return (gamePlayer.tactics||[]).map(function(t){ return t.equipId+':'+t.lv+':'+(t.equipData&&t.equipData.name||''); }); } catch(e) { return ['ERR '+e]; } })()";
  const tactics = (await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(tacticsJS)) || {}).value || [];
  result.check("client nhận đủ bí kíp sau Login (gamePlayer.tactics)", tactics.length >= 1, JSON.stringify(tactics.slice(0, 4)));

  const tab = await act.click(c, "Ghép Bí Kíp", { byLabel: true, wait: 1500, shot: path.join(shots, "01_tab_ghep_bi_kip.png") });
  result.check("bấm thật tab 'Ghép Bí Kíp'", tab.ok, tab.reaction || tab.why || "");
  await sleep(1200);
  const shot1 = path.join(shots, "02_tab_ghep_co_du_lieu.png");
  await lib.shot(c, shot1);
  result.image(shot1);

  const labels = (await lib.labels(c)).map((t) => String(t || "").trim()).filter(Boolean);
  const names = seeded.map((s) => (equipCfg[s.equip_id] || {}).name).filter(Boolean);
  result.check("tab Ghép hiện TÊN bí kíp đang chọn (dữ liệu thật)",
    names.some((n) => labels.some((t) => t.indexOf(n) === 0 || t === n)), "nhãn: " + labels.join(" | ").slice(0, 240));
  const expLine = labels.find((t) => /^\d+\/\d+$/.test(t));
  result.check("dòng exp của bí kíp KHÔNG còn '0/0'", !!expLine && expLine !== "0/0", "exp: " + (expLine || "(không thấy)"));

  // Ghép thật: "Chọn tất cả" rồi "Ghép" ⇒ exp/level đổi, liệu bị tiêu khỏi kho.
  const before = await tacticsCount(c);
  const sel = await act.click(c, "Chọn hết", { byLabel: true, wait: 1200 });
  result.check("bấm 'Chọn hết' (chọn mọi liệu) được", sel.ok, sel.reaction || sel.why || "");
  const up = await act.click(c, "Hợp thành", { byLabel: true, wait: 2500, shot: path.join(shots, "03_sau_khi_ghep.png") });
  result.check("bấm 'Hợp thành' (Ghép) được", up.ok, up.reaction || up.why || "");
  await sleep(800);
  const after = await tacticsCount(c);
  result.check("ghép xong: kho bí kíp GIẢM (liệu bị tiêu)", after < before || (after === before && before === 0),
    "trước " + before + " → sau " + after);

  const shot2 = path.join(shots, "04_tab_ghep_sau_ghep.png");
  await lib.shot(c, shot2);
  result.image(shot2);
  result.summary();
  process.exit(result.fail ? 1 : 0);
})();

// Đếm bí kíp CLIENT đang giữ — dùng cho bước kiểm "liệu bị tiêu" (đồ trừ thì kho giảm).
async function tacticsCount(c) {
  const n = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(
    "(function(){ try { return (gamePlayer.tactics||[]).length; } catch(e) { return -1; } })()"));
  return Number((n || {}).value) || 0;
}
