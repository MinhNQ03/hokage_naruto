// J462 — định dạng 1 dòng nhật ký Đấu Hạng ([rank] {json} / bảng ranked_log) thành câu đọc được.
// Dùng CHUNG: tools/dsh/ranked_trace.sh (dòng lệnh) + admin trang "Đấu Hạng" (tra theo ID khi người chơi khiếu nại).
// Hàm thuần — không require gì (chạy được cả khi chỉ có node, không DB).
const sc = (s) => (s ? s.w + "–" + s.l : "");
function foeOf(j) {
  const f = j.foe || {};
  return f.fid ? (f.real ? "vs " + f.fid : "vs Ảnh") + (f.rev ? " (phục thù)" : "") + " rp" + f.rp : "";
}
// j = {ev, pid, ...}; trả mảng ô (đã bỏ ô rỗng)
function cells(j) {
  const who = "pid" + j.pid, foe = foeOf(j);
  let s;
  switch (j.ev) {
    case "start": s = ["VÀO VÁN", who, "loạt " + j.sid + " Bo" + j.n + " ván " + j.g + " (" + j.w + "–" + j.l + ")", foe, j.charged ? "trừ 1 lượt → còn " + j.left : "không trừ lượt",
      "cấm " + j.ban, "bị cấm " + j.banned, j.lock && j.lock.length ? "nghỉ " + j.lock : "", "đội " + j.ids, "thủ " + j.def, "lực " + j.pa + "/" + j.pd, "lá " + j.ac + "/" + j.dc, "seed " + j.seed]; break;
    case "game": s = ["KẾT QUẢ VÁN", who, "loạt " + j.sid + " ván " + j.g, j.win ? "THẮNG" : "thua", "tỉ số " + j.w + "–" + j.l, j.done ? "HẾT LOẠT" : "", j.rec ? "" : "⚑ không biên bản", j.fb ? "⚑ so lực (engine tắt)" : ""]; break;
    case "settle": s = ["CHỐT RP", who, "loạt " + j.sid + " Bo" + j.n + " " + j.w + "–" + j.l, j.win ? "THẮNG" + (j.sweep ? " trắng" : "") : "THUA", j.ff === 1 ? "⚑ bỏ/treo loạt" : j.ff === 2 ? "⚑ địch rời" : "",
      "RP " + j.rp0 + "→" + j.rp + " (" + (j.d >= 0 ? "+" : "") + j.d + ")", j.bounty ? "truy nã +" + j.bounty : "", j.gm && j.gm !== 1 ? "×" + j.gm : "", foe,
      j.def ? "thủ pid" + j.def.pid + " " + (j.def.d >= 0 ? "+" : "") + j.def.d + " → " + j.def.rp + " (ngày −" + j.def.dl + "/+" + j.def.dg + ")" : ""]; break;
    case "refund": s = ["HOÀN", who, j.why, "loạt " + j.sid + " ván " + j.g, j.charged ? "trả 1 lượt" : "không trừ nên không trả", "còn " + j.left]; break;
    case "drop": s = ["⚑ BỎ KẾT QUẢ VÁN", who, j.why, "loạt " + j.sid + " ván " + j.g, "hiện tại " + JSON.stringify(j.cur)]; break;
    case "rej": s = ["TỪ CHỐI", who, j.m, j.fid ? "đối thủ " + j.fid : "", j.rev ? "phục thù " + j.rev : "", j.tok ? "mã " + j.tok : ""]; break;
    case "quit": case "ttl": case "sweep": case "foegone":
      s = [{ quit: "BỎ LOẠT", ttl: "TREO QUÁ HẠN", sweep: "MÁY CHỦ QUÉT" + (j.all ? " (chốt mùa)" : ""), foegone: "ĐỊCH RỜI" }[j.ev], who, "loạt " + j.sid, sc(j), j.idle_s ? "treo " + Math.round(j.idle_s / 60) + " phút" : ""]; break;
    case "buy": s = ["MUA LƯỢT", who, j.kc + " KC", "lần " + j.buys, "còn " + j.left]; break;
    case "claim": s = ["NHẬN QUÀ BẬC", who, "bậc " + j.tier, JSON.stringify(j.items), j.usd ? "ví +$" + j.usd / 100 : ""]; break;
    case "usd": s = ["CỘNG VÍ $ / MỞ KHUNG", who, Number(j.cents) > 0 ? "+$" + Number(j.cents) / 100 : "", (j.dyn || []).length ? "khung " + j.dyn.join(",") : "", "khoá " + j.key, j.why]; break;
    case "season": s = ["CHỐT MÙA " + j.old + "→" + j.cur, j.n + " người", "top " + j.top]; break;
    case "smail": s = ["THƯ MÙA " + j.season, who, "rp " + j.rp + " đỉnh " + j.peak, j.n + " loạt", j.top ? "TOP " + j.top : "", (j.items || []).length ? JSON.stringify(j.items) : "(không quà: < 5 loạt)", j.usd ? "ví +$" + j.usd / 100 : ""]; break;
    case "cup-seed": s = ["GIẢI " + j.week + " CHỐT", j.cancel ? "HUỶ (" + j.n + " người)" : "hạt giống " + (j.seeds || []).join(",")]; break;
    case "cup-match": s = ["GIẢI " + j.week + " TRẬN " + j.key, j.a + " vs " + j.b, (j.s || []).join("–"), "thắng " + (j.w === "a" ? j.a : j.b), (j.g || []).some((g) => g[3]) ? "⚑ có ván so lực (engine lỗi)" : ""]; break;
    case "cup-vote": s = ["DỰ ĐOÁN", who, j.week + " " + j.key + " → " + j.side, "phiếu " + j.used + "/" + j.earned]; break;
    case "cup-mail": s = ["THƯ GIẢI", who, j.kind, JSON.stringify(j.items)]; break;
    default: s = [j.ev, who, JSON.stringify(j)];
  }
  return s.filter(Boolean);
}
// có dính tới người này không (công, thủ, hạt giống, hai bên trận Giải)
function involves(j, pid) {
  const p = Number(pid);
  return !p || j.pid === p || (j.def && j.def.pid === p) || (j.seeds || []).includes(p) || j.a === p || j.b === p;
}
module.exports = { cells, involves, line: (j) => cells(j).join(" | ") };
