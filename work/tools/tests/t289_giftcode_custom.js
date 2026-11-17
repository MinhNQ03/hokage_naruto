// T289 — GM tạo GIFTCODE BẰNG CHỮ TỰ GÕ (không cần độ dài ngẫu nhiên): "gõ text gì cũng tạo code được".
// Người dùng 17/11 (ảnh màn "Chu kỳ"? không — màn Giftcode): form chỉ có Số mã + Tiền tố + Độ dài ngẫu
// nhiên; muốn phát mã đúng chữ mình đặt (vd TET2026, SAGA QUA TET) thì phải gõ tay vào DB.
//
// Luật (mới):
//   · ô "Mã tự nhập": mỗi dòng / ngăn bằng dấu phẩy ";" — KHÔNG ngăn bằng khoảng trắng (giữ mã có dấu cách);
//   · có mã tự nhập thì SỐ MÃ = số dòng, bỏ qua count/prefix/length;
//   · chữ gì cũng được: A-Z + chữ có dấu tiếng Việt, số, khoảng trắng giữa, _ - . ; TỐI ĐA 19 ký tự
//     (= `ExchangeView.js:29 setMaxLength(19)` — mã dài hơn thì người chơi không gõ nổi);
//   · lưu + so khớp KHÔNG phân biệt hoa/thường (server/giftcode_store.js:17 `norm` = trim + upper);
//   · mã lặp trong danh sách ⇒ 400; mã đã tồn tại ⇒ 409 (không ghi đè).
//
// Cách chạy: PGDATABASE=ninja_test MOCK_PORT=53931 node work/tools/tests/t289_giftcode_custom.js
const path = require("path");
const fs = require("fs");
const PORTS = require("../ports");
const { Harness, sql } = require("../t7b_harness");

const ROOT = path.join(__dirname, "../..");
const H = new Harness({
  schema: process.env.T289_SCHEMA || PORTS.schema("j289", "T289_SCHEMA"),
  mockPort: PORTS.mockPort(31, "T289_MOCK_PORT"),
  adminPort: PORTS.adminPort(31, "T289_ADMIN_PORT"),
});
const pg = (text, params) => sql(text, params, H.schema);
const rsOf = (r) => String((r.body && (r.body.error || r.body.message)) || JSON.stringify(r.body || {})).slice(0, 200);

