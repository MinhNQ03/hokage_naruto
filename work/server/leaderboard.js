// J165 — BẢNG XẾP HẠNG ("BXH") dùng chung cho hai tab: NẠP và LỰC CHIẾN.
//
// ★ Vì sao phải có bộ đệm trong DB (luật LAG):
//   Mở bảng xếp hạng mà tính chiến lực cho MỌI nhân vật của server thì mỗi lần mở là N lần đọc
//   hero + bí kíp + ngọc ⇒ server đứng (đúng lỗi ★LAG đã gặp). Ở đây chiến lực được tính MỘT LẦN
//   lúc LƯU nhân vật (db/persist.js `write`, cùng transaction với UPDATE characters) và ghi vào
//   cột `characters.power_top5`; mở bảng chỉ còn 1 câu ORDER BY trên cột đã đánh index.
//   Dòng cũ chưa có bộ đệm (migration 019 thêm cột ⇒ mọi dòng cũ là NULL) được tính bù theo lô lúc
//   tiến trình khởi động + ngay trước lần đọc đầu tiên của server đó, KHÔNG chặn Login.
//
// ★ NGUỒN SỐ CỦA TỪNG BẢNG (không tự chế luật):
//   · BXH NẠP = TỔNG $ đã nạp của nhân vật = tổng sổ `misc.recharge.log` [{t,usd}] — đúng nguồn
//     `recharge_gifts.rechargeUsdOf` (work/server/recharge_gifts.js:88) mà sự kiện "tổng nạp" dùng;
//     sổ này do đường nạp thật ghi (work/admin/api/recharge.js:267-296, T82): online thì xếp hàng
//     delta `recharge`, offline thì UPDATE thẳng characters.data. Vì đường offline ghi thẳng DB mà
//     KHÔNG đi qua state RAM, câu SQL của bảng nạp lấy `GREATEST(cột đệm, tổng sổ jsonb)` — cột đệm
//     chỉ để đọc nhanh, sổ mới là nguồn đúng.
//     Chỉ lấy người có tổng > 0 (người chưa nạp không có hạng), cùng `server_id`.
//   · BXH LỰC CHIẾN = TỔNG chiến lực 5 ninja MẠNH NHẤT của nhân vật. 5 = số ô đội hình nhiều nhất
//     (battle slots). Chiến lực 1 ninja = `hero_snapshot.power` (work/server/hero_snapshot.js:148) —
//     ĐÚNG công thức client `Hero.getPower` (work/client/src/baseModel/Hero.js:666) và là số server đã
//     dùng cho thẻ đội thủ đấu trường (work/server/arena_ladder.js:297 `teamPower`). Lý do chọn:
//       (a) ai cũng có (không phụ thuộc mở khoá đấu trường như hạng đấu trường),
//       (b) không phụ thuộc thẻ đội thủ đã lưu (thẻ cũ có thể lệch),
//       (c) không thưởng cho việc ôm nhiều ninja yếu ⇒ lấy 5 con mạnh nhất chứ không lấy tổng tất cả.
//     Ảnh chụp ninja lấy đúng đường của đội thủ: `hero_snapshot.snapshot` + duyên
//     (`state.withFriendship`, xem `snapshotTeam` hero_snapshot.js:214) + bí kíp/ngọc của chủ
//     (`misc.secrets`).
//
// ★ Bộ đệm KẾT QUẢ trong RAM: 60 s/server/tab. Trúng bộ đệm ⇒ KHÔNG truy vấn DB (0 câu), nên
//   mở bảng không tạo tải; hạng của chính mình nằm sẵn trong bảng hạng đã tính lúc làm mới.
const { pool } = require("./db/config");
const S = require("./state");
const SNAP = require("./hero_snapshot");
// J290: kỳ của BXH (chu kỳ tunable lb_reward.cycle, cắt 00:00 VN) — dùng CHUNG với lb_reward khi chốt quà.
const PERIOD = require("./lb_period");
const TUNE = require("./tunables");
const RECHARGE = require("./recharge_gifts");

