// CLICK KIT — bấm MỘT nút theo NHÃN (Verify mode: hành vi cần kiểm phải là CLICK THẬT).
//
//   node work/tools/click/act.js --slot 1 --click "Khiêu chiến" --shot work/tools/click/shots/a1.png
//   node work/tools/click/act.js --slot 1 --click "Làm mới" --until "thành công"
//   node work/tools/click/act.js --slot 1 --fast 8          # tăng tốc trận (CHỈ Verify mode)
//   node work/tools/click/act.js --slot 1 --fast 1          # trả lại tốc độ thật
//
// Đường đi: /ui?q=<nhãn> (đọc toạ độ CSS) → /click đúng tâm node → chờ → /shot (nếu --shot) → /log.
// In PASS/FAIL + JSON để kịch bản đọc lại.
//
// Tuỳ chọn:
//   --click <nhãn>      nhãn nút cần bấm (khớp CHÍNH XÁC trước, rồi chứa); lặp nhiều lần = bấm lần lượt
//   --by-label          bấm theo toạ độ NHÃN thay vì node nút (mặc định bấm node nút thật)
//   --click-at x,y      bấm theo toạ độ (nút ảnh không có chữ)
//   --member <tên>[#n]  bấm nút ẢNH qua THUỘC TÍNH JS của node đang hiện (vd `_btn_saoDao`, `_btn_gold`
//                       của MineralItemRender); #n đếm từ 1 theo thứ tự duyệt cây, bỏ trống = cái đầu.
//                       Không thấy ⇒ in "ok:false" + mọi thuộc tính `_btn*` đang hiện
//   --members           CHỈ in danh sách thuộc tính `_btn*` đang hiện (tên, x, y, enabled), không bấm
//   --wait ms           chờ sau mỗi cú bấm (mặc định 1500)
//   --until <chữ>       chờ tới khi có nhãn chứa <chữ> (tối đa --until-timeout ms, mặc định 15000)
//   --expect <chữ>      bắt buộc sau khi bấm phải thấy <chữ> trong toast hoặc nhãn trên màn
//   --shot <file.png>   chụp ảnh bằng chứng sau cú bấm
//   --fast <N>          đặt cc.director.getScheduler().setTimeScale(N) — chỉ dùng trong Verify mode
//   --json              chỉ in JSON
const fs = require("fs");
const path = require("path");
const lib = require("./lib");

// Tăng/giảm tốc độ MÔ PHỎNG của cả director (dùng để chạy xong trận trong vài giây).
// Chỉ đổi tham số của scheduler, không đụng logic trận; trả lại 1 khi hết việc.
const SET_TIME_SCALE = (n) =>
  `(function(){ try { var s=cc.director.getScheduler(); if(!s||!s.setTimeScale) return {ok:false};` +
  ` s.setTimeScale(${Number(n)}); return {ok:true, timeScale:s.getTimeScale?s.getTimeScale():${Number(n)}}; }` +
  ` catch(e){ return {ok:false, error:String(e)}; } })()`;

async function setTimeScale(c, n) {
  const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(SET_TIME_SCALE(n)));
  const v = (r && r.value) || {};
  if (!v.ok) throw new Error("không đặt được timeScale (màn phải là cảnh game): " + JSON.stringify(v));
  return v;
}

// Chọn node để bấm: khớp CHÍNH XÁC trước, rồi khớp đầu, rồi khớp chứa (không phân biệt hoa/thường).
function pickNode(nodes, q) {
  const needle = String(q || "").toLowerCase();
  const labels = (nodes || []).filter((n) => (n.type === "label" || n.type === "button" || n.type === "editbox") && n.w > 0);
  const exact = labels.find((n) => String(n.text || "").toLowerCase() === needle);
  if (exact) return exact;
  const starts = labels.find((n) => String(n.text || "").toLowerCase().indexOf(needle) === 0);
  if (starts) return starts;
  return labels.find((n) => String(n.text || "").toLowerCase().indexOf(needle) >= 0) || null;
}

async function findLabel(c, q) {
  return pickNode(await lib.findNodes(c, q), q);
}

