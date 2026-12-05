// T7a — cầu nối từ web admin sang tiến trình game (hợp đồng ở work/tools/reports/T7a.md).
//
// Web admin ghi DB của riêng nó (nhân vật offline) hoặc đẩy delta qua `pg_notify('ninja_admin')`
// (nhân vật đang online). Module này LISTEN kênh đó và:
//   * character_delta + nhân vật đang online -> áp delta vào state RAM qua `persist.editOther` (nên
//     DB + ledger source='admin' được ghi trong transaction của T5b), rồi đẩy `PlayerAttr` cho các
//     socket của nhân vật; đánh dấu dòng `admin_pending_changes` là 'applied' (hoặc 'rejected').
//   * character_delta + nhân vật offline     -> không có state để áp; admin đã ghi DB trực tiếp nên
//     không làm gì (hàng đợi còn sót được xử lý lúc Login, xem onLogin).
//   * account_ban -> ngắt các socket của tài khoản đó (người chơi thấy lỗi "Tài khoản đã bị khóa").
// T12u: `characters.online_at` là ĐÚNG nghĩa "nhân vật đang có socket" — nguồn sự thật của web admin để
// quyết định ghi thẳng hay xếp hàng. Đặt lúc Login (db/characters.js, cùng transaction FOR UPDATE),
// xoá khi socket CUỐI đóng và persist của nhân vật đã ghi xong (index.js close), quét xoá lúc khởi động
// (`sweepOrphans`: tiến trình chết để lại online_at mồ côi). Hàng đợi admin_pending được áp lúc Login.
//
// Không handler nào gọi module này; chỉ index.js (Login/close) và LISTEN của Postgres.
const { pool } = require("./db/config");
const S = require("./state");
const persist = require("./db/persist");
// T7b: hòm thư, mã quà tặng, thông báo — game đọc bảng, admin ghi; NOTIFY chỉ báo "có thay đổi".
const mailStore = require("./mail_store");
// T12m: câu từ chối "tài khoản đã bị xoá" (một chỗ giữ câu lỗi tài khoản — server/errors.js).
const { E } = require("./errors");
const giftStore = require("./giftcode_store");
const announceStore = require("./announce_store");
const BP = require("./battlepass_state");
// T7b: lịch sự kiện là file `data/events.json` (admin ghi nguyên tử rồi NOTIFY) — nạp lại ngay.
const ACTIVITY = require("./activity_store");
// T12h: bộ đếm nạp thành công (misc.recharge) — hình dạng + cách đọc/ghi do recharge_gifts.js giữ.
const GIFTS = require("./recharge_gifts");
// J154: cấu hình giao diện màn chính + quà nạp đầu (server_state 'uiConfig').
const UICFG = require("./handlers/zzz_ui_config");
// J159: quà xếp hạng 8 chế độ (server_state 'rankRewards').
const RANKR = require("./rank_rewards");
const BPR = require("./bp_rewards"); // T178: bảng quà Battle Pass
const GBR = require("./gb_rewards"); // T183a: bảng quà Boss Guild
// J135: ví $ ảo (misc.wallet) — admin nạp qua ảnh CK cho nhân vật ONLINE đi qua delta kind 'wallet'
// (đơn vị delta = CENT, để không mất số lẻ khi cộng/trừ); offline admin ghi thẳng characters.data.
const WALLET = require("./wallet");
// #160: điểm kỹ năng (misc.skillPts) — cùng hàm với handler game (handlers/zz_hero.js), GM sửa điểm
// trên nhân vật đang online áp qua đây.
const SKILL = require("./skill_points");
// J293: exp VIP cấp tay (admin cấp gói nạp) — quy ước mốc cấp dùng CHUNG server/vip_exp.js với ví.
const VIPEXP = require("./vip_exp");
const VIP_ROWS = VIPEXP.rowsOf(S.CONFIG.vip_level || []);
// J78: luật chọn bản ghi bí kíp được BỚT (chưa khảm, ưu tiên lv thấp) — dùng chung với console.
const SECRETS = require("./secrets_store");

// Tên kênh nằm ở admin_channel.js (theo SCHEMA đang dùng): ninja_test dùng chung cho nhiều job chạy
// song song, kênh cố định làm mock của phần này nhận delta/ban của phần khác — nhân vật id trùng nhau.
const AC = require("./admin_channel");
let CHANNEL = AC.BASE;
// ledger kind (admin gửi) -> field trong state.attr. Tên kind trùng LEDGER_ATTR của T5b.
const ATTR_FIELD = { gold: "gold", stone: "stone", sp: "sp", vip_lv: "vip_lv", team_lv: "team_lv" };
// Kind không phải một field của attr (T7b): quà Battle Pass cấp tay. Trạng thái Battle Pass nằm trong
// state.misc.battlepass (battlepass_state.js) nên không có dòng ledger attr — admin_audit_log mới là
// bản ghi kiểm toán của loại này (nó không phải tiền/vật phẩm).
const MISC_KIND = { battlepass_premium: "premium", battlepass_xp: "xp" };
// T12h (#118): bộ đếm NẠP THÀNH CÔNG của nhân vật. Admin ghi khi một đơn nạp chuyển sang 'paid'
// (admin/api/recharge.js): nhân vật đang online đi qua đây (delta +1 trong editOther, game tự ghi DB),
// offline thì admin ghi thẳng `characters.data` — cả hai cùng một hình dạng do recharge_gifts.js giữ
// (`misc.recharge.count`). Quà nạp đầu đọc bộ đếm này; KHÔNG đọc vip_exp/vip_lv.
const COUNTER_KIND = { recharge: "recharge" };
// Vật phẩm / nhẫn cụ / bí kíp / ninja do GM thêm-bớt từ trang Tài khoản (ref_id = id trong config).
// Áp bằng ĐÚNG hàm của game (state.addItem/…) trong editOther ⇒ túi đổi, push Item/Equip/NinjaTool/Hero
// tới client, ledger kind item/equip/tool/hero do persist ghi (source='admin'). Ninja chỉ THÊM (bớt ninja
// làm hỏng đội hình); thêm ninja đã có thì game đổi ra hồn như rương thật.
const BAG_KIND = { item: { coll: "items", add: "addItem" }, equip: { coll: "equips", add: "addEquip" }, tool: { coll: "tools", add: "addTool" } };
// J78 (#154): bí kíp Học viện (`equip.type = 2`) KHÔNG nằm trong túi: game giữ ở `misc.secrets`, mỗi
// bản MỘT dòng có id riêng (`state.js` addSecret). Vì vậy GM thêm/bớt phải đi qua `S.addSecret` /
// `pushSecretDelete`, không qua addEquip — nếu không client Học viện → Ghép Bí Kíp không thấy gì.
// Trần mỗi lần = 1000 bản (cùng số với BAG_KINDS.secret của console).
const SECRET_KIND = "secret";
const SECRET_MAX = 1000;
const secretListOf = (st) => (st && st.misc && Array.isArray(st.misc.secrets) ? st.misc.secrets : []);
// #160: điểm kỹ năng (`misc.skillPts`) là state, KHÔNG phải cột `characters`, nên giống `misc.secrets`:
// giá trị trước/sau được truyền tường minh vào ledger (kind 'skill_point') trong cùng transaction.
const SKILL_KIND = "skill_point";