const TOP_N = 50;
const TEAM_SIZE = 5;                 // số ô đội hình nhiều nhất = 5 ninja mạnh nhất
const CACHE_MS = 60000;              // 60 s/server/tab
const BACKFILL_BATCH = 200;          // số nhân vật tính bù mỗi lô
const TABS = ["recharge", "power"];

// Chữ giải thích in ở thanh đáy màn hình — client hiển thị nguyên văn (server-driven, KHÔNG cần sửa client).
// J290: tab Nạp đổi từ "tổng cả đời" sang "nạp trong kỳ" (chốt quà mỗi kỳ ⇒ đua top mới có nghĩa).
function explainOf(tab) {
  if (tab === "power") return "5 ninja mạnh nhất · cần top " + arenaTop() + " Đấu trường, Giới Hạn hoặc Lôi Đài";
  const d = PERIOD.cycleDays();
  const when = d === 7 ? "tuần này (chốt 00:00 thứ Hai)" : (d === 1 ? "hôm nay (chốt 00:00)" : "kỳ " + PERIOD.label());
  return "$ mua gói " + when + " · nạp ví chưa tính";
}

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// ----- chiến lực: 5 ninja mạnh nhất --------------------------------------------------------------
// `heroes` = { hero_id: bản ghi } (state.heroes hoặc dựng lại từ DB), `secrets` = misc.secrets,
// `owner` = state của chủ ninja (để cộng duyên như snapshotTeam) — null khi không có duyên.
function top5Power(heroes, secrets, owner) {
  const ids = Object.keys(heroes || {});
  if (!ids.length) return 0;
  const powers = [];
  for (const id of ids) {
    // refreshStats: bản ghi trong DB chỉ có chỉ số gốc, phải dựng lại từ quality như lúc Login.
    const rec = S.refreshStats(Object.assign({}, heroes[id]));
    const snap = SNAP.snapshot(S.withFriendship(rec, owner), secrets || []);
    if (snap) powers.push(num(snap.fight_value));
  }
  powers.sort((a, b) => b - a);
  let sum = 0;
  for (let i = 0; i < powers.length && i < TEAM_SIZE; i += 1) sum += powers[i];
  return Math.floor(sum);
}

// ----- tổng $ đã nạp: tổng sổ misc.recharge.log (mọi thời gian) -----------------------------------
function rechargeTotal(st) {
  // rechargeUsdOf lọc [from,to] hai đầu bao gồm ⇒ dùng 0..2e9 (mốc ~ năm 2033) = toàn bộ sổ.
  return RECHARGE.rechargeUsdOf(st, 0, 2e9);
}

// Tổng $ nạp TRONG KỲ đang chạy (sổ misc.recharge.log lọc `t >= periodStart`). Cùng phép làm tròn
// `floor` từng đơn như SQL bên dưới để số của "me" khớp bảng.
function rechargeInPeriod(st, t) {
  const start = PERIOD.periodStart(t === undefined ? Math.floor(Date.now() / 1000) : t, PERIOD.cycleDays());
  let sum = 0;
  for (const e of RECHARGE.rechargeLogOf(st)) {
    const at = Number(e && e.t) || 0;
    if (at >= start) sum += Math.max(0, Math.floor(Number(e && e.usd) || 0));
  }
  return sum;
}

// ----- giá trị của MỘT nhân vật theo tab (dùng cho chính mình; state RAM là bản mới nhất) --------
function valueOf(st, tab, t) {
  if (!st) return 0;
  if (tab === "power") return Math.floor(top5Power(st.heroes, st.misc && st.misc.secrets, st));
  return rechargeInPeriod(st, t);
}

