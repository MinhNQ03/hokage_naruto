// KỊCH BẢN MẪU 2 — Đấu trường: Đổi đối thủ + đánh + thoát + XEM LẠI (#117/#119/#120).
//
// Chuỗi người chơi thật: làng → Đấu Trường → VÀO ĐẤU TRƯỜNG → bấm "Đổi" (đổi đối thủ) → "Khiêu chiến"
// → màn đội hình (đã có sẵn 5 ninja do fixture đặt) → nút bắt đầu → TRẬN CHẠY THẬT (tăng tốc đồng hồ
// bằng verify_fast_fight) → màn kết quả → về màn Đấu trường → "Lịch sử" → nút xem lại (camera) → trận
// được phát lại từ biên bản server lưu.
//
// Kiểm: đổi được đối thủ; vào được trận; trận kết thúc có kết quả; lịch sử có dòng vừa đánh; bấm xem
// lại thì client hỏi biên bản (GetChatFightData) và mở cảnh phát lại, không lỗi JS.
//
//   node work/tools/click/scenarios/arena_flow.js --slot 1
const path = require("path");
const lib = require("../lib");
const act = require("../act");
const openMod = require("../open");
const common = require("./common");

const START_BTN = [1003, 575];   // nút bắt đầu trận của màn đội hình PkTeamSet
const RESULT_EXIT = [981, 506];  // nút thoát màn kết quả trận (nút ảnh, /ui không có chữ)
const HISTORY_VIDEO = [930, 171]; // nút "xem lại" của dòng Lịch sử (PkNotesItemRender: btn_video)
const PAUSE = [62, 51];          // nút ⏸ trong trận

const HERO_LINEUP = "10010,10020,10030,10040,10250";

// Tên đối thủ trên PkView (2 từ viết hoa, không dấu) — đủ để biết "Đổi" có ra đối thủ khác không.
const foes = (labels) => labels.filter((t) => /^[A-Z][a-z]+ [A-Z][a-z]+$/.test(t)).sort();

// Chờ một điều kiện của MÀN (nhãn hoặc cảnh) — dùng chung cho "đã vào trận" / "đã ra kết quả".
async function waitFor(c, fn, timeoutMs) {
  return lib.waitFor(fn, "màn", timeoutMs, 500);
}
const clock = (labels) => labels.some((t) => /^\d\d:\d\d$/.test(t));

