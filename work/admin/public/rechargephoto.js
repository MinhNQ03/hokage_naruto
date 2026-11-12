// J135 — trang "Nạp qua ảnh CK": cấu hình tài khoản nhận chuyển khoản + xác nhận ảnh CK để cộng $ vào ví.
//
// Luật/đơn vị nằm ở server (`server/wallet.js`, `admin/api/rechargephoto.js`): 1.000 VND = 4$,
// nội dung CK "NR<character_id> <tên đăng nhập> S<server_id>", trùng ảnh/nội dung ⇒ từ chối.
// Trang này chỉ gửi dữ liệu; ảnh được thu nhỏ trong trình duyệt để vừa giới hạn 256 KB của console.
"use strict";

const RP = { cfg: null, file: null, items: [], total: 0 };

async function pageRechargePhoto(meta) {
  $("#content").innerHTML = head(meta) +
    '<div class="card" id="rp-cfg">Đang tải cấu hình…</div>' +
    '<div class="card" id="rp-form" style="margin-top:14px">Đang tải…</div>' +
    '<div class="card" id="rp-list" style="margin-top:14px">Đang tải lịch sử…</div>';
  await Promise.all([rpLoadCfg(), rpLoadList()]);
}

function rpCanWrite() { return !!(state.admin && state.admin.role !== "viewer"); }

async function rpLoadCfg() {
  try {
    const d = await api("/api/rechargephoto/cfg");
    RP.cfg = d;
    rpRenderCfg();
    rpRenderForm();
  } catch (e) {
    $("#rp-cfg").innerHTML = '<p class="muted">Lỗi đọc cấu hình: ' + esc(e.message) + "</p>";
  }
}

function rpRenderCfg() {
  const c = RP.cfg || {};
  const can = rpCanWrite();
  const dis = can ? "" : " disabled";
  $("#rp-cfg").innerHTML =
    "<h3>Tài khoản nhận chuyển khoản</h3>" +
    '<p class="muted">Ngân hàng/tài khoản ở đây dựng mã QR cho người chơi (VietQR). Chưa cấu hình ⇒ máy chủ trả ' +
    "mã QR rỗng, người chơi chỉ thấy nội dung CK để chuyển tay.</p>" +
    '<div class="row"><label>Ngân hàng (mã VietQR)</label> <input id="rp-bank" value="' + esc(c.bank || c.default_bank || "TPB") + '"' + dis + '></div>' +
    '<div class="row"><label>Số tài khoản</label> <input id="rp-account" value="' + esc(c.account || "") + '"' + dis + '></div>' +
    '<div class="row"><label>Tên chủ tài khoản</label> <input id="rp-name" value="' + esc(c.account_name || "") + '"' + dis + ' style="min-width:280px"></div>' +
    '<div class="row"><label>Lý do sửa (bắt buộc)</label> <input id="rp-cfg-reason" placeholder="vd: đổi sang TK công ty"' + dis + ' style="min-width:320px"></div>' +
    (can ? '<button class="btn btn-primary" id="rp-save-cfg">Lưu cấu hình</button>' : '<p class="muted">Tài khoản chỉ xem.</p>') +
    '<p class="muted">' + (c.configured ? "Đang dùng: " + esc(c.bank) + " · " + esc(c.account) : "Chưa cấu hình tài khoản nhận tiền.") + "</p>";
  if (!can) return;
  $("#rp-save-cfg").addEventListener("click", async () => {
    try {
      const d = await api("/api/rechargephoto/cfg", {
        method: "POST",
        body: {
          bank: $("#rp-bank").value, account: $("#rp-account").value,
          account_name: $("#rp-name").value, reason: $("#rp-cfg-reason").value,
        },
      });
      RP.cfg = d;
      toast("Đã lưu cấu hình nhận chuyển khoản");
      rpRenderCfg();
      rpRenderForm();
    } catch (e) { toast(e.message, true); }
  });
}

