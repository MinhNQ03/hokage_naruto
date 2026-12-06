// T185 — QUÀ KỲ cho TOP BXH (T165): NẠP ⇒ khung động "TOP NẠP SERVER" (901) + avatar 9004; LỰC CHIẾN
// ⇒ 2 avatar động Naruto/Sasuke (9001/9002) + khung TOP SERVER (902). Chủ game ra đề 14/11 (không có nguồn
// cũ trong ConfigData: id 901/902/9001/9002 là id RIÊNG của bản test, ảnh ở client/res/lb_reward).
// J290 (người dùng 17/11): BXH Nạp xếp theo $ nạp TRONG KỲ (server/lb_period.js) và trả quà TOP 10:
//   · hạng 1: khung 901 + avatar 9004 (giữ tới kỳ sau, rớt hạng thì thu hồi);
//   · hạng 2–3: khung 903 "TOP NẠP" (dùng lại ảnh sẵn có — người dùng chốt 17/11);
//   · hạng 1–10: quà Mật Quyển / Chìa khóa / bí kíp gửi qua thư, sửa được trong admin → Quà xếp hạng →
//     tab "BXH Nạp" (mode `lb_nap` của server/rank_rewards.js).
//
// CHỐT: chu kỳ = tunable `lb_reward.cycle` (ngày; 7 = tuần, mặc định) tính từ thứ Hai 00:00 giờ VN
// (UTC+7, vn_time). "Kỳ" đổi ⇒ chốt: top 1 mỗi bảng (SQL tươi, không qua bộ đệm 60 s) nhận quà. Top 1 kỳ
// trước vẫn top 1 ⇒ giữ nguyên (không thư, không cộng lại). Mất top ⇒ thu hồi; đang đeo thì về khung 0 /
// avatar mặc định. Kỳ ĐẦU của server (chưa có sổ) chỉ lập mốc, không phát — quà phát từ lần chốt kế tiếp.
// KHÔNG có luật "7 ngày đầu server mới" trong code cũ nên không dựng thêm (chủ game chưa nêu nguồn).
//
// MỘT ĐƯỜNG online/offline: sổ chủ nắm quà ở server_state (name 'lb_reward'); chủ nhân vật được sửa bằng
// `mutateChar` (online: persist.editOther; offline: sửa JSON characters.data trong transaction). Mỗi
// nhân vật còn tự đối chiếu với sổ ở `due` (reconcile) ⇒ lệch (rớt giữa chừng) tự hết ở lần tick/đăng nhập sau.
const { pool } = require("./db/config");
const S = require("./state");
const TUNE = require("./tunables");
const MAIL = require("./mail_store");
const LB = require("./leaderboard");
const PERIOD = require("./lb_period");       // J290: kỳ = chu kỳ tunable, cắt 00:00 VN (dùng chung với BXH)
const RANKR = require("./rank_rewards");     // J290: quà hạng 1–10 do admin sửa (mode lb_nap / lb_power)

const NAME = "lb_reward";
// J286: bảng id + tên dùng CHUNG với admin console (server/lb_ids.js) — nguồn duy nhất cho các id động.
const IDS = require("./lb_ids");
// J285: HEAD_KURAMA = avatar động 9004 "Avatar Naruto Cửu Vĩ" của TOP 1 BXH Nạp (lbReward.nap).
// J290: FRAME_TOP = 903 cho hạng 2–3 BXH Nạp; TOP_NAP_N = số hạng được nhận quà hạng (1..10).
const FRAME_NAP = 901, FRAME_SRV = 902, FRAME_TOP = 903, HEAD_NARUTO = 9001, HEAD_SASUKE = 9002, HEAD_ITACHI = 9003, HEAD_KURAMA = 9004;
const TOP_NAP_N = 10;
const MAIL_TYPE = 3;            // TYPE_SYS: client hiện `params.intro`
const DAY = 86400;
const TTL_MS = 10000;           // bộ đệm sổ trong RAM

