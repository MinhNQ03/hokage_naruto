// T7b — Giftcode, chạy thật đầu-cuối: admin tạo mã (hàng loạt, giới hạn lượt, hạn, theo server) ->
// người chơi đổi mã trong game bằng lệnh thật của client `UseGiftBagCode` -> nhận quà -> dùng lần hai
// bị từ chối; kiểm cả mã hết hạn / hết lượt / sai server / mã bị khoá.
//
// Cách chạy: PGDATABASE=ninja_test node work/tools/tests/t7b_giftcode.js
// Cô lập: schema riêng (mặc định j9b_gift), mock 8907, console 8897. Script tự DROP schema khi xong.
const path = require("path");
const { Harness, sql } = require(path.join(__dirname, "../t7b_harness"));

// Cổng suy ra từ MOCK_PORT của job (không hard-code): nhiều job chạy song song, mỗi job một cổng.
const PORT_BASE = Number(process.env.MOCK_PORT || 8899);
const H = new Harness({ schema: process.env.T7B_SCHEMA || "j9b_gift", mockPort: Number(process.env.T7B_MOCK_PORT || 0) || PORT_BASE + 42, adminPort: Number(process.env.T7B_ADMIN_PORT || 0) || PORT_BASE + 52 });
const pg = (text, params) => sql(text, params, H.schema);

const parseRewards = (r) => (r.data && r.data.items) || [];

