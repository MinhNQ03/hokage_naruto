// J361 — chốt kỳ BXH Nạp + Lực chiến cho nhân vật hạng 1 ⇒ thư quà trong HỘP THƯ client ⇒ Nhận ⇒ túi/KC tăng.
//   node work/tools/click/scenarios/t361_lb_mail.js --slot 30 --shots work/tools/reports/T361
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");
const fixture = require("../fixture");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (c, sql, p) => lib.dbSql(c, sql, p) || [];

(async () => {
  const { opt } = common.args();
  const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 30));
  const shots = path.resolve(opt("shots", path.join(lib.DIR, "shots", String(c.slot))));
  require("fs").mkdirSync(shots, { recursive: true });
  const result = new lib.Result("t361_lb_mail");
  const acc = await fixture.build({ slot: c.slot, out: path.join(shots, "acc.json"), lv: 40, gold: 100000, stone: 1000, vip: 0, guide: "done" });
  const id = acc.character_id;
  for (let i = 0; i < 80; i += 1) { const r0 = q(c, "SELECT online_at FROM characters WHERE id=$1", [id])[0] || {}; if (r0.online_at == null) break; await sleep(200); }
  await sleep(500);
  const WK = 7 * 86400, now = Math.floor(Date.now() / 1000) + Number(opt("k", 3)) * WK;   // --k: kỳ ảo chưa chốt lần nào
  // hạng 1 Nạp (sổ nạp $) + hạng 1 Lực chiến (cột đệm power_top5); các nhân vật khác thấp hơn
  q(c, "UPDATE characters SET power_top5 = 1 WHERE id <> $1", [id]);
  q(c, "UPDATE characters SET power_top5 = 900000000, data = jsonb_set(data, '{misc,recharge}', COALESCE(data#>'{misc,recharge}','{}'::jsonb) || $2::jsonb, true) WHERE id = $1",
    [id, JSON.stringify({ log: [{ t: now, usd: 99999 }] })]);
  const chk = q(c, "SELECT power_top5, data#>'{misc,recharge,log}' AS l FROM characters WHERE id=$1", [id])[0];
  console.log("INFO seed", JSON.stringify(chk));
  const tick = async (s) => { const r = await lib.getJson("http://127.0.0.1:" + c.mock + "/__tick?now=" + s); await sleep(1500); return r; };
  await tick(now); await tick(now + WK + 3600);
  const ms = q(c, "SELECT id, params->>'kind' AS kind, attachments FROM mail WHERE character_id=$1 AND params->>'kind' LIKE 'lb_reward_%' ORDER BY id", [id]);
  console.log("INFO mail", JSON.stringify(ms));
  result.check("DB có 2 thư quà món (nap_items + pow_items) + 2 thư khung/avatar", ms.length >= 4 && ms.filter((m) => /_items_/.test(m.kind)).length >= 2, ms.map((m) => m.kind).join(","));
  const home = await openMod.ensureHome(c, acc, {});
  result.check("đăng nhập vào làng", home.ok, home.why || "");
  await openMod.open(c, "mail", {});
  await sleep(1500);
  await lib.shot(c, path.join(shots, "lb_mail_list.png"));
  const snap = () => ({
    mq: Number((q(c, "SELECT COALESCE(sum(amount),0)::int AS n FROM character_items WHERE character_id=$1 AND item_id=10040", [id])[0] || {}).n),
    ck: Number((q(c, "SELECT COALESCE(sum(amount),0)::int AS n FROM character_items WHERE character_id=$1 AND item_id=10430", [id])[0] || {}).n),
    bk: Number((q(c, "SELECT COALESCE((data->'tools'->>'100201')::int,0) AS n FROM characters WHERE id=$1", [id])[0] || {}).n),
    kc: 0,
    secret: JSON.stringify(q(c, "SELECT data#>'{secrets}' AS s FROM characters WHERE id=$1", [id])[0] || {}).length,
  });
  const s0 = snap(); s0.kc = await common.hudNumber(c, ...common.HUD_STONE);
  const seen = [];
  let skip = 0, claims = 0;
  for (let round = 0; round < 10 && claims < 2; round += 1) {
    if (round > 0) { await openMod.open(c, "home", {}); await openMod.open(c, "mail", {}); await sleep(1500); }
    const rows = (await lib.findNodes(c, "Thông tin hệ thống")).filter((n) => n.type === "label" && n.y > 130 && n.y < 560).sort((a, b) => a.y - b.y);
    if (skip >= rows.length) break;
    await act.click(c, "", { at: [rows[skip].x, rows[skip].y], wait: 1500 });
    const labs = await common.labels(c);
    const i0 = labs.findIndex((t) => /Đính kèm/.test(t));
    if (i0 < 0) { await act.click(c, "OK", { wait: 800 }); skip += 1; continue; }
    const body = labs.slice(Math.max(0, i0 - 3)).join(" | ");
    console.log("POPUP#" + claims, body.slice(0, 300));
    await lib.shot(c, path.join(shots, "lb_mail_popup_" + claims + ".png"));
    seen.push(body);
    await act.click(c, "Nhận", { wait: 2500 });
    claims += 1;
    await lib.shot(c, path.join(shots, "lb_mail_claimed_" + claims + ".png"));
  }
  await sleep(4000);
  await lib.shot(c, path.join(shots, "lb_mail_after.png"));
  await openMod.open(c, "home", {}); await sleep(1500);
  const s1 = snap(); s1.kc = await common.hudNumber(c, ...common.HUD_STONE);
  console.log("SNAP", JSON.stringify(s0), JSON.stringify(s1));
  const all = seen.join(" || ");
  result.check("popup thư Nạp hiện ×40 ×150 ×50000 ×1", /×40/.test(all) && /×150/.test(all) && /×50000|50,000|×50K/.test(all), all.slice(0, 200));
  result.check("popup thư Lực chiến hiện ×80 ×15 ×30000", /×80/.test(all) && /×15\b/.test(all) && /×30000|30,000/.test(all));
  result.check("Mật Quyển 10040 +55 (40+15)", s1.mq - s0.mq === 55, s0.mq + "->" + s1.mq);
  result.check("Chìa vàng 10430 +230 (150+80)", s1.ck - s0.ck === 230, s0.ck + "->" + s1.ck);
  result.check("KC +80000 (50000+30000)", s1.kc - s0.kc === 80000, s0.kc + "->" + s1.kc);
  result.check("Bí kíp 100201 +1 (tools)", s1.bk - s0.bk === 1, JSON.stringify([s0.bk, s1.bk, s0.secret, s1.secret]));
  const probs = await common.problems(c);
  result.check("không lỗi JS/listener", probs.length === 0, probs.slice(0, 3).join("|"));
  process.exit(result.summary().fail ? 1 : 0);
})().catch((e) => { console.error("LỖI: " + (e && e.stack || e)); process.exit(1); });
