// "Tiền & Thể lực": add/subtract gold, diamond, stamina, VIP level and character level.
// Every change is a delta typed by the GM, kept as one transaction: characters row + one ledger row
// per changed field (source='admin') + admin_audit_log (before/after + the mandatory reason) +
// pg_notify so an online player gets PlayerAttr pushed right away.
const { pool, tx } = require("../lib/db");
const { writeAudit, writeLedger, notify } = require("../lib/audit");
const { httpError, qText, qInt, bodyInt, bodyText } = require("../lib/http");
const { characterView } = require("../lib/character-view");
const { LEVEL_MAX, VIP_MAX, SP_MAX, findRef, query, itemTypes, KIND_LABEL, PAGE_SIZE } = require("../lib/catalog");
const { decide } = require("../lib/online");
// J78 (#154): luật chọn bản bí kíp được BỚT (chưa khảm, ưu tiên lv thấp) — dùng CHUNG với server
// (`server/secrets_store.js`) để console kiểm trước và game áp sau không lệch nhau.
const SECRETS = require("../../server/secrets_store");
// T14b/#130: tên đăng nhập còn ký tự vô hình hiển thị dạng đọc được ở MỌI danh sách của console.
const accountName = require("../lib/account-name");
// #160: điểm kỹ năng nằm trong `characters.data.misc.skillPts` (không phải cột) — hình dạng mặc định
// và luật cộng/bớt dùng CHUNG với game server (`server/skill_points.js`).
const SKILL = require("../../server/skill_points");
// J286: bảng chung id ĐỘNG (khung 901..999 / avatar 9001..9004) — cùng nguồn với game server + client.
const LB_IDS = require("../../server/lb_ids");

const AMOUNT_MAX = 1e12; // sentinel against a typo (a trillion gold), not a game rule

// T31 (#176): buff HÀNG LOẠT chạy NHIỀU lần trên CÙNG một nhân vật (adjust + grantBag) và yêu cầu mỗi
// nhân vật đúng MỘT transaction. `ctx.bulkClient` do admin/api/bulk.js đưa vào ⇒ dùng lại transaction đó;
// không có ⇒ tự mở transaction như mọi route cũ. Nhờ vậy bulk đi ĐÚNG đường adjust/grantBag hiện có,
// không chép lại luật online/offline, ledger hay audit.
function withDb(ctx, fn) {
  if (ctx && ctx.bulkClient) return fn(ctx.bulkClient);
  return tx(fn);
}

// column in characters | ledger kind | label used in messages and the audit diff.
// `misc` = giá trị nằm trong `characters.data` chứ không phải một cột (điểm kỹ năng, #160): khoá
// `misc.skillPts.left`; luật đọc/ghi ở server/skill_points.js để game và console không lệch.
const FIELDS = [
  { key: "gold", column: "gold", kind: "gold", label: "Vàng", min: 0, max: AMOUNT_MAX },
  { key: "stone", column: "stone", kind: "stone", label: "Kim cương", min: 0, max: AMOUNT_MAX },
  { key: "sp", column: "sp", kind: "sp", label: "Thể lực", min: 0, max: SP_MAX },
  { key: "vip", column: "vip_lv", kind: "vip_lv", label: "VIP", min: 0, max: VIP_MAX },
  { key: "level", column: "level", kind: "team_lv", label: "Cấp", min: 1, max: LEVEL_MAX },
  // Trần ở đây là sentinel chống gõ nhầm, KHÔNG phải trần game: điểm vượt trần hồi tự động vẫn hợp lệ
  // (`skill_points.MAX_SENTINEL`), và cộng/trừ cùng đi qua một hàm của game với nhân vật online.
  { key: "skill", column: null, misc: "skillPts", kind: "skill_point", label: "Điểm kỹ năng", min: 0, max: SKILL.MAX_SENTINEL },
];

async function search(ctx) {
  const q = qText(ctx.query, "q").slice(0, 80);
  const serverId = qInt(ctx.query, "server_id", 0);
  const limit = Math.min(Math.max(qInt(ctx.query, "limit", 20), 1), 100);
  const { rows } = await pool.query(
    `SELECT c.id, c.account_id, c.server_id, s.name AS server_name, c.name, c.level, c.vip_lv,
            c.gold, c.stone, c.sp, c.last_seen_at, a.username
       FROM characters c
       JOIN servers s ON s.id = c.server_id
       JOIN accounts a ON a.id = c.account_id
      WHERE ($1 = '' OR c.name ILIKE $2 OR c.id::text = $1 OR a.username::text COLLATE "default" ILIKE $2)
        AND ($3 = 0 OR c.server_id = $3)
      ORDER BY c.id DESC
      LIMIT $4`,
    [q, "%" + q + "%", serverId, limit]
  );
  return {
    query: q,
    characters: rows.map((r) => ({
      id: Number(r.id), account_id: Number(r.account_id), username: r.username,
      username_display: accountName.display(r.username),
      server_id: Number(r.server_id), server_name: r.server_name, name: r.name,
      level: Number(r.level), vip_lv: Number(r.vip_lv),
      gold: Number(r.gold), stone: Number(r.stone), sp: Number(r.sp), last_seen_at: r.last_seen_at,
    })),
  };
}

