// T1c-3 review round (work/tools/reports/T1c3.review-pending.md): a command must never answer
// "thành công" while nothing changes. Covers the commands that used to be empty stubs:
//   Chat / LsvChatSend / SendLatern   -> the line is in LsvChatHistory afterwards
//   AddBlack / RemoveFromBlack        -> BlackList really holds / drops the player
//   ChangeFrame [frameId]             -> icon carries the frame (Player.js:649 floor(icon/100000))
//   UnlockBreast [heroId]             -> the hero really gets its NEXT beast (needs 20 souls first, T4c)
//   CreateGroup / SetHire / NoEndSkipLayer / CreateOrder
//                                     -> clear Vietnamese error, and no gold/diamond spent
const path = require("path");
const WebSocket = require(path.join(__dirname, "../../server/node_modules/ws"));
const CONFIG = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const FRAME = Number(CONFIG.item.find((r) => Number(r.item_type) === 10 && Number(r.id) > 0).id);
// Rock Lee = ninja khởi đầu duy nhất (global_var.INIT_HEROS): 0 vĩ thú lúc tạo tài khoản.
const BEAST_HERO = 10070;
const BLACK_ID = 424242;

const attr = { gold: 0, stone: 0, icon: 0 };
let history = [];
let blacks = [];
let beasts = null;
const fails = [];
const pending = new Map();

const PORT = Number(process.env.MOCK_PORT || 8899);
const ws = new WebSocket("ws://127.0.0.1:" + PORT + "/rpc");
const timeout = setTimeout(() => { console.log("FAIL: timeout"); process.exit(1); }, 25000);

function ask(fn, params = []) {
  return new Promise((resolve) => {
    pending.set(fn, resolve);
    ws.send(JSON.stringify({ func_name: fn, params }));
  });
}
function check(name, cond, msg) { if (cond) console.log("  OK   " + name + " " + msg); else { fails.push(name + ": " + msg); console.log("  FAIL " + name + " " + msg); } }
const texts = () => history.map((c) => String(c.msg || c.content || c.value || ""));

ws.on("message", (m) => {
  const pkg = JSON.parse(m.toString());
  const d = pkg.data || {};
  if (pkg.func_name === "PlayerAttr" || (pkg.func_name === "PlayerInfo" && d.player_attr)) {
    const a = d.player_attr || d;
    for (const k of ["gold", "stone", "icon"]) if (typeof a[k] === "number") attr[k] = a[k];
  }
  if (pkg.func_name === "LsvChatHistory" && d.chats) history = d.chats;
  if (pkg.func_name === "BlackList" && d.blacks) blacks = d.blacks;
  if (pkg.func_name === "BeastInfo" && d.Beasts) beasts = d.Beasts;
  const cb = pending.get(pkg.func_name);
  if (cb) { pending.delete(pkg.func_name); cb(pkg); }
});

