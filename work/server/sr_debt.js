// J400 (24/11): NỢ MẢNH SR. Scroll Exchange (120004..120008) từng trao nhầm 150 THUẬT SR thay vì 150 MẢNH
// SR; 2 nhân vật đã dùng số thuật đó tiến giai. Người dùng chốt: không hạ bậc, không lấy đồ — nhân vật
// có `misc.srDebt` > 0 đổi ở các dòng mảnh SR chỉ nhận 100 mảnh/lượt (thay vì 150), mỗi lượt trả 50 mảnh
// nợ; hết nợ thì tự về 150 như mọi người. Không hiện dòng chữ nào. Nợ ghi tay trên VPS (admin/DB).
const S = require("./state");

const FRAG_IDS = new Set([31701, 31702, 31703, 31704, 31705]);
const PENALTY = 50;   // mảnh bị giữ lại mỗi lượt khi còn nợ (150 → 100)

const debtOf = (st) => Math.max(0, Number(((st || S.getState()).misc || {}).srDebt) || 0);

// Dòng quà có mảnh SR không? (rewards đã parse: [{type,item_id,amount}])
const isFragRow = (rewards) => rewards.some((r) => Number(r.type) === 1 && FRAG_IDS.has(Number(r.item_id)));

// Trả danh sách quà cho `count` lượt đổi, đã trừ nợ (và giảm nợ trong state).
function applyExchange(st, rewards, count) {
  let debt = debtOf(st);
  if (!debt || !isFragRow(rewards)) return rewards.map((r) => Object.assign({}, r, { amount: r.amount * count }));
  let cut = 0;
  for (let i = 0; i < count && debt > 0; i++) { const c = Math.min(PENALTY, debt); cut += c; debt -= c; }
  st.misc.srDebt = debt;
  return rewards.map((r) => {
    const frag = Number(r.type) === 1 && FRAG_IDS.has(Number(r.item_id));
    return Object.assign({}, r, { amount: Math.max(0, r.amount * count - (frag ? cut : 0)) });
  });
}

// GetAllEvents: nhân vật còn nợ thấy dòng mảnh SR ghi 100 (= 150 - 50), người khác giữ nguyên.
function viewEvents(st, events) {
  if (!debtOf(st)) return events;
  const out = {};
  for (const k of Object.keys(events)) {
    out[k] = events[k].map((e) => {
      const parts = String(e.items || "").split("-").filter(Boolean);
      if (!parts.some((p) => { const [t, id] = p.split(",").map(Number); return t === 1 && FRAG_IDS.has(id); })) return e;
      const items = parts.map((p) => {
        const [t, id, n] = p.split(",").map(Number);
        return t === 1 && FRAG_IDS.has(id) ? [t, id, Math.max(0, n - PENALTY)].join(",") : p;
      }).join("-");
      return Object.assign({}, e, { items });
    });
  }
  return out;
}

module.exports = { FRAG_IDS, PENALTY, debtOf, applyExchange, viewEvents };