// ----- SQL ---------------------------------------------------------------------------------------
// Bảng nạp: mọi nhân vật cùng server, giá trị = tổng $ các đơn TRONG KỲ ($2 = mốc đầu kỳ, giây epoch).
// J290: bỏ `recharge_total` (tổng cả đời) khỏi bảng — nếu vẫn dùng thì top 1 không bao giờ đổi.
const SQL_RECHARGE = `
  SELECT c.id, COALESCE(l.sum, 0)::bigint AS value
    FROM characters c
    LEFT JOIN LATERAL (
      SELECT sum(GREATEST(0, floor(COALESCE((e->>'usd')::numeric, 0))))::bigint AS sum
        FROM jsonb_array_elements(COALESCE(c.data#>'{misc,recharge,log}', '[]'::jsonb)) e
       WHERE COALESCE((e->>'t')::bigint, 0) >= $2
    ) l ON true
   WHERE c.server_id = $1
   ORDER BY value DESC, c.id ASC`;
// J448j (người dùng 30/11): bot LUÔN hiện + tính quà trên BXH nạp và lực chiến như người chơi — bỏ luật "người lạ"
// (mọi tài khoản S3 do chủ tạo; luật cũ giấu 5 bot chỉ vì có tài khoản apk01test).

// Bảng lực chiến: chỉ đọc cột đệm (đã tính lúc LƯU nhân vật).
// J449 (người dùng 30/11): chỉ được GHI DANH khi đang ở top `lb_reward.pow_arena_top` (50) BXH Đấu trường
// cùng server — nguồn hạng: kho server_state 'arena' (arena_ladder.js, byRank {hạng: pid}; NPC không lưu).
// `at` (giây) có ⇒ đường CHỐT QUÀ: bỏ nhân vật tạo SAU mốc (prod 30/11: NV S3 id 195 tạo 2 phút sau khi
// kỳ hết, chính lần đăng nhập đầu kích chốt ⇒ ăn TOP 3 Lực chiến của kỳ chưa chơi).
function arenaTop() { return Math.max(1, Math.floor(Number(TUNE.get("lb_reward.pow_arena_top")) || 50)); }
// J448L (người dùng 30/11): mở rộng — top N của MỘT TRONG BA bảng PK cùng server đều được ghi danh: Đấu trường
// ('arena'.byRank {hạng: pid}), Lôi Đài ('dark_arena'.byRank {hạng: pid}), Đấu Trường Giới Hạn KỲ HIỆN TẠI
// ('limitedArenaBoard'.byRank {hạng: {pid}}, revision = kỳ — bảng kỳ cũ chưa nạp lại thì không tính). Rớt khỏi
// top N cả ba ⇒ không còn trên BXH Lực chiến (và không nhận quà hạng lực chiến).
function limitedRev() { try { return String(require("./limited_arena").revision()); } catch (e) { return ""; } }
function powerSql(withAt) {
  const n = arenaTop();
  return `
  SELECT c.id, COALESCE(c.power_top5, 0)::bigint AS value
    FROM characters c
    JOIN (SELECT b.value::bigint AS id
            FROM server_state s, jsonb_each_text(COALESCE(s.data->'byRank', '{}'::jsonb)) b
           WHERE s.server_id = $1 AND s.name IN ('arena', 'dark_arena') AND b.key ~ '^[0-9]+$' AND b.key::int <= ${n}
             AND b.value ~ '^[0-9]+$'
          UNION
          SELECT (b.value->>'pid')::bigint AS id
            FROM server_state s, jsonb_each(COALESCE(s.data->'byRank', '{}'::jsonb)) b
           WHERE s.server_id = $1 AND s.name = 'limitedArenaBoard' AND s.data->>'revision' = '${limitedRev().replace(/'/g, "")}'
             AND b.key ~ '^[0-9]+$' AND b.key::int <= ${n} AND jsonb_typeof(b.value) = 'object' AND (b.value->>'pid') ~ '^[0-9]+$') a
      ON a.id = c.id
   WHERE c.server_id = $1${withAt ? " AND c.created_at <= to_timestamp($2)" : ""}
   ORDER BY value DESC, c.id ASC`;
}
const SQL_INFO = `
  SELECT c.id, c.name, c.level, c.data->'attr'->>'icon' AS icon
    FROM characters c
   WHERE c.id = ANY($1::bigint[])`;

