// J462 — FUZZ Đấu Hạng: nhiều người chơi thật trên mock (engine thật) làm BỪA hàng trăm bước — đánh / thua / engine lỗi /
// bỏ loạt / thoát game giữa loạt / bắn 2 lệnh đánh cùng lúc / chọn ninja đang nghỉ / quét chốt mùa giả — và sau MỖI vòng kiểm
// bất biến (không đoán trước lỗi, chỉ cần một bất biến vỡ là đỏ):
//   I1 Sổ RP: RP đổi bao nhiêu thì nhật ký có đúng bấy nhiêu (mỗi thay đổi RP xuất hiện đúng 1 dòng, không mất, không đôi).
//   I2 RP ≥ sàn bậc đã chạm; lượt không âm; lệnh bị từ chối KHÔNG đổi RP/lượt.
//   I3 Máy chủ (RankedCupDev audit): gương loạt trên bảng khớp túi người online, tỉ số khớp, không bộ đếm âm, trần thủ/ngày.
//   I4 Mở loạt mới trừ đúng 1 lượt; ván tiếp theo của loạt không trừ.
// Chạy: node work/tools/tests/t462_fuzz.js   [FUZZ_SEED=n FUZZ_ROUNDS=n FUZZ_N=n]
const path = require("path");
const PORTS = require("../ports");
const DB = PORTS.testDatabase();
const SCHEMA = process.env.T462_SCHEMA || PORTS.schema("t462f");
process.env.PGDATABASE = DB;
process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";
const { Harness, sql, SERVER } = require("../t7b_harness");
const WSC = require("../ws_client");
const H = new Harness({ schema: SCHEMA, mockPort: PORTS.mockPort(463, "T462F_MOCK_PORT") });
const D = (r) => (r && r.data) || {};
const errOf = (r) => (r && r.error) || null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const actx = (id, params, body) => ({ params, body, admin: { id }, ip: "127.0.0.1" });
const SEED = Number(process.env.FUZZ_SEED) || (Date.now() % 100000);
const ROUNDS = Number(process.env.FUZZ_ROUNDS) || 40, N = Number(process.env.FUZZ_N) || 6;
let rs = SEED;
const rnd = () => ((rs = (rs * 1103515245 + 12345) >>> 0) / 4294967296);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const HEROES = [10370, 10170, 10290, 10120, 10440, 10630, 10100, 10400, 10090, 10010];

async function signup(user, pass) { return (await fetch(H.mock + "/auth?api=signup", { method: "POST", body: JSON.stringify([user, pass]) })).json(); }
async function login(acc) {
  const s = await WSC.connect(H.mockPort, { defaultTimeoutMs: 60000 });
  const r = await s.ask("Login", [acc.accountId, acc.key, 1]);
  s.playerId = Number(D(r).player_id) || 0;
  if (!s.playerId) throw new Error("Login lỗi " + JSON.stringify(r).slice(0, 200));
  await s.ask("PlayerInfo", []);
  s.acc = acc;
  return s;
}
async function offline(s) {
  s.close();
  for (let i = 0; i < 60; i += 1) {
    const r = await sql("SELECT online_at FROM characters WHERE id = $1", [s.playerId], SCHEMA);
    if (!r.length || r[0].online_at === null) return true;
    await sleep(100);
  }
  return false;
}
async function makePlayer(tag, aid, adjust) {
  const stamp = Date.now() + tag;
  const up = await signup("t462f" + tag + stamp, "pw" + stamp);
  const acc = { accountId: Number(up[0]), key: up[1] };
  let s = await login(acc);
  const id = s.playerId;
  await offline(s);
  await adjust.adjust(actx(aid, [id], { level: 40, stone: 50000, reason: "T462F" }));
  await adjust.grantBag(actx(aid, [id], { reason: "T462F kho", items: HEROES.map((h) => ({ kind: "hero", ref_id: h, delta: 1 })) }));
  for (let i = 0; i < 80; i += 1) {
    const rows = await sql("SELECT status FROM admin_pending_changes WHERE character_id = $1", [id], SCHEMA);
    if (!rows.length || !rows.some((r) => r.status !== "applied")) break;
    await sleep(150);
  }
  return login(acc);
}
const info = async (s) => D(await s.ask("RankedInfo", []));
const hist = async (s) => D(await s.ask("RankedHistory", [])).history || [];
const left = (i) => Number(i.free) + Number(i.paid);

