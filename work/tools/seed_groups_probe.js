// Kiểm ĐỘNG "seed còn sót" cho 6 nhóm chưa ai kiểm kỹ (T4c, đợt kiểm toán bổ sung):
//   1. Bát Môn (bagate_level) + bí kíp/chiến thuật (secret, Hero2Soul, LearnEquip)
//   2. Ninja tool (ninja_tool_1..6) + kỹ năng (skill_N_lv, SkillUpgradeInfo, điểm kỹ năng)
//   3. Avatar / khung avatar / danh hiệu (icon, frame, title; ChangeIcon, ChangeFrame)
//   4. Thư / bạn bè / bang hội mẫu (MessageInfo, ReadMessage, BestMatchGroups, GuildGrowthInfo, ...)
//   5. Tháp / ải / chiến dịch / học viện (PlayerTowerInfo, ChapterInfo, NinjaFightInfo, PlayerSchoolInfo, RaidInfo)
//   6. Lượt mua / bộ đếm ngày / điểm danh / vòng quay (DailyGet, DailyInfo, ShopInfo, PlayerLuckyInfo, LuckyLogs, SignInInfo)
//
// Cách dùng: tạo tài khoản MỚI rồi gọi đúng danh sách lệnh, in reply thật ra stdout (JSON) để đối chiếu
// work/docs/game_spec/*.md mục "Kỳ vọng cho tài khoản mới". Không sửa state, trừ các lệnh ghi được gọi rõ ràng.
//
//   MOCK_PORT=8912 node work/tools/seed_groups_probe.js GetHeros GetSecrets "Secret:[10020]" > out.json
//
// Tham số: mỗi đối số là "TênLệnh" hoặc "TênLệnh:[json params]" (params JSON literal).
const path = require("path");
const WebSocket = require(path.join(__dirname, "../server/node_modules/ws"));

const PORT = Number(process.env.MOCK_PORT || 8912);
const ACC = "seedprobe_" + String(Date.now()).slice(-7);
const PASSWORD = "123456";

function auth(api, body) {
  return fetch(`http://127.0.0.1:${PORT}/auth?api=${api}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }).then((r) => r.json());
}

(async () => {
  const [uid, sess] = await auth("signup", [ACC, PASSWORD]);
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/rpc`);
  const waiting = {};
  const pushes = [];
  ws.on("message", (raw) => {
    const pkg = JSON.parse(raw.toString());
    if (pkg.push) { pushes.push(pkg.func_name || pkg.name); return; }
    if (waiting[pkg.func_name]) { const fn = waiting[pkg.func_name]; delete waiting[pkg.func_name]; fn(pkg); }
  });
  await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); });
  const send = (name, params = []) => new Promise((res) => {
    const t = setTimeout(() => { delete waiting[name]; res({ func_name: name, timeout: true }); }, 8000);
    waiting[name] = (p) => { clearTimeout(t); res(p); };
    ws.send(JSON.stringify({ func_name: name, params }));
  });

  const login = await send("Login", [uid, sess, 0]);
  const out = { account: ACC, uid, login_ok: !login.error, replies: {} };
  if (login.error) { console.log(JSON.stringify({ FATAL: login.error }, null, 1)); process.exit(1); }

  for (const spec of process.argv.slice(2)) {
    const i = spec.indexOf(":");
    const name = i < 0 ? spec : spec.slice(0, i);
    const params = i < 0 ? [] : JSON.parse(spec.slice(i + 1));
    const r = await send(name, params);
    // Khoá theo đúng spec để gọi lại cùng lệnh với params khác không ghi đè nhau.
    out.replies[spec] = r.timeout ? { TIMEOUT: true } : (r.error ? { ERROR: r.error } : r.data);
  }
  out.pushes = pushes;
  console.log(JSON.stringify(out, null, 1));
  ws.close();
})().catch((e) => { console.error("FATAL", e); process.exit(1); });