(async () => {
  try {
    // ===== (a) TĨNH: UI có ô mã tự nhập, API nhận chữ tự gõ =====
    const ui = fs.readFileSync(path.join(ROOT, "admin/public/t7b.js"), "utf8");
    H.check("(a) form Giftcode có ô \"Mã tự nhập\" (#gcCodes) + gợi ý số mã sẽ tạo",
      /id="gcCodes"/.test(ui) && /gcCodesHint/.test(ui), "");
    H.check("(a) nút Tạo gửi kèm `codes` và count = số mã tự nhập (bỏ qua tiền tố/độ dài)",
      /codes: custom\.join\(/.test(ui) && /count: custom\.length \|\|/.test(ui), "");
    const api = fs.readFileSync(path.join(ROOT, "admin/api/giftcodes.js"), "utf8");
    H.check("(a) API nhận chữ có dấu/khoảng trắng, chặn >19 ký tự (ô nhập mã trong game chỉ 19)",
      /CUSTOM_RE/.test(api) && /CODE_MAX = 19/.test(api) && /1,19/.test(api), "");

    // ===== (b) HTTP + GAME THẬT =====
    await H.prepare();
    await H.startMock();
    await H.startAdmin();
    await H.loginAdmin();
    const player = await H.playAs(1, "t289");

    // 3 mã tự gõ một lần: chữ thường, có dấu, có khoảng trắng, có dấu gạch — count CỐ TÌNH sai (99) để
    // chứng minh số mã = số dòng tự nhập.
    const custom = "tet2026\nSAGA QUA TET, mã-01";
    const c1 = await H.api.post("/api/giftcodes", {
      count: 99, codes: custom, max_uses: 5, per_account: 1,
      reason: "T289: mã tự gõ", rewards: [{ type: 4, amount: 1000 }],
    });
    H.check("(b) tạo 3 mã TỰ GÕ (count gửi 99 bị bỏ qua) ⇒ 200, đúng 3 mã, chữ được UPPERCASE",
      c1.status === 200 && c1.body.count === 3 &&
      JSON.stringify(c1.body.codes) === JSON.stringify(["TET2026", "SAGA QUA TET", "MÃ-01"]),
      "HTTP " + c1.status + " " + rsOf(c1) + " " + JSON.stringify(c1.body && c1.body.codes));

    // Người chơi gõ CHỮ THƯỜNG (đúng như bàn phím điện thoại) ⇒ server chuẩn hoá hoa/thường.
    await H.sleep(600);
    const stoneBefore = Number((await pg("SELECT stone FROM characters WHERE id = $1", [player.characterId]))[0].stone);
    const use1 = await H.rpc("UseGiftBagCode", ["saga qua tet"], player.ws);
    const stoneAfter = Number((await pg("SELECT stone FROM characters WHERE id = $1", [player.characterId]))[0].stone);
    H.check("(b) người chơi gõ \"saga qua tet\" (thường, có dấu cách) ⇒ đổi được, nhận 1.000 KC",
      !use1.error && stoneAfter - stoneBefore === 1000,
      JSON.stringify(use1.error || { stone: stoneBefore + "->" + stoneAfter }));

    const p2 = await H.playAs(1, "t289b");
    const use2 = await H.rpc("UseGiftBagCode", ["TET2026"], p2.ws);
    H.check("(b) mã thứ hai (TET2026) dùng được cho tài khoản khác", !use2.error, JSON.stringify(use2.error || "ok"));
    const use3 = await H.rpc("UseGiftBagCode", ["tet2026"], p2.ws);
    H.check("(b) cùng tài khoản dùng lại ⇒ bị chặn (per_account = 1)", !!use3.error, JSON.stringify(use3.error || "KHÔNG bị chặn!"));

    // Mã đã tồn tại / lặp trong danh sách / ký tự không gõ lại được / quá 19 ký tự.
    const dup = await H.api.post("/api/giftcodes", {
      codes: "tet2026", max_uses: 1, per_account: 1, reason: "T289: mã trùng", rewards: [{ type: 4, amount: 1 }],
    });
    H.check("(b) mã đã tồn tại ⇒ 409 (không ghi đè mã cũ)", dup.status === 409, "HTTP " + dup.status + " " + rsOf(dup));
    const twice = await H.api.post("/api/giftcodes", {
      codes: "ABC123\nabc123", max_uses: 1, per_account: 1, reason: "T289: lặp trong danh sách", rewards: [{ type: 4, amount: 1 }],
    });
    H.check("(b) một mã lặp trong danh sách tự nhập ⇒ 400 lời rõ, không ghi file/DB",
      twice.status === 400 && /bị lặp/.test(rsOf(twice)), "HTTP " + twice.status + " " + rsOf(twice));
    const emoji = await H.api.post("/api/giftcodes", {
      codes: "TET🎉", max_uses: 1, per_account: 1, reason: "T289: ký tự lạ", rewards: [{ type: 4, amount: 1 }],
    });
    H.check("(b) ký tự người chơi không gõ lại được (emoji) ⇒ 400 kèm luật ký tự",
      emoji.status === 400 && /không hợp lệ/.test(rsOf(emoji)), "HTTP " + emoji.status + " " + rsOf(emoji));
    const tooLong = await H.api.post("/api/giftcodes", {
      codes: "A".repeat(20), max_uses: 1, per_account: 1, reason: "T289: quá dài", rewards: [{ type: 4, amount: 1 }],
    });
    H.check("(b) mã 20 ký tự ⇒ 400 (ô nhập trong game chỉ nhận 19)",
      tooLong.status === 400 && /19/.test(rsOf(tooLong)), "HTTP " + tooLong.status + " " + rsOf(tooLong));

    // Đường NGẪU NHIÊN vẫn nguyên (không tự nhập): tiền tố + độ dài.
    const rnd = await H.api.post("/api/giftcodes", {
      count: 2, prefix: "SAGA", length: 6, max_uses: 1, per_account: 1,
      reason: "T289: mã ngẫu nhiên", rewards: [{ type: 4, amount: 1 }],
    });
    H.check("(b) bỏ trống mã tự nhập ⇒ vẫn tạo NGẪU NHIÊN theo tiền tố + độ dài",
      rnd.status === 200 && rnd.body.codes.length === 2 && rnd.body.codes.every((c) => /^SAGA[A-Z0-9]{6}$/.test(c)),
      JSON.stringify(rnd.body && rnd.body.codes));

    // Nhật ký GM ghi đúng các mã tự gõ.
    const audit = await H.api.get("/api/audit?action=giftcode_create&limit=5");
    const row = (audit.body.rows || []).find((r) => (r.after && r.after.codes || []).indexOf("SAGA QUA TET") >= 0) || {};
    H.check("(b) nhật ký GM có mã tự gõ (đọc lại được chữ GM đã nhập)", !!row.after, JSON.stringify((row.after || {}).codes));
  } catch (e) {
    console.log("FAIL  test dừng vì exception: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" ") : e));
    H.fail += 1; H.failures.push("exception: " + (e && e.message));
  } finally {
    await H.finish();
  }
})();
