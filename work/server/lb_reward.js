// T185 — QUÀ TUẦN cho TOP 1 hai BXH (T165): NẠP ⇒ khung động "TOP NẠP SERVER" (901); LỰC CHIẾN ⇒ 2 avatar
// động Naruto/Sasuke (9001/9002) + khung TOP SERVER (902). Chủ game ra đề 14/11 (không có nguồn cũ trong
// ConfigData: id 901/902/9001/9002 là id RIÊNG của bản test, ảnh ở client/res/lb_reward).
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

const NAME = "lb_reward";
// J286: bảng id + tên dùng CHUNG với admin console (server/lb_ids.js) — nguồn duy nhất cho các id động.
const IDS = require("./lb_ids");
// J285: HEAD_KURAMA = avatar động 9004 "Avatar Naruto Cửu Vĩ" của TOP 1 BXH Nạp (lbReward.nap).
const FRAME_NAP = 901, FRAME_SRV = 902, HEAD_NARUTO = 9001, HEAD_SASUKE = 9002, HEAD_ITACHI = 9003, HEAD_KURAMA = 9004;
const MAIL_TYPE = 3;            // TYPE_SYS: client hiện `params.intro`
const DAY = 86400;
const TTL_MS = 10000;           // bộ đệm sổ trong RAM

let offsetMs = 0;               // CHỈ test (MOCK_TEST=1 + /__tick?now=)
const nowSec = () => Math.floor((Date.now() + offsetMs) / 1000);
const cycleDays = () => Math.max(1, Math.floor(Number(TUNE.get("lb_reward.cycle")) || 7));
// Chỉ số kỳ: cắt theo 00:00 VN; mốc 0 lệch 3 ngày để kỳ 7 ngày bắt đầu đúng thứ Hai (1/1/1970 là thứ Năm).
const periodIdx = (t, c) => Math.floor((Number(t) + 25200 + 3 * DAY) / (c * DAY));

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
  const next = { nap: !!want.nap, pow: !!want.pow };
  let changed = m.nap !== next.nap || m.pow !== next.pow;
  x.misc.lbReward = next;
  const icon = Number(x.attr.icon) || 0;
  let frame = Math.floor(icon / 100000), head = icon % 100000;
  if (frame === FRAME_NAP && !next.nap) frame = 0;
  if (frame === FRAME_SRV && !next.pow) frame = 0;
  if ((head === HEAD_NARUTO || head === HEAD_SASUKE || head === HEAD_ITACHI) && !next.pow) {
    const ids = Object.keys(x.heroes || {}).map(Number).filter((v) => v > 0).sort((a, b) => a - b);
    head = ids[0] || 10020;
  }
  // J285: avatar động 9004 thuộc quà TOP 1 BXH NẠP ⇒ mất hạng Nạp thì trả avatar về avatar hero đầu.
  if (head === HEAD_KURAMA && !next.nap) {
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

const wantOf = (row, pid) => ({ nap: !!row && Number(row.nap) === pid, pow: !!row && Number(row.pow) === pid });

async function mailGain(pid, kindTag, idx, intro) {
  await MAIL.sendSystem(pid, {
    message_type: MAIL_TYPE, box_id: 0, attachments: [],
    params: { kind: "lb_reward_" + kindTag + "_" + idx, intro }, title: "", body: "", send_name: "Hệ thống", source: "lb_reward",
  });
  const st = S.onlineState(pid);
  if (st) await MAIL.refresh(st).catch(() => {});
}
const INTRO = {
  nap: "Chúc mừng! Bạn là TOP 1 BXH Nạp của server: nhận khung động TOP NẠP SERVER (vào Đổi khung để dùng) và avatar động Naruto Cửu Vĩ (vào Đổi avatar để dùng).",
  pow: "Chúc mừng! Bạn là TOP 1 BXH Lực chiến của server: nhận avatar động Naruto, Sasuke, Itachi (chọn 1) và khung TOP SERVER (vào đổi avatar/đổi khung để dùng).",
};

// ----- chốt một server -----------------------------------------------------------------------------
const settling = new Map();
async function settleServer(serverId, t) {
  if (settling.has(serverId)) return settling.get(serverId);
  const p = (async () => {
    const c = cycleDays(), idx = periodIdx(t, c);
    const old = await readRow(serverId, true);
    if (old && Number(old.idx) >= idx && Number(old.cycle) === c) return null;
    if (!old) { await writeRow(serverId, { idx, cycle: c, nap: 0, pow: 0 }); return null; }   // kỳ đầu: chỉ lập mốc
    const nap = await LB.top1(serverId, "recharge"), pow = await LB.top1(serverId, "power");
    const row = { idx, cycle: c, nap, pow };
    await writeRow(serverId, row);                    // ghi sổ TRƯỚC khi sửa nhân vật (tick chồng không chốt hai lần)
    const who = new Set([Number(old.nap), Number(old.pow), nap, pow].filter((v) => v > 0));
    for (const pid of who) {
      const w = wantOf(row, pid), o = wantOf(old, pid);
      if (w.nap === o.nap && w.pow === o.pow) continue;      // giữ nguyên (vẫn top 1 / vẫn không)
      await mutateChar(pid, (x) => applyHold(x, w));
      if (w.nap && !o.nap) await mailGain(pid, "nap", idx, INTRO.nap);
      if (w.pow && !o.pow) await mailGain(pid, "pow", idx, INTRO.pow);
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
  if (!!cur.nap !== w.nap || !!cur.pow !== w.pow || (!w.nap && !w.pow && iconFrame >= 901 && iconFrame <= 999 && !permOwns(st, iconFrame))) {
    applyHold(st, w);
    if (w.nap && !cur.nap) await mailGain(pid, "nap", row.idx, INTRO.nap);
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
  if (id === FRAME_NAP || id === HEAD_KURAMA) return !!m.nap || permOwns(st, id);
  if (id === FRAME_SRV || id === HEAD_NARUTO || id === HEAD_SASUKE || id === HEAD_ITACHI) return !!m.pow || permOwns(st, id);
  return permOwns(st, id);
}
// Khung động dùng dải 901..999 (client LbReward.CFG: 901/902/903...), avatar động 9001+.
const isLbId = (id) => IDS.isLbId(id);

module.exports = { due, owns, isLbId, applyHold, periodIdx, settleServer, FRAME_NAP, FRAME_SRV, HEAD_NARUTO, HEAD_SASUKE, HEAD_ITACHI, HEAD_KURAMA };
