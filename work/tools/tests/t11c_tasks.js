// T11C — Nhiệm vụ Ninja: "Làm mới" phải ĐỔI nhiệm vụ + bộ đếm (#75), "Hoàn thành nhanh" rơi đủ số món
// theo config + chặn gọi lặp (#76).
// Đặc tả: work/docs/game_spec/nhiem_vu.md (mục 5 chọn chuỗi, mục 7 làm mới/giới hạn ngày, mục 4 box_id).
// Client: MissionView.js:123-140 (TaskInfo), :198-234 (RefreshTask → setData(data.data)), :258-319
// (TaskSweep: VIP ≥ TASK_SWEEP_VIP_LIMIT, today_count < total_count, 50 KC + cost_sp).
// Kỳ vọng đọc từ ConfigData (`task`, `box_drop`, `global_var`) — không chép tay số nào.
// #150 (CẬP NHẬT 3/11, LUẬT CHỦ GAME 2/11): `total_count` KHÔNG phải độ dài chuỗi nữa mà là SỐ LƯỢT ĐÁNH
// trong NGÀY: VIP ≤ 8 = 14 lượt, mỗi bậc VIP trên 8 thêm 2; `today_count` = lượt đã dùng hôm nay
// (mỗi bước hoàn thành tính 1). Test này đã sửa theo luật đó — xem work/tools/tests/t20_ninja_task.js.
// Chạy: MOCK_PORT=8943 PGDATABASE=ninja_test PGOPTIONS="-c search_path=j43,public" \
//       node work/tools/tests/t11c_tasks.js
const path = require("path");
const http = require("http");
const WSC = require("../ws_client");
const CONF = require(path.join(__dirname, "../../decoded/res_vn/res/ConfigData.json"));

const PORT = Number(process.env.MOCK_PORT || 8899);
const GV = {};
for (const r of CONF.global_var) GV[r.k] = r.v_string;
const taskById = {};
CONF.task.forEach((t) => { taskById[t.id] = t; });
const hasPrev = {};
CONF.task.forEach((t) => { if (Number(t.next_id)) hasPrev[Number(t.next_id)] = true; });
const chainOf = (id) => { const out = []; let cur = Number(id); while (cur && taskById[cur] && out.indexOf(cur) < 0) { out.push(cur); cur = Number(taskById[cur].next_id) || 0; } return out; };
const boxRows = (bid) => CONF.box_drop.filter((d) => Number(d.box_id) === Number(bid));
// Số lượt đánh nhiệm vụ/ngày (chủ game 2/11): VIP ≤ 8 = 14, mỗi bậc VIP trên 8 thêm 2.
const dayLimit = (vip) => 14 + Math.max(0, Number(vip) - 8) * 2;

let passes = 0, fails = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); if (ok) passes += 1; else fails += 1; };

function auth(api, args) {
  return new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: PORT, path: "/auth?api=" + api, method: "POST" }, (r) => {
      let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => { try { res(JSON.parse(d)); } catch (e) { res(null); } });
    });
    req.on("error", () => res(null));
    req.end(JSON.stringify(args));
  });
}
function connect() {
  return WSC.connect(PORT, { defaultTimeoutMs: 5000 });
}
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const attr = async (s) => D(await s.ask("PlayerInfo", [])).player_attr || {};
const taskInfo = async (s) => D(await s.ask("TaskInfo", []));
const bag = async (s) => {
  const out = {};
  for (const it of Object.values(D(await s.ask("BagInfo", [])).items || {})) out[Number(it.item_id)] = Number(it.amount);
  return out;
};