// Nút THẬT theo nhãn: /ui cho toạ độ NHÃN, mà nhãn có khi nằm lệch khỏi nút (vd panel tạm dừng:
// nút "Thoát chiến đấu" ở y=329 còn nhãn ở y=405 ⇒ bấm theo nhãn là trượt). `buttons()` liệt kê chính
// node bấm được nên ưu tiên nó; nhiều node cùng nhãn thì chọn node NHỎ NHẤT (nút thật, không phải khung).
async function findButton(c, q) {
  const needle = String(q || "").toLowerCase();
  const nav = lib.nav(c);
  const list = (await nav.buttons()).filter((b) => b.enabled !== false && b.w > 0 && b.h > 0);
  const text = (b) => String(b.label || "").toLowerCase();
  const byExact = list.filter((b) => text(b) === needle);
  const byStart = list.filter((b) => text(b).indexOf(needle) === 0);
  const byPart = list.filter((b) => text(b).indexOf(needle) >= 0);
  const pick = byExact.length ? byExact : byStart.length ? byStart : byPart;
  if (!pick.length) return null;
  pick.sort((a, b) => a.w * a.h - b.w * b.h);
  return pick[0];
}

// Bấm một nhãn (hoặc toạ độ), chờ, chụp ảnh, đọc log; trả bản ghi đủ để kịch bản kiểm.
async function click(c, q, opts) {
  const o = opts || {};
  const nav = lib.nav(c);
  const node = o.at ? { x: o.at[0], y: o.at[1], text: o.label || "" }
    : (o.byLabel ? await findLabel(c, q) : (await findButton(c, q)) || (await findLabel(c, q)));
  if (!node) {
    return { ok: false, why: "không thấy nút '" + q + "' trên màn", clicked: null, toasts: [], cmds: [], log: null };
  }
  // Bộ đếm lệnh/toast/listener: cài 1 lần cho cả phiên Chrome.
  await nav.hook();
  await nav.take();
  const sigBefore = await nav.ev("(function(){var s=cc.director.getRunningScene();return s?String(s.__classname__||s.constructor.name):''})()");
  const res = await nav.press({ x: node.x, y: node.y, label: node.text }, { wait: o.wait === undefined ? 1500 : o.wait });
  const out = {
    ok: true, clicked: { label: node.text || q || "", x: Math.round(node.x), y: Math.round(node.y) },
    reaction: res.reaction, cmds: res.cmds, toasts: res.toasts, uiChanged: res.uiChanged,
    listenerDelta: res.listenerDelta, listenerItems: res.listenerItems,
    sceneBefore: sigBefore,
    sceneAfter: await nav.ev("(function(){var s=cc.director.getRunningScene();return s?String(s.__classname__||s.constructor.name):''})()"),
    log: await lib.log(c),
  };
  if (o.shot) out.shot = await lib.shot(c, o.shot);
  if (out.log) {
    out.logErrors = (out.log.events || []).length;
    out.toasts = out.toasts.concat(out.log.toasts || []);
  }
  return out;
}

// Sau cú bấm, chờ nhãn mong đợi (--until) hoặc gom nhãn đang hiện để kịch bản tự kiểm.
async function waitLabel(c, q, timeoutMs) {
  return lib.waitFor(async () => {
    const all = await lib.findNodes(c, q);
    const hit = all.find((n) => String(n.text || "").toLowerCase().indexOf(String(q).toLowerCase()) >= 0);
    return hit || null;
  }, q, timeoutMs || 15000, 400);
}