ws.on("open", async () => {
  // Đăng nhập một tài khoản MỚI như người chơi thật. Socket không đăng nhập dùng state mặc định dùng
  // chung của tiến trình mock, nên các test chạy trước (t1c3_beast) đã mở sẵn 1 vĩ thú cho 10070 và
  // mua hồn — phép kiểm "chưa có hồn" / "mở đúng 1 vĩ thú" không còn đo đúng luật nữa.
  const accName = "t1c3_review_" + Date.now();
  const up = await (await fetch("http://127.0.0.1:" + PORT + "/auth?api=signup", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify([accName, "pw123456"]),
  })).json();
  await ask("Login", [up[0], up[1], 1]);
  await ask("PlayerInfo");

  // 1. Chat theo kênh (chat_store.js): Liên SV đọc bằng LsvChatHistory; tin thế giới (Chat [0,...]) đọc
  //    bằng ChatMessage [0] và KHÔNG lọt sang Liên SV; hô to là chữ chạy (không vào lịch sử chat).
  //    Chi tiết nhiều người / nhắn riêng: tests/t11g_chat.js.
  let r = await ask("LsvChatSend", ["tin nhắn thử " + Date.now()]);
  await ask("LsvChatHistory");
  check("LsvChatSend", !r.error && texts().some((t) => t.startsWith("tin nhắn thử")), "lịch sử Liên SV có tin vừa gửi (" + history.length + " dòng)" + (r.error ? " lỗi: " + r.error.msg : ""));

  const share = "chia sẻ trận " + Date.now();
  r = await ask("Chat", [0, "", 0, share]);
  const world = await ask("ChatMessage", [0]);
  const worldTexts = ((world && world.data && world.data.chats) || []).map((c) => c.msg);
  check("Chat", !r.error && worldTexts[0] === share, "tin thế giới đứng đầu ChatMessage [0]" + (r.error ? " lỗi: " + r.error.msg : ""));
  await ask("LsvChatHistory");
  check("Chat không lọt Liên SV", !texts().includes(share), "tin thế giới không nằm trong LsvChatHistory");

  // 2. Chat rỗng: lỗi rõ ràng chứ không đẩy bong bóng rỗng vào lịch sử
  const before = history.length;
  r = await ask("LsvChatSend", ["   "]);
  check("LsvChatSend rỗng", !!r.error, r.error ? "lỗi đúng: " + r.error.msg : "đáng lẽ phải lỗi");
  await ask("LsvChatHistory");
  check("không thêm dòng rỗng", history.length === before, history.length + " dòng (trước " + before + ")");

  // 3. Danh sách đen
  r = await ask("AddBlack", [BLACK_ID, 10010, 30, "Người chơi xấu"]);
  await ask("BlackList");
  check("AddBlack", !r.error && blacks.some((b) => Number(b.player_id) === BLACK_ID), "BlackList có " + BLACK_ID + " (" + blacks.length + " người)" + (r.error ? " lỗi: " + r.error.msg : ""));
  r = await ask("RemoveFromBlack", [BLACK_ID]);
  await ask("BlackList");
  check("RemoveFromBlack", !r.error && !blacks.some((b) => Number(b.player_id) === BLACK_ID), "đã bỏ khỏi BlackList");

  // 4. Khung avatar: icon = khung * 100000 + ảnh (Player.js:649)
  r = await ask("ChangeFrame", [FRAME]);
  await ask("PlayerAttr");
  check("ChangeFrame", !r.error && Math.floor(attr.icon / 100000) === FRAME, "icon = " + attr.icon + ", khung = " + Math.floor(attr.icon / 100000) + " (kỳ vọng " + FRAME + ")" + (r.error ? " lỗi: " + r.error.msg : ""));
  r = await ask("ChangeFrame", [987654]);
  check("ChangeFrame khung lạ", !!r.error, r.error ? "lỗi đúng: " + r.error.msg : "đáng lẽ phải lỗi");
  // T4c: khung phải đúng điều kiện MỞ như client SelectFrameView.js:26-64 — quality 1 = theo cấp VIP
  // (`sell_price`, riêng SVIP 21..25 = VIP 16..20), quality 2 = phải CÓ vật phẩm khung trong túi.
  const svip = CONFIG.item.find((r) => Number(r.item_type) === 10 && Number(r.id) >= 21 && Number(r.id) <= 25);
  if (svip) {
    r = await ask("ChangeFrame", [Number(svip.id)]);
    check("ChangeFrame khung SVIP khi chưa đủ VIP", !!r.error, r.error ? "lỗi đúng: " + r.error.msg : "đáng lẽ phải lỗi");
  }
  const evFrame = CONFIG.item.find((r) => Number(r.item_type) === 10 && Number(r.quality) === 2 && !(Number(r.id) >= 801 && Number(r.id) <= 811));
  if (evFrame) {
    r = await ask("ChangeFrame", [Number(evFrame.id)]);
    check("ChangeFrame khung sự kiện chưa có trong túi", !!r.error, r.error ? "lỗi đúng: " + r.error.msg : "đáng lẽ phải lỗi");
  }

  // 5. Mở vĩ thú: chưa có hồn thì bị từ chối; mua 20 hồn (shop Bó Ren) thì mở ĐÚNG 1 con kế tiếp
  // (beast.md: BEAST_UNLOCK_NEED_SOUL = 20,40,…; tài khoản mới không còn được mở sẵn vĩ thú — T4c).
  r = await ask("UnlockBreast", [BEAST_HERO]);
  check("UnlockBreast thiếu hồn", !!r.error, r.error ? "lỗi đúng: " + r.error.msg : "đáng lẽ phải lỗi");
  await ask("BuySoulShopItem", [BEAST_HERO, 1]);
  r = await ask("UnlockBreast", [BEAST_HERO]);
  await ask("BeastInfo");
  const list = (beasts && beasts[BEAST_HERO]) || [];
  check("UnlockBreast", !r.error && list.length === 1, "ninja " + BEAST_HERO + " có " + list.length + " vĩ thú" + (r.error ? " lỗi: " + r.error.msg : ""));

  // 6. Lệnh chưa model: lỗi tiếng Việt, không trừ tiền
  // ReceiveAchievement KHÔNG còn ở đây: T4a đã model thành tựu (trao thưởng theo ConfigData.achievement).
  for (const [name, params] of [["CreateGroup", ["Bang Test", 1]], ["SetHire", [1]],
    ["NoEndSkipLayer", [1]], ["CreateOrder", [1, 1]], ["ResetChapter", [1, 1]], ["ReceiveVipGiftBag", [1]]]) {
    const t0 = Object.assign({}, attr);
    r = await ask(name, params);
    await ask("PlayerAttr");
    check(name, !!r.error && /[àáảãạăâđêôơư]/i.test(String(r.error.msg || "")), r.error ? "lỗi: " + r.error.msg : "đáng lẽ phải lỗi");
    check(name + " không trừ tiền", attr.gold === t0.gold && attr.stone === t0.stone,
      "vàng/KC " + t0.gold + "/" + t0.stone + " -> " + attr.gold + "/" + attr.stone);
  }

  clearTimeout(timeout);
  console.log(fails.length ? "FAIL" : "PASS");
  ws.close();
  process.exit(fails.length ? 1 : 0);
});