(async () => {
  console.log("== mock=" + PORT + " ==");
  const stamp = Date.now();
  const up = await auth("signup", ["t11c_task_" + stamp, "pw" + stamp]);
  const s = await connect();
  await s.ask("Login", [up[0], up[1], 1]);
  await s.ask("PlayerInfo", []);

  // ---------- #75. TaskInfo + Làm mới ----------
  const t0 = await taskInfo(s);
  const first = CONF.task.find((t) => Number(t.weight) > 0);
  const vip0 = Number((await attr(s)).vip_lv);
  check(Number(t0.task_id) === Number(first.id) && Number(t0.total_count) === dayLimit(vip0) && Number(t0.today_count) === 0 && Number(t0.gold_refresh_count) === 0,
    "TaskInfo: nhiệm vụ đầu " + t0.task_id + " " + first.name + " — lượt " + t0.today_count + "/" + t0.total_count +
    " (lượt/ngày theo VIP " + vip0 + " = " + dayLimit(vip0) + "), làm mới 0/" + GV.TASK_GOLD_REFRESH_PER_DAY_COUNT);

  const g0 = Number((await attr(s)).gold);
  const r1 = await s.ask("RefreshTask", [1]);
  const a1 = await attr(s);
  const t1 = await taskInfo(s);
  check(!errOf(r1) && g0 - Number(a1.gold) === Number(GV.TASK_GOLD_REFRESH_COST),
    "Làm mới bằng vàng: −" + (g0 - Number(a1.gold)) + " vàng (TASK_GOLD_REFRESH_COST=" + GV.TASK_GOLD_REFRESH_COST + ")");
  check(Number(t1.task_id) !== Number(t0.task_id), "nhiệm vụ ĐỔI: " + t0.task_id + " → " + t1.task_id + " (" + (taskById[t1.task_id] || {}).name + ")");
  check(Number(t1.gold_refresh_count) === 1, "bộ đếm làm mới = 1/" + GV.TASK_GOLD_REFRESH_PER_DAY_COUNT + " (trước đây hằng 0)");
  check(!hasPrev[t1.task_id] && Number((taskById[t1.task_id] || {}).weight) > 0 && Number(t1.total_count) === dayLimit(vip0),
    "nhiệm vụ mới là ĐẦU chuỗi (weight=" + (taskById[t1.task_id] || {}).weight + "), lượt/ngày " + t1.total_count);

  const r2 = await s.ask("RefreshTask", [1]);
  const t2 = await taskInfo(s);
  check(!errOf(r2) && Number(t2.task_id) !== Number(t1.task_id) && Number(t2.gold_refresh_count) === 2,
    "làm mới lần 2: " + t1.task_id + " → " + t2.task_id + ", bộ đếm 2");

  const st0 = Number((await attr(s)).stone);
  const r3 = await s.ask("RefreshTask", [2]);
  const st1 = Number((await attr(s)).stone);
  const t3 = await taskInfo(s);
  check(!errOf(r3) && st0 - st1 === Number(GV.TASK_STONE_REFRESH_COST) && Number(t3.task_id) !== Number(t2.task_id),
    "làm mới bằng kim cương (VIP " + (await attr(s)).vip_lv + " ≥ " + GV.TASK_STONE_REFRESH_VIP_LIMIT + "): −" +
    (st0 - st1) + " KC (TASK_STONE_REFRESH_COST=" + GV.TASK_STONE_REFRESH_COST + "), nhiệm vụ đổi " + t2.task_id + " → " + t3.task_id);

  const st2 = Number((await attr(s)).stone);
  const bad = await s.ask("RefreshTask", [7]);
  check(!!errOf(bad) && Number((await attr(s)).stone) === st2, "kiểu làm mới lạ (7) = lỗi, không mất kim cương: " + (errOf(bad) || {}).msg);

  // ---------- #76. Hoàn thành nhanh: rơi ĐỦ các dòng box_drop, trừ 50 KC + thể lực ----------
  // #152 (LUẬT CHỦ GAME 2/11): "H.T nhanh" KHÔNG dùng được cho nhiệm vụ bậc S ⇒ phải chọn nhiệm vụ
  // khác bậc S trước khi kiểm quét (L.Mới bằng vàng ra mọi bậc; tối đa 8 lượt, xác suất dính toàn S ~0).
  for (let i = 0; i < 8; i += 1) {
    const t = await taskInfo(s);
    if (Number((taskById[t.task_id] || {}).lv) !== 5) break;
    await s.ask("RefreshTask", [1]);
  }
  let cur = await taskInfo(s);
  const before0 = cur.task_id;
  let row = taskById[cur.task_id];
  let b0 = await bag(s), a0 = await attr(s);
  const sweep = await s.ask("TaskSweep", []);
  let b1 = await bag(s), a1b = await attr(s);
  const rows = boxRows(row.box_id);
  const gained = rows.map((r) => {
    const got = Number(b1[Number(r.item_id)] || 0) - Number(b0[Number(r.item_id)] || 0);
    return { id: r.item_id, got, want: Number(r.amount) || 1 };
  });
  check(!errOf(sweep) && rows.length > 1 && gained.every((x) => x.got === x.want),
    "TaskSweep rơi đủ " + rows.length + " dòng box_drop[" + row.box_id + "]: " +
    gained.map((x) => x.id + " +" + x.got + "/" + x.want).join(", ") + " " + JSON.stringify(errOf(sweep) || ""));
  check(Number(a0.stone) - Number(a1b.stone) === Number(GV.TASK_SEEEP_STONE_COST) &&
    Number(a1b.gold) - Number(a0.gold) === Number(row.gold),
    "TaskSweep: −" + (a0.stone - a1b.stone) + " KC (TASK_SEEEP_STONE_COST=" + GV.TASK_SEEEP_STONE_COST + "), +" +
    (a1b.gold - a0.gold) + " vàng (task.gold=" + row.gold + ")");
  // Thể lực: trừ cost_sp của bước; lên cấp đội giữa hai lần đọc thì `level.init_sp` lại cộng thêm, nên
  // chỉ so khi cấp đội không đổi.
  const spDelta = Number(a0.sp) - Number(a1b.sp);
  check(Number(a1b.team_lv) !== Number(a0.team_lv) || spDelta === Number(row.cost_sp),
    "TaskSweep: −" + spDelta + " thể lực (cost_sp=" + row.cost_sp + "; cấp đội " + a0.team_lv + "→" + a1b.team_lv + ")");
  const after = await taskInfo(s);
  check(Number(after.today_count) === Number(cur.today_count) + 1,
    "sau khi quét: LƯỢT ĐÁNH " + cur.today_count + "/" + cur.total_count + " → " + after.today_count + "/" + after.total_count +
    " (nhiệm vụ " + before0 + " → " + after.task_id + ")");

  // ---------- AfterTaskFight cũng rơi đủ dòng box_drop (cùng một hàm thưởng) ----------
  await s.ask("RefreshTask", [1]);
  const ti2 = await taskInfo(s);
  const row2 = taskById[ti2.task_id];
  const bf = await s.ask("BeforeTaskFight", ["10020,10030,10040"]);
  const sign = D(bf).sign;
  const b2 = await bag(s);
  const af = await s.ask("AfterTaskFight", [sign, 1]);
  const b3 = await bag(s);
  const rows2 = boxRows(row2.box_id);
  const gotAll = rows2.every((r) => Number(b3[Number(r.item_id)] || 0) - Number(b2[Number(r.item_id)] || 0) === (Number(r.amount) || 1));
  check(!errOf(af) && gotAll && (D(af).items || []).length === rows2.length,
    "AfterTaskFight rơi đủ " + rows2.length + " dòng box_drop[" + row2.box_id + "] (items=" + (D(af).items || []).length + ")");

  // ---------- quét tới khi KHÔNG quét được nữa (hết LƯỢT/ngày #150 hoặc hết thể lực) ⇒ lệnh phải bị từ
  // chối và KHÔNG trả thưởng lặp ----------
  for (let i = 0; i < 30; i += 1) {
    const ti = await taskInfo(s);
    if (Number(ti.today_count) >= Number(ti.total_count)) break;
    if (errOf(await s.ask("TaskSweep", []))) break;
  }
  const doneInfo = await taskInfo(s);
  const goldBefore = Number((await attr(s)).gold);
  const stoneBefore = Number((await attr(s)).stone);
  const repeat = await s.ask("TaskSweep", []);
  check(!!errOf(repeat) && Number((await attr(s)).gold) === goldBefore && Number((await attr(s)).stone) === stoneBefore,
    "quét lại khi hết lượt/thể lực (" + doneInfo.today_count + "/" + doneInfo.total_count + ") = lỗi, không mất vàng/KC: " + (errOf(repeat) || {}).msg);

  s.close();
  console.log("\n== TỔNG: PASS " + passes + " · FAIL " + fails + " ==");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("CRASH " + e.message + "\n" + (e.stack || "").split("\n")[1]); process.exit(1); });
