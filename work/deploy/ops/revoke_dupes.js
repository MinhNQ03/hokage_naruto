#!/usr/bin/env node
// T262 — thu hồi phần đồ NHÂN BẢN của MỘT nhân vật, KHÔNG xoá nhân vật/đồ hợp lệ. Mặc định --dry-run.
//   node revoke_dupes.js --char 29 [--cmd FiveStar,Xxx] tool:150007:12 item:10020:5 ... [--apply]
// Mỗi mục `kind:id:số_lượng` (kind = tool|item|equip, bỏ kind = tool). Chỉ trừ khi CHỨNG MINH được:
//   proof = max(0, đang giữ - tổng ledger)  +  tổng ledger delta>0 của các lệnh trong --cmd (lệnh bạn xác định là lỗi)
//   số trừ <= proof và <= số đang giữ (không bao giờ âm). Không chứng minh được ⇒ TỪ CHỐI cả lô, không đụng gì.
// Từ chối nếu nhân vật đang online (online_at hoặc last_seen_at < 10 phút). --apply: sao lưu JSON trước (--backup-dir),
// trừ trong 1 transaction + ghi 1 dòng ledger (cmd revoke_dupes, source admin). Kết nối: biến PG* / db.env như game;
// --schema NAME để chạy trên schema test (test dùng PGDATABASE=ninja_test).
const fs = require("fs");
const path = require("path");
const { Client } = require(path.join(__dirname, "../../server/node_modules/pg"));
const dbcfg = require(path.join(__dirname, "../../server/db/config")).cfg;

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : undefined; };
const APPLY = args.includes("--apply");
const charId = Number(opt("char"));
const cmds = String(opt("cmd") || "").split(",").map((s) => s.trim()).filter(Boolean);
const flagVals = new Set(["--char", "--cmd", "--schema", "--backup-dir"].map((f) => args.indexOf(f) + 1).filter((i) => i > 0));
const specs = args.filter((a, i) => !a.startsWith("--") && !flagVals.has(i)).map((s) => {
  const p = s.split(":"); const kind = p.length === 3 ? p[0] : "tool";
  const [id, qty] = p.length === 3 ? [p[1], p[2]] : [p[0], p[1]];
  return { kind, id: Number(id), qty: Number(qty), raw: s };
});
const die = (m) => { console.error("TỪ CHỐI: " + m); process.exit(2); };