// Nhân vật đang online -> các socket của nhân vật đó (2 tab dùng chung một state, cần đẩy cho cả 2).
const sockets = new Map();
let listener = null;
let started = false;
let closed = false;   // T9: đang dừng tiến trình — không LISTEN lại sau khi lỗi

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

function track(ws) {
  const st = ws && ws._state;
  if (!st || !st.player) return;
  const id = n(st.player.id);
  if (!id) return;
  const set = sockets.get(id) || new Set();
  set.add(ws);
  sockets.set(id, set);
}

function untrack(ws) {
  const st = ws && ws._state;
  if (!st || !st.player) return;
  const id = n(st.player.id);
  const set = sockets.get(id);
  if (!set) return;
  set.delete(ws);
  if (!set.size) sockets.delete(id);
}

// Đẩy một gói cho mọi socket của một nhân vật.
function sendTo(characterId, pkg) {
  const set = sockets.get(n(characterId));
  if (!set) return 0;
  const raw = JSON.stringify(pkg);
  let sent = 0;
  for (const ws of set) {
    try {
      if (ws._ready) { ws.send(raw); sent += 1; }
    } catch (e) { /* socket vừa đóng */ }
  }
  return sent;
}

// Đẩy nguyên bộ attr (phẳng, giống index.js) cho mọi socket của nhân vật.
function pushAttr(characterId) {
  const st = S.onlineState(characterId);
  if (!st) return 0;
  return sendTo(characterId, { func_name: "PlayerAttr", data: st.attr });
}

async function markPending(ids, status, error) {
  if (!ids || !ids.length) return;
  await pool.query(
    "UPDATE admin_pending_changes SET status = $2, applied_at = CASE WHEN $2 = 'applied' THEN now() ELSE NULL END, error = $3 WHERE id = ANY($1::bigint[])",
    [ids, status, error || null]
  ).catch((e) => console.log("[admin-notify] không cập nhật được hàng đợi: " + e.message));
}