function rpRenderForm() {
  const can = rpCanWrite();
  const rate = "1.000 VND = 4$";
  $("#rp-form").innerHTML =
    "<h3>Xác nhận ảnh chuyển khoản</h3>" +
    '<p class="muted">Tỉ lệ: <b>' + rate + "</b>. Nội dung CK phải đúng cú pháp " +
    '<span class="mono">NR&lt;id&gt; &lt;tên đăng nhập&gt; S&lt;server&gt;</span> và khớp ĐÚNG MỘT nhân vật.</p>' +
    "<div class='row'><label>Ảnh chụp CK</label> <input type='file' id='rp-file' accept='image/png,image/jpeg,image/webp'" + (can ? "" : " disabled") + "></div>" +
    '<div class="row"><label></label> <span id="rp-ocr-msg" class="muted"></span> <button class="btn" id="rp-retry" style="display:none">Đọc lại từ ảnh</button></div>' +
    '<div class="row"><label>Nội dung CK</label> <input id="rp-content" placeholder="NR12345 ten_dang_nhap S1" style="min-width:340px"' + (can ? "" : " disabled") + "></div>" +
    '<div class="row"><label>Số tiền (VND)</label> <input id="rp-amount" type="number" min="1000" step="1000" placeholder="30000"' + (can ? "" : " disabled") + "></div>" +
    '<div class="row"><label>Lý do (bắt buộc)</label> <input id="rp-reason" placeholder="vd: khách CK 30.000đ lúc 21:05"' + (can ? "" : " disabled") + ' style="min-width:320px"></div>' +
    '<div class="muted" id="rp-autofill-hint" style="display:none;margin:-4px 0 8px 0">Đã tự điền từ ảnh — kiểm lại trước khi cộng</div>' +
    (can ? '<button class="btn btn-primary" id="rp-go">Cộng $ vào ví</button>' : '<p class="muted">Tài khoản chỉ xem.</p>') +
    '<div id="rp-result"></div>';
  if (!can) return;
  $("#rp-file").addEventListener("change", (ev) => {
    RP.file = (ev.target.files || [])[0] || null;
    const retry = $("#rp-retry");
    if (retry) retry.style.display = RP.file ? "" : "none";
    if (RP.file) rpOcrStart();
  });
  $("#rp-retry").addEventListener("click", rpOcrStart);
  for (const id of ["#rp-content", "#rp-amount", "#rp-reason"]) {
    $(id).addEventListener("input", () => rpUnmark($(id)));
  }
  $("#rp-go").addEventListener("click", rpSubmit);
}

// Ảnh chụp điện thoại thường > 256 KB (giới hạn body của console): thu nhỏ bằng canvas trước khi gửi.
function rpShrink(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(new Error("Không đọc được file ảnh"));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("File không phải ảnh"));
      img.onload = () => {
        const max = 1400;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement("canvas");
        cv.width = Math.max(1, Math.round(img.width * scale));
        cv.height = Math.max(1, Math.round(img.height * scale));
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        let q = 0.82;
        let url = cv.toDataURL("image/jpeg", q);
        while (url.length > 170 * 1024 && q > 0.35) {
          q -= 0.12;
          url = cv.toDataURL("image/jpeg", q);
        }
        resolve(url);
      };
      img.src = String(fr.result || "");
    };
    fr.readAsDataURL(file);
  });
}

// T161: OCR ảnh CK ngay trong trình duyệt bằng tesseract.js v5 — tệp local ở vendor/tesseract/.
const RP_OCR_BASE = "vendor/tesseract/";

function rpOcrMsg(msg, bad) {
  const el = $("#rp-ocr-msg");
  if (!el) return;
  el.textContent = msg || "";
  el.style.color = bad ? "#c00" : "";
}

// Ô tự điền: chỉ viền vàng, KHÔNG đổi nền/chữ (nền tối + chữ trắng sẽ khó đọc).
function rpMark(el) {
  el.style.border = "2px solid #e0b000";
  el.style.boxShadow = "0 0 2px rgba(224,176,0,.5)";
}

function rpUnmark(el) {
  el.style.border = "";
  el.style.boxShadow = "";
}

