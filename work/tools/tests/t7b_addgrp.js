// Chu kỳ: bấm "+ Thêm vào nhóm này" phải thêm ĐÚNG 1 sự kiện vào CHÍNH nhóm đó.
// Hồi quy 29/11: push({...}, extra) đẩy thêm {} rỗng ⇒ nhóm "(không tên)" ở Sự Kiện Khác, kind NaN.
// Bấm thật trên Chrome headless (console thật, schema test), cả nhóm thường lẫn nhóm có pack_usd.
const fs = require("fs");
const path = require("path");
const PORTS = require(path.join(__dirname, "../ports"));
const { Harness } = require(path.join(__dirname, "../t7b_harness"));
const { cdp } = require(path.join(__dirname, "../cdp_page"));

const H = new Harness({ schema: PORTS.schema("addgrp", process.env.T7B_SCHEMA), mockPort: PORTS.mockPort(5, "T7B_MOCK_PORT"), adminPort: PORTS.adminPort(5, "T7B_ADMIN_PORT") });
const REAL_FILE = path.join(__dirname, "../../server/data/events.json");
const WORK_FILE = path.join(__dirname, "../reports/T7b/addgrp_events_work.json");

(async () => {
  const B = cdp();
  try {
    fs.mkdirSync(path.dirname(WORK_FILE), { recursive: true });
    fs.copyFileSync(REAL_FILE, WORK_FILE);
    await H.prepare();
    await H.startAdmin({ GAME_EVENTS_FILE: WORK_FILE });
    await H.loginAdmin();
    await B.open(H.adminBase + "/#/cycle", H.api.cookie);
    let ready = false;
    for (let k = 0; k < 60 && !ready; k++) {
      await H.sleep(250);
      ready = await B.ev("typeof CYC !== 'undefined' && CYC.rows.length > 0 && document.querySelectorAll('#cycRows [data-add-grp]').length > 0").catch(() => false);
    }
    H.check("Trang Chu kỳ tải xong, có nút Thêm vào nhóm này", ready, B.errs.join(" | "));

    // Bấm ở mọi kiểu nhóm: nhóm đầu tiên + nhóm có pack_usd (nhánh extra từng gây lỗi).
    const res = await B.ev(`(async () => {
      const out = [];
      const pick = () => {
        const btns = [...document.querySelectorAll('#cycRows [data-add-grp]')];
        const withPack = btns.find((b) => { const g = b.closest('.cyc-grp'); return [...g.querySelectorAll('[data-ev]')].some((el) => Number((CYC.rows[Number(el.dataset.ev)] || {}).pack_usd) > 0); });
        return [btns[0], withPack].filter(Boolean);
      };
      const keys = pick().map((b) => b.closest('.cyc-grp').dataset.key);
      for (const key of keys) {
        const b = [...document.querySelectorAll('#cycRows .cyc-grp')].find((g) => g.dataset.key === key).querySelector('[data-add-grp]');
        const before = CYC.rows.length;
        const nNoName = () => [...document.querySelectorAll('#cycRows .cyc-sum2 b')].filter((x) => x.textContent === '(không tên)').length;
        const nn0 = nNoName();
        b.click();
        await new Promise((r) => setTimeout(r, 100));
        const add = CYC.rows.slice(before);
        const g = [...document.querySelectorAll('#cycRows .cyc-grp')].find((x) => x.dataset.key === key);
        out.push({ key, added: add.length, kindOk: add.every((r) => Number.isFinite(Number(r.kind)) && r.kind !== undefined && Number(r.id) > 0 && /;Mục mới$/.test(r.title || '')),
          inGroup: !!g && [...g.querySelectorAll('[data-ev]')].some((el) => Number(el.dataset.ev) === before),
          noName: nNoName() - nn0, pack: add.map((r) => r.pack_usd || 0) });
      }
      return out;
    })()`);
    H.check("Đã bấm ít nhất 1 nhóm (thêm nhóm có pack_usd nếu file có)", Array.isArray(res) && res.length >= 1, JSON.stringify(res));
    for (const r of res || []) {
      H.check("[" + r.key + "] thêm ĐÚNG 1 sự kiện (không đẻ dòng rỗng)", r.added === 1, JSON.stringify(r));
      H.check("[" + r.key + "] dòng mới có id/kind hợp lệ, tên 'Nhóm;Mục mới'", r.kindOk, JSON.stringify(r));
      H.check("[" + r.key + "] dòng mới nằm trong chính nhóm đã bấm", r.inGroup, JSON.stringify(r));
      H.check("[" + r.key + "] không sinh nhóm '(không tên)'", r.noName === 0, JSON.stringify(r));
    }
    H.check("Không có lỗi JS trên trang", B.errs.length === 0, B.errs.join(" | "));
  } catch (e) {
    H.check("không ném lỗi", false, e.stack || String(e));
  } finally {
    B.kill();
    await H.finish();
  }
})();