// Áp một danh sách delta vào nhân vật đang online. Trả về { applied, rejected, pendingIds } hoặc null
// khi nhân vật không online.
function applyDeltas(characterId, deltas, meta) {
  const st = S.onlineState(characterId);
  if (!st) return null;
  const ok = [];
  const rejected = [];
  for (const d of deltas) {
    const field = ATTR_FIELD[d.kind];
    if (field) {
      const before = n(st.attr[field]);
      const after = before + n(d.delta);
      const min = field === "team_lv" ? 1 : 0;
      if (after < min) { rejected.push({ d, why: field + " sau khi trừ < " + min }); continue; }
      ok.push({ d, field, before, after });
      continue;
    }
    // T7b: quà Battle Pass (xem/cấp tay). Không phải tiền/vật phẩm nên không có dòng ledger attr —
    // giá trị trước/sau nằm trong admin_audit_log của console.
    const bpField = MISC_KIND[d.kind];
    if (bpField) {
      const bp = BP.stateOf(st);
      const before = n(bp[bpField]);
      const after = d.kind === "battlepass_premium" ? 1 : Math.max(0, before + n(d.delta));
      ok.push({ d, bpField, before, after });
      continue;
    }
    // T12h (#118): bộ đếm nạp thành công (chỉ cộng, không trừ) — quà nạp đầu đọc nó.
    // T82: delta của đơn nạp còn mang `usd` (số $ nguyên) + `at` (thời điểm đơn) để sổ
    // `misc.recharge.log` tính tiến độ sự kiện types 1 theo đúng khung thời gian.
    const counterKey = COUNTER_KIND[d.kind];
    if (counterKey) {
      const before = GIFTS.rechargeCountOf(st);
      const after = before + n(d.delta);
      if (after < 0) { rejected.push({ d, why: "số lần nạp không được âm" }); continue; }
      ok.push({ d, counterKey, before, after });
      continue;
    }
    // J293: exp VIP — admin cấp tay một gói nạp (admin/api/recharge.js) đẩy delta này cho nhân vật
    // đang online. Số exp đã tính theo giá đơn ở phía console; ở đây chỉ quy đổi cấp bằng ĐÚNG module
    // của game (vip_exp.js, cùng bảng vip_level với ví) nên online/offline không lệch nhau.
    // Ledger: vip_lv/vip_exp nằm trong LEDGER_ATTR của persist.diff — tự có dòng source='admin'.
    if (d.kind === "vip_exp") {
      const gain = n(d.delta);
      if (gain <= 0) { rejected.push({ d, why: "exp VIP phải lớn hơn 0" }); continue; }
      const after = VIPEXP.addExp({ vip_lv: n(st.attr.vip_lv), vip_exp: n(st.attr.vip_exp) }, gain, VIP_ROWS);
      ok.push({ d, vipGain: gain, before: after.before, after: after.after });
      continue;
    }
    // J135: ví $ ảo. `delta` là CENT (số nguyên) của số $ cần cộng/trừ.
    if (d.kind === "wallet") {
      const delta = n(d.delta);
      if (!delta) { rejected.push({ d, why: "thiếu số tiền ví" }); continue; }
      const before = WALLET.centsOf(st);
      const after = before + delta;
      if (after < 0) { rejected.push({ d, why: "ví chỉ còn " + (before / 100) + "$, không trừ được " + (-delta / 100) + "$" }); continue; }
      ok.push({ d, walletDelta: delta, before, after });
      continue;
    }
    // J78 (#154): bí kíp Học viện — thêm bằng addSecret (push Secret ngay), bớt bằng chọn đúng bản ghi
    // chưa khảm rồi xoá + push DeleteSecret. Bản đang khảm không bao giờ bị xoá; thiếu thì TỪ CHỐI
    // nguyên mục và báo còn bao nhiêu bản bớt được.
    if (d.kind === SECRET_KIND) {
      const ref = n(d.ref_id);
      const delta = n(d.delta);
      if (!ref || !delta) { rejected.push({ d, why: "thiếu id hoặc số lượng" }); continue; }
      const list = secretListOf(st);
      const before = list.filter((r) => n(r.equip_id) === ref).length;
      if (delta > 0) {
        if (delta > SECRET_MAX) { rejected.push({ d, why: "mỗi lần chỉ thêm tối đa " + SECRET_MAX + " bản bí kíp" }); continue; }
        ok.push({ d, secretAdd: { ref, delta }, before, after: before + delta });
        continue;
      }
      const pick = SECRETS.removable(list, ref, -delta);
      if (pick.short) {
        rejected.push({ d, why: "bí kíp " + ref + " chỉ còn " + pick.available + " bản chưa khảm, không bớt được " + (-delta) });
        continue;
      }
      ok.push({ d, secretRemove: pick.ids, before, after: before + delta });
      continue;
    }
    // #160: điểm kỹ năng — bớt không xuống dưới 0, cộng không kẹp ở trần hồi tự động (GM cấp vượt
    // trần là hợp lệ), chỉ chặn ở sentinel chống gõ nhầm.
    if (d.kind === SKILL_KIND) {
      const delta = n(d.delta);
      if (!delta) { rejected.push({ d, why: "thiếu số điểm kỹ năng" }); continue; }
      const before = SKILL.leftOf(st, st.attr && st.attr.vip_lv, S.NOW());
      const after = before + delta;
      if (after < 0) { rejected.push({ d, why: "điểm kỹ năng chỉ còn " + before + ", không trừ được " + (-delta) }); continue; }
      if (after > SKILL.MAX_SENTINEL) { rejected.push({ d, why: "điểm kỹ năng vượt mức tối đa " + SKILL.MAX_SENTINEL }); continue; }
      ok.push({ d, skill: true, before, after });
      continue;
    }
    const bag = BAG_KIND[d.kind];
    if (bag || d.kind === "hero") {
      const ref = n(d.ref_id);
      const delta = n(d.delta);
      if (!ref || !delta) { rejected.push({ d, why: "thiếu id hoặc số lượng" }); continue; }
      if (d.kind === "hero") {
        if (delta !== 1) { rejected.push({ d, why: "ninja chỉ thêm từng con (delta = 1)" }); continue; }
        ok.push({ d, hero: ref, before: st.heroes && st.heroes[ref] ? 1 : 0 });
        continue;
      }
      const before = n(st[bag.coll] && st[bag.coll][ref]);
      if (before + delta < 0) { rejected.push({ d, why: d.kind + " " + ref + " chỉ còn " + before + ", không trừ được " + (-delta) }); continue; }
      ok.push({ d, bag, ref, delta, before, after: before + delta });
      continue;
    }
    rejected.push({ d, why: "loại không hỗ trợ: " + d.kind });
  }
  const rejectedIds = rejected.map((x) => n(x.d.pending_id)).filter(Boolean);
  const rejectedWhy = rejected.map((x) => x.why).join("; ");
  if (!ok.length) return { applied: 0, rejected, pendingIds: [], rejectedIds, rejectedWhy };
  // editOther: đổi state của nhân vật (dù handler đang chạy của người khác), ghi DB + ledger
  // source='admin', admin_id — đúng hợp đồng với admin console.
  // J78: `misc.secrets` KHÔNG nằm trong diff của persist, nên dòng ledger kind='secret' được truyền
  // tường minh (extraRows) để nó vẫn ghi trong CÙNG transaction với state.
  const extraRows = [];
  for (const x of ok) {
    if (!x.secretAdd && !x.secretRemove) continue;
    extraRows.push({ kind: SECRET_KIND, ref_id: n(x.d.ref_id), before: x.before, after: x.after, delta: x.after - x.before });
  }
  persist.editOther(characterId, "admin_adjust", meta.params, (other) => {
    for (const x of ok) {
      if (x.field) other.attr[x.field] = x.after;
      else if (x.walletDelta !== undefined) {
        WALLET.setCents(other, x.after, {
          t: Math.floor(n(x.d.at) || Date.now() / 1000), usd: x.walletDelta / 100,
          kind: "admin", vnd: n(x.d.vnd), goods_id: n(x.d.goods_id) || undefined,
        });
      }
      else if (x.bag) S[x.bag.add](x.ref, x.delta);
      else if (x.secretAdd) S.addSecret(x.secretAdd.ref, x.secretAdd.delta);
      else if (x.secretRemove) {
        const list = S.secretsList();
        for (const id of x.secretRemove) {
          const i = list.findIndex((r) => n(r.id) === id);
          if (i >= 0) list.splice(i, 1);
          S.pushSecretDelete(id);
        }
      }
      else if (x.hero) S.addHero(x.hero);
      else if (x.skill) {
        // Áp bằng ĐÚNG hàm của game (skill_points.js dùng chung với handlers/zz_hero.js): nhân vật
        // chưa có `misc.skillPts` thì pts() dựng mặc định cùng giá trị rồi cộng, KHÔNG đọc lại regen
        // để tự tính (regen của game chạy khi người chơi mở màn kỹ năng, không phải ở đây).
        const r = SKILL.addPoints(x.after - x.before);
        x.afterLeft = n(r.left);
        x.afterLast = n(SKILL.pts().last);
        extraRows.push({ kind: SKILL_KIND, ref_id: null, before: x.before, after: x.afterLeft, delta: x.afterLeft - x.before });
      }
      else if (x.counterKey) {
        GIFTS.setRechargeCount(other, x.after);
        // T82: chỉ đơn nạp có `usd` mới vào sổ thời điểm; delta counter khác/thiếu usd thì giữ y như cũ.
        if (x.d && x.d.usd !== undefined) GIFTS.appendRechargeLog(other, x.d.usd, x.d.at);
      }
      else if (x.vipGain) {
        // J293: cộng exp VIP + lên cấp (mutate other.attr; before/after đã tính ở vòng trên).
        VIPEXP.addExp(other.attr, x.vipGain, VIP_ROWS);
        require("./ninja_vip_bonus").note(other);   // T306
      }
      else {
        BP.stateOf(other)[x.bpField] = x.after;
        // Cấp Cao cấp tay khi nhân vật online: mở mùa 30 ngày như nhánh offline (admin/api/battlepass.js).
        if (x.bpField === "premium" && x.after) BP.stateOf(other).season_end = Math.floor(Date.now() / 1000) + BP.SEASON_SECONDS;
      }
    }
    return ok.length;
  }, { source: "admin", adminId: meta.adminId, extraRows });
  // Push Item/Equip/NinjaTool/Hero sinh trong editOther thuộc state của NGƯỜI CHƠI kia: gửi ngay cho
  // các socket của họ (không chờ lệnh kế tiếp của họ).
  const pushes = typeof st.takePushes === "function" ? st.takePushes() : [];
  for (const p of pushes) sendTo(characterId, p);
  // #160: màn Kỹ năng đang mở nghe đúng reply `SkillUpgradeInfo` (SkillView.js) — đẩy reply đó để số
  // điểm đổi ngay; nhân vật không mở màn thì mở lại là thấy (cùng số đã ghi xuống state).
  const sk = ok.find((x) => x.skill);
  if (sk && sk.afterLeft !== undefined) {
    sendTo(characterId, { func_name: "SkillUpgradeInfo", data: { leftCount: n(sk.afterLeft), lastTime: n(sk.afterLast) } });
  }
  return {
    applied: ok.length, rejected, pendingIds: ok.map((x) => n(x.d.pending_id)).filter(Boolean),
    rejectedIds, rejectedWhy,
  };
}

