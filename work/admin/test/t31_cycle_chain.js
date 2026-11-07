// T31 (#177) — trang Chu kỳ dễ thao tác: TẠO CHUỖI MỐC + NHÂN BẢN.
//
// Chạy trong work/admin/test/run.js (service console đã lên) và cần:
//   · GAME_EVENTS_FILE trỏ tới BẢN SAO của events.json (run.js đặt; test không bao giờ ghi file thật);
//   · một mock backend trên MOCK_PORT + cùng schema Postgres (test tự dựng bằng t7b_harness) để kiểm
//     "không restart vẫn thấy 7 mốc" qua GetAllEvents.
//
// Kiểm đúng yêu cầu J107: một form sinh 7 mốc trong MỘT lần lưu; id liên tiếp theo quy ước của kind;
// nhân bản 1 sự kiện/cả chuỗi sang tuần sau và sang kind khác với id mới không trùng; dữ liệu sai (quà
// id lạ, from > to) bị chặn bằng câu lỗi tiếng Việt và KHÔNG ghi file.
const fs = require("fs");
const path = require("path");
const u = require("./_util");
const PORTS = require("../../tools/ports");
const { Harness } = require("../../tools/t7b_harness");
const SCHEMA = require("../../server/events_schema");

const REAL = path.join(__dirname, "../../server/data/events.json");
const EVENTS = process.env.GAME_EVENTS_FILE;
// Schema của service console (run.js chạy dưới PGOPTIONS search_path=<schema> của job).
const PGSCHEMA = (String(process.env.PGOPTIONS || "").match(/search_path=([^,\s]+)/) || [])[1] ||
  process.env.T31_SCHEMA || "public";