// Đếm truy vấn DB (chỉ để TEST kiểm "mở bảng khi có bộ đệm ≤ 1 truy vấn/lần"): mọi câu SQL của file
// này đều đi qua `q()` nên bộ đếm là số truy vấn THẬT của hai đường đọc/ghi bảng xếp hạng.
const stats = { queries: 0 };
function q(executor, text, params) {
  stats.queries += 1;
  return executor.query(text, params);
}

// ----- bộ đệm kết quả 60 s/server/tab -----------------------------------------------------------
// key "serverId:tab" → { at, rows: [50 dòng], ranks: Map(id → hạng), values: Map(id → value) }
const cache = new Map();
const refreshing = new Map();

function cacheKey(serverId, tab) { return serverId + ":" + tab; }

async function buildBoard(serverId, tab) {
  const sql = tab === "power" ? powerSql(false) : SQL_RECHARGE;
  const start = PERIOD.periodStart(Math.floor(Date.now() / 1000), PERIOD.cycleDays());
  const params = tab === "power" ? [serverId] : [serverId, start];
  const all = (await q(pool, sql, params)).rows;
  const eligible = [];
  for (const r of all) {
    const v = Number(r.value) || 0;
    if (v > 0) eligible.push({ id: Number(r.id), value: v });
  }
  const ranks = new Map();
  const values = new Map();
  eligible.forEach((r, i) => { ranks.set(r.id, i + 1); values.set(r.id, r.value); });
  const head = eligible.slice(0, TOP_N);
  const info = head.length ? (await q(pool, SQL_INFO, [head.map((r) => r.id)])).rows : [];
  const byId = new Map(info.map((r) => [Number(r.id), r]));
  const rows = [];
  for (const r of head) {
    const who = byId.get(r.id) || {};
    rows.push({
      rank: ranks.get(r.id),
      id: r.id,
      name: String(who.name || ""),
      lv: num(who.level),
      icon: Number(String(who.icon || "").trim()) || 0,
      value: r.value,
    });
  }
  return { at: Date.now(), rows, ranks, values, start: tab === "power" ? 0 : start };
}

// J290: TOP N TƯƠI (không qua bộ đệm 60 s) của một bảng — dùng lúc CHỐT KỲ để trao quà hạng.
// Trả [{id, value, rank}] đã bỏ người có giá trị 0 (không nạp trong kỳ ⇒ không có hạng).
async function topRanked(serverId, tab, n, atSec) {
  if (tab === "power") await backfillServer(serverId);
  // `atSec` = mốc thời gian để chọn KỲ (chốt quà: giây cuối của kỳ VỪA HẾT, không phải kỳ mới đang rỗng).
  const at = atSec === undefined ? Math.floor(Date.now() / 1000) : Number(atSec);
  const start = PERIOD.periodStart(at, PERIOD.cycleDays());
  // J449: power + atSec (chốt kỳ) ⇒ bỏ nhân vật tạo sau mốc; power không atSec (màn BXH) như cũ.
  const powAt = tab === "power" && atSec !== undefined;
  const params = tab === "power" ? (powAt ? [serverId, at] : [serverId]) : [serverId, start];
  const all = (await q(pool, tab === "power" ? powerSql(powAt) : SQL_RECHARGE, params)).rows;
  const out = [];
  const want = Math.max(1, Math.floor(Number(n) || 10));
  for (const r of all) {
    const v = Number(r.value) || 0;
    if (v <= 0) continue;
    out.push({ id: Number(r.id), value: v, rank: out.length + 1 });
    if (out.length >= want) break;
  }
  return out;
}

// T185: id TOP 1 TƯƠI (không qua bộ đệm 60 s) của một bảng — 0 nếu bảng trống. Dùng khi chốt quà tuần.
async function top1(serverId, tab) {
  const rows = await topRanked(serverId, tab, 1);
  return rows.length ? rows[0].id : 0;
}