async function onCharacterDelta(ev) {
  const characterId = n(ev.character_id);
  if (!characterId) return;
  // T82: đơn nạp còn mang `usd` + `at` (admin/api/recharge.js) — PHẢI chuyển tiếp xuống applyDeltas;
  // chỉ giữ kind/ref_id/delta thì sổ `misc.recharge.log` mất tiền của đơn nạp lúc nhân vật ONLINE.
  const deltas = (ev.changes || []).map((c) => {
    const d = {
      kind: c.kind, ref_id: c.ref_id === undefined ? null : c.ref_id,
      delta: n(c.delta), pending_id: c.pending_id,
    };
    if (c.usd !== undefined) d.usd = n(c.usd);
    if (c.at !== undefined) d.at = n(c.at);
    return d;
  });
  const res = applyDeltas(characterId, deltas, {
    adminId: ev.admin_id,
    params: { reason: ev.reason, audit_id: ev.audit_id, mode: ev.mode, source: "web_admin" },
  });
  if (!res) {
    // Offline: admin đã ghi DB trực tiếp (mode direct) hoặc hàng đợi sẽ được xử lý lúc Login.
    console.log("[admin-notify] nhân vật " + characterId + " không online — bỏ qua delta (xử lý lúc Login)");
    return;
  }
  await persist.idle();
  await markPending(res.pendingIds, "applied");
  await markPending(res.rejectedIds, "rejected", res.rejectedWhy);
  if (res.rejected.length) {
    console.log("[admin-notify] " + res.rejected.length + " delta bị từ chối cho nhân vật " + characterId + ": " + res.rejectedWhy);
  }
  pushAttr(characterId);
  console.log("[admin-notify] áp " + res.applied + " delta của admin cho nhân vật " + characterId +
    " (audit " + ev.audit_id + ")" + (res.rejected.length ? ", " + res.rejected.length + " bị từ chối" : ""));
}

// J471: một tài khoản chỉ online ở MỘT thiết bị (như game gốc/Shinobi/Hồi Ức: lệnh đẩy "Kickout").
// Gọi lúc Login TRƯỚC khi track socket mới ⇒ mọi socket KHÁC của cùng tài khoản (mọi server) nhận
// Kickout — client gốc (Game.kickOut) tự ngắt, huỷ tự kết nối lại, hiện LANSTR.errordoublelogin rồi về
// màn logo — sau đó server đóng socket. State nhân vật dùng chung (state.js) nên không mất dữ liệu.
function kickDup(ws) {
  const st = ws && ws._state;
  const account = n(st && st.player && st.player.user_id);
  if (!account) return 0;
  const raw = JSON.stringify({ func_name: "Kickout", data: {} });
  let kicked = 0;
  for (const set of sockets.values()) {
    for (const o of Array.from(set)) {
      const os = o._state;
      if (o === ws || !os || !os.player || n(os.player.user_id) !== account) continue;
      o._kicked = true;
      try { o.send(raw); } catch (e) { /* đã đóng */ }
      setTimeout(() => { try { o.close(4001, "dup"); } catch (e) { /* đã đóng */ } }, 500);
      kicked += 1;
    }
  }
  return kicked;
}

// Khoá tài khoản: gửi Login lỗi 4 rồi đóng mọi socket của tài khoản đó.
// T12m: dùng chung cho cả XOÁ tài khoản (câu lỗi khác nhau, xem `kick` bên dưới).
function kick(account, msg) {
  let kicked = 0;
  for (const set of sockets.values()) {
    for (const ws of set) {
      const st = ws._state;
      if (!st || !st.player || n(st.player.user_id) !== account) continue;
      try {
        ws.send(JSON.stringify({ func_name: "Login", error: { code: 4, msg }, data: {} }));
        setTimeout(() => { try { ws.close(); } catch (e) { /* đã đóng */ } }, 100);
        kicked += 1;
      } catch (e) { /* đã đóng */ }
    }
  }
  return kicked;
}

// T31 (#178): ngắt MỌI người chơi đang online (bảo trì toàn bộ — console đã đổi servers.status trước
// nên Login kế tiếp bị từ chối mã 7). Gói Login lỗi 7 kèm ĐÚNG câu tiếng Việt của GM; client hiện câu
// đó rồi đóng kết nối — cùng cách `kick` (T12m) đang dùng cho tài khoản bị khoá/xoá.
function kickAll(msg) {
  let kicked = 0;
  for (const set of sockets.values()) {
    for (const ws of set) {
      // T153: tài khoản TESTER phải CÒN kết nối sau bảo trì toàn bộ để kiểm server trước khi mở.
      if (ws._isTester) continue;
      try {
        ws.send(JSON.stringify({ func_name: "Login", error: { code: 7, msg }, data: {} }));
        setTimeout(() => { try { ws.close(); } catch (e) { /* đã đóng */ } }, 100);
        kicked += 1;
      } catch (e) { /* đã đóng */ }
    }
  }
  return kicked;
}

// Nhân vật có ít nhất MỘT socket KHÔNG phải tester — chỉ những nhân vật này mới bị ngắt (và mới cần chờ
// đóng) khi bảo trì toàn bộ. Tester sống ở nhân vật nào thì nhân vật đó không nằm trong danh sách chờ.
function kickableCharacterIds() {
  const ids = [];
  for (const [charId, set] of sockets) {
    for (const ws of set) {
      if (!ws._isTester) { ids.push(charId); break; }
    }
  }
  return ids;
}

// Bảo trì toàn bộ: THỨ TỰ bắt buộc — ghi xong dữ liệu đã trả lời TRƯỚC khi ngắt (người chơi vừa nhận
// quà/bấm lệnh phải còn sau khi console bảo trì), rồi mới gửi Login lỗi 7 + đóng socket, rồi chờ những
// lần ghi "Disconnect" (xoá cờ tạm) của chính các socket vừa đóng xong. Không mất tiến trình.
async function onMaintenanceKick(ev) {
  const notice = String((ev && ev.notice) || "").slice(0, 300) || "Máy chủ đang bảo trì";
  const flushed = await persist.flush(15000).catch(() => false);
  const ids = kickableCharacterIds();
  const kicked = kickAll(notice);
  const quiet = ids.length ? await waitSocketsClosed(ids, 8000) : true;
  await persist.flush(15000).catch(() => false);
  console.log("[admin-notify] bảo trì toàn bộ: ghi xong=" + flushed + ", ngắt " + kicked + " socket" +
    (quiet ? "" : " (còn socket chưa đóng)"));
  return kicked;
}

function onAccountBan(ev) {
  const account = n(ev.account);
  if (!account) return 0;
  const kicked = kick(account, "Tài khoản đã bị khóa");
  if (kicked) console.log("[admin-notify] ngắt " + kicked + " kết nối của tài khoản bị khoá " + account);
  return kicked;
}