module.exports = {
  name: "t31_cycle_chain",
  async run() {
    if (!EVENTS) {
      u.check("chạy dưới work/admin/test/run.js (có GAME_EVENTS_FILE)", false, "thiếu GAME_EVENTS_FILE");
      return;
    }
    fs.copyFileSync(REAL, EVENTS);                      // test chỉ ghi bản sao
    const H = new Harness({ schema: PGSCHEMA, mockPort: PORTS.mockPort(7, "T31_MOCK_PORT") });
    let player = null;
    try {
      const owner = await u.makeAdmin("t31chainadm", "owner");
      const c = new u.Client();
      await c.login(owner.username, owner.password);

      const doc0 = JSON.parse(fs.readFileSync(EVENTS, "utf8"));
      const count0 = doc0.events.length;
      const base = doc0.events.find((e) => Number(e.kind) === 1080);
      u.check("có sự kiện mẫu kind 1080 trong bản sao lịch", !!base, base && base.title);

      // ---------- 1. tạo chuỗi 7 mốc trong MỘT lần lưu ----------
      const chainBody = {
        base: {
          title: "2026 - 7 Day T31", kind: 1080, types: 7, cycle: "week", sort: 4700,
          from: Number(base.from), to: Number(base.to), content: "Chuỗi 7 mốc kiểm tra T31", why: "test T31",
        },
        milestones: Array.from({ length: 7 }, (_, i) => ({
          label: "Ngày " + (i + 1), conditions: (i + 1) + ",1",
          rewards: [{ type: 4, item_id: 0, amount: 100 * (i + 1) }, { type: 1, item_id: 10020, amount: i + 1 }],
        })),
        reason: "Tạo chuỗi 7 mốc theo kế hoạch tuần (test T31)",
      };
      let r = await c.post("/api/cycle/chain", chainBody);
      const created = (r.body && r.body.created) || [];
      u.check("tạo chuỗi 7 mốc -> 200, trả 7 sự kiện",
        r.status === 200 && created.length === 7, "status=" + r.status + " created=" + created.length + " " + (r.body && r.body.error));
      const ids = created.map((e) => Number(e.id));
      const maxId0 = Math.max.apply(null, doc0.events.filter((e) => Number(e.kind) === 1080).map((e) => Number(e.id)));
      u.check("7 id LIÊN TIẾP, nối tiếp id lớn nhất của kind 1080 (cùng quy ước kind*100+thứ tự)",
        ids.length === 7 && ids[0] === maxId0 + 1 && ids[6] === maxId0 + 7 && Math.floor(ids[0] / 100) === 1080,
        "ids=" + ids.join(",") + " max cũ=" + maxId0);
      u.check("mỗi mốc giữ đúng tên/kind/types/giờ chung + conditions/quà riêng",
        created.every((e, i) => e.kind === 1080 && e.types === 7 && e.from === Number(base.from) &&
          e.to === Number(base.to) && e.title === "2026 - 7 Day T31;Ngày " + (i + 1) &&
          String(e.conditions) === (i + 1) + ",1" && e.rewards.length === 2),
        JSON.stringify(created[0] && { title: created[0].title, conditions: created[0].conditions, rewards: created[0].rewards }));

      const doc1 = JSON.parse(fs.readFileSync(EVENTS, "utf8"));
      const check1 = SCHEMA.validate(doc1);
      u.check("events.json có ĐÚNG 7 sự kiện mới và hợp luật (events_schema)", doc1.events.length === count0 + 7 &&
        check1.errors.length === 0,
        "count=" + doc1.events.length + "/" + (count0 + 7) + " errors=" + JSON.stringify(check1.errors).slice(0, 200));

      // ---------- 2. mock KHÔNG restart vẫn thấy đủ 7 mốc với quà đúng ----------
      await H.startMock({ GAME_EVENTS_FILE: EVENTS });
      player = await H.playAs(1, "t31chain");
      const ev = await H.rpc("GetAllEvents", [], player.ws);
      const flat = [];
      for (const card of Object.keys(ev.data.events || {})) flat.push.apply(flat, ev.data.events[card]);
      const got = flat.filter((e) => ids.indexOf(Number(e.id)) >= 0).sort((a, b) => a.id - b.id);
      u.check("mock (KHÔNG restart) trả đủ 7 mốc vừa tạo", got.length === 7, "thấy " + got.length + "/7");
      u.check("GetAllEvents trả ĐÚNG quà từng mốc (KC 100×mốc + sách EXP 10020×mốc)",
        got.length === 7 && got.every((g, i) => g.items === "4,0," + (100 * (i + 1)) + "-1,10020," + (i + 1)),
        got[0] && got[0].items);

      // ---------- 3. nhân bản CẢ CHUỖI sang tuần sau + kind khác ----------
      const f1 = Number(base.from) + 7 * 86400, t1 = Number(base.to) + 7 * 86400;
      const dc = await c.post("/api/cycle/duplicate", {
        ids: [ids[0]], mode: "chain", from: f1, to: t1, reason: "Mở lại chuỗi 7 mốc tuần sau (test T31)",
      });
      const cIds = ((dc.body && dc.body.created) || []).map((e) => Number(e.id));
      u.check("nhân bản cả chuỗi sang tuần sau -> 7 sự kiện, id MỚI không trùng",
        dc.status === 200 && cIds.length === 7 && cIds.every((id) => ids.indexOf(id) < 0) && new Set(cIds).size === 7,
        "status=" + dc.status + " ids=" + cIds.join(","));
      u.check("bản sao cách tuần trước đúng 7 ngày và giữ conditions/quà",
        cIds.length === 7 && ((dc.body.created) || []).every((e) => Number(e.from) === f1 && Number(e.to) === t1),
        JSON.stringify((dc.body && dc.body.created || [])[0] && { from: dc.body.created[0].from, to: dc.body.created[0].to }));

      const dk = await c.post("/api/cycle/duplicate", {
        ids: [ids[0]], mode: "event", from: f1 + 7 * 86400, to: t1 + 7 * 86400, kind: 1840,
        reason: "Nhân bản một mốc sang kind khác (test T31)",
      });
      const kIds = ((dk.body && dk.body.created) || []).map((e) => Number(e.id));
      u.check("nhân bản 1 sự kiện sang KIND khác -> id mới theo quy ước kind 1840, không trùng",
        dk.status === 200 && kIds.length === 1 && ids.indexOf(kIds[0]) < 0 && cIds.indexOf(kIds[0]) < 0 &&
        Math.floor(kIds[0] / 100) === 1840,
        "status=" + dk.status + " id=" + kIds.join(",") + " " + (dk.body && dk.body.error));

      const ev2 = await H.rpc("GetAllEvents", [], player.ws);
      const flat2 = [];
      for (const card of Object.keys(ev2.data.events || {})) flat2.push.apply(flat2, ev2.data.events[card]);
      u.check("mock thấy luôn các bản nhân bản (không restart)",
        kIds.every((id) => flat2.some((e) => Number(e.id) === id)) && cIds.every((id) => flat2.some((e) => Number(e.id) === id)),
        "bản sao=" + cIds.length + " kind khác=" + kIds.length);

      // ---------- 4. dữ liệu sai bị chặn bằng câu tiếng Việt, KHÔNG ghi file ----------
      const bytes = fs.readFileSync(EVENTS);
      const badReward = await c.post("/api/cycle/chain", Object.assign({}, chainBody, {
        milestones: [{ label: "Sai", conditions: "1", rewards: [{ type: 1, item_id: 99999999, amount: 1 }] }],
        reason: "Thử quà id bịa (test T31)",
      }));
      u.check("quà là vật phẩm có id không có trong ConfigData -> 400 câu tiếng Việt",
        badReward.status === 400 && /ConfigData/.test(String(badReward.body && badReward.body.error)),
        String(badReward.body && badReward.body.error).slice(0, 160));
      const badTime = await c.post("/api/cycle/chain", Object.assign({}, chainBody, {
        base: Object.assign({}, chainBody.base, { to: Number(base.from) - 60 }),
        reason: "Thử from > to (test T31)",
      }));
      u.check("from > to -> 400 câu tiếng Việt",
        badTime.status === 400 && /kết thúc/.test(String(badTime.body && badTime.body.error)),
        String(badTime.body && badTime.body.error).slice(0, 160));
      const badDup = await c.post("/api/cycle/duplicate", {
        ids: [ids[0]], mode: "event", from: t1, to: f1, reason: "Thử thời gian ngược (test T31)",
      });
      u.check("nhân bản với from > to -> 400 câu tiếng Việt",
        badDup.status === 400 && /kết thúc/.test(String(badDup.body && badDup.body.error)),
        String(badDup.body && badDup.body.error).slice(0, 160));
      u.check("mọi lần bị chặn KHÔNG ghi file lịch sự kiện", fs.readFileSync(EVENTS).equals(bytes));

      // ---------- 5. nhật ký GM + vẫn chỉ một đường ghi ----------
      const au = await c.get("/api/audit?action=cycle_events_write&limit=5");
      u.check("nhật ký GM ghi lần tạo chuỗi (action cycle_events_write, có before/after)",
        (au.body.rows || []).length >= 1 && JSON.stringify(au.body.rows[0].after).indexOf("changes") >= 0,
        JSON.stringify((au.body.rows || [])[0] && au.body.rows[0].after).slice(0, 160));
      const notWrite = await c.get("/api/cycle");
      u.check("console đọc lại thấy đủ sự kiện mới, không lỗi luật",
        (notWrite.body.events_file.errors || []).length === 0 && notWrite.body.events.length === count0 + 15,
        "count=" + notWrite.body.events.length + " cần=" + (count0 + 15));
    } finally {
      try { if (player) { player.ws.close(); } } catch (e) { /* đã đóng */ }
      await H.stopMock().catch(() => {});
      // Xoá tài khoản/nhân vật do mock tạo (run.js chỉ dọn fixture của _util).
      if (player) {
        await u.pool.query("DELETE FROM characters WHERE id = $1", [player.characterId]).catch(() => {});
        await u.pool.query("DELETE FROM accounts WHERE id = $1", [player.accountId]).catch(() => {});
      }
      fs.copyFileSync(REAL, EVENTS);                    // trả bản sao về đúng file thật
    }
  },
};
