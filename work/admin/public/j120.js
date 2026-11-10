// J120 — trang quản trị "Đấu Trường Giới Hạn" (danh sách tướng được phép + độ dài kỳ).
//
// NGUỒN: luật chơi do người dùng chốt 10/11 (xem đầu `work/server/limited_arena.js`). Trang này chỉ sửa
// ĐÚNG hai thứ có nguồn cấu hình: danh sách tướng được phép và kỳ dài tuần/tháng. Các con số khác
// (5 lượt/ngày, 10 phút/trận, tối đa 5 tướng, quà ngày, giá mua lượt/xoá CD) là hằng số server.
// Danh sách RỖNG = mọi tướng trong ConfigData được phép — server nói đúng câu đó ở `note`.
"use strict";

const J120 = { data: null, picked: [], query: "" };

async function pageLimitedArena(meta) {
  $("#content").innerHTML = head(meta) + '<div class="card" id="la-body">Đang tải…</div>';
  await j120Load();
}

async function j120Load() {
  try {
    const d = await api("/api/limitedarena");
    J120.data = d;
    J120.picked = ((d.config && d.config.heroes) || []).slice();
    j120Render();
  } catch (e) {
    $("#la-body").innerHTML = '<p class="muted">Lỗi đọc cấu hình: ' + esc(e.message) + "</p>";
  }
}

function j120HeroChip(h, removable) {
  return '<span class="badge">' + esc(h.name) + " <small>#" + h.id + "</small>" +
    (removable ? ' <a href="#" data-la-rm="' + h.id + '" title="Bỏ khỏi danh sách">✕</a>' : "") + "</span> ";
}

function j120Render() {
  const d = J120.data || {};
  const cat = d.heroes || [];
  const byId = new Map(cat.map((h) => [h.id, h]));
  const picked = J120.picked.map((id) => byId.get(id) || { id, name: "Ninja " + id, quality: 1 });
  const canWrite = !!(state.admin && state.admin.role !== "viewer");
  const q = J120.query.trim().toLowerCase();
  const pool = cat.filter((h) => J120.picked.indexOf(h.id) < 0 &&
    (!q || String(h.name).toLowerCase().indexOf(q) >= 0 || String(h.id) === q)).slice(0, 60);
  const cycle = (d.config && d.config.cycle) || "week";
  const meta = "Cập nhật: " + (d.updated_at ? dt(d.updated_at) : "chưa cấu hình") +
    (d.updated_by ? " · GM #" + d.updated_by : "") + (d.reason ? " · lý do: " + esc(d.reason) : "");
  $("#la-body").innerHTML =
    '<h3>Danh sách tướng được phép <small class="muted">(' + J120.picked.length + " tướng)</small></h3>" +
    '<p class="muted">' + esc(d.note || "") + "</p>" +
    '<p class="muted">' + meta + "</p>" +
    '<div id="la-picked" style="line-height:2">' + (picked.length ? picked.map((h) => j120HeroChip(h, canWrite)).join("") : '<em class="muted">(rỗng = mọi tướng)</em>') + "</div>" +
    '<hr><div class="row"><label>Kỳ</label> <select id="la-cycle"' + (canWrite ? "" : " disabled") + ">" +
    '<option value="week"' + (cycle === "week" ? " selected" : "") + ">Tuần (thứ Hai → Chủ nhật)</option>" +
    '<option value="month"' + (cycle === "month" ? " selected" : "") + ">Tháng (ngày 1 → cuối tháng)</option></select></div>" +
    '<p class="muted">Sang kỳ mới: BXH và đội hình của Đấu Trường Giới Hạn reset. Lượt đấu + cooldown reset 00:00 (giờ VN) mỗi ngày.</p>' +
    '<div class="row"><label>Tìm tướng</label> <input id="la-q" placeholder="tên hoặc id" value="' + esc(J120.query) + '"' + (canWrite ? "" : " disabled") + "></div>" +
    '<div style="line-height:2">' + (pool.length ? pool.map((h) => '<a href="#" class="btn" data-la-add="' + h.id + '">+ ' + esc(h.name) + " #" + h.id + "</a>").join(" ") : '<em class="muted">không còn tướng nào khớp</em>') + "</div>" +
    (canWrite
      ? '<hr><div class="row"><label>Lý do sửa (bắt buộc)</label> <input id="la-reason" placeholder="vd: kỳ 46 chỉ cho tướng hệ Thuỷ" style="min-width:320px"></div>' +
        '<button class="btn btn-primary" id="la-save">Lưu cấu hình</button> ' +
        '<button class="btn" id="la-reset">Bỏ thay đổi</button>'
      : '<p class="muted">Tài khoản chỉ xem (viewer) nên không sửa được.</p>');
  if (!canWrite) return;
  $("#la-q").oninput = (ev) => { J120.query = ev.target.value; j120Render(); $("#la-q").focus(); };
  $("#la-save").onclick = j120Save;
  $("#la-reset").onclick = () => { J120.picked = ((J120.data.config && J120.data.config.heroes) || []).slice(); j120Render(); toast("Đã bỏ thay đổi"); };
  const rm = $("#la-body").querySelectorAll("[data-la-rm]");
  for (const el of rm) el.onclick = (ev) => {
    ev.preventDefault();
    const id = Number(el.getAttribute("data-la-rm"));
    J120.picked = J120.picked.filter((x) => x !== id);
    j120Render();
  };
  const add = $("#la-body").querySelectorAll("[data-la-add]");
  for (const el of add) el.onclick = (ev) => {
    ev.preventDefault();
    const id = Number(el.getAttribute("data-la-add"));
    if (J120.picked.indexOf(id) < 0) J120.picked.push(id);
    j120Render();
  };
}

async function j120Save() {
  const reason = $("#la-reason").value.trim();
  if (reason.length < 3) return toast("Cần lý do sửa (≥3 ký tự)", true);
  const btn = $("#la-save");
  btn.disabled = true;
  try {
    await api("/api/limitedarena", { method: "POST", body: { heroes: J120.picked, cycle: $("#la-cycle").value, reason } });
    toast("Đã lưu — người chơi thấy trong ~1 giây");
    await j120Load();
  } catch (e) {
    toast(e.message, true);
    btn.disabled = false;
  }
}

window.T7B_PAGES = window.T7B_PAGES || {};
window.T7B_PAGES.limitedarena = pageLimitedArena;