(async () => {
  console.log("== t462_fuzz: seed " + SEED + " · " + N + " người × " + ROUNDS + " vòng · mock " + H.mockPort + " ==");
  await H.prepare();
  await H.startMock();
  const P = [];
  const viol = [];
  const bad = (who, msg) => { viol.push(who + ": " + msg); console.log("  ✗ " + who + ": " + msg); };
  const stat = { fight: 0, win: 0, lose: 0, fail: 0, quit: 0, off: 0, dbl: 0, badpick: 0, sweep: 0, series_done: 0, rej: 0, rev: 0 };
  try {
    const aid = Number((await sql("SELECT id FROM admin_users ORDER BY id LIMIT 1", [], SCHEMA))[0].id) || 0;
    const adjust = require(path.join(SERVER, "../admin/api/adjust"));
    const tune = async (k, v) => {
      if (v === null) await sql("DELETE FROM server_tunables WHERE server_id = 0 AND key = $1", [k], SCHEMA);
      else await sql("INSERT INTO server_tunables (server_id, key, value) VALUES (0, $1, $2) ON CONFLICT (server_id, key) DO UPDATE SET value = EXCLUDED.value", [k, v], SCHEMA);
      await sql("SELECT pg_notify($1, 'x')", [(process.env.TUNE_CHANNEL_BASE || "ninja_tunables") + "@" + SCHEMA], SCHEMA);
    };
    await tune("ranked.bo3_tier", 0);
    for (let i = 0; i < N; i++) {
      const s = await makePlayer("p" + i, aid, adjust);
      const x = { s, name: "P" + i, on: true, offFor: 0, seen: new Set(), rp: 0 };
      const i0 = await info(s);
      x.rp = Number(i0.rp) || 0;
      for (const h of await hist(s)) x.seen.add(h.id);
      P.push(x);
    }
    for (let k = 0; k < 40; k++) { await sleep(250); if ((await info(P[0].s)).bo === 3) break; }
    if ((await info(P[0].s)).bo !== 3) bad("setup", "bo3_tier=0 chưa ăn");

    // Sổ RP: RP mới − RP cũ phải = tổng delta các dòng nhật ký MỚI (I1) + sàn/lượt (I2)
    const ledger = async (x, tag) => {
      const i = await info(x.s), h = await hist(x.s);
      let sum = 0;
      const fresh = h.filter((r) => !x.seen.has(r.id));
      for (const r of fresh) { sum += Number(r.delta) || 0; x.seen.add(r.id); }
      const rp = Number(i.rp) || 0;
      if (rp - x.rp !== sum) bad(x.name, tag + " sổ RP lệch: RP " + x.rp + "→" + rp + " nhưng nhật ký +" + sum + " " + JSON.stringify(fresh.map((r) => [r.as_def, r.win, r.delta, r.ser, r.ff])));
      if (rp < Number(i.floor)) bad(x.name, tag + " RP " + rp + " < sàn " + i.floor);
      if (left(i) < 0) bad(x.name, tag + " lượt âm");
      if (fresh.length > 25) bad(x.name, tag + " quá nhiều dòng mới giữa 2 lần kiểm (nhật ký 30 dòng có thể cắt) " + fresh.length);
      x.rp = rp;
      return i;
    };
    const audit = async (tag) => {
      const on = P.find((x) => x.on);
      if (!on) return;
      const a = D(await on.s.ask("RankedCupDev", ["audit"]));
      for (const m of a.bad || []) bad("server", tag + " " + m);
    };
    const ensureFights = async (x, i) => { if (left(i) <= 0) { await x.s.ask("RankedCupDev", ["fill"]); return info(x.s); } return i; };
    const force = () => { const r = rnd(); return r < 0.45 ? "WIN" : r < 0.9 ? "LOSE" : "FAIL"; };

    // Một ván: đang loạt ⇒ đánh tiếp đúng đối thủ; không ⇒ mở loạt với đối thủ ngẫu nhiên. badPick: cố chọn ninja đang nghỉ.
    const playOne = async (x, i, badPick) => {
      const sv = i.ser;
      let fid, slot, rev;
      if (sv) { fid = sv.fid; slot = sv.slot; rev = sv.revenge || 0; }
      else {
        const rv = rnd() < 0.25 ? (await hist(x.s)).find((h) => h.can_revenge) : null;   // phục thù (cũng mở loạt)
        if (rv) { rev = rv.id; fid = 0; slot = 0; }
      }
      if (!sv && !rev) {
        const fs = D(await x.s.ask("RankedOpponents", [rnd() < 0.3 ? 1 : 0])).fighters || [];
        if (!fs.length) return "no-foe";
        const f = pick(fs); fid = f.fighter_id; slot = f.slot; rev = 0;
      }
      const d = D(await x.s.ask("RankedDraft", rev ? [0, 0, rev] : [fid, slot]));
      if (!d.pool) return "draft-err " + JSON.stringify(d).slice(0, 120);
      const nb = Number(d.ban_foe) || 0;
      const poolIds = d.pool.map((h) => h.hero_id);
      const bans = poolIds.slice().sort(() => rnd() - 0.5).slice(0, nb).join(",");
      const lock = (d.ser && d.ser.lock_me) || [];
      let picks;
      if (badPick && lock.length) picks = [lock[0]].concat(d.atk.filter((id) => d.my_banned.indexOf(id) < 0 && lock.indexOf(id) < 0)).slice(0, 5).join(",");
      else picks = rnd() < 0.3 ? "" : d.atk.filter((id) => d.my_banned.indexOf(id) < 0 && lock.indexOf(id) < 0).slice(0, 5).join(",");
      const fc = force();
      const tok = d.ser ? d.ser.id + ":" + (Number(d.ser.g) + 1) : "0";   // mã ván như client thật
      const r = rev ? await x.s.ask("RankedRevenge", [rev, fc, bans, picks, 0, tok]) : await x.s.ask("RankedFight", [fid, slot, fc, bans, picks, 0, tok]);
      if (rev && !sv) stat.rev++;
      return { r, fc, badPick: badPick && lock.length > 0, opened: !sv };
    };

    for (let round = 1; round <= ROUNDS; round++) {
      for (const x of P) {
        if (!x.on) {   // đang offline: hết hạn thì đăng nhập lại
          if (--x.offFor <= 0) { x.s = await login(x.s.acc); x.on = true; await ledger(x, "r" + round + " login"); }
          continue;
        }
        let i = await ensureFights(x, await info(x.s));
        const a = rnd();
        if (a < 0.55) {   // đánh 1 ván
          const badPick = rnd() < 0.08;
          const l0 = left(i), rp0 = Number(i.rp), ser0 = i.ser;
          const o = await playOne(x, i, badPick);
          if (typeof o === "string") continue;
          const e = errOf(o.r), i1 = await info(x.s);
          if (o.badPick) {
            stat.badpick++;
            if (!e) bad(x.name, "r" + round + " chọn ninja đang NGHỈ mà vẫn đánh được");
            else if (left(i1) !== l0 || Number(i1.rp) !== rp0) bad(x.name, "r" + round + " lệnh bị từ chối vẫn đổi lượt/RP");
          } else if (e) {
            if (o.fc === "FAIL") { stat.fail++; if (left(i1) !== l0) bad(x.name, "r" + round + " engine lỗi mà lượt đổi " + l0 + "→" + left(i1)); }
            else stat.rej++;
          } else {
            stat.fight++; const g = D(o.r);
            if (g.isWin) stat.win++; else stat.lose++;
            if (g.ser && g.ser.done) stat.series_done++;
            const want = o.opened ? l0 - 1 : l0;
            if (left(i1) !== want) bad(x.name, "r" + round + " lượt " + l0 + "→" + left(i1) + " (mong " + want + ", " + (o.opened ? "mở loạt" : "ván tiếp") + ")");
            if (ser0 && !g.ser) bad(x.name, "r" + round + " đang loạt mà kết quả không có loạt");
          }
        } else if (a < 0.63) {   // bỏ loạt
          if (i.ser) { stat.quit++; const q = await x.s.ask("RankedSerQuit", []); if (errOf(q)) bad(x.name, "r" + round + " bỏ loạt lỗi " + JSON.stringify(errOf(q))); }
        } else if (a < 0.71) {   // thoát game (có thể giữa loạt) 1–3 vòng
          stat.off++; await offline(x.s); x.on = false; x.offFor = 1 + Math.floor(rnd() * 3); continue;
        } else if (a < 0.76) {   // bắn 2 lệnh đánh CÙNG LÚC (2 tab / bấm đúp): tối đa 1 lượt bị trừ
          stat.dbl++;
          const l0 = left(i), had = !!i.ser;
          const fs = D(await x.s.ask("RankedOpponents", [0])).fighters || [];
          const f = i.ser ? { fighter_id: i.ser.fid, slot: i.ser.slot } : fs[0];
          if (f && !(i.ser && i.ser.revenge)) {
            const tok = i.ser ? i.ser.id + ":" + (Number(i.ser.g) + 1) : "0";
            const [r1, r2] = await Promise.all([0, 1].map(() => x.s.ask("RankedFight", [f.fighter_id, f.slot, "LOSE", "", "", 0, tok])));
            const ok = [r1, r2].filter((r) => !errOf(r)).length, i1 = await info(x.s);
            if (ok > 1) bad(x.name, "r" + round + " bấm đúp cùng mã ván mà CẢ HAI lệnh đều đánh");
            if (!had && left(i1) < l0 - 1) bad(x.name, "r" + round + " bấm đúp trừ " + (l0 - left(i1)) + " lượt mà chỉ " + ok + " ván tính");
            if (had && left(i1) !== l0) bad(x.name, "r" + round + " bấm đúp trong loạt làm đổi lượt");
          }
        }
        await ledger(x, "r" + round);
      }
      if (rnd() < 0.06) {   // quét "chốt mùa" giả: xử thua MỌI loạt dở (đường rollover)
        stat.sweep++;
        const on = P.find((x) => x.on);
        if (on) await on.s.ask("RankedCupDev", ["sweep", 1]);
      }
      for (const x of P) if (x.on) await ledger(x, "r" + round + " cuối");
      await audit("r" + round);
      if (round % 10 === 0) console.log("  vòng " + round + ": " + JSON.stringify(stat) + " vi phạm " + viol.length);
      if (viol.length > 20) break;
    }
    // Kết: mọi người đăng nhập lại ⇒ dòng "bị đánh" lúc offline về đủ ⇒ sổ RP vẫn khớp
    for (const x of P) if (!x.on) { x.s = await login(x.s.acc); x.on = true; await ledger(x, "kết login"); }
    await audit("kết");
    H.check("fuzz " + N + "×" + ROUNDS + " seed " + SEED + ": 0 vi phạm bất biến (" + JSON.stringify(stat) + ")", viol.length === 0, viol.slice(0, 8).join(" | "));
    H.check("fuzz thực sự đánh đủ: ≥ " + ROUNDS + " ván, có loạt chốt, có bỏ loạt + thoát game + bấm đúp + engine lỗi",
      stat.fight >= ROUNDS && stat.series_done > 0 && stat.quit > 0 && stat.off > 0 && stat.dbl > 0 && stat.fail > 0, JSON.stringify(stat));
    await tune("ranked.bo3_tier", null);
  } catch (e) {
    H.check("ngoại lệ: " + e.message, false, e.stack);
  } finally {
    for (const x of P) { try { x.s.close(); } catch (e) { /* bỏ */ } }
    await H.finish();
  }
})();