// ---------- T12m: XOÁ TÀI KHOẢN (xoá mềm / xoá vĩnh viễn / khôi phục) ----------
// Thứ tự bắt buộc khi nhân vật ĐANG online — ngược lại thì state chung bị ghi đè lại:
//   1. Login đã bị chặn từ trước (web admin ghi accounts.deleted_at trong transaction rồi mới NOTIFY),
//   2. ngắt socket NGAY (cùng đường ban: gói Login lỗi 4 + đóng),
//   3. chờ socket cuối đóng và persist của nhân vật đó ghi xong,
//   4. mới gỡ khỏi state chung (arena/bang/chat/danh bạ tên) — game là chủ ghi nên gỡ trong RAM + lưu.
// persist còn chặn thêm ở tầng DB (db/persist.js: không ghi characters của tài khoản đã xoá), nên lần
// ghi "Disconnect" cuối cùng của phiên không làm tên/cấp của nhân vật "mọc" lại.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitSocketsClosed(ids, ms) {
  const end = Date.now() + (ms || 8000);
  for (;;) {
    const busy = ids.some((id) => sockets.has(n(id)));
    if (!busy) {
      // Nhường một nhịp cho handler "close" kịp xếp lần ghi "Disconnect" vào hàng đợi persist.
      await sleep(60);
      return true;
    }
    if (Date.now() > end) return false;
    await sleep(40);
  }
}

async function onAccountDelete(ev) {
  const account = n(ev.account);
  const chars = (ev.characters || []).map((c) => ({
    id: n(c.id), server_id: n(c.server_id), name: String(c.name || ""),
  })).filter((c) => c.id);
  if (!account && !chars.length) return 0;
  const denied = E.accountDeleted();
  const kicked = account ? kick(account, denied.error.msg) : 0;
  if (kicked) console.log("[admin-notify] ngắt " + kicked + " kết nối của tài khoản bị xoá " + account);
  const ids = chars.map((c) => c.id);
  if (ids.length) {
    const quiet = await waitSocketsClosed(ids, 8000);
    if (!quiet) console.log("[admin-notify] socket của nhân vật " + ids.join(",") + " chưa đóng hết — vẫn gỡ state chung");
    for (const id of ids) await persist.idleFor(id);
  }
  const AD = require("./account_delete");
  const out = await AD.purgeLocal(chars).catch((e) => {
    console.log("[admin-notify] lỗi gỡ state chung khi xoá tài khoản: " + e.message);
    return [];
  });
  console.log("[admin-notify] xoá tài khoản " + account + ": gỡ " + out.length + " nhân vật khỏi state chung");
  return kicked;
}

// Xoá VĨNH VIỄN (sau xoá mềm): các dòng characters đã bị DELETE ở transaction của web admin nên không
// còn state nào để áp; vẫn gỡ LẠI lần nữa cho chắc (idempotent) và nhả tên khỏi danh bạ.
async function onAccountPurge(ev) {
  const chars = (ev.characters || []).map((c) => ({
    id: n(c.id), server_id: n(c.server_id), name: String(c.name || ""),
  })).filter((c) => c.id);
  if (!chars.length) return 0;
  const AD = require("./account_delete");
  for (const ch of chars) {
    // Nhân vật đã bị xoá thật: bỏ khỏi registry online + hàng đợi ghi của nó (nếu còn) để không ai
    // "hồi sinh" một dòng characters vừa DELETE (persist cũng đã chặn ở tầng DB).
    persist.untrack({ player: { id: ch.id } });
  }
  const out = await AD.purgeLocal(chars).catch(() => []);
  console.log("[admin-notify] xoá vĩnh viễn: dọn state chung của " + out.length + " nhân vật");
  return out.length;
}

// Khôi phục (bỏ xoá mềm): giữ lại tên đã trả trong danh bạ tên của tiến trình, nếu không hai người có
// thể cùng lấy một tên (DB chỉ chặn ở lần ghi và ghi lỗi vào error_log).
function onAccountRestore(ev) {
  const AD = require("./account_delete");
  const reserved = AD.reserveNames(ev.characters || []);
  console.log("[admin-notify] khôi phục tài khoản " + n(ev.account) + ": giữ " + reserved + " tên trong danh bạ");
  return reserved;
}

// ---------- T7b: thư mới, thông báo mới, danh sách mã quà tặng ----------
// Thư GM nằm ở bảng `mail` (admin đã INSERT trong transaction của nó), nên chỉ cần nạp lại hòm thư
// của nhân vật đang online rồi đẩy `MessageInfo` — client bật chấm đỏ thư ngay (MainScene.js:1169).
async function onMailNew(ev) {
  const characterId = n(ev.character_id);
  if (!characterId) return 0;
  const st = S.onlineState(characterId);
  if (!st) return 0;                       // offline: Login sau sẽ nạp (mail_store.refresh)
  await mailStore.refresh(st);
  const sent = sendTo(characterId, { func_name: "MessageInfo", data: { messages: st.mails } });
  console.log("[admin-notify] nhân vật " + characterId + " nhận " + st.mails.length + " thư (đẩy " + sent + " socket)");
  return sent;
}

// Thông báo mới: nạp lại danh sách rồi đẩy `LanternInfo` (chữ chạy) cho người chơi đang online của
// server đó (server_id null = mọi server). Thông báo màn đăng nhập tự có ở lần gọi `get_notifications`.
// T3q7: tên gói push phải là tên client NGHE (`SVRCMD.LanternInfo`, MainScene.js:1566 đọc
// `data.data.lanterns`); gói `Lantern` trước đây không ai nhận nên chữ chạy mới không hiện ngay.
// J154: console vừa đổi cấu hình giao diện màn chính (`server_state` 'uiConfig', admin/api/uiconfig.js).
// Nạp lại cache của tiến trình RỒI đẩy `UiConfig` cho mọi socket đang mở, để người chơi thấy icon
// ẩn/hiện và quà nạp đầu mới ngay — không phải thoát vào lại màn chính. Cùng đường push với
// onAnnouncement (client nghe bằng tên lệnh `UiConfig`, MainScene.js đăng ký listener đó).
async function onUiConfig() {
  const data = UICFG.publicCfg(await UICFG.loadCfg(true));
  let sent = 0;
  for (const [, set] of sockets) {
    for (const ws of set) {
      try { if (ws._ready) { ws.send(JSON.stringify({ func_name: "UiConfig", data })); sent += 1; } } catch (e) { /* socket đã đóng */ }
    }
  }
  console.log("[admin-notify] nạp lại cấu hình giao diện — đẩy " + sent + " socket");
  return sent;
}