function boardOf(serverId, tab) {
  // J290: khoá bộ đệm có MỐC ĐẦU KỲ ⇒ qua kỳ mới không trả bảng của kỳ trước (kể cả trong 60 s đầu).
  const start = tab === "power" ? 0 : PERIOD.periodStart(Math.floor(Date.now() / 1000), PERIOD.cycleDays());
  const k = cacheKey(serverId, tab) + ":" + start;
  const hit = cache.get(k);
  if (hit && Date.now() - hit.at < CACHE_MS) return Promise.resolve(hit);
  if (refreshing.has(k)) return refreshing.get(k);
  const p = (async () => {
    try {
      if (tab === "power") await backfillServer(serverId);
      const b = await buildBoard(serverId, tab);
      cache.set(k, b);
      return b;
    } finally {
      refreshing.delete(k);
    }
  })();
  refreshing.set(k, p);
  return p;
}

// ----- tính bù cho dòng cũ (power_top5 IS NULL) --------------------------------------------------
// Nhân vật chưa có bộ đệm (dữ liệu cũ trước migration 019): dựng lại state tối thiểu từ DB
// (heroes + items + vip_lv + misc.secrets) rồi tính đúng top5Power. Chạy theo LÔ, không chặn Login.
function stateFromRows(charRow, heroRows) {
  const data = (charRow && charRow.data) || {};
  const heroes = {};
  for (const h of heroRows) heroes[Number(h.hero_id)] = h.data;
  const items = {};
  for (const it of (charRow && charRow.items) || []) items[Number(it.item_id)] = num(it.amount);
  return {
    heroes,
    items,
    // J470: mã nhân vật + server để cộng kỹ năng bang (state.guildBonus)
    player: { id: num(charRow && charRow.id) },
    server_id: num(charRow && charRow.server_id),
    attr: { vip_lv: num(charRow && charRow.vip_lv) },
    misc: data.misc || {},
  };
}

async function backfill(limit, serverId) {
  const n = Math.max(1, Math.min(BACKFILL_BATCH, limit || BACKFILL_BATCH));
  const where = serverId === undefined || serverId === null ? "" : " AND server_id = $2";
  const params = where ? [n, serverId] : [n];
  const chars = (await q(pool, 
    `SELECT id, server_id, vip_lv, data FROM characters WHERE power_top5 IS NULL${where} ORDER BY id LIMIT $1`, params)).rows;
  if (!chars.length) return 0;
  const ids = chars.map((r) => Number(r.id));
  const heroRows = (await q(pool, 
    `SELECT character_id, hero_id, data FROM character_heroes WHERE character_id = ANY($1::bigint[])`, [ids])).rows;
  const itemRows = (await q(pool, 
    `SELECT character_id, item_id, amount FROM character_items WHERE character_id = ANY($1::bigint[])`, [ids])).rows;
  // kỹ năng bang cộng vào lực chiến ⇒ kho bang của các server này phải nạp xong trước khi tính
  for (const sid of new Set(chars.map((r) => num(r.server_id)))) await require("./guild_store").ensureLoaded(sid);
  const byCharHeroes = new Map();
  for (const h of heroRows) {
    const k = Number(h.character_id);
    if (!byCharHeroes.has(k)) byCharHeroes.set(k, []);
    byCharHeroes.get(k).push(h);
  }
  const byCharItems = new Map();
  for (const it of itemRows) {
    const k = Number(it.character_id);
    if (!byCharItems.has(k)) byCharItems.set(k, []);
    byCharItems.get(k).push(it);
  }
  const out = [];
  for (const c of chars) {
    const id = Number(c.id);
    const st = stateFromRows(Object.assign({ items: byCharItems.get(id) || [] }, c), byCharHeroes.get(id) || []);
    out.push([id, top5Power(st.heroes, st.misc.secrets, st)]);
    await new Promise((r) => setImmediate(r));   // J470: nhường event loop sau TỪNG người (không khựng game)
  }
  await q(pool, 
    `UPDATE characters c SET power_top5 = v.power
       FROM (SELECT * FROM unnest($1::bigint[], $2::int[]) AS t(id, power)) v
      WHERE c.id = v.id AND c.power_top5 IS NULL`,
    [out.map((r) => r[0]), out.map((r) => r[1])]);
  return out.length;
}