async function detail(ctx) {
  const id = Number(ctx.params[0]);
  // `characterView` đã trả cờ `online` bằng đúng luật dùng chung (lib/character-view.js → decide()).
  const view = await characterView(pool, id);
  if (!view) throw httpError(404, "Không tìm thấy nhân vật");
  return { character: view, limits: { level: LEVEL_MAX, vip: VIP_MAX, sp: SP_MAX, skill: SKILL.MAX_SENTINEL } };
}

async function adjust(ctx) {
  const id = Number(ctx.params[0]);
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");

  const deltas = {};
  for (const f of FIELDS) deltas[f.key] = bodyInt(ctx.body, f.key, AMOUNT_MAX);
  if (!FIELDS.some((f) => deltas[f.key] !== 0)) throw httpError(400, "Chưa nhập thay đổi nào");

  return withDb(ctx, async (client) => {
    // Khoá dòng TRƯỚC khi đọc số dư: mọi phép trừ đều kiểm "không được âm" trên giá trị đã khoá,
    // trong cùng transaction với UPDATE + ledger + audit.
    const { rows } = await client.query(
      `SELECT id, account_id, server_id, name, level, vip_lv, gold, stone, sp, data, online_at, last_seen_at
         FROM characters WHERE id = $1 FOR UPDATE`,
      [id]
    );
    if (!rows.length) throw httpError(404, "Không tìm thấy nhân vật");
    const cur = rows[0];
    // Nhân vật còn phiên chơi thì KHÔNG được ghi thẳng bảng characters: lệnh kế tiếp của người chơi
    // (T5b ghi state RAM xuống DB) sẽ ghi đè. Xem "Hợp đồng với game server" trong báo cáo T7a.
    const { online } = decide(cur);
    const before = {};
    const after = {};
    const changes = [];
    for (const f of FIELDS) {
      // `misc` = giá trị trong characters.data (điểm kỹ năng): đọc đúng hình dạng pts() của game,
      // chưa có thì lấy giá trị mặc định — không coi là 0.
      const was = f.misc ? SKILL.leftOf(cur.data, cur.vip_lv, 0) : Number(cur[f.column]);
      before[f.key] = was;
      const now = was + deltas[f.key];
      if (deltas[f.key] !== 0) {
        if (now < f.min) throw httpError(400, f.label + " sau khi trừ không được nhỏ hơn " + f.min + " (hiện " + was + ")");
        if (now > f.max) throw httpError(400, f.label + " sau khi cộng vượt mức tối đa " + f.max + " (hiện " + was + ")");
      }
      after[f.key] = now;
      if (now !== was) changes.push({ key: f.key, kind: f.kind, label: f.label, delta: deltas[f.key], before: was, after: now });
    }

    // Audit trước để lấy audit_id: cả ledger lẫn payload cho game đều mang id này để lần vết.
    const audit = await writeAudit(client, {
      adminId: ctx.admin.id, ip: ctx.ip, action: "character_adjust", targetType: "character",
      targetId: id, before: pick(before, changes), after: pick(after, changes), reason,
    });

    if (!online) {
      // Offline: không có phiên nào trong RAM nên ghi thẳng DB + ledger (before/after lấy từ dòng
      // đã khoá ở trên, nên chắc chắn khớp).
      const cols = [];
      const vals = [];
      for (const ch of changes) {
        const f = FIELDS.find((x) => x.key === ch.key);
        if (f.misc) {
          // Điểm kỹ năng không phải cột: ghi cả `characters.data` (misc.skillPts.left) trong CÙNG câu
          // UPDATE ⇒ cùng transaction với ledger + audit, và không đụng phần misc khác.
          cols.push("data = $" + (vals.length + 2) + "::jsonb");
          vals.push(JSON.stringify(withSkillPoints(cur.data, ch.after, cur.vip_lv)));
        } else {
          cols.push(f.column + " = $" + (vals.length + 2));
          vals.push(ch.after);
        }
      }
      await client.query(
        "UPDATE characters SET " + cols.join(", ") + " WHERE id = $1",
        [id].concat(vals)
      );
      for (const ch of changes) {
        const row = await writeLedger(client, {
          characterId: id, cmd: "admin_adjust", kind: ch.kind, delta: ch.delta,
          before: ch.before, after: ch.after, source: "admin", adminId: ctx.admin.id,
          params: { reason, field: ch.key, audit_id: audit.id, mode: "direct" },
        });
        ch.ledger_id = row.id;
      }
    } else {
      // Online: chỉ ghi hàng đợi. Game server áp delta vào state RAM, tự ghi DB + ledger
      // (source='admin', admin_id, params.audit_id) rồi đánh dấu dòng này applied/rejected —
      // nhờ vậy không có chuyện ghi đè lẫn nhau. Ledger ở đây do game ghi, admin không ghi.
      for (const ch of changes) {
        const row = await client.query(
          `INSERT INTO admin_pending_changes (character_id, kind, delta, reason, audit_id, admin_id)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [id, ch.kind, ch.delta, reason, audit.id, ctx.admin.id]
        );
        ch.pending_id = Number(row.rows[0].id);
      }
    }

    // Delta đầy đủ cho game server: ai đổi, đổi cái gì, bao nhiêu, vì sao, ứng với dòng audit nào.
    await notify(client, {
      type: "character_delta",
      character_id: id, account_id: Number(cur.account_id), server_id: Number(cur.server_id),
      mode: online ? "queued" : "direct",
      audit_id: audit.id, admin_id: ctx.admin.id, reason,
      changes: changes.map((c) => ({
        kind: c.kind, ref_id: null, delta: c.delta, pending_id: c.pending_id || null,
      })),
    });

    return {
      mode: online ? "queued" : "direct",
      character: {
        id, name: cur.name, account_id: Number(cur.account_id), server_id: Number(cur.server_id),
        level: after.level, vip_lv: after.vip, gold: after.gold, stone: after.stone, sp: after.sp,
        skill_pts: after.skill,
      },
      changes, audit,
    };
  });
}

// Thay đổi đã xếp hàng cho nhân vật đang online (bảng admin_pending_changes): admin xem được cái gì
// đang chờ game áp dụng / đã áp / bị từ chối, kèm dòng audit tương ứng.
async function pending(ctx) {
  const characterId = qInt(ctx.query, "character_id", 0);
  const status = qText(ctx.query, "status").slice(0, 12);
  const limit = Math.min(Math.max(qInt(ctx.query, "limit", 50), 1), 200);
  const { rows } = await pool.query(
    `SELECT p.id, p.character_id, c.name AS character_name, a.username, c.server_id, p.kind, p.ref_id,
            p.delta, p.status, p.reason, p.audit_id, p.admin_id, u.username AS admin_username,
            p.created_at, p.applied_at, p.error
       FROM admin_pending_changes p
       JOIN characters c ON c.id = p.character_id
       LEFT JOIN accounts a ON a.id = c.account_id
       LEFT JOIN admin_users u ON u.id = p.admin_id
      WHERE ($1 = 0 OR p.character_id = $1)
        AND ($2 = '' OR p.status = $2)
      ORDER BY p.id DESC
      LIMIT $3`,
    [characterId, status, limit]
  );
  return {
    rows: rows.map((r) => ({
      id: Number(r.id), character_id: Number(r.character_id), character_name: r.character_name,
      username: r.username, server_id: Number(r.server_id), kind: r.kind, ref_id: r.ref_id,
      delta: Number(r.delta), status: r.status, reason: r.reason, audit_id: Number(r.audit_id),
      admin_id: r.admin_id === null ? null : Number(r.admin_id), admin_username: r.admin_username,
      created_at: r.created_at, applied_at: r.applied_at, error: r.error,
    })),
  };
}

// #160: đặt điểm kỹ năng vào bản sao `characters.data`. Nhân vật chưa có `misc.skillPts` thì dựng
// đúng hình dạng mặc định của `pts()` (left = trần theo VIP, last = bây giờ) rồi đặt left mới; các
// khoá misc khác giữ nguyên.
function withSkillPoints(data, left, vip) {
  const next = Object.assign({}, data || {});
  const misc = Object.assign({}, next.misc || {});
  const fallback = SKILL.defaultPts({ vip_lv: vip }, 0);
  const cur = misc.skillPts && typeof misc.skillPts === "object" ? misc.skillPts : fallback;
  misc.skillPts = { left: Number(left), last: Number(cur.last) > 0 ? Number(cur.last) : fallback.last };
  next.misc = misc;
  return next;
}

// The audit diff only lists the fields that actually moved (no noise from untouched columns).
function pick(obj, changes) {
  const out = {};
  for (const ch of changes) out[ch.key] = obj[ch.key];
  return out;
}

// ---------- Thêm / bớt đồ & ninja (trang Tài khoản) ----------
// Luôn đi qua hàng đợi admin_pending_changes: game áp bằng đúng hàm của nó (túi, push, ledger) —
// online thì ngay (NOTIFY), offline thì lúc người chơi đăng nhập lần tới. Admin không tự ghi bảng đồ.
const BAG_KINDS = {
  item: { label: KIND_LABEL.item, max: 1e6 },
  equip: { label: KIND_LABEL.equip, max: 1e5 },
  tool: { label: KIND_LABEL.tool, max: 1e5 },
  hero: { label: KIND_LABEL.hero, max: 1 },
  // J78 (#154): Bí kíp Học viện = `equip.type = 2`, game giữ ở `misc.secrets` (mỗi bản một dòng),
  // KHÔNG ở túi `character_equips`. Trần 1000 bản mỗi lần (luật chủ game).
  secret: { label: KIND_LABEL.secret, max: 1000 },
  // T50: Ngọc (đá) = `equip.type = 3`, cùng kho `misc.secrets` như bí kíp Học viện (màn Ngọc đọc
  // `gamePlayer.tactics`). Đi TRỌN đường `secret` (pending/ledger/audit đều kind 'secret').
  gem: { label: KIND_LABEL.gem, max: 1000 },
};

// Ô chọn của form "Thêm / bớt đồ & ninja" — cùng một luật với ô chọn ở Hộp thư/Giftcode/Chu kỳ
// (work/admin/lib/catalog.js): tìm không dấu + hoa/thường, trả theo TRANG (offset/limit/total) nên GM
// tải hết được cả 588 vật phẩm, lọc thêm theo item_type; mỗi dòng có nhãn loại.
function catalog(ctx) {
  const kind = qText(ctx.query, "kind") || "item";
  if (!BAG_KINDS[kind]) throw httpError(400, "Loại không hợp lệ");
  const out = query(kind, {
    q: qText(ctx.query, "q"),
    type: qText(ctx.query, "type"),
    offset: qInt(ctx.query, "offset", 0),
    limit: qInt(ctx.query, "limit", PAGE_SIZE),
  });
  return {
    kind, label: KIND_LABEL[kind], rows: out.rows, total: out.total, offset: out.offset,
    limit: out.limit, hasMore: out.hasMore,
    types: kind === "item" ? itemTypes : [],     // ô "Loại" chỉ có nghĩa với bảng item
  };
}

// ---- #149: modal "Thêm / bớt đồ & ninja" chọn NHIỀU mục cùng lúc ----
// Body: { reason, items: [{ kind, ref_id, delta }, ...] } — API MỘT MỤC cũ ({kind, ref_id, delta}) vẫn
// chạy y như trước (được gói thành mảng 1 phần tử).
// TOÀN BỘ nằm trong MỘT transaction: một mục sai (id lạ, bớt quá số đang có) ⇒ không áp mục nào và câu
// lỗi nói rõ mục thứ mấy. Nhân vật offline ⇒ ghi thẳng DB + ledger source='admin' + admin_audit_log
// từng mục; online ⇒ admin_pending_changes + NOTIFY, mỗi mục MỘT dòng (đúng luật lib/online.js).
const BAG_MAX_ITEMS = 50;

// Đọc số lượng HIỆN CÓ trong DB của từng mục (bảng riêng của item/equip/hero, `data.tools` cho bí kíp).
async function bagAmounts(client, characterId, list) {
  const dataRow = await client.query("SELECT data FROM characters WHERE id = $1", [characterId]);
  const d = (dataRow.rows[0] && dataRow.rows[0].data) || {};
  const tools = d.tools || {};
  const want = { item: [], equip: [], tool: [], hero: [], secret: [] };
  for (const it of list) want[it.kind].push(it.refId);
  const items = want.item.length
    ? (await client.query("SELECT item_id, amount FROM character_items WHERE character_id = $1 AND item_id = ANY($2::int[])",
        [characterId, want.item])).rows
    : [];
  const equips = want.equip.length
    ? (await client.query("SELECT equip_id, amount FROM character_equips WHERE character_id = $1 AND equip_id = ANY($2::int[])",
        [characterId, want.equip])).rows
    : [];
  const heroes = want.hero.length
    ? (await client.query("SELECT hero_id FROM character_heroes WHERE character_id = $1 AND hero_id = ANY($2::int[])",
        [characterId, want.hero])).rows
    : [];
  const out = new Map();
  for (const r of items) out.set("item:" + Number(r.item_id), Number(r.amount) || 0);
  for (const r of equips) out.set("equip:" + Number(r.equip_id), Number(r.amount) || 0);
  for (const id of want.tool) out.set("tool:" + id, Number(tools[id]) || 0);
  for (const r of heroes) out.set("hero:" + Number(r.hero_id), 1);
  // J78: bí kíp Học viện đếm theo `data.misc.secrets` (mỗi bản một dòng) — tổng số bản của equip đó,
  // và số bản BỚT ĐƯỢC (chưa khảm) để câu lỗi bớt-quá nói đúng số còn bớt được.
  const secrets = (d.misc && Array.isArray(d.misc.secrets)) ? d.misc.secrets : [];
  const secretsOf = (refId) => secrets.filter((r) => Number(r.equip_id) === Number(refId));
  for (const id of want.secret) out.set("secret:" + id, secretsOf(id).length);
  return {
    now: (it) => out.get(it.kind + ":" + it.refId) || 0,
    removable: (it) => SECRETS.removable(secrets, it.refId, 1e9).available,
    data: d,
  };
}

// Nhân vật OFFLINE: ghi từng mục vào đúng bảng mà game đọc (character_items/character_equips/
// character_heroes/data.tools). Hero cần nguyên dạng `newHero` của game (state.js) — không chép luật.
async function bagWriteOffline(client, characterId, list, data) {
  const state = list.some((it) => it.kind === "hero") ? require("../../server/state") : null;
  const tools = Object.assign({}, data.tools || {});
  let toolsChanged = false;
  // J78: bí kíp Học viện — ghi đúng dạng `state.js` addSecret vào `characters.data.misc.secrets`:
  // mỗi bản MỘT dòng {id,lv,exp,pos,status,hero_id,equip_id}, id lấy từ `misc.secretSeq.next` và luôn
  // lớn hơn mọi id đang có (không đụng/không trùng id cũ). Bớt thì xoá đúng bản chưa khảm do
  // `SECRETS.removable` chọn (đã kiểm đủ số lượng trước đó).
  const misc = Object.assign({}, data.misc || {});
  let secrets = Array.isArray(misc.secrets) ? misc.secrets.slice() : [];
  let secretsChanged = false;
  let seq = Object.assign({ next: 1 }, misc.secretSeq || {});
  let next = Math.max(Number(seq.next) || 1, secrets.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1);
  for (const it of list) {
    if (it.kind === "item" || it.kind === "equip") {
      const table = it.kind === "item" ? "character_items" : "character_equips";
      const col = it.kind === "item" ? "item_id" : "equip_id";
      if (it.after <= 0) await client.query("DELETE FROM " + table + " WHERE character_id = $1 AND " + col + " = $2", [characterId, it.refId]);
      else await client.query(
        "INSERT INTO " + table + " (character_id, " + col + ", amount) VALUES ($1, $2, $3) " +
        "ON CONFLICT (character_id, " + col + ") DO UPDATE SET amount = EXCLUDED.amount",
        [characterId, it.refId, it.after]);
    } else if (it.kind === "tool") {
      tools[it.refId] = it.after;
      toolsChanged = true;
    } else if (it.kind === "secret") {
      const delta = Number(it.delta) || 0;
      if (delta > 0) {
        for (let k = 0; k < delta; k += 1) {
          secrets.push({ id: next, equip_id: Number(it.refId), lv: 1, exp: 0, pos: 0, status: 0, hero_id: 0 });
          next += 1;
        }
      } else if (delta < 0) {
        const pick = SECRETS.removable(secrets, it.refId, -delta);
        if (pick.short) {
          throw httpError(400, "Bí kíp #" + it.refId + " chỉ còn " + pick.available + " bản chưa khảm, không bớt được " + (-delta));
        }
        it.secret_ids = pick.ids;
        secrets = secrets.filter((r) => !pick.ids.includes(Number(r.id)));
      }
      seq = Object.assign({}, seq, { next });
      secretsChanged = true;
    } else if (it.kind === "hero" && it.after > 0) {
      const qs = state.heroQualities[it.refId] || [1];
      const hero = state.newHero(it.refId, 1, Math.min.apply(null, qs));
      await client.query(
        "INSERT INTO character_heroes (character_id, hero_id, data) VALUES ($1, $2, $3) " +
        "ON CONFLICT (character_id, hero_id) DO NOTHING",
        [characterId, it.refId, JSON.stringify(hero)]);
    }
  }
  if (toolsChanged) {
    await client.query("UPDATE characters SET data = jsonb_set(COALESCE(data, '{}'::jsonb), '{tools}', $2::jsonb, true) WHERE id = $1",
      [characterId, JSON.stringify(tools)]);
  }
  if (secretsChanged) {
    misc.secrets = secrets;
    misc.secretSeq = seq;
    await client.query("UPDATE characters SET data = jsonb_set(COALESCE(data, '{}'::jsonb), '{misc}', $2::jsonb, true) WHERE id = $1",
      [characterId, JSON.stringify(misc)]);
  }
}

// J286: id động đã sở hữu chưa — khung ở `misc.framesOwned` (J283), avatar ở `misc.headsOwned`.
function dynOwned(data, id) {
  const key = LB_IDS.ownedKey(id);
  if (!key) return false;
  const list = ((data && data.misc) || {})[key];
  return Array.isArray(list) && list.indexOf(Number(id)) >= 0;
}
// J286: ghi quyền sở hữu VĨNH VIỄN khi nhân vật OFFLINE (online thì game tự ghi lúc áp hàng đợi).
// Đọc lại `data` trong cùng transaction để không đè mất phần `misc` vừa ghi ở trên (bí kíp/ngọc).
async function writeOwned(client, characterId, id) {
  const key = LB_IDS.ownedKey(id);
  const r = await client.query("SELECT data FROM characters WHERE id = $1", [characterId]);
  const data = (r.rows[0] && r.rows[0].data) || {};
  const misc = Object.assign({}, data.misc || {});
  const list = Array.isArray(misc[key]) ? misc[key].slice() : [];
  if (list.indexOf(Number(id)) < 0) list.push(Number(id));
  misc[key] = list;
  await client.query("UPDATE characters SET data = jsonb_set(COALESCE(data, '{}'::jsonb), '{misc}', $2::jsonb, true) WHERE id = $1",
    [characterId, JSON.stringify(misc)]);
}

async function grantBag(ctx) {
  const id = Number(ctx.params[0]);
  const reason = bodyText(ctx.body, "reason", 300);
  if (reason.length < 3) throw httpError(400, "Bắt buộc nhập lý do (ít nhất 3 ký tự)");

  // Một mục (API cũ) hoặc nhiều mục (body.items) — cùng một đường xử lý.
  // `legacy` = gọi kiểu MỘT mục: giữ NGUYÊN đường xếp hàng `admin_pending_changes` như trước #149
  // (kể cả nhân vật offline — body.change của API cũ luôn có pending_id, tests/t7c_bag.js đọc field
  // này). Chỉ body.items mới ghi thẳng khi offline.
  const legacy = !Array.isArray(ctx.body && ctx.body.items);
  const raw = legacy
    ? [{ kind: bodyText(ctx.body, "kind", 10), ref_id: bodyInt(ctx.body, "ref_id", 1e9), delta: bodyInt(ctx.body, "delta", 1e9) }]
    : ctx.body.items;
  if (!raw.length) throw httpError(400, "Chưa chọn món nào");
  if (raw.length > BAG_MAX_ITEMS) throw httpError(400, "Chọn tối đa " + BAG_MAX_ITEMS + " mục một lần");

  // Bước 1 — kiểm hình dạng từng mục (loại, id trong config, số lượng). Sai ở đâu báo đúng mục đó.
  const list = raw.map((r, i) => {
    const no = "Mục " + (i + 1) + ": ";
    let kind = String((r && r.kind) || "");
    if (!BAG_KINDS[kind]) throw httpError(400, no + "loại không hợp lệ (item | equip | tool | hero | secret | gem)");
    const refId = Number(r.ref_id);
    // T50: chọn id NGỌC ở loại "Trang bị" ⇒ tự chuyển sang loại Ngọc (túi trang bị không hiện ở màn Ngọc).
    if (kind === "equip" && SECRETS.isGem(refId)) kind = "gem";
    const conf = BAG_KINDS[kind];
    if (!Number.isInteger(refId) || !refId) throw httpError(400, no + "chưa chọn id " + conf.label.toLowerCase());
    const ref = findRef(kind, refId);
    if (!ref) throw httpError(400, no + conf.label + " #" + refId + " không có trong config game");
    let delta = Number(r.delta);
    if (!delta) throw httpError(400, no + "chưa nhập số lượng");
    // J286: id ĐỘNG (khung 901..999 / avatar 9001..9004) KHÔNG phải vật phẩm ConfigData ⇒ tặng nó = mở
    // quyền sở hữu VĨNH VIỄN (misc.framesOwned / misc.headsOwned), không có "số lượng" và không bớt được.
    const dyn = kind === "item" ? LB_IDS.cfg(refId) : null;
    if (dyn && delta < 0) {
      throw httpError(400, no + LB_IDS.title(refId) + " (#" + refId + ") là " + LB_IDS.label(refId) + " — chỉ TẶNG được, không bớt");
    }
    if (dyn) delta = 1;   // số lượng >1 coi như 1: thứ được mở là QUYỀN dùng, không phải số món
    if (kind === "hero" && delta !== 1) throw httpError(400, no + "Ninja chỉ thêm được 1 (không bớt ninja — làm hỏng đội hình)");
    if (Math.abs(delta) > conf.max) throw httpError(400, no + "số lượng vượt mức " + conf.max);
    delta = delta | 0;
    // `gem` chỉ là nhãn nhập liệu: từ đây xử lý y hệt `secret`.
    return { no: i + 1, kind: kind === "gem" ? "secret" : kind, refId, delta, ref, dyn, label: conf.label };
  });
  // Cùng (kind, ref) xuất hiện 2 lần: gộp lại để không ghi 2 dòng ledger cho một món.
  const merged = [];
  for (const it of list) {
    const same = merged.find((x) => x.kind === it.kind && x.refId === it.refId);
    if (same) { same.delta += it.delta; same.nos.push(it.no); }
    else merged.push(Object.assign({}, it, { nos: [it.no] }));
  }
  // J286: mục ĐỘNG tách riêng ngay từ đây — mọi phép kiểm/ghi túi bên dưới chỉ thấy vật phẩm thật.
  const bagList = merged.filter((it) => !it.dyn);
  const dynList = merged.filter((it) => it.dyn);
  for (const it of dynList) it.delta = 1;   // chọn 2 lần cùng một id vẫn chỉ mở MỘT quyền
  // J112: NGỌC (`equip.type = 3`) KHÔNG nằm trong túi `character_equips` — client đọc ngọc từ
  // `gamePlayer.tactics` (`Tactic.getAllGems`, `Tactic.js:287-305`), kho đó chỉ nạp bằng `Secret`/
  // `GetSecrets`. Vì vậy GM thêm/bớt mục "Trang bị" là NGỌC phải đi đường bản ghi `misc.secrets` như
  // bí kíp (J78), không ghi vào bảng túi.
  for (const it of merged) {
    if (!it.delta) throw httpError(400, "Mục " + it.nos.join("/") + ": tổng thay đổi bằng 0");
    if (Math.abs(it.delta) > BAG_KINDS[it.kind].max) throw httpError(400, "Mục " + it.nos.join("/") + ": tổng số lượng vượt mức " + BAG_KINDS[it.kind].max);
  }

  return withDb(ctx, async (client) => {
    const { rows } = await client.query(
      "SELECT id, account_id, server_id, name, online_at, last_seen_at FROM characters WHERE id = $1 FOR UPDATE", [id]);
    if (!rows.length) throw httpError(404, "Không tìm thấy nhân vật");
    const cur = rows[0];
    const { online } = decide(cur);

    // Bước 2 — kiểm số lượng đang có (đọc trong CÙNG transaction đã khoá dòng characters). Sai một mục
    // là ném lỗi ⇒ rollback, KHÔNG mục nào được áp (kể cả những mục đã kiểm xong trước đó).
    // RIÊNG đường MỘT mục cũ (legacy) KHÔNG kiểm trước: nó xếp hàng rồi để hàm của game từ chối (hàng
    // đợi thành `rejected`, túi không đổi) — đúng như trước #149.
    const amount = await bagAmounts(client, id, bagList);
    for (const it of bagList) {
      const before = amount.now(it);
      it.before = before;
      it.after = before + it.delta;
      if (legacy) continue;
      const tag = "Mục " + it.nos.join("/") + " (" + it.label + " #" + it.refId + " " + it.ref.name + "): ";
      if (it.after < 0) throw httpError(400, tag + "bớt " + (-it.delta) + " nhưng chỉ còn " + before);
      // J78: bí kíp đang khảm KHÔNG bớt được — số bớt được là số bản chưa khảm, không phải tổng.
      if (it.kind === "secret" && it.delta < 0) {
        const canRemove = amount.removable(it);
        if (canRemove < -it.delta) {
          throw httpError(400, tag + "bớt " + (-it.delta) + " nhưng chỉ còn " + canRemove + " bản chưa khảm (tổng " + before + " bản)");
        }
      }
      if (it.kind === "hero" && before > 0) throw httpError(400, tag + "nhân vật đã có ninja này");
      if (it.after > BAG_KINDS[it.kind].max) throw httpError(400, tag + "vượt mức " + BAG_KINDS[it.kind].max);
    }

    // Offline: body.items ghi thẳng DB; gọi MỘT mục (API cũ) vẫn xếp hàng "áp lúc Login" như trước.
    if (!online && !legacy && bagList.length) await bagWriteOffline(client, id, bagList, amount.data);

    // J286: mục ĐỘNG — "đang có" nghĩa là id đã nằm trong misc.framesOwned/headsOwned (không phải túi).
    for (const it of dynList) {
      it.before = dynOwned(amount.data, it.refId) ? 1 : 0;
      it.after = 1;
      it.already = it.before === 1;
    }

    const changes = [];
    const audits = [];
    for (const it of bagList) {
      // Mỗi mục MỘT dòng audit (+ một dòng ledger khi nhân vật offline).
      const audit = await writeAudit(client, {
        adminId: ctx.admin.id, ip: ctx.ip, action: "character_bag", targetType: "character", targetId: id,
        before: { kind: it.kind, ref_id: it.refId, name: it.ref.name, amount: it.before },
        after: { kind: it.kind, ref_id: it.refId, name: it.ref.name, amount: it.after, delta: it.delta },
        reason,
      });
      const ch = {
        kind: it.kind, label: it.label, ref_id: it.refId, name: it.ref.name, delta: it.delta,
        before: it.before, after: it.after, audit_id: audit.id,
      };
      if (online || legacy) {
        const ins = await client.query(
          `INSERT INTO admin_pending_changes (character_id, kind, ref_id, delta, reason, audit_id, admin_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
          [id, it.kind, it.refId, it.delta, reason, audit.id, ctx.admin.id]);
        ch.pending_id = Number(ins.rows[0].id);
      } else {
        // J78: với bí kíp Học viện, ledger không tự có từ persist (misc.secrets ngoài diff) — dòng
        // ở đây là bản ghi TƯỜNG MINH: before/after = số bản của equip đó, params.removed = id các bản
        // đã xoá (đủ để truy ngược), admin_audit_log phía trên giữ before/after + lý do.
        const params = { reason, audit_id: audit.id, mode: "direct" };
        if (it.kind === "secret") params.secret_ids = it.secret_ids || [];
        const row = await writeLedger(client, {
          characterId: id, cmd: "admin_bag", kind: it.kind, refId: it.refId, delta: it.delta,
          before: it.before, after: it.after, source: "admin", adminId: ctx.admin.id,
          params,
        });
        ch.ledger_id = row.id;
      }
      audits.push(audit);
      changes.push(ch);
    }

    // J286: mục ĐỘNG — KHÔNG ghi bảng túi. Online: xếp hàng `item` như mọi món, game áp bằng
    // `state.addItem` (đã chuyển id động sang ownDynamic ⇒ misc.framesOwned/misc.headsOwned + đẩy
    // PlayerAttr). Offline: ghi thẳng `characters.data.misc` để lần đăng nhập kế tiếp đã có quyền.
    for (const it of dynList) {
      const audit = await writeAudit(client, {
        adminId: ctx.admin.id, ip: ctx.ip, action: "character_bag", targetType: "character", targetId: id,
        before: { kind: it.kind, ref_id: it.refId, name: it.ref.name, amount: it.before },
        after: { kind: it.kind, ref_id: it.refId, name: it.ref.name, amount: it.after, delta: 1, dyn: true },
        reason,
      });
      const ch = {
        kind: it.kind, label: it.label, ref_id: it.refId, name: it.ref.name, delta: 1,
        before: it.before, after: it.after, audit_id: audit.id, dyn: true,
      };
      if (it.already) {
        // Đã sở hữu: tặng lại là no-op (không xếp hàng, không ghi thêm dòng nào) — chỉ còn dòng audit.
        ch.already = true;
      } else if (online || legacy) {
        const ins = await client.query(
          `INSERT INTO admin_pending_changes (character_id, kind, ref_id, delta, reason, audit_id, admin_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
          [id, it.kind, it.refId, 1, reason, audit.id, ctx.admin.id]);
        ch.pending_id = Number(ins.rows[0].id);
      } else {
        await writeOwned(client, id, it.refId);
        const row = await writeLedger(client, {
          characterId: id, cmd: "admin_bag", kind: "item", refId: it.refId, delta: 1,
          before: 0, after: 1, source: "admin", adminId: ctx.admin.id,
          params: { reason, audit_id: audit.id, mode: "direct", dyn: true },
        });
        ch.ledger_id = row.id;
      }
      audits.push(audit);
      changes.push(ch);
    }

    await notify(client, {
      type: "character_delta", character_id: id, account_id: Number(cur.account_id), server_id: Number(cur.server_id),
      mode: online ? "queued" : "on-login", audit_id: audits[0].id, admin_id: ctx.admin.id, reason,
      changes: changes.map((c) => ({ kind: c.kind, ref_id: c.ref_id, delta: c.delta, pending_id: c.pending_id || null })),
    });

    return {
      mode: online ? "queued" : "on-login",
      character: { id, name: cur.name, online },
      changes,
      audits,
      change: changes[0],           // API một mục cũ vẫn đọc được `change`
      audit: audits[0],
    };
  });
}

module.exports = { search, detail, adjust, pending, catalog, grantBag, FIELDS, AMOUNT_MAX, BAG_KINDS };