// Đối chiếu nội dung CK OCR với tài khoản thật (GET /api/rechargephoto/who). Lỗi mạng ⇒ im lặng.
async function rpCheckWho(content) {
  const m = /^NR(\d+)\s+(.+?)\s+S(\d+)$/i.exec(content);
  if (!m) return;
  const id = m[1], ocrName = m[2], ocrServer = m[3];
  let who;
  try {
    who = await api("/api/rechargephoto/who?id=" + id);
  } catch (e) {
    if (e.status === 404) rpOcrMsg("Không có nhân vật NR" + id, true);
    return;
  }
  if (Number(ocrServer) !== Number(who.server_id)) {
    rpOcrMsg("Nhân vật NR" + id + " ở server " + who.server_id, true);
    return;
  }
  const fixed = window.fixName ? window.fixName(ocrName, who.username) : null;
  if (fixed === null) {
    rpOcrMsg("Tên trong ảnh khác tài khoản NR" + id + " (" + who.username + ") — kiểm lại", true);
    return;
  }
  if (fixed === ocrName) return;
  const c = $("#rp-content");
  if (!c || c.value !== content) return; // admin đã gõ đè trong lúc chờ — không sửa
  const newContent = "NR" + id + " " + fixed + " S" + ocrServer;
  c.value = newContent;
  RP.ocrContent = newContent;
  rpMark(c);
  rpOcrMsg("Tên sửa theo tài khoản NR" + id + ": " + fixed + " (ảnh đọc: " + ocrName + ")");
}

function rpOcrTime(text) {
  const m = /(\d{1,2}:\d{2})/.exec(String(text || ""));
  return m ? m[1] : "";
}

function rpOcrWorker() {
  if (RP.ocrWorker) return RP.ocrWorker;
  if (!window.Tesseract) return Promise.reject(new Error("Chưa tải được thư viện OCR"));
  RP.ocrWorker = Tesseract.createWorker("eng", 1, {
    workerPath: RP_OCR_BASE + "worker.min.js",
    corePath: RP_OCR_BASE + "tesseract-core-lstm.wasm.js",
    langPath: RP_OCR_BASE,
    cacheMethod: "none",
    logger: (m) => {
      if (!m || !m.status || RP.ocrBusy !== true) return;
      const pct = m.progress ? " " + Math.round(m.progress * 100) + "%" : "";
      rpOcrMsg("Đang đọc ảnh…" + pct);
    },
  });
  return RP.ocrWorker;
}

async function rpOcrStart() {
  if (!RP.file || RP.ocrBusy) return;
  RP.ocrBusy = true;
  const retry = $("#rp-retry");
  if (retry) retry.disabled = true;
  rpOcrMsg("Đang đọc ảnh…");
  try {
    const w = await rpOcrWorker();
    const { data } = await w.recognize(RP.file);
    const text = String((data && data.text) || "");
    const r = (window.parseCk || (() => ({ content: null, amount: null })))(text);
    rpOcrFill(r, text);
  } catch (e) {
    rpOcrMsg("Không đọc được, nhập tay", true);
  } finally {
    RP.ocrBusy = false;
    if (retry) retry.disabled = false;
  }
}

// Chỉ điền ô đang trống hoặc đang đúng giá trị OCR lần trước — không ghi đè chữ admin đã gõ.
function rpOcrFill(r, text) {
  const content = r && r.content ? r.content : null;
  const amount = r && r.amount ? String(r.amount) : null;
  if (!content && !amount) { rpOcrMsg("Không đọc được, nhập tay", true); return; }
  const c = $("#rp-content"), a = $("#rp-amount"), reason = $("#rp-reason");
  let filled = 0;
  let ckFilled = null;
  if (content && (!c.value.trim() || c.value === RP.ocrContent)) {
    c.value = content;
    RP.ocrContent = content;
    rpMark(c);
    filled += 1;
    ckFilled = content;
  }
  if (amount && (!a.value || a.value === RP.ocrAmount)) {
    a.value = amount;
    RP.ocrAmount = amount;
    rpMark(a);
    filled += 1;
  }
  if (amount) {
    const time = rpOcrTime(text);
    const suggestion = "CK " + Number(amount).toLocaleString("vi-VN") + "đ" + (time ? " " + time : "");
    if (!reason.value.trim() || reason.value === RP.ocrReason) {
      reason.value = suggestion;
      RP.ocrReason = suggestion;
      rpMark(reason);
      filled += 1;
    }
  }
  if (!filled) { rpOcrMsg("Ô đã có chữ admin gõ — giữ nguyên", true); return; }
  rpOcrMsg("Đã tự điền từ ảnh — kiểm lại trước khi cộng");
  const hint = $("#rp-autofill-hint");
  if (hint) hint.style.display = "";
  if (ckFilled) rpCheckWho(ckFilled);
}