// J159: console vừa sửa quà xếp hạng (`server_state` 'rankRewards', admin/api/rankrewards.js). Nạp
// lại cache của tiến trình RỒI đẩy `RankRewardOverride` cho mọi socket đang mở, để màn thưởng hạng vẽ
// quà mới ngay; người chơi đăng nhập lại cũng nhận gói này ở Login (index.js).
async function onRankRewards() {
  const data = RANKR.forClient(await RANKR.load(true));
  let sent = 0;
  for (const [, set] of sockets) {
    for (const ws of set) {
      try { if (ws._ready) { ws.send(JSON.stringify({ func_name: "RankRewardOverride", data })); sent += 1; } } catch (e) { /* socket đã đóng */ }
    }
  }
  console.log("[admin-notify] nạp lại quà xếp hạng — đẩy " + sent + " socket");
  return sent;
}

async function onAnnouncement(ev) {
  await announceStore.reload().catch(() => 0);
  const serverId = ev && ev.server_id ? n(ev.server_id) : 0;
  const row = (ev && ev.announcement) || null;
  let sent = 0;
  if (row && row.kind === "marquee" && row.enabled !== false) {
    for (const [charId, set] of sockets) {
      const st = S.onlineState(charId);
      if (serverId && st && n(st.server_id) !== serverId) continue;
      // Mỗi nhân vật nhận danh sách chữ chạy của CHÍNH server mình (lanterns() lọc theo server + hạn).
      const pkg = { func_name: "LanternInfo", data: { lanterns: announceStore.lanterns(st ? n(st.server_id) : 0) } };
      for (const ws of set) {
        try { if (ws._ready) { ws.send(JSON.stringify(pkg)); sent += 1; } } catch (e) { /* đã đóng */ }
      }
    }
  }
  console.log("[admin-notify] thông báo mới" + (serverId ? " cho server " + serverId : " (mọi server)") + " — đẩy " + sent + " socket");
  return sent;
}

// Đóng/bảo trì server: người chơi đang chơi nhận ngay thông báo (chữ chạy) của GM. Việc CHẶN vào
// server nằm ở index.js handleLogin (đọc servers.status) — không ngắt người đang chơi để không mất
// tiến trình của họ.
function onServerStatus(ev) {
  const serverId = n(ev && ev.server_id);
  const status = String((ev && ev.status) || "");
  if (!serverId || status === "open") return 0;
  const head = status === "closed" ? "Máy chủ đã đóng" : "Máy chủ đang bảo trì";
  const msg = head + (ev.notice ? " — " + ev.notice : "");
  // `from`/`to`/`interval` là GIÂY và BẮT BUỘC: client (MainScene.js, listener `Lantern`) chỉ đưa
  // thông báo vào hàng chữ chạy khi `now <= to*1000`; thiếu `to` thì tin nhắn GM bị bỏ im lặng.
  const nowSec = Math.floor(Date.now() / 1000);
  const pkg = { func_name: "Lantern", data: { lantern: {
    id: 0, type: 1, msg, params: [], from: nowSec, to: nowSec + 3600, interval: 10 } } };
  let sent = 0;
  // T153: đổi trạng thái server CHỈ đẩy chữ chạy, không ngắt ai — tester cũng nhận thông báo và vẫn
  // giữ kết nối (chặn vào server kiểm ở index.js handleLogin, có miễn trừ cho is_tester).
  for (const [charId, set] of sockets) {
    const st = S.onlineState(charId);
    if (st && n(st.server_id) !== serverId) continue;
    for (const ws of set) {
      try { if (ws._ready) { ws.send(JSON.stringify(pkg)); sent += 1; } } catch (e) { /* đã đóng */ }
    }
  }
  console.log("[admin-notify] server " + serverId + " -> " + status + ", đẩy thông báo cho " + sent + " socket");
  return sent;
}

// J146: "Reset như mới mở" một server. Ngắt mọi kết nối ĐANG Ở đúng server đó (Login lỗi 5 kèm câu của
// GM) rồi xoá kho RAM của server, để lần vào sau là thế giới mới — KHÔNG cần khởi động lại tiến trình.
// Thứ tự bắt buộc (giống onMaintenanceKick): ghi xong dữ liệu đã trả lời -> gửi lỗi + đóng socket -> chờ
// socket cuối đóng & persist ghi xong -> mới bỏ kho RAM. Kho của server khác và kho chung (server_id = 0
// — Liên server) không đụng tới.
function kickServer(serverId, msg) {
  const sid = n(serverId);
  let kicked = 0;
  for (const [charId, set] of sockets) {
    const st = S.onlineState(charId);
    if (!st || n(st.server_id) !== sid) continue;
    for (const ws of set) {
      try {
        ws.send(JSON.stringify({ func_name: "Login", error: { code: 5, msg }, data: {} }));
        setTimeout(() => { try { ws.close(); } catch (e) { /* đã đóng */ } }, 100);
        kicked += 1;
      } catch (e) { /* đã đóng */ }
    }
  }
  return kicked;
}

async function onServerKick(ev, dropMemory) {
  const serverId = n(ev && ev.server_id);
  if (!serverId) return 0;
  const msg = String((ev && ev.notice) || "").slice(0, 300) || "Máy chủ đã đóng — dữ liệu được đặt lại";
  const ids = [];
  for (const [charId] of sockets) {
    const st = S.onlineState(charId);
    if (st && n(st.server_id) === serverId) ids.push(charId);
  }
  // J146b: KHÔNG để một lỗi ở đường ngắt/reset (khoá ngoại khi nhân vật đã bị xoá, socket đã đóng, danh bạ
  // tên đang tải) làm chết tiến trình game. Từng bước đều có lỗi riêng, cuối cùng vẫn trả số socket đã ngắt.
  let flushed = false;
  let kicked = 0;
  let quiet = true;
  let dropped = false;
  try {
    flushed = await persist.flush(15000).catch(() => false);
    kicked = kickServer(serverId, msg);
    quiet = ids.length ? await waitSocketsClosed(ids, 8000) : true;
    if (dropMemory) {
      // Reset đã XOÁ nhân vật của server trong DB: bỏ mọi lần ghi còn xếp hàng của các phiên vừa ngắt để
      // state RAM cũ không được ghi lại (khoá ngoại / nhân vật "mọc lại"), rồi mới ghi nốt phần còn lại.
      try { persist.dropCharacters(ids); } catch (e) { console.log("[admin-notify] bỏ lần ghi cũ: " + e.message); }
      await persist.flush(15000).catch(() => false);
      try { dropped = require("./server_store").forget(serverId); } catch (e) { console.log("[admin-notify] bỏ kho RAM: " + e.message); }
      try { require("./ranked").purgeServer(serverId); } catch (e) { console.log("[admin-notify] Đấu Hạng: " + e.message); }   // J462
      // Danh bạ tên (name_index) cache theo server: sau reset tên của nhân vật đã xoá phải dùng lại được.
      try { console.log("[admin-notify] gỡ dòng Liên server của server " + serverId + ": " + JSON.stringify(require("./cross_clean").purgeRam(serverId))); } catch (e) { console.log("[admin-notify] gỡ kho chung: " + e.message); }
      try { require("./name_index").reset(); } catch (e) { console.log("[admin-notify] xoá danh bạ tên: " + e.message); }
    } else {
      await persist.flush(15000).catch(() => false);
    }
  } catch (e) {
    console.log("[admin-notify] ngắt server " + serverId + " lỗi (bỏ qua, tiến trình vẫn chạy): " + e.message);
  }
  console.log("[admin-notify] server " + serverId + (dropMemory ? " reset" : " ngắt") + ": ghi xong=" + flushed +
    ", ngắt " + kicked + " socket" + (quiet ? "" : " (còn socket chưa đóng)") +
    (dropMemory ? ", bỏ kho RAM=" + dropped + ", xoá danh bạ tên" : ""));
  return kicked;
}