// Tính bù hết các dòng cũ của MỘT server (trước lần đọc đầu tiên của server đó).
async function backfillServer(serverId) {
  for (;;) {
    const { rows } = await q(pool, 
      `SELECT id FROM characters WHERE server_id = $1 AND power_top5 IS NULL LIMIT 1`, [serverId]);
    if (!rows.length) return;
    const done = await backfill(BACKFILL_BATCH, serverId);
    if (!done) return; // không còn dòng nào (an toàn: tránh lặp vô hạn)
  }
}

// Tính bù TOÀN BỘ server lúc khởi động, theo lô, nhường event loop giữa các lô.
async function backfillAll() {
  for (;;) {
    const n = await backfill(BACKFILL_BATCH);
    if (!n) return;
    await new Promise((r) => setTimeout(r, 20));
  }
}

// ----- cập nhật bộ đệm lúc LƯU nhân vật (persist.write gọi ĐÚNG MỘT lần) ------------------------
// `heroSet` = { touched:Set, gone:Set } do persist tự tính (heroRows) — rỗng nghĩa là không ninja nào
// đổi. Duyên (friendship) đổi cả khi chỉ đổi vật phẩm bộ sưu tập/VIP nên so thêm chữ ký duyên đã lưu
// trên state: chỉ khi một trong hai đổi mới tính lại chiến lực (tránh tính lại mỗi lệnh vàng).
function invalidate(serverId) {
  const pre = String(serverId) + ":";
  for (const k of Array.from(cache.keys())) if (k.indexOf(pre) === 0) cache.delete(k);
}

// J470: lực chiến đã lưu không còn đúng (bang đổi) ⇒ NULL, backfillServer tính lại khi dựng bảng.
async function markStale(ids, serverId) {
  try {
    await q(pool, `UPDATE characters SET power_top5 = NULL WHERE id = ANY($1::bigint[]) AND server_id = $2 AND power_top5 IS NOT NULL`, [ids, serverId]);
    invalidate(serverId);
  } catch (e) { console.log("[leaderboard] markStale: " + e.message); }
}

// Bí kíp + đá đang khảm (misc.secrets) cũng vào lực chiến: lắp/gỡ/nâng ⇒ chữ ký đổi ⇒ tính lại.
function secretSig(st) {
  let out = "";
  for (const r of (st.misc && st.misc.secrets) || []) if (Number(r.status) === 1) out += r.hero_id + "." + r.pos + "." + r.equip_id + "." + r.lv + ",";
  return out;
}

async function refresh(client, characterId, st, heroSet) {
  if (!st) return;
  const total = rechargeTotal(st);
  let power = null;
  try {
    // vĩ thú cộng chỉ số (state.beastBonus) ⇒ đổi cấp vĩ thú cũng phải tính lại lực chiến
    const sig = S.friendshipSignature(st) + "|" + JSON.stringify(Object.keys((st.misc && st.misc.beasts) || {}).sort().map((h) => h + ":" + ((st.misc.beasts[h] || []).map((b) => b.beast_id + "." + b.lv).join(",")))) + "|" + secretSig(st);
    const heroesChanged = !heroSet || (heroSet.touched && heroSet.touched.size) || (heroSet.gone && heroSet.gone.size);
    if (heroesChanged || sig !== st._lbFriendSig) {
      power = Math.floor(top5Power(st.heroes, st.misc && st.misc.secrets, st));
      st._lbFriendSig = sig;
      invalidate(num(st.server_id)); // bảng đang đệm của server này đã cũ
    }
    if (power === null) {
      if (total === st._lbTotal) return; // không đổi gì → bỏ UPDATE
      await q(client, `UPDATE characters SET recharge_total = $2 WHERE id = $1`, [characterId, total]);
      st._lbTotal = total;
    } else {
      await q(client, `UPDATE characters SET power_top5 = $2, recharge_total = $3 WHERE id = $1`,
        [characterId, power, total]);
      st._lbTotal = total;
    }
  } catch (e) {
    // Lỗi ở đây KHÔNG được làm hỏng lần lưu nhân vật (persist là đường sống của game).
    console.log("[leaderboard] bỏ qua cập nhật bộ đệm (" + characterId + "): " + e.message);
  }
}