(async () => {
  if (!Number.isInteger(charId) || charId <= 0) die("thiếu --char <id>");
  if (!specs.length) die("thiếu danh sách kind:id:số_lượng");
  for (const s of specs) if (!["tool", "item", "equip"].includes(s.kind) || !Number.isInteger(s.id) || !Number.isInteger(s.qty) || s.qty <= 0) die("mục sai: " + s.raw);
  const c = new Client({ host: dbcfg.PGHOST || "127.0.0.1", port: Number(dbcfg.PGPORT) || 5432, database: dbcfg.PGDATABASE || "ninja", user: dbcfg.PGUSER || "ninja", password: dbcfg.PGPASSWORD,
    options: opt("schema") ? "-c search_path=" + opt("schema").replace(/[^a-z0-9_]/gi, "") + ",public" : dbcfg.PGOPTIONS || undefined });
  await c.connect();
  try {
    await c.query("BEGIN");
    const ch = (await c.query("SELECT id, name, data, online_at, last_seen_at, (online_at IS NOT NULL OR last_seen_at > now() - interval '10 minutes') AS live FROM characters WHERE id = $1 FOR UPDATE", [charId])).rows[0];
    if (!ch) die("không có nhân vật " + charId);
    if (ch.live) die("nhân vật " + ch.name + " đang online/vừa online (online_at=" + ch.online_at + ", last_seen_at=" + ch.last_seen_at + "); chờ offline > 10 phút");
    const held = async (s) => s.kind === "tool" ? Number((ch.data.tools || {})[s.id]) || 0
      : Number((await c.query("SELECT amount FROM " + (s.kind === "item" ? "character_items WHERE item_id" : "character_equips WHERE equip_id") + " = $1 AND character_id = $2", [s.id, charId])).rows[0]?.amount) || 0;
    const plan = [];
    for (const s of specs) {
      const have = await held(s);
      const net = Number((await c.query("SELECT COALESCE(SUM(delta),0) n FROM ledger WHERE character_id=$1 AND kind=$2 AND ref_id=$3", [charId, s.kind, s.id])).rows[0].n);
      const bad = cmds.length ? Number((await c.query("SELECT COALESCE(SUM(delta),0) n FROM ledger WHERE character_id=$1 AND kind=$2 AND ref_id=$3 AND delta>0 AND cmd = ANY($4)", [charId, s.kind, s.id, cmds])).rows[0].n) : 0;
      const done = -Number((await c.query("SELECT COALESCE(SUM(delta),0) n FROM ledger WHERE character_id=$1 AND kind=$2 AND ref_id=$3 AND cmd='revoke_dupes'", [charId, s.kind, s.id])).rows[0].n);
      const proof = Math.max(0, Math.max(0, have - net) + bad - done); // đã thu hồi lần trước thì không tính lại
      const line = s.kind + ":" + s.id + " giữ=" + have + " ledger=" + net + " dư-so-ledger=" + Math.max(0, have - net) + " từ-lệnh-lỗi=" + bad + " đã-thu-hồi=" + done + " ⇒ chứng minh=" + proof + " · yêu cầu trừ " + s.qty;
      if (s.qty > have) die(line + " — trừ quá số đang giữ");
      if (s.qty > proof) die(line + " — không chứng minh được phần dư (cần ≤ " + proof + ")");
      plan.push({ s, have, line });
    }
    console.log((APPLY ? "APPLY" : "DRY-RUN") + " nhân vật " + ch.id + " " + ch.name);
    plan.forEach((p) => console.log("  " + p.line + " ⇒ còn " + (p.have - p.s.qty)));
    if (!APPLY) { await c.query("ROLLBACK"); console.log("(dry-run: chưa ghi gì; thêm --apply để trừ)"); return; }
    const dir = opt("backup-dir") || "."; fs.mkdirSync(dir, { recursive: true });
    const snap = { character: ch, items: (await c.query("SELECT * FROM character_items WHERE character_id=$1", [charId])).rows, equips: (await c.query("SELECT * FROM character_equips WHERE character_id=$1", [charId])).rows,
      heroes: (await c.query("SELECT * FROM character_heroes WHERE character_id=$1", [charId])).rows };
    const bf = path.join(dir, "backup_char" + charId + "_" + Date.now() + ".json");
    fs.writeFileSync(bf, JSON.stringify(snap, null, 1)); console.log("sao lưu: " + bf);
    for (const { s, have } of plan) {
      const after = have - s.qty;
      if (s.kind === "tool") await c.query("UPDATE characters SET data = jsonb_set(data, ARRAY['tools', $2::text], to_jsonb($3::int), true) WHERE id = $1", [charId, s.id, after]);
      else await c.query("UPDATE " + (s.kind === "item" ? "character_items SET amount = $3 WHERE item_id" : "character_equips SET amount = $3 WHERE equip_id") + " = $2 AND character_id = $1", [charId, s.id, after]);
      await c.query("INSERT INTO ledger (character_id, cmd, kind, ref_id, delta, before, after, source, params) VALUES ($1,'revoke_dupes',$2,$3,$4,$5,$6,'admin',$7::jsonb)", [charId, s.kind, s.id, -s.qty, have, after, JSON.stringify({ T: "T262", cmds })]);
    }
    await c.query("COMMIT"); console.log("XONG: đã trừ " + plan.length + " mục; nhân vật KHÔNG bị xoá.");
  } catch (e) { try { await c.query("ROLLBACK"); } catch (x) { /* đã đóng */ } throw e; } finally { await c.end(); }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