async function rpSubmit() {
  const btn = $("#rp-go");
  const reason = $("#rp-reason").value.trim();
  if (!RP.file) return toast("Chưa chọn ảnh chuyển khoản", true);
  if (!reason) return toast("Bắt buộc nhập lý do", true);
  btn.disabled = true;
  $("#rp-result").innerHTML = '<p class="muted">Đang gửi…</p>';
  try {
    const image = await rpShrink(RP.file);
    const d = await api("/api/rechargephoto", {
      method: "POST",
      body: {
        image_base64: image, content: $("#rp-content").value,
        amount_vnd: Number($("#rp-amount").value), reason,
      },
    });
    const it = d.item;
    $("#rp-result").innerHTML = '<p class="ok">Đã cộng <b>' + esc(it.usd) + "$</b> cho " + esc(it.character.name) +
      " (#" + it.character.id + " · " + esc(it.character.username) + " S" + it.character.server_id + ") — ví còn <b>" +
      esc(it.balance) + "$</b>. " + (it.mode === "queued" ? "Nhân vật đang online: game sẽ áp ngay." : "Nhân vật offline: đã ghi thẳng DB.") + "</p>";
    toast("Đã nạp " + it.amount_vnd + " VND = " + it.usd + "$");
    $("#rp-content").value = "";
    $("#rp-amount").value = "";
    $("#rp-reason").value = "";
    $("#rp-file").value = "";
    RP.file = null;
    RP.ocrContent = null;
    RP.ocrAmount = null;
    RP.ocrReason = null;
    for (const id of ["#rp-content", "#rp-amount", "#rp-reason"]) rpUnmark($(id));
    const hint = $("#rp-autofill-hint");
    if (hint) hint.style.display = "none";
    const retry = $("#rp-retry");
    if (retry) retry.style.display = "none";
    rpOcrMsg("");
    await rpLoadList();
  } catch (e) {
    $("#rp-result").innerHTML = '<p class="bad">' + esc(e.message) + "</p>";
    toast(e.message, true);
  } finally { btn.disabled = false; }
}

async function rpLoadList() {
  try {
    const d = await api("/api/rechargephoto?limit=50");
    RP.items = d.items || [];
    RP.total = d.total || 0;
    rpRenderList();
  } catch (e) {
    $("#rp-list").innerHTML = '<p class="muted">Lỗi đọc lịch sử: ' + esc(e.message) + "</p>";
  }
}

function rpRenderList() {
  const rows = RP.items.map((r) =>
    "<tr><td class='mono'>#" + r.id + "</td><td>" + esc(dt(r.created_at)) + "</td>" +
    "<td>" + esc(r.character_name || "?") + " <small class='mono'>#" + r.character_id + "</small><br><small class='muted'>" +
    esc(r.username || "") + " S" + r.server_id + "</small></td>" +
    "<td class='mono'>" + esc(r.content) + "</td>" +
    "<td class='mono'>" + fmt(r.amount_vnd) + " VND</td>" +
    "<td class='mono'>+" + esc(r.usd) + "$</td>" +
    "<td>" + (r.mode === "queued" ? "chờ online" : "offline") + "</td>" +
    "<td><small class='mono'>" + esc(String(r.sha256).slice(0, 12)) + "</small><br><small class='muted'>" + esc(r.reason || "") +
    (r.admin_username ? " · GM " + esc(r.admin_username) : "") + "</small></td></tr>").join("");
  $("#rp-list").innerHTML =
    "<h3>Lịch sử nạp qua ảnh <small class='muted'>(" + RP.total + ")</small></h3>" +
    (RP.items.length
      ? "<table><thead><tr><th>Đơn</th><th>Lúc</th><th>Nhân vật</th><th>Nội dung CK</th><th>Số tiền</th><th>Ví +</th><th>Kiểu</th><th>Ảnh / lý do</th></tr></thead><tbody>" + rows + "</tbody></table>"
      : "<p class='muted'>Chưa có đơn nạp qua ảnh nào.</p>");
}

if (typeof window !== "undefined") {
  window.T7B_PAGES = window.T7B_PAGES || {};
  window.T7B_PAGES.rechargephoto = pageRechargePhoto;
}
if (typeof module !== "undefined") module.exports = { RP, rpShrink };