(async () => {
  try {
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();

    const player = await H.playAs(1, "t7b_gift");
    const goldBefore = Number((await pg("SELECT gold FROM characters WHERE id = $1", [player.characterId]))[0].gold);

    // ---------- 1. admin tạo 3 mã hàng loạt: 5 lượt, mỗi tài khoản 1 lần ----------
    const created = await H.api.post("/api/giftcodes", {
      count: 3, prefix: "SAGA", length: 6, max_uses: 5, per_account: 1,
      reason: "Phát mã sự kiện cuối tuần",
      rewards: [{ type: 4, amount: 1000 }, { type: 1, item_id: 10, amount: 1 }],
      note: "sự kiện cuối tuần",
    });
    H.check("admin tạo 3 mã một lần -> 200, đủ 3 mã khác nhau",
      created.status === 200 && created.body.count === 3 && new Set(created.body.codes).size === 3,
      JSON.stringify(created.body && created.body.codes));
    // Game nạp lại danh sách mã theo NOTIFY (bất đồng bộ): chờ một nhịp như người chơi gõ mã.
    await H.sleep(600);
    const code = created.body.codes[0];
    H.check("mã có tiền tố + độ dài đúng yêu cầu", new RegExp("^SAGA[A-Z0-9]{6}$").test(code), code);

    const st = await pg("SELECT max_uses, per_account, server_id, enabled, note FROM gift_codes WHERE code = $1", [code]);
    H.check("mã lưu đúng giới hạn lượt / lượt mỗi tài khoản / ghi chú",
      Number(st[0].max_uses) === 5 && Number(st[0].per_account) === 1 && st[0].enabled === true,
      JSON.stringify(st[0]));

    // ---------- 2. người chơi đổi mã (đúng lệnh client gửi: UseGiftBagCode) ----------
    const stoneBefore = Number((await pg("SELECT stone FROM characters WHERE id = $1", [player.characterId]))[0].stone);
    const use1 = await H.rpc("UseGiftBagCode", [code], player.ws);
    const items = parseRewards(use1);
    H.check("đổi mã thành công, trả danh sách quà cho popup (ActiveItem numbering)",
      !use1.error && items.length === 2 && items[0].type === 4 && items[0].amount === 1000 && items[1].item_id === 10,
      JSON.stringify(use1.error || items));
    const stoneAfter = Number((await pg("SELECT stone FROM characters WHERE id = $1", [player.characterId]))[0].stone);
    H.check("nhận quà: kim cương +1.000 vào túi", stoneAfter === stoneBefore + 1000, stoneBefore + " -> " + stoneAfter);

    // gift_code_uses + ledger (source='admin' vì quà do GM phát)
    let useRow = null;
    for (let i = 0; i < 40; i += 1) {
      const rows = await pg("SELECT code, character_id, uses FROM gift_code_uses WHERE code = $1", [code]);
      useRow = rows[0] || null;
      if (useRow) break;
      await H.sleep(100);
    }
    H.check("ghi gift_code_uses: 1 dòng (mã, nhân vật), uses = 1",
      !!useRow && Number(useRow.character_id) === player.characterId && Number(useRow.uses) === 1,
      JSON.stringify(useRow));
    const ledger = await pg(
      `SELECT kind, delta, source, admin_id, cmd FROM ledger
        WHERE character_id = $1 AND cmd = 'UseGiftBagCode' ORDER BY id`, [player.characterId]);
    const stoneLedger = ledger.find((r) => r.kind === "stone");
    const itemLedger = ledger.find((r) => r.kind === "item");
    H.check("ledger: kim cương +1.000 do GM phát (source='admin' + admin_id)",
      !!stoneLedger && Number(stoneLedger.delta) === 1000 && stoneLedger.source === "admin" && Number(stoneLedger.admin_id) > 0,
      JSON.stringify(stoneLedger || ledger));
    H.check("ledger: vật phẩm +1", !!itemLedger && Number(itemLedger.delta) === 1, JSON.stringify(itemLedger));

    // ---------- 3. dùng lần hai bị từ chối ----------
    const use2 = await H.rpc("UseGiftBagCode", [code], player.ws);
    H.check("dùng mã lần hai bị từ chối (mỗi tài khoản 1 lần)", !!use2.error && /đã dùng mã quà tặng này rồi/.test(use2.error.msg),
      JSON.stringify(use2.error));
    const stoneAfter2 = Number((await pg("SELECT stone FROM characters WHERE id = $1", [player.characterId]))[0].stone);
    H.check("lần hai không cộng thêm kim cương", stoneAfter2 === stoneAfter, "stone=" + stoneAfter2);
    const uses2 = await pg("SELECT uses FROM gift_code_uses WHERE code = $1", [code]);
    H.check("gift_code_uses vẫn 1 lượt (không ghi thêm)", Number(uses2[0].uses) === 1, JSON.stringify(uses2[0]));

    // ---------- 4. mã không tồn tại / chữ thường vẫn nhận / khoảng trắng ----------
    const missing = await H.rpc("UseGiftBagCode", ["KHONGCOMA"], player.ws);
    H.check("mã không tồn tại -> lỗi rõ ràng", !!missing.error && /không tồn tại/.test(missing.error.msg), JSON.stringify(missing.error));
    const lower = await H.rpc("UseGiftBagCode", ["  " + created.body.codes[1].toLowerCase() + " "], player.ws);
    H.check("gõ chữ thường + khoảng trắng vẫn đổi được mã", !lower.error, JSON.stringify(lower.error || parseRewards(lower).length));

    // ---------- 5. giới hạn tổng lượt (max_uses) ----------
    const once = await H.api.post("/api/giftcodes", {
      count: 1, prefix: "ONE", length: 4, max_uses: 1, per_account: 1, reason: "mã 1 lượt",
      rewards: [{ type: 3, amount: 777 }],
    });
    await H.sleep(600);
    const oneCode = once.body.codes[0];
    const p2 = await H.playAs(1, "t7b_gift2");
    const one1 = await H.rpc("UseGiftBagCode", [oneCode], p2.ws);
    H.check("mã 1 lượt: người đầu dùng được", !one1.error, JSON.stringify(one1.error || one1.data));
    const p3 = await H.playAs(1, "t7b_gift3");
    const one2 = await H.rpc("UseGiftBagCode", [oneCode], p3.ws);
    H.check("mã đã hết tổng lượt -> người sau bị từ chối", !!one2.error && /hết lượt/.test(one2.error.msg),
      JSON.stringify(one2.error));

    // ---------- 6. mã theo server ----------
    const only2 = await H.api.post("/api/giftcodes", {
      count: 1, prefix: "S2ONLY", length: 4, max_uses: 10, per_account: 1, server_id: 2,
      reason: "mã riêng server 2", rewards: [{ type: 3, amount: 100 }],
    });
    H.check("tạo mã giới hạn server 2 -> 200", only2.status === 200, JSON.stringify(only2.body && only2.body.error));
    // Game nạp lại danh sách mã theo NOTIFY (bất đồng bộ): chờ một nhịp ngắn như người chơi gõ mã.
    await H.sleep(600);
    const wrongServer = await H.rpc("UseGiftBagCode", [only2.body.codes[0]], player.ws);   // player ở server 1
    H.check("mã của server 2 không dùng được ở server 1", !!wrongServer.error && /server này/.test(wrongServer.error.msg),
      JSON.stringify(wrongServer.error));
    const onS2 = await H.playAs(2, "t7b_gift_s2");
    const rightServer = await H.rpc("UseGiftBagCode", [only2.body.codes[0]], onS2.ws);
    H.check("mã của server 2 dùng được ở server 2", !rightServer.error, JSON.stringify(rightServer.error || rightServer.data));

    // ---------- 7. hạn dùng + mã bị khoá ----------
    const past = new Date(Date.now() - 3600 * 1000).toISOString();
    const future = new Date(Date.now() - 7200 * 1000).toISOString();
    await H.sleep(600);
    const expiring = await H.api.post("/api/giftcodes", {
      count: 1, prefix: "EXP", length: 4, max_uses: 10, per_account: 1,
      starts_at: future, expires_at: past, reason: "mã đã hết hạn", rewards: [{ type: 3, amount: 50 }],
    });
    await H.sleep(600);
    const exp = await H.rpc("UseGiftBagCode", [expiring.body.codes[0]], player.ws);
    H.check("mã đã hết hạn -> từ chối", !!exp.error && /hết hạn/.test(exp.error.msg), JSON.stringify(exp.error));

    const notYet = await H.api.post("/api/giftcodes", {
      count: 1, prefix: "SOON", length: 4, max_uses: 10, per_account: 1,
      starts_at: new Date(Date.now() + 3600 * 1000).toISOString(), reason: "mã chưa tới giờ",
      rewards: [{ type: 3, amount: 50 }],
    });
    await H.sleep(600);
    const soon = await H.rpc("UseGiftBagCode", [notYet.body.codes[0]], player.ws);
    H.check("mã chưa tới thời gian -> từ chối", !!soon.error && /chưa tới/.test(soon.error.msg), JSON.stringify(soon.error));

    const dis = await H.api.post("/api/giftcodes/" + created.body.codes[2] + "/disable", { reason: "thu hồi mã bị lộ" });
    H.check("khoá mã -> 200", dis.status === 200 && dis.body.enabled === false, JSON.stringify(dis.body && dis.body.error));
    await H.sleep(600);
    const locked = await H.rpc("UseGiftBagCode", [created.body.codes[2]], p2.ws);
    H.check("mã bị khoá -> từ chối", !!locked.error && /bị khoá/.test(locked.error.msg), JSON.stringify(locked.error));

    // ---------- 8. danh sách + ai đã dùng ----------
    const list = await H.api.get("/api/giftcodes?limit=20");
    const row = (list.body.rows || []).find((r) => r.code === code);
    H.check("danh sách mã: hiện số lượt đã dùng / người dùng / giới hạn",
      !!row && row.used === 1 && row.players === 1 && row.max_uses === 5, JSON.stringify(row));
    const uses = await H.api.get("/api/giftcodes/" + code + "/uses");
    H.check("xem ai đã dùng mã: 1 dòng đúng nhân vật",
      uses.status === 200 && uses.body.rows.length === 1 && uses.body.rows[0].character_id === player.characterId,
      JSON.stringify(uses.body && uses.body.rows));

    // ---------- 9. mã trùng / tham số xấu ----------
    const dup = await H.api.post("/api/giftcodes", {
      count: 1, codes: [code], max_uses: 1, per_account: 1, reason: "thử mã trùng", rewards: [{ type: 3, amount: 1 }],
    });
    H.check("tạo mã đã tồn tại -> 409 (không ghi đè mã cũ)", dup.status === 409, JSON.stringify(dup.body && dup.body.error));
    const badCount = await H.api.post("/api/giftcodes", { count: 999, reason: "thử số lượng", rewards: [{ type: 3, amount: 1 }] });
    H.check("số lượng mã vượt mức (999) -> 400", badCount.status === 400, JSON.stringify(badCount.body && badCount.body.error));
    const badPrefix = await H.api.post("/api/giftcodes", { count: 1, prefix: "A", length: 30, reason: "thử độ dài mã", rewards: [{ type: 3, amount: 1 }] });
    H.check("độ dài mã quá 24 ký tự -> 400", badPrefix.status === 400, JSON.stringify(badPrefix.body && badPrefix.body.error));
    const noReward = await H.api.post("/api/giftcodes", { count: 1, reason: "thử không quà", rewards: [] });
    H.check("không có phần thưởng -> 400", noReward.status === 400, JSON.stringify(noReward.body && noReward.body.error));

    // ---------- 10. nhật ký GM ----------
    const audit = await H.api.get("/api/audit?action=giftcode_create&limit=5");
    H.check("nhật ký GM có dòng tạo mã (kèm danh sách mã + lý do)",
      audit.status === 200 && audit.body.rows.length >= 3 && Array.isArray(audit.body.rows[0].after.codes),
      "số dòng=" + (audit.body && audit.body.rows.length));
  } catch (e) {
    H.check("test chạy hết (không throw)", false, e.message + "\n" + (e.stack || "").split("\n")[1]);
  } finally {
    await H.finish();
  }
})();