// Nút ẢNH KHÔNG NHÃN (vd 3 nút thu hoạch của MineralItemRender: `_btn_gold`, `_btn_stone`,
// `_btn_saoDao`) không có chữ nên /ui và --click không thấy. Chúng được scene giữ qua THUỘC TÍNH JS
// của node cha ⇒ duyệt cây node của scene ĐANG CHẠY, lấy node có thuộc tính tên đó ĐANG HIỆN (visible
// cả chuỗi cha + tâm trong khung màn), tính tâm bằng convertToWorldSpace rồi bấm THẬT qua nav.press.
// Cũng trả mọi thuộc tính `_btn*` đang hiện để kịch bản/tool báo được "có những nút nào".
const MEMBERS_JS = `(function(){ try {
  var cv = document.getElementById('gameCanvas'), r = cv.getBoundingClientRect();
  var vp = cc.view.getViewPortRect(), sx = cc.view.getScaleX(), sy = cc.view.getScaleY();
  function toS(p){ var x = p.x * sx + vp.x, y = cv.height - (p.y * sy + vp.y);
    return { x: r.left + x * r.width / cv.width, y: r.top + y * r.height / cv.height }; }
  function vis(n){ for (var c = n; c; c = c.getParent()) if (c.isVisible && !c.isVisible()) return false; return true; }
  var W = window.innerWidth, H = window.innerHeight, found = [], members = [];
  (function walk(n){ if (!n || typeof n.getChildren !== 'function') return;
    if (vis(n)) {
      var keys = Object.keys(n);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (k.indexOf('_btn') !== 0) continue;
        var v = n[k];
        if (!v || typeof v.getContentSize !== 'function' || !vis(v)) continue;
        var s = v.getContentSize();
        var c = toS(v.convertToWorldSpace(cc.p(s.width / 2, s.height / 2)));
        if (!(c.x >= 0 && c.y >= 0 && c.x <= W && c.y <= H)) continue;   // trang khác của PageView
        var o = { name: k, x: Math.round(c.x), y: Math.round(c.y),
          w: Math.round(s.width), h: Math.round(s.height),
          enabled: (typeof v.isEnabled === 'function') ? !!v.isEnabled() : true };
        members.push(o);
        found.push(o);
      }
    }
    var ch = n.getChildren(); for (var j = 0; j < ch.length; j++) walk(ch[j]); })(cc.director.getRunningScene());
  return { found: found, members: members };
} catch (e) { return { error: String(e), found: [], members: [] }; } })()`;

// <tên>[#n]: `#n` đếm từ 1 theo THỨ TỰ DUYỆT cây (bỏ trống = cái đầu).
function splitMember(spec) {
  const s = String(spec || "");
  const i = s.lastIndexOf("#");
  if (i < 0) return { name: s, n: 1 };
  const n = Number(s.slice(i + 1));
  return { name: s.slice(0, i), n: Number.isFinite(n) && n > 0 ? n : 1 };
}

async function members(c) {
  const r = await lib.getJson("http://127.0.0.1:" + c.player + "/eval?js=" + encodeURIComponent(MEMBERS_JS));
  return (r && r.value) || { found: [], members: [] };
}

// Bấm nút ảnh theo thuộc tính JS. Không thấy ⇒ {ok:false, why, members:[…]} để kịch bản in ra.
async function clickMember(c, spec, opts) {
  const o = opts || {};
  const { name, n } = splitMember(spec);
  const m = await members(c);
  const hit = (m.found || []).filter((x) => x.name === name)[n - 1];
  if (!m.found || !m.found.length || !hit) {
    const why = !m.found || !m.found.length
      ? "không có thuộc tính _btn* nào đang hiện trên màn"
      : "không thấy '" + name + (n > 1 ? "#" + n : "") + "' đang hiện (có: " +
        m.found.map((x) => x.name).join(", ") + ")";
    return { ok: false, why, clicked: null, members: m.found || [], toasts: [], cmds: [], log: null };
  }
  const r = await click(c, null, { at: [hit.x, hit.y], label: name, wait: o.wait, shot: o.shot });
  r.member = hit;
  return r;
}

module.exports = { setTimeScale, click, findLabel, findButton, pickNode, waitLabel, members, clickMember, splitMember };