(async () => {
  const S = await common.prepare({
    name: "arena_flow",
    fixture: { lv: 30, gold: 1000000, stone: 10000, vip: 8, heroes: HERO_LINEUP, arena: true },
  });
  const { c, shots, result } = S;
  const nav = lib.nav(c);

  // 1. Mở màn Đấu trường (click thật ở làng + "VÀO ĐẤU TRƯỜNG").
  let r = await openMod.open(c, "arena", {});
  result.check("mở được màn Đấu trường", r.ok, r.how + (r.why ? " — " + r.why : ""));
  if (!r.ok) { result.summary(); process.exit(1); }

  // 2. Đang trong thời gian chờ sau trận (chơi lần 2 trên cùng tài khoản): bấm "Làm mới" để xoá chờ.
  let lb = await common.labels(c);
  if (lb.some((t) => /Chiến lần nữa/i.test(t)) && lb.some((t) => t === "Làm mới")) {
    const clear = await act.click(c, "Làm mới", { wait: 2200 });
    result.check("xoá thời gian chờ trước trận (Làm mới)", clear.ok && !/không có thời gian chờ/i.test((clear.toasts || []).join(" ")),
      (clear.toasts || []).join(" / ") || clear.reaction);
    await lib.sleep(1200);
    lb = await common.labels(c);
  }

  // 3. Bấm "Đổi": danh sách đối thủ phải đổi.
  const foesBefore = foes(lb);
  const doi = await act.click(c, "Đổi", { wait: 2500, shot: path.join(shots, "arena_1_doi.png") });
  result.check("bấm được 'Đổi'", doi.ok && doi.reaction !== "dead", doi.reaction || doi.why);
  await lib.sleep(800);
  const foesAfter = foes(await common.labels(c));
  const changed = foesBefore.length > 0 && foesAfter.length > 0 &&
    foesBefore.join("|") !== foesAfter.join("|");
  result.check("'Đổi' ra danh sách đối thủ KHÁC", changed,
    foesBefore.slice(0, 3).join(", ") + " → " + foesAfter.slice(0, 3).join(", "));

  // 4. Khiêu chiến → màn đội hình phải có đội (Chiến lực > 0).
  const khieu = await act.click(c, "Khiêu chiến", { wait: 3000 });
  result.check("bấm được 'Khiêu chiến'", khieu.ok && khieu.reaction !== "dead", khieu.reaction || khieu.why);
  lb = await common.labels(c);
  const power = lb.find((t) => /Chiến lực/i.test(t)) || "";
  const powerNum = Number((power.match(/(\d+)\s*$/) || [])[1] || 0);
  result.check("màn đội hình có QUÂN (Chiến lực > 0)", powerNum > 0, power.replace(/\s+/g, " "));

  // 5. Bắt đầu trận — cảnh trận THẬT; tăng tốc đồng hồ (verify mode) để khỏi chờ 90 s.
  await nav.press({ x: START_BTN[0], y: START_BTN[1] }, { wait: 4000 });
  const inFight = await waitFor(c, async () => (/FightScene/.test(String(await nav.where())) ? "FightScene" : null), 25000);
  result.check("vào được cảnh trận", !!inFight, String(inFight || "").slice(0, 40));
  await act.setTimeScale(c, 12); // fast_fight: chỉ trong Verify mode
  await lib.shot(c, path.join(shots, "arena_2_trong_tran.png"));

  // Trận kết thúc = màn kết quả ("Dữ liệu") hiện ra (scene vẫn là FightScene nên đừng chờ scene đổi).
  const ended = await waitFor(c, async () => {
    const l = await common.labels(c);
    return l.some((t) => /Dữ liệu/i.test(t)) ? "kết quả" : null;
  }, 90000);
  result.check("trận kết thúc, có màn kết quả", !!ended, (await common.labels(c)).slice(0, 6).join(" / "));
  await act.setTimeScale(c, 1);
  await lib.shot(c, path.join(shots, "arena_3_ket_qua.png"));

  // 6. Thoát màn kết quả → về màn Đấu trường.
  await nav.press({ x: RESULT_EXIT[0], y: RESULT_EXIT[1] }, { wait: 3000 });
  lb = await common.labels(c);
  if (lb.some((t) => /CHỌN CHẾ ĐỘ/i.test(t))) {
    await act.click(c, "VÀO ĐẤU TRƯỜNG", { wait: 3000 });
    lb = await common.labels(c);
  }
  result.check("thoát được cảnh trận, về màn Đấu trường", lb.some((t) => t === "Lịch sử"),
    lb.filter((t) => /Lịch sử|Làm mới|Khiêu chiến/.test(t)).slice(0, 4).join(" / "));

  // 7. Lịch sử: phải có dòng của trận vừa đánh.
  const hist = await act.click(c, "Lịch sử", { wait: 2800, shot: path.join(shots, "arena_4_lich_su.png") });
  result.check("mở được Lịch sử", hist.ok && hist.reaction !== "dead", hist.reaction || hist.why);
  lb = await common.labels(c);
  const rows = lb.filter((t) => /(trước|giây|phút)$/i.test(t));
  result.check("Lịch sử có dòng trận vừa đánh", rows.length > 0, rows.slice(0, 3).join(" / "));

  // 8. Xem lại: client phải hỏi biên bản và mở cảnh phát lại.
  await lib.hookCmds(c);
  await lib.cmdsTake(c);
  await nav.press({ x: HISTORY_VIDEO[0], y: HISTORY_VIDEO[1] }, { wait: 5000 });
  const cmds = await lib.cmdsTake(c);
  const cmds2 = cmds.concat(await lib.cmdsTake(c));
  const askedReplay = cmds2.some((x) => x && x.cmd === "GetChatFightData");
  // Cảnh phát lại KHÔNG có marker trong screen_nav.WHERE; nhận biết bằng đồng hồ trận + không ở làng.
  const replayLabels = await common.labels(c);
  const replaying = clock(replayLabels) && !(await nav.atHome());
  await lib.shot(c, path.join(shots, "arena_5_xem_lai.png"));
  result.check("bấm xem lại ⇒ client hỏi biên bản (GetChatFightData)", askedReplay,
    cmds2.map((x) => x.cmd).slice(0, 6).join(", "));
  result.check("cảnh PHÁT LẠI đang chạy", replaying, replayLabels.slice(0, 3).join(" / ") + " · " + String(await nav.where()).slice(0, 30));

  // 9. Thoát cảnh phát lại (⏸ → "Thoát chiến đấu"), dọn màn phủ.
  await nav.press({ x: PAUSE[0], y: PAUSE[1] }, { wait: 1200 });
  await act.click(c, "Thoát chiến đấu", { wait: 2500 });
  await openMod.closeAll(c);
  const bad = await common.problems(c);
  result.check("không lỗi JS/listener", bad.length === 0, bad.slice(0, 3).join(" | "));

  const s = result.summary();
  process.exit(s.fail ? 1 : 0);
})().catch((e) => { console.error("LỖI kịch bản: " + (e && e.stack || e)); process.exit(1); });