let offsetMs = 0;               // CHỈ test (MOCK_TEST=1 + /__tick?now=)
const nowSec = () => Math.floor((Date.now() + offsetMs) / 1000);
// J290: công thức kỳ nằm ở server/lb_period.js (leaderboard.js cũng dùng) — không chép lại ở đây.
const cycleDays = () => PERIOD.cycleDays();
const periodIdx = (t, c) => PERIOD.periodIdx(t, c);

const cache = new Map();        // serverId → { at, row }
async function readRow(serverId, fresh) {
  const hit = cache.get(serverId);
  if (!fresh && hit && Date.now() - hit.at < TTL_MS) return hit.row;
  const r = await pool.query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2", [serverId, NAME]);
  const row = r.rows[0] ? r.rows[0].data : null;
  cache.set(serverId, { at: Date.now(), row });
  return row;
}
async function writeRow(serverId, row) {
  await pool.query(
    `INSERT INTO server_state (server_id, name, data, updated_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (server_id, name) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [serverId, NAME, JSON.stringify(row)]);
  cache.set(serverId, { at: Date.now(), row });
}

// ----- đổi MỘT nhân vật (state-like có misc + attr) --------------------------------------------------
// want = { nap: bool, pow: bool }. Idempotent. Trả true nếu có thay đổi.
function applyHold(x, want) {
  if (!x.misc) x.misc = {};
  if (!x.attr) x.attr = {};
  const m = x.misc.lbReward && typeof x.misc.lbReward === "object" ? x.misc.lbReward : {};
  // J290: napRank = hạng BXH Nạp trong kỳ (1..10 nhận quà; hạng 1–3 giữ khung; 0 = không có hạng).
  // Giữ ĐÚNG số hạng (không cắt xuống 3) để quà thư chia theo mốc hạng đúng; khung chỉ gắn cho 1/2/3.
  const next = { nap: !!want.nap, pow: !!want.pow, napRank: Math.max(0, Math.min(TOP_NAP_N, Number(want.napRank) || 0)) };
  const mRank = Math.max(0, Math.min(TOP_NAP_N, Number(m.napRank) || 0));
  let changed = m.nap !== next.nap || m.pow !== next.pow || mRank !== next.napRank;
  x.misc.lbReward = next;
  // Quyền VĨNH VIỄN (J283/J286) không bị thu hồi khi rớt hạng — cùng luật permOwns.
  const perm = (id) => {
    const key = IDS.ownedKey(id);
    const list = (x.misc && x.misc[key]) || [];
    return Array.isArray(list) && list.indexOf(Number(id)) >= 0;
  };
  const icon = Number(x.attr.icon) || 0;
  let frame = Math.floor(icon / 100000), head = icon % 100000;
  if (frame === FRAME_NAP && !next.nap && !perm(FRAME_NAP)) frame = 0;
  // J290: khung 903 = quà hạng 2–3 (hoặc quyền vĩnh viễn từ sự kiện $800) ⇒ rớt khỏi top 3 mới thu hồi.
  if (frame === FRAME_TOP && !(next.napRank === 2 || next.napRank === 3) && !perm(FRAME_TOP)) frame = 0;
  if (frame === FRAME_SRV && !next.pow && !perm(FRAME_SRV)) frame = 0;
  // T303 (19/11): avatar động có quyền VĨNH VIỄN (misc.headsOwned, J286) KHÔNG bị thu hồi khi không còn hạng —
  // trước đây chỉ khung kiểm perm() ⇒ mỗi lần đăng nhập (side_effects.due) avatar động tặng/sự kiện bị trả về hero đầu.
  if ((head === HEAD_NARUTO || head === HEAD_SASUKE || head === HEAD_ITACHI) && !next.pow && !perm(head)) {
    const ids = Object.keys(x.heroes || {}).map(Number).filter((v) => v > 0).sort((a, b) => a - b);
    head = ids[0] || 10020;
  }
  // J285: avatar động 9004 thuộc quà TOP 1 BXH NẠP ⇒ mất hạng Nạp thì trả avatar về avatar hero đầu.
  if (head === HEAD_KURAMA && !next.nap && !perm(head)) {
    const ids = Object.keys(x.heroes || {}).map(Number).filter((v) => v > 0).sort((a, b) => a - b);
    head = ids[0] || 10020;
  }
  const ni = frame * 100000 + head;
  if (ni !== icon) { x.attr.icon = ni; changed = true; }
  return changed;
}

async function mutateChar(pid, fn) {
  const st = S.onlineState(pid);
  if (st) {
    const PERSIST = require("./db/persist");
    PERSIST.editOther(pid, "lb_reward", [], (o) => { fn(o); S.syncFrameIds(o); });
    return "online";
  }
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const r = await c.query("SELECT data FROM characters WHERE id = $1 FOR UPDATE", [pid]);
    if (r.rows[0]) {
      const data = r.rows[0].data || {};
      if (fn(data)) await c.query("UPDATE characters SET data = $2 WHERE id = $1", [pid, JSON.stringify(data)]);
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally { c.release(); }
  return "offline";
}

// Hạng của `pid` trong BXH Nạp của kỳ (sổ row.napTop = [{id, rank}]); 0 = không có hạng.
function napRankOf(row, pid) {
  const top = row && Array.isArray(row.napTop) ? row.napTop : [];
  const hit = top.find((x) => Number(x && x.id) === Number(pid));
  return hit ? Math.max(1, Math.min(TOP_NAP_N, Number(hit.rank) || 0)) : 0;
}
function powRankOf(row, pid) {
  const top = row && Array.isArray(row.powTop) ? row.powTop : [];
  const hit = top.find((x) => Number(x && x.id) === Number(pid));
  return hit ? Math.max(1, Math.min(TOP_NAP_N, Number(hit.rank) || 0)) : 0;
}
const wantOf = (row, pid) => ({ nap: !!row && Number(row.nap) === pid, pow: !!row && Number(row.pow) === pid, napRank: napRankOf(row, pid) });

// J290: thư quà có thể kèm `attachments` (ActiveItem numbering — đúng bảng ReadMessage trao quà).
async function mailGain(pid, kindTag, idx, intro, attachments) {
  await MAIL.sendSystem(pid, {
    message_type: MAIL_TYPE, box_id: 0, attachments: attachments || [],
    params: { kind: "lb_reward_" + kindTag + "_" + idx, intro }, title: "", body: "", send_name: "Hệ thống", source: "lb_reward",
  });
  const st = S.onlineState(pid);
  if (st) await MAIL.refresh(st).catch(() => {});
}
const INTRO = {
  nap: "Chúc mừng! Bạn là TOP 1 BXH Nạp của server: nhận khung động TOP NẠP SERVER (vào Đổi khung để dùng) và avatar động Naruto Cửu Vĩ (vào Đổi avatar để dùng).",
  pow: "Chúc mừng! Bạn là TOP 1 BXH Lực chiến của server: nhận avatar động Naruto, Sasuke, Itachi (chọn 1) và khung TOP SERVER (vào đổi avatar/đổi khung để dùng).",
  // J290: hạng 2–3 nhận khung động 903 (giữ tới kỳ sau).
  nap2: "Chúc mừng! Bạn đạt TOP 2 BXH Nạp của server: nhận khung động TOP NẠP (vào Đổi khung để dùng) — giữ tới lần chốt kỳ sau.",
  nap3: "Chúc mừng! Bạn đạt TOP 3 BXH Nạp của server: nhận khung động TOP NẠP (vào Đổi khung để dùng) — giữ tới lần chốt kỳ sau.",
};

// Quà hạng 1–10 của BXH Nạp: ưu tiên bảng admin sửa (`lb_nap`), không có thì dùng mặc định trong
// server/rank_rewards.js. `mailItems` đổi số hiệu BOXDROPTYPE → ActiveItem để thư trao đúng.
function napRewardItems(rank, mode) {
  const key = mode || "lb_nap";
  let list = RANKR.rewardFor(key, rank);
  if (!list) {
    const row = RANKR.defaults(key).find((r) => rank >= r.rank_start && rank <= r.rank_end);
    list = row ? row.items : null;
  }
  return RANKR.mailItems(list || []);
}

// J488 (người dùng 06/12): khung động MỚI (915–917, lấy từ game tham khảo) làm quà VĨNH VIỄN cho top BXH Nạp
// và BXH Lực chiến ở MỖI lần chốt tuần trong tháng 12 (chốt 07/12 … 04/01 = các tuần 30/11–03/01). Kèm vào thư
// quà hạng như món thường (nhận thư ⇒ state.addItem ⇒ misc.framesOwned). Đã có khung đó ⇒ không kèm lại.
const PROMO = {
  from: Date.UTC(2026, 11, 6, 17) / 1000,   // 07/12/2026 00:00 VN
  to: Date.UTC(2027, 0, 4, 17) / 1000,      // trước 05/01/2027 00:00 VN (gồm lần chốt 04/01)
  tiers: [[1, 1, 915], [2, 3, 917], [4, 10, 916]],
};
function promoFrame(settleAt, rank) {
  if (!(rank >= 1) || settleAt < PROMO.from || settleAt >= PROMO.to) return 0;
  const t = PROMO.tiers.find(([a, b]) => rank >= a && rank <= b);
  return t ? t[2] : 0;
}
async function ownsFrame(pid, id) {
  const st = S.onlineState(pid);
  let list = st ? st.misc && st.misc.framesOwned : null;
  if (!st) {
    const r = await pool.query("SELECT data->'misc'->'framesOwned' AS f FROM characters WHERE id = $1", [pid]);
    list = r.rows[0] ? r.rows[0].f : null;
  }
  return Array.isArray(list) && list.map(Number).indexOf(Number(id)) >= 0;
}
// Quà khung của hạng (đã lọc khung người đó có rồi). `taken` = khung đã kèm ở thư khác cùng kỳ (Nạp + Lực chiến cùng khung).
async function promoAtt(pid, settleAt, rank, taken) {
  const f = promoFrame(settleAt, rank);
  if (!f || taken.has(f) || await ownsFrame(pid, f)) return [];
  taken.add(f);
  return RANKR.mailItems([{ type: 1, item_id: f, amount: 1 }]);
}
// Bù: kỳ đã chốt TRƯỚC khi bản J488 lên (row thiếu promoSent) ⇒ gửi riêng thư khung cho napTop/powTop của sổ.
async function promoCatchUp(serverId, row, settleAt) {
  if (!row || row.promoSent || !promoFrame(settleAt, 1)) return;
  row.promoSent = true;
  await writeRow(serverId, row);   // ghi trước (tick chồng không gửi hai lần)
  const ids = new Set([...(row.napTop || []), ...(row.powTop || [])].map((x) => Number(x && x.id)).filter((v) => v > 0));
  for (const pid of ids) {
    const taken = new Set();
    const att = [...await promoAtt(pid, settleAt, napRankOf(row, pid), taken), ...await promoAtt(pid, settleAt, powRankOf(row, pid), taken)];
    if (att.length) await mailGain(pid, "promo", row.idx, "Quà tháng 12: khung động VĨNH VIỄN cho TOP BXH tuần vừa rồi (vào Đổi khung để dùng).", att);
  }
}

// ----- chốt một server -----------------------------------------------------------------------------
const settling = new Map();
async function settleServer(serverId, t) {
  if (settling.has(serverId)) return settling.get(serverId);
  const p = (async () => {
    const c = cycleDays(), idx = periodIdx(t, c);
    const old = await readRow(serverId, true);
    const settleAt = PERIOD.periodStart(t, c);
    if (old && Number(old.idx) >= idx && Number(old.cycle) === c) {
      if (Number(old.idx) === idx) await promoCatchUp(serverId, old, settleAt);   // J488
      return null;
    }
    if (!old) { await writeRow(serverId, { idx, cycle: c, nap: 0, pow: 0, napTop: [] }); return null; }   // kỳ đầu: chỉ lập mốc
    // J290: hạng BXH Nạp TRONG KỲ 1..10 (nạp trong kỳ) + top 1 Lực chiến như cũ.
    await RANKR.load().catch(() => null);          // nạp bảng quà admin sửa (lỗi DB ⇒ dùng mặc định, không chặn chốt)
    // Xếp hạng của KỲ VỪA HẾT (settle chạy ở đầu kỳ mới) — lấy giây cuối kỳ trước làm mốc.
    const endedAt = PERIOD.periodStart(t, c) - 1;
    const napTopRaw = await LB.topRanked(serverId, "recharge", TOP_NAP_N, endedAt);
    const napTop = napTopRaw.map((x) => ({ id: Number(x.id), rank: Number(x.rank) }));
    const nap = napTop.length ? napTop[0].id : 0;
    // J360: Lực chiến không có giá trị theo kỳ ⇒ dùng ảnh chụp hiện tại lúc chốt, lấy top 10 (hạng 1 = pow).
    const powTopRaw = await LB.topRanked(serverId, "power", TOP_NAP_N, endedAt);   // J449/J448L: chỉ NV có trước mốc + top 50 Đấu trường / Giới Hạn / Lôi Đài
    const powTop = powTopRaw.map((x) => ({ id: Number(x.id), rank: Number(x.rank) }));
    const pow = powTop.length ? powTop[0].id : 0;
    const row = { idx, cycle: c, nap, pow, napTop, powTop, promoSent: true };   // J488: khung tháng 12 kèm thẳng vào thư dưới
    await writeRow(serverId, row);                    // ghi sổ TRƯỚC khi sửa nhân vật (tick chồng không chốt hai lần)
    const oldTop = Array.isArray(old.napTop) ? old.napTop : [];
    const who = new Set([Number(old.nap), Number(old.pow), nap, pow,
      ...oldTop.map((x) => Number(x.id)), ...napTop.map((x) => Number(x.id)),
      ...powTop.map((x) => Number(x.id))].filter((v) => v > 0));
    for (const pid of who) {
      const w = wantOf(row, pid), o = wantOf(old, pid);
      const holdChanged = w.nap !== o.nap || w.pow !== o.pow || Number(w.napRank) !== Number(o.napRank);
      if (holdChanged) await mutateChar(pid, (x) => applyHold(x, w));
      // Khung/avatar: chỉ thư khi VỪA đạt hạng đó (giữ nguyên hạng thì không gửi lại).
      if (w.nap && !o.nap) await mailGain(pid, "nap", idx, INTRO.nap);
      if (w.napRank === 2 && o.napRank !== 2) await mailGain(pid, "nap2", idx, INTRO.nap2);
      if (w.napRank === 3 && o.napRank !== 3) await mailGain(pid, "nap3", idx, INTRO.nap3);
      if (w.pow && !o.pow) await mailGain(pid, "pow", idx, INTRO.pow);
      // Quà hạng (mật quyển/chìa khóa/bí kíp): MỖI KỲ gửi một lần, kèm khung/avatar nếu hạng đó có.
      const taken = new Set();   // J488
      if (w.napRank >= 1) {
        const att = [...napRewardItems(w.napRank), ...await promoAtt(pid, settleAt, w.napRank, taken)];
        await mailGain(pid, "nap_items", idx, "Chúc mừng! Bạn đạt TOP " + w.napRank + " BXH Nạp của server — nhận quà hạng trong thư này.", att);
      }
      // J360: quà hạng BXH Lực chiến (top 1–10), mỗi kỳ một thư (sổ ghi trước ⇒ khởi động lại không gửi lại).
      const pr = powRankOf(row, pid);
      if (pr >= 1) {
        const att = [...napRewardItems(pr, "lb_power"), ...await promoAtt(pid, settleAt, pr, taken)];
        if (att.length) await mailGain(pid, "pow_items", idx, "Chúc mừng! Bạn đạt TOP " + pr + " BXH Lực chiến của server — nhận quà hạng trong thư này.", att);
      }
    }
    return row;
  })().finally(() => settling.delete(serverId));
  settling.set(serverId, p);
  return p;
}

// ----- gọi từ side_effects.due (state đang trỏ đúng nhân vật) ---------------------------------------
async function due(st, nowSecArg) {
  if (process.env.MOCK_TEST === "1" && Number(nowSecArg)) offsetMs = Number(nowSecArg) * 1000 - Date.now();
  const sid = Number(st.server_id) || 1, pid = Number(st.player && st.player.id) || 0;
  if (!pid) return;
  await settleServer(sid, nowSec());
  const row = await readRow(sid);
  const w = wantOf(row, pid);
  const cur = (st.misc && st.misc.lbReward) || {};
  // J283: khung động mở VĨNH VIỄN (`grant_frame` ⇒ misc.framesOwned) KHÔNG bị gỡ khi mất hạng BXH.
  const iconFrame = Math.floor(Number(st.attr.icon) / 100000);
  const topHeld = w.napRank === 2 || w.napRank === 3;
  if (!!cur.nap !== w.nap || !!cur.pow !== w.pow || Number(cur.napRank || 0) !== Number(w.napRank || 0) ||
      (iconFrame === 903 && !topHeld && !permOwns(st, 903)) ||
      (!w.nap && !w.pow && !topHeld && iconFrame >= 901 && iconFrame <= 999 && !permOwns(st, iconFrame))) {
    applyHold(st, w);
    if (w.nap && !cur.nap) await mailGain(pid, "nap", row.idx, INTRO.nap);
    if (w.napRank === 2 && Number(cur.napRank || 0) !== 2) await mailGain(pid, "nap2", row.idx, INTRO.nap2);
    if (w.napRank === 3 && Number(cur.napRank || 0) !== 3) await mailGain(pid, "nap3", row.idx, INTRO.nap3);
    if (w.pow && !cur.pow) await mailGain(pid, "pow", row.idx, INTRO.pow);
  }
  st.attr.lb_cycle = cycleDays();
  S.syncFrameIds(st);
}

// Quyền dùng (handler ChangeFrame/ChangeIcon): đọc misc của nhân vật hiện tại.
// J283: khung động mở VĨNH VIỄN bằng quà sự kiện (`grant_frame` ⇒ misc.framesOwned) — không phải quà
// BXH tuần nên không nằm trong misc.lbReward.
// J286: avatar động tặng tay nằm ở misc.headsOwned (bảng id/ khoá chung: server/lb_ids.js).
function permOwns(st, id) {
  const key = IDS.ownedKey(id);
  if (!key) return false;
  const list = (st && st.misc && st.misc[key]) || [];
  return Array.isArray(list) && list.indexOf(Number(id)) >= 0;
}
function owns(st, id) {
  const m = (st && st.misc && st.misc.lbReward) || {};
  // J290: khung 903 = quà hạng 2–3 BXH Nạp (hoặc mở vĩnh viễn từ sự kiện $800 — permOwns).
  if (id === FRAME_TOP) return (Number(m.napRank) === 2 || Number(m.napRank) === 3) || permOwns(st, id);
  if (id === FRAME_NAP || id === HEAD_KURAMA) return !!m.nap || permOwns(st, id);
  if (id === FRAME_SRV || id === HEAD_NARUTO || id === HEAD_SASUKE || id === HEAD_ITACHI) return !!m.pow || permOwns(st, id);
  return permOwns(st, id);
}
// Khung động dùng dải 901..999 (client LbReward.CFG: 901/902/903...), avatar động 9001+.
const isLbId = (id) => IDS.isLbId(id);

module.exports = { PROMO, promoFrame, due, owns, isLbId, applyHold, mutateChar, periodIdx, settleServer, napRankOf, napRewardItems, TOP_NAP_N,
  FRAME_NAP, FRAME_SRV, FRAME_TOP, HEAD_NARUTO, HEAD_SASUKE, HEAD_ITACHI, HEAD_KURAMA };