function handle(payload) {
  let ev;
  try { ev = JSON.parse(payload); } catch (e) { return Promise.resolve(); }
  if (!ev || !ev.type) return Promise.resolve();
  if (ev.type === "character_delta") return onCharacterDelta(ev).catch((e) => console.log("[admin-notify] lỗi áp delta: " + e.message));
  if (ev.type === "account_ban") { onAccountBan(ev); return Promise.resolve(); }
  // T31 (#178): bảo trì toàn bộ — console đã đổi servers.status xong; ghi dữ liệu rồi ngắt mọi socket.
  if (ev.type === "maintenance_kick") return onMaintenanceKick(ev).catch((e) => console.log("[admin-notify] lỗi ngắt bảo trì: " + e.message));
  // T12m: xoá mềm / xoá vĩnh viễn / khôi phục tài khoản (web admin).
  if (ev.type === "account_delete") return onAccountDelete(ev).catch((e) => console.log("[admin-notify] lỗi xoá tài khoản: " + e.message));
  if (ev.type === "account_purge") return onAccountPurge(ev).catch((e) => console.log("[admin-notify] lỗi xoá vĩnh viễn: " + e.message));
  if (ev.type === "account_restore") { onAccountRestore(ev); return Promise.resolve(); }
  if (ev.type === "server_status") { onServerStatus(ev); return Promise.resolve(); }
  // J146: console reset dữ liệu một server — ngắt kết nối của server đó (server_kick: trước khi xoá DB,
  // server_reset: sau khi xoá, kèm bỏ kho RAM + danh bạ tên của server).
  if (ev.type === "server_kick") return onServerKick(ev, false).catch((e) => console.log("[admin-notify] lỗi ngắt server: " + e.message));
  if (ev.type === "server_reset") return onServerKick(ev, true).catch((e) => console.log("[admin-notify] lỗi reset server: " + e.message));
  if (ev.type === "mail_new") return onMailNew(ev).catch((e) => console.log("[admin-notify] lỗi nạp thư: " + e.message));
  if (ev.type === "announcement") return onAnnouncement(ev).catch((e) => console.log("[admin-notify] lỗi nạp thông báo: " + e.message));
  // J135: console vừa đổi tài khoản nhận chuyển khoản ⇒ bỏ cache để lệnh WalletInfo/CreateOrder kế
  // tiếp dựng QR bằng cấu hình mới (cache 5 s chỉ là lưới an toàn khi lỡ mất NOTIFY).
  if (ev.type === "wallet_cfg") return WALLET.loadCfg(true).then(() => undefined).catch((e) => console.log("[admin-notify] nạp lại cấu hình ví: " + e.message));
  // J154: đổi cấu hình giao diện màn chính / quà nạp đầu ⇒ nạp lại + đẩy `UiConfig` cho người online.
  if (ev.type === "ui_config") return onUiConfig().catch((e) => console.log("[admin-notify] nạp lại cấu hình giao diện: " + e.message));
  // J159: đổi quà xếp hạng ⇒ nạp lại + đẩy `RankRewardOverride` cho người online.
  // J462: admin sửa bảng quà Đấu Hạng ⇒ nạp lại ngay (RankedInfo/RankedCup kế tiếp thấy bảng mới)
  if (ev.type === "ranked_rewards") return require("./ranked_rewards").load(true).then(() => console.log("[admin-notify] nạp lại quà Đấu Hạng")).catch((e) => console.log("[admin-notify] nạp lại quà Đấu Hạng: " + e.message));
  if (ev.type === "rank_rewards") return onRankRewards().catch((e) => console.log("[admin-notify] nạp lại quà xếp hạng: " + e.message));
  // T178: đổi bảng quà Battle Pass ⇒ nạp lại cache; BattlePassInfo/Claim kế tiếp dùng bảng mới (không đẩy gói).
  if (ev.type === "gb_rewards") return GBR.load(true).then(() => console.log("[admin-notify] nạp lại bảng quà Boss Guild")).catch((e) => console.log("[admin-notify] nạp lại quà Boss Guild: " + e.message));
  if (ev.type === "bp_rewards") return BPR.load(true).then(() => console.log("[admin-notify] nạp lại bảng quà Battle Pass")).catch((e) => console.log("[admin-notify] nạp lại quà Battle Pass: " + e.message));
  // J445: admin sửa vòng quay (data/lucky_wheels.json) ⇒ nạp lại ngay; LuckyInfo/Lucky kế tiếp dùng bản mới.
  if (ev.type === "lucky") {
    const r = require("./lucky_store").reload();
    console.log(r.ok ? "[admin-notify] nạp lại vòng quay: " + r.count + " vòng" : "[admin-notify] KHÔNG nạp được vòng quay: " + r.error);
    return Promise.resolve();
  }
  if (ev.type === "events") {
    const r = ACTIVITY.reload();
    if (r.ok) console.log("[admin-notify] nạp lại lịch sự kiện: " + r.count + " sự kiện");
    else console.log("[admin-notify] KHÔNG nạp được lịch sự kiện: " + r.error);
    return Promise.resolve();
  }
  if (ev.type === "gift_codes") {
    return giftStore.reload()
      .then((n2) => console.log("[admin-notify] nạp lại " + n2 + " mã quà tặng"))
      .catch((e) => console.log("[admin-notify] lỗi nạp mã quà tặng: " + e.message));
  }
  return Promise.resolve();
}

// ---------- trạng thái online trong DB (admin đọc cột này để biết có được ghi trực tiếp không) ----------
// Xoá `online_at` của những dòng KHÔNG còn socket nào — dấu vết của tiến trình game chết (SIGKILL, mất
// điện, thoát không kịp đóng socket). Chạy MỘT lần lúc khởi động, trước khi mở cổng, nên chưa có ai
// Login: mọi dòng còn online_at đều là mồ côi. Không quét theo nhịp phút: nếu quét lúc đang chạy, một
// tiến trình thứ hai nối cùng DB sẽ xoá dấu phiên của tiến trình kia.
async function sweepOrphans() {
  const { rowCount } = await pool.query("UPDATE characters SET online_at = NULL WHERE online_at IS NOT NULL")
    .catch((e) => {
      console.log("[admin-notify] không quét được online_at mồ côi: " + e.message);
      return { rowCount: 0 };
    });
  if (rowCount) console.log("[admin-notify] dọn " + rowCount + " dòng online_at mồ côi (tiến trình trước đã chết)");
  return rowCount;
}