// ----- API cho handler --------------------------------------------------------------------------
// Hạng của một giá trị: số người CÙNG SERVER có giá trị lớn hơn + 1 (chỉ dùng khi người chơi vừa
// nạp/ vừa lên lực mà bảng đệm 60 s chưa kịp có họ — 1 câu SQL, đúng giới hạn "≤ 1 truy vấn/lần").
async function rankOf(serverId, tab, value) {
  const sql = tab === "power" ? powerSql(false) : SQL_RECHARGE;
  const start = PERIOD.periodStart(Math.floor(Date.now() / 1000), PERIOD.cycleDays());
  const params = tab === "power" ? [serverId, value] : [serverId, start, value];
  const { rows } = await q(pool,
    `SELECT count(*)::int AS n FROM (${sql}) t WHERE t.value > $${tab === "power" ? 2 : 3}`, params);
  return (Number(rows[0] && rows[0].n) || 0) + 1;
}

// J449 + J448L: hạng trong RAM (kho đã nạp) của Đấu trường / Lôi Đài / Giới Hạn — một trong ba ở top N là đủ.
function inArenaTop(serverId, id) {
  const top = arenaTop();
  const ok = (r) => r >= 1 && r <= top;
  try { if (ok(require("./arena_ladder").rankOf(id, serverId))) return true; } catch (e) { /* chưa nạp */ }
  try { if (ok(require("./arena_ladder").dark.rankOf(id, serverId))) return true; } catch (e) { /* chưa nạp */ }
  try { const LA = require("./limited_arena"); if (ok(LA.rankOf(LA.ladder(serverId), id))) return true; } catch (e) { /* chưa nạp */ }
  return false;
}

// Trả: { tab, server_id, explain, rows:[{rank,id,name,lv,icon,value}], me:{rank,value}|null }
async function view(st, tabName) {
  const before = stats.queries;
  const tab = TABS.indexOf(tabName) >= 0 ? tabName : "recharge";
  const serverId = num(st && st.server_id);
  const board = await boardOf(serverId, tab);
  const id = num(st && st.player && st.player.id);
  const live = valueOf(st, tab);
  let me = null;
  // J449/J448L: Lực chiến — ngoài top 50 cả Đấu trường, Giới Hạn, Lôi Đài thì chưa ghi danh ⇒ "Bạn chưa có thứ hạng".
  const listed = tab !== "power" || board.ranks.has(id) || inArenaTop(serverId, id);
  if (live > 0 && listed) {
    if (board.ranks.has(id) && board.values.get(id) === live) me = { id: id, rank: board.ranks.get(id), value: live };
    else me = { id: id, rank: await rankOf(serverId, tab, live), value: live };
  }
  const out = { tab, server_id: serverId, explain: explainOf(tab), rows: board.rows, me };
  // Số truy vấn DB của CHÍNH lần gọi này — test t165 dùng để chứng minh đường có bộ đệm không đọc DB.
  if (process.env.MOCK_TEST) out.db_queries = stats.queries - before;
  return out;
}

// Tính bù lúc khởi động (không chặn Login): index.js gọi sau listen — require để kiểm/test không chạy nền.
function startBackfill(delayMs) {
  const t = setTimeout(() => {
    backfillAll().catch((e) => console.log("[leaderboard] tính bù lỗi: " + e.message));
  }, delayMs === undefined ? 5000 : delayMs);
  if (t.unref) t.unref();
  startSweep();
}