if (require.main === module) {
  const args = process.argv.slice(2);
  const many = (name) => {
    const out = [];
    for (let i = 0; i < args.length; i += 1) if (args[i] === "--" + name) out.push(args[i + 1]);
    return out;
  };
  const opt = (name, def) => {
    const i = args.findIndex((a) => a === "--" + name);
    if (i < 0) return def;
    const v = args[i + 1];
    return v === undefined || String(v).startsWith("--") ? true : v;
  };
  const flag = (name) => opt(name, false) === true;
  const num = (v, d) => (v === undefined || v === true ? d : Number(v));

  (async () => {
    const c = lib.cfg(opt("slot", process.env.CLICK_SLOT || 1));
    const clicks = many("click").filter((x) => x !== undefined);
    const json = flag("json");
    const wait = num(opt("wait"), 1500);
    const shot = opt("shot");
    const fast = opt("fast");
    const results = [];
    let fails = 0;

    if (fast !== undefined) {
      const ts = Number(num(fast, 1));
      const r = await setTimeScale(c, ts);
      results.push({ fast: r });
      if (!json) console.log("PASS  timeScale = " + r.timeScale);
    }

    // `--members`: CHỈ in danh sách thuộc tính `_btn*` đang hiện (không bấm) — để viết kịch bản mới
    // biết ngay màn này có nút ảnh nào (tên biến JS) mà không phải dò ảnh.
    if (opt("members")) {
      const m = await members(c, null);
      const list = m.members || [];
      if (json) process.stdout.write(JSON.stringify(list) + "\n");
      else {
        console.log("Thuộc tính _btn* đang hiện: " + list.length);
        list.forEach((x) => console.log("  " + x.name + "  x=" + x.x + " y=" + x.y + "  enabled=" + x.enabled));
        if (!list.length) console.log("  (không có — màn này không có node nào có thuộc tính _btn* đang hiện)");
      }
      process.exit(0);
    }

    const verdict = async (r, label) => {
      let ok = r.ok;
      let why = r.ok ? (r.reaction || "ok") : r.why;
      const expect = opt("expect");
      if (ok && expect) {
        const hay = (r.toasts || []).concat((await lib.labels(c)).map(String)).join(" | ");
        ok = hay.toLowerCase().indexOf(String(expect).toLowerCase()) >= 0;
        why += ok ? " · thấy '" + expect + "'" : " · KHÔNG thấy '" + expect + "'";
      }
      if (ok && opt("until")) {
        const hit = await waitLabel(c, opt("until"), num(opt("until-timeout"), 15000));
        ok = !!hit;
        why += ok ? " · chờ thấy '" + opt("until") + "'" : " · hết hạn chờ '" + opt("until") + "'";
      }
      r.verdict = ok;
      r.verdictWhy = why;
      if (!ok) fails += 1;
      if (!json) {
        console.log((ok ? "PASS  " : "FAIL  ") + "bấm '" + label + "' → " + why +
          (r.toasts && r.toasts.length ? " · toast: " + r.toasts.join(" / ") : "") +
          (r.shot ? " · ảnh " + r.shot : ""));
        if (r.listenerDelta) console.log("      listener lỗi: " + JSON.stringify(r.listenerItems).slice(0, 300));
        if (r.log && (r.log.events || []).length) console.log("      log: " + JSON.stringify(r.log.events).slice(0, 300));
      }
      return ok;
    };

    if (clicks.length || opt("click-at")) {
      const at = opt("click-at");
      const list = at ? [null] : clicks;
      for (let i = 0; i < list.length; i += 1) {
        const q = list[i];
        const o = { wait, shot: i === list.length - 1 && shot ? shot : undefined };
        if (at) { o.at = String(at).split(",").map(Number); o.label = "toạ độ " + at; }
        const r = at && list.length > 1 ? null : await click(c, q, o);
        if (!r) continue;
        results.push(r);
        await verdict(r, q || at);
      }
    }

    // `--member <tên>[#n]`: bấm nút ẢNH qua THUỘC TÍNH JS của node (vd `_btn_saoDao` của
    // MineralItemRender) — /ui không thấy tên này vì nút không có nhãn chữ.
    const membersList = many("member").filter((x) => x !== undefined && x !== true);
    for (let i = 0; i < membersList.length; i += 1) {
      const r = await clickMember(c, membersList[i], { wait, shot: i === membersList.length - 1 && shot ? shot : undefined });
      results.push(r);
      if (!r.ok && r.members && !json) console.log("      _btn* đang hiện: " + r.members.map((x) => x.name + "(" + x.x + "," + x.y + ")").join(", "));
      await verdict(r, "member " + membersList[i]);
    }
    if (json) process.stdout.write(JSON.stringify(results.length === 1 ? results[0] : results) + "\n");
    process.exit(fails ? 1 : 0);
  })().catch((e) => { console.error("LỖI act: " + (e && e.message)); process.exit((e && e.exitCode) || 1); });
}