// ---------- hàng đợi admin_pending còn sót (admin ghi lúc tưởng nhân vật online nhưng không phải) ----------
async function applyPending(characterId) {
  const { rows } = await pool.query(
    "SELECT id, kind, ref_id, delta, reason, audit_id, admin_id, created_at FROM admin_pending_changes " +
    "WHERE character_id = $1 AND status = 'pending' ORDER BY id",
    [characterId]
  ).catch(() => ({ rows: [] }));
  if (!rows.length) return 0;
  const st = S.onlineState(characterId);
  if (!st) return 0;
  // T82: hàng đợi nạp mang số $ nguyên ở `ref_id` (admin/api/recharge.js) và thời điểm đơn ở
  // `created_at` — cần cho sổ `misc.recharge.log` của sự kiện types 1 khi nhân vật Online muộn.
  const deltas = rows.map((r) => {
    const d = { kind: r.kind, ref_id: r.ref_id === null ? null : n(r.ref_id), delta: n(r.delta), pending_id: Number(r.id) };
    if (String(r.kind) === "recharge" && r.ref_id !== null) {
      d.usd = n(r.ref_id);
      d.at = Math.floor(new Date(r.created_at).getTime() / 1000);
    }
    return d;
  });
  const first = rows[0];
  const res = applyDeltas(characterId, deltas, {
    adminId: n(first.admin_id),
    params: { reason: first.reason, audit_id: n(first.audit_id), mode: "queued-on-login", source: "web_admin" },
  });
  await persist.idle();
  await markPending(res.pendingIds, "applied");
  await markPending(res.rejectedIds, "rejected", res.rejectedWhy);
  if (res.rejected.length) {
    console.log("[admin-notify] " + res.rejected.length + " thay đổi chờ bị từ chối khi Login nhân vật " + characterId + ": " + res.rejectedWhy);
  }
  console.log("[admin-notify] áp " + res.applied + " thay đổi chờ của admin cho nhân vật " + characterId + " lúc Login");
  return res.applied;
}

// Gọi từ index.js sau khi Login đăng ký nhân vật: theo dõi socket + xử lý hàng đợi còn sót.
// `online_at` đã được đặt trong transaction nạp nhân vật (db/characters.js getOrCreate).
function onLogin(ws) {
  const st = ws && ws._state;
  if (!st || !st.player) return Promise.resolve();
  const id = n(st.player.id);
  track(ws);
  return applyPending(id).catch((e) => {
    console.log("[admin-notify] lỗi xử lý hàng đợi lúc Login: " + e.message);
  });
}

// Gọi từ index.js khi socket cuối cùng của nhân vật đóng VÀ persist của nhân vật đã ghi xong.
function onLastSocketGone(st) {
  const id = n(st && st.player && st.player.id);
  if (!id) return Promise.resolve();
  return pool.query("UPDATE characters SET online_at = NULL WHERE id = $1", [id])
    .catch((e) => console.log("[admin-notify] không cập nhật được online_at: " + e.message));
}

// ---------- LISTEN ----------
function listen() {
  started = true;
  pool.connect().then((client) => {
    listener = client;
    client.on("notification", (msg) => { if (msg.channel === CHANNEL) handle(msg.payload); });
    client.on("error", (e) => {
      console.log("[admin-notify] mất kết nối LISTEN: " + e.message);
      listener = null; started = false;
      if (!closed) setTimeout(start, 5000);
    });
    return AC.channelOf(client).then((ch) => {
      CHANNEL = ch; // kênh theo schema của chính kết nối này (xem admin_channel.js)
      return client.query(AC.listenSql(ch));
    }).then(() => {
      console.log("[admin-notify] đang nghe kênh " + CHANNEL + " (thay đổi từ web admin)");
    });
  }).catch((e) => {
    console.log("[admin-notify] không LISTEN được: " + e.message);
    listener = null; started = false;
    if (!closed) setTimeout(start, 5000);
  });
}

// T177 Giờ Vàng: client gốc không tự hẹn chữ chạy tương lai đúng (scheduleOnce nhận GIÂY, MainScene truyền ms)
// ⇒ server ĐẨY LanternInfo khi trạng thái Giờ Vàng đổi (bắt đầu / còn 10 phút / hết / cuối tuần).
let goldTimer = null, goldPhase = null;
function pushLanterns(reason) {
  let sent = 0;
  for (const [charId, set] of sockets) {
    const st = S.onlineState(charId);
    const pkg = JSON.stringify({ func_name: "LanternInfo", data: { lanterns: announceStore.lanterns(st ? n(st.server_id) : 0) } });
    for (const ws of set) {
      try { if (ws._ready) { ws.send(pkg); sent += 1; } } catch (e) { /* đã đóng */ }
    }
  }
  console.log("[golden-hour] " + reason + " — đẩy chữ chạy " + sent + " socket");
  return sent;
}
function goldTick() {
  const p = require("./golden_hour").phase();
  if (goldPhase !== null && p !== goldPhase) pushLanterns("đổi trạng thái " + (goldPhase || "-") + " → " + (p || "-"));
  goldPhase = p;
}

function start() {
  if (started || closed) return;
  listen();
  if (!goldTimer) {
    goldTick();
    goldTimer = setInterval(goldTick, 30000);
    if (goldTimer.unref) goldTimer.unref();
  }
}

// T9: dừng tiến trình. Kết nối LISTEN chiếm một client của pool MÃI MÃI, nên pool.end() sẽ chờ nó
// (systemd phải SIGKILL sau TimeoutStopSec và lần ghi cuối có thể chưa xong). Trả nó về pool trước.
function stop() {
  closed = true;
  started = false;
  if (goldTimer) { clearInterval(goldTimer); goldTimer = null; }
  const c = listener;
  listener = null;
  if (!c) return Promise.resolve();
  return Promise.resolve(c.query(AC.unlistenSql(CHANNEL))).catch(() => {}).then(() => { c.release(); });
}

module.exports = {
  start, stop, track, untrack, onLogin, kickDup, onLastSocketGone, sweepOrphans, onAccountBan, onCharacterDelta, applyPending,
  onAccountDelete, onAccountPurge, onAccountRestore, kick, kickAll, onMaintenanceKick,
  onMailNew, onAnnouncement, applyDeltas, sendTo, goldTick, pushLanterns,
  pushAttr, handle, CHANNEL, ATTR_FIELD, MISC_KIND, COUNTER_KIND, sockets,
};