// ----- J470: lưới an toàn — mỗi đêm 23:30 VN (trước mốc chốt quà 00:00) tính lại MỌI người, sửa dòng nào lệch ---------
// Nguồn lực chiến mới quên báo / công thức, tunable vừa đổi ⇒ tự đúng lại trong ≤ 1 ngày, kể cả người offline.
// Từng người một + nghỉ SWEEP_GAP_MS ⇒ không khựng game. Chỉ ghi khi điểm KHÁC, và chỉ khi dòng vẫn là giá trị lúc đọc
// (người chơi vừa lưu điểm mới giữa chừng ⇒ giữ điểm mới của họ).
const SWEEP_GAP_MS = 40;
const SWEEP_AT_SEC = 23 * 3600 + 30 * 60;
let sweeping = null;
function sweepAll(gapMs) {
  if (!sweeping) sweeping = sweepRun(gapMs === undefined ? SWEEP_GAP_MS : gapMs).finally(() => { sweeping = null; });
  return sweeping;
}
async function sweepRun(gapMs) {
  const t0 = Date.now();
  let seen = 0, fixed = 0, bad = 0, maxMs = 0;
  const ids = (await q(pool, `SELECT id FROM characters WHERE power_top5 IS NOT NULL ORDER BY id`)).rows;
  for (const r of ids) {
    const id = Number(r.id);
    try {
      const c = (await q(pool, `SELECT id, server_id, vip_lv, data, power_top5 FROM characters WHERE id = $1 AND power_top5 IS NOT NULL`, [id])).rows[0];
      if (c) {
        const heroes = (await q(pool, `SELECT hero_id, data FROM character_heroes WHERE character_id = $1`, [id])).rows;
        const items = (await q(pool, `SELECT item_id, amount FROM character_items WHERE character_id = $1`, [id])).rows;
        await require("./guild_store").ensureLoaded(num(c.server_id));
        const t = Date.now();
        const st = stateFromRows(Object.assign({ items }, c), heroes);
        const power = Math.floor(top5Power(st.heroes, st.misc.secrets, st));
        maxMs = Math.max(maxMs, Date.now() - t);
        seen += 1;
        if (power !== num(c.power_top5)) {
          const u = await q(pool, `UPDATE characters SET power_top5 = $2 WHERE id = $1 AND power_top5 = $3`, [id, power, c.power_top5]);
          if (u.rowCount) { fixed += 1; invalidate(num(c.server_id)); console.log("[leaderboard] tính lại đêm: " + id + " " + c.power_top5 + " -> " + power); }
        }
      }
    } catch (e) { bad += 1; console.log("[leaderboard] tính lại đêm " + id + ": " + e.message); }
    await new Promise((r2) => setTimeout(r2, gapMs));
  }
  console.log(`[leaderboard] tính lại đêm xong: ${seen} người, sửa ${fixed}, lỗi ${bad}, lâu nhất ${maxMs} ms/người, tổng ${Date.now() - t0} ms`);
  return { seen, fixed, bad };
}
// Mili giây tới 23:30 VN kế tiếp (VN = UTC+7, không giờ mùa hè).
function msToSweep(nowMs) {
  const day = 86400000, vn = (nowMs + 7 * 3600000) % day;
  const left = SWEEP_AT_SEC * 1000 - vn;
  return left > 0 ? left : left + day;
}
function startSweep() {
  const t = setTimeout(() => {
    sweepAll().catch((e) => console.log("[leaderboard] tính lại đêm lỗi: " + e.message)).then(startSweep);
  }, msToSweep(Date.now()));
  if (t.unref) t.unref();
}

module.exports = {
  sweepAll, msToSweep,
  markStale, secretSig, stateFromRows,
  TABS, TOP_N, TEAM_SIZE, CACHE_MS, explainOf,
  top5Power, rechargeTotal, rechargeInPeriod, valueOf,
  view, boardOf, top1, topRanked, refresh, backfill, backfillAll, backfillServer, rankOf, invalidate,
  cache, cacheKey, stats, startBackfill,
};

if (require.main === module) {
  backfillAll().then((n) => console.log("[leaderboard] tính bù xong")).catch((e) => console.log("[leaderboard] tính bù lỗi: " + e.message));
}
