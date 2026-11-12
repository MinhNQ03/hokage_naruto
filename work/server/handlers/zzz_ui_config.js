// J154 — CẤU HÌNH GIAO DIỆN màn chính + quà nạp đầu (bảng `server_state`, server_id 0, name `uiConfig`).
//
// Người dùng 12/11: icon sự kiện trên màn chính đang gắn cứng trong `MainScene.js`, quà nạp đầu gắn
// cứng vào rương `box_drop[ConfigGlobalVar.FIRST_RECHARGE_ID]`, admin không sửa được.
//
// Hình dạng dữ liệu: { hidden: ["raid", ...], first_gift: null | [{type, item_id, amount}] }
//  · `hidden` = 7 khoá icon (client ẩn node rồi xếp lại, MainScene.js):
//      recharge        = btn_shop        (MainScene.js:1026)
//      sign            = btn_sign_in     (MainScene.js:1037)
//      activity        = btn_active      (MainScene.js:1042)
//      first_recharge  = this.btn_gift   (MainScene.js:1053)
//      medal           = nút vòng quay   (updateZhuanPanPos, MainScene.js:2786)
//      battlepass      = huy hiệu BP     (installBadge, MainScene.js:3336)
//      raid            = RAID BOSS       (RaidTeam.installEventEntry, MainScene.js:3544)
//  · `first_gift` = null ⇒ quà nạp đầu trao CẢ rương `box_drop[FIRST_RECHARGE_ID]` như cũ;
//    mảng ⇒ trao đúng các dòng đó. Dòng CÙNG hình dạng `state.boxDropRows` (state.js:809):
//    {type, item_id, amount}, `type` theo bảng BOXDROPTYPE của client
//    (baseConfig/ConfigBoxDrop.js:7-20; GiftView initGift vẽ `new GiftItem(row)` đọc
//    type/item_id/amount — GiftItem.js:17-55). Server trao bằng đúng `S.grant(row)` như mở rương.
//
// Mẫu đọc/ghi cache: work/server/wallet.js:28-33 (STATE_SERVER/STATE_NAME) và :143-158 (readCfg/loadCfg).
const { pool } = require("../db/config");

const STATE_SERVER = 0;
const STATE_NAME = "uiConfig";

// 7 khoá icon client hiểu. Khoá lạ bị bỏ (không đoán khoá mới).
const KEYS = ["recharge", "sign", "activity", "first_recharge", "raid", "medal", "battlepass"];
// Type hợp lệ = bảng BOXDROPTYPE (client baseConfig/ConfigBoxDrop.js:6-20). 1 vật phẩm, 2 trang bị,
// 3 ninja, 4 vàng, 5 kim cương, 6 hồn, 7 mảnh, 8 điểm Tranh Bá, 9 điểm đấu trường, 10 thể lực,
// 11 Xu Kage, 12 exp VIP, 13 bí kíp.
const TYPES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

function rowOf(r) {
  return {
    type: Math.round(Number(r && r.type)) || 0,
    item_id: Math.round(Number(r && r.item_id)) || 0,
    amount: Math.round(Number(r && r.amount)) || 0,
  };
}
function rowOk(r) {
  if (TYPES.indexOf(r.type) < 0) return false;
  if (!Number.isFinite(r.amount) || r.amount < 1) return false;
  // Tiền/điểm/exp không có item_id (bảng BOXDROPTYPE dùng item_id 0 cho chúng).
  if (Number(r.type) === 4 || Number(r.type) === 5 || Number(r.type) === 10 || Number(r.type) === 12) return true;
  return r.item_id > 0;
}

// Chuẩn hoá dữ liệu đọc từ DB/admin: khoá lạ bị bỏ, dòng sai bị bỏ, mảng rỗng ⇒ null (về mặc định).
function sanitize(raw) {
  const d = raw && typeof raw === "object" ? raw : {};
  const want = Array.isArray(d.hidden) ? d.hidden : [];
  const hidden = KEYS.filter((k) => want.indexOf(k) >= 0);
  let first = null;
  if (Array.isArray(d.first_gift)) {
    const rows = d.first_gift.map(rowOf).filter(rowOk);
    if (rows.length) first = rows;
  }
  return { hidden, first_gift: first };
}

async function readCfg() {
  const { rows } = await pool.query("SELECT data FROM server_state WHERE server_id = $1 AND name = $2",
    [STATE_SERVER, STATE_NAME]);
  return Object.assign({ present: !!rows[0] }, sanitize(rows[0] && rows[0].data));
}

let cfgCache = null;
let cfgAt = 0;
let cfgPromise = null;

// Cache 5 s như wallet.loadCfg: admin sửa xong NOTIFY ⇒ admin_notify gọi loadCfg(true).
function loadCfg(force) {
  const now = Date.now();
  if (!force && cfgCache && now - cfgAt < 5000) return Promise.resolve(cfgCache);
  if (cfgPromise) return cfgPromise;
  cfgPromise = readCfg()
    .then((c) => { cfgCache = c; cfgAt = Date.now(); cfgPromise = null; return c; })
    .catch((e) => { cfgPromise = null; throw e; });
  return cfgPromise;
}
function cfgNow() { return cfgCache || { present: false, hidden: [], first_gift: null }; }

// Dạng trả client/console: chỉ hai field hợp đồng.
function publicCfg(cfg) {
  const c = cfg || cfgNow();
  const hidden = (c.hidden || []).slice();
  const first = c.first_gift ? c.first_gift.map((r) => ({ type: r.type, item_id: r.item_id, amount: r.amount })) : null;
  return { hidden, first_gift: first, candy_per_period: require("../tunables").get("mine.candy_per_period") };
}

// Dòng quà nạp đầu admin đặt (null = dùng rương box_drop[FIRST_RECHARGE_ID] như cũ).
function firstGiftRows() {
  const c = cfgNow();
  if (!c.first_gift || !c.first_gift.length) return null;
  return c.first_gift.map((r) => ({ type: r.type, item_id: r.item_id, amount: r.amount }));
}

// Nạp sẵn lúc tiến trình khởi động: handler là hàm ĐỒNG BỘ (index.js:484 gọi thẳng fn()), nên
// claimFirst/UiConfig phải có cache sẵn thay vì chờ một lời gọi mạng.
loadCfg(true).catch((e) => console.log("[ui-config] không đọc được cấu hình: " + e.message));

module.exports = {
  UiConfig: () => publicCfg(cfgNow()),
  KEYS,
  TYPES,
  STATE_SERVER,
  STATE_NAME,
  sanitize,
  readCfg,
  loadCfg,
  cfgNow,
  publicCfg,
  firstGiftRows,
};
