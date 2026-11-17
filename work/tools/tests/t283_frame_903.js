// J283 — quà mốc $800 "Nạp Mỗi Ngày" mở VĨNH VIỄN khung động 903 "TOP NẠP".
// Dòng spec do deploy/events/set_recharge_tiers.py ghi vào BẢN SAO events.json trong /tmp (KHÔNG đụng file thật).
//   MOCK_PORT=53831 PGDATABASE=ninja_test node work/tools/tests/t283_frame_903.js
// Đỏ trên aeb0e974 (chưa có grant_frame/misc.framesOwned/f903) — xem STATUS_LOG.md mục J283.
const path = require("path");
const fs = require("fs");
const os = require("os");
const { execFileSync } = require("child_process");
const PORTS = require("../ports");

const SCHEMA = process.env.T283_SCHEMA || PORTS.schema("t283");
if (!process.env.PGDATABASE) process.env.PGDATABASE = PORTS.testDatabase();
if (!process.env.PGOPTIONS) process.env.PGOPTIONS = "-c search_path=" + SCHEMA + ",public";

const ROOT = path.join(__dirname, "../..");
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), "t283_"));
fs.mkdirSync(path.join(DIR, "data"));
fs.symlinkSync(path.join(ROOT, "server/events_schema.js"), path.join(DIR, "events_schema.js"));
const EVENTS_FILE = path.join(DIR, "data/events.json");
fs.copyFileSync(path.join(ROOT, "server/data/events.json"), EVENTS_FILE);
const SCRIPT = path.join(ROOT, "deploy/events/set_recharge_tiers.py");
const SPEC = path.join(ROOT, "deploy/events/daily_recharge.json");
const ID800 = 184010, ID1 = 184001;

let fails = 0, passes = 0;
const check = (ok, msg) => { console.log((ok ? "PASS  " : "FAIL  ") + msg); ok ? passes++ : fails++; };

(async () => {
  // ===== (1) spec daily_recharge.json: --dry-run in mốc $800 có grant_frame 903, KHÔNG ghi gì =====
  const before = fs.readFileSync(EVENTS_FILE);
  const dry = execFileSync("python3", ["-I", SCRIPT, SPEC, "--file=" + EVENTS_FILE, "--dry-run"], { encoding: "utf8" });
  const dryLine = dry.split("\n").find((l) => /^  800\s/.test(l)) || "";
  check(/\[grant_frame 903\]/.test(dryLine), "--dry-run: mốc $800 in [grant_frame 903] (" + dryLine.slice(0, 70) + "…)");
  check(Buffer.compare(before, fs.readFileSync(EVENTS_FILE)) === 0, "--dry-run KHÔNG ghi file (bản sao /tmp giữ nguyên)");
  execFileSync("python3", ["-I", SCRIPT, SPEC, "--file=" + EVENTS_FILE], { stdio: "pipe" });
  const doc = JSON.parse(fs.readFileSync(EVENTS_FILE, "utf8"));
  const rows = doc.events.filter((e) => Number(e.kind) === 1840);
  const r800 = rows.find((e) => Number(e.id) === ID800) || {};
  check(rows.length === 10 && Number(r800.grant_frame) === 903, "spec ghi vào bản sao: 10 mốc, $800 có grant_frame 903");

  // ===== (2) luật events_schema: grant_frame ngoài 901..999 bị TỪ CHỐI =====
  const ES = require(path.join(ROOT, "server/events_schema"));
  const bad = JSON.parse(JSON.stringify(doc));
  bad.events.find((e) => Number(e.id) === ID800).grant_frame = 900;
  const v = ES.validate(bad);
  check(v.errors.some((x) => /grant_frame/.test(x)), "events_schema từ chối grant_frame 900 (" + (v.errors.find((x) => /grant_frame/.test(x)) || "").slice(0, 60) + ")");

  process.env.GAME_EVENTS_FILE = EVENTS_FILE;
  const { sql } = require("../t7b_harness");
  await sql("CREATE SCHEMA IF NOT EXISTS " + SCHEMA, [], SCHEMA);
  execFileSync(process.execPath, [path.join(ROOT, "server/db/migrate.js")], { env: process.env, stdio: "pipe" });
  const S = require(path.join(ROOT, "server/state"));
  const ACT = require(path.join(ROOT, "server/activity_store"));
  const RG = require(path.join(ROOT, "server/recharge_gifts"));
  const LB = require(path.join(ROOT, "server/lb_reward"));
  const handlers = require(path.join(ROOT, "server/rpc_handlers")).loadHandlers();
  global.__player = S.attr;

  // Đồng hồ ảo (như t218): dữ liệu thật có thể đặt khung sự kiện ở tương lai ⇒ dời đồng hồ vào TRONG khung.
  const real = Date.now.bind(Date);
  let skew = 0;
  Date.now = () => real() + skew * 1000;
  const row = ACT.ALL.find((a) => Number(a.id) === ID800);
  let nowSec = Math.floor(Date.now() / 1000);
  let w = ACT.windowOf(row, nowSec);
  if (nowSec < w.from || nowSec > w.to) { skew = w.from + 120 - nowSec; nowSec = Math.floor(Date.now() / 1000); w = ACT.windowOf(row, nowSec); }
  check(nowSec >= w.from && nowSec <= w.to, "đồng hồ nằm trong khung sự kiện " + w.from + ".." + w.to);

  const frames = () => (S.attr.lb_owned && S.attr.lb_owned.frames) || [];
  const claim = (id) => { ACT.received()[id] = 0; return handlers.ReceivedEventAward([0, id]); };
  const claimId800 = claim;

  // ===== (3) hồ sơ CŨ thiếu misc.framesOwned: không crash =====
  delete S.getState().misc.framesOwned;
  let threw = null;
  try { S.syncFrameIds(S.getState()); } catch (e) { threw = e; }
  check(!threw && Array.isArray(S.attr.lb_owned.frames) && frames().indexOf(903) < 0,
    "hồ sơ cũ thiếu misc.framesOwned: syncFrameIds không crash, chưa có 903" + (threw ? " LỖI " + threw.message : ""));

  // ===== (4) nạp $800 trong ngày ⇒ nhận dòng $800 ⇒ attr.lb_owned.frames có 903 =====
  RG.appendRechargeLog(S.getState(), 800, nowSec);
  const r1 = claimId800(ID800);
  check(!r1.error, "nhận dòng $800 (id " + ID800 + ") thành công" + (r1.error ? " LỖI " + JSON.stringify(r1.error) : ""));
  check(frames().indexOf(903) >= 0, "attr.lb_owned.frames chứa 903 (" + JSON.stringify(frames()) + ")");
  check((S.getState().misc.framesOwned || []).filter((x) => Number(x) === 903).length === 1,
    "misc.framesOwned = " + JSON.stringify(S.getState().misc.framesOwned));

  // ===== (5) nhận lại (ngày sau: cờ đã nhận được xoá) KHÔNG nhân đôi 903 =====
  const r2 = claimId800(ID800);
  check(frames().filter((x) => Number(x) === 903).length === 1 && (S.misc.framesOwned || []).filter((x) => Number(x) === 903).length === 1,
    "nhận lại lần 2: 903 vẫn chỉ MỘT lần trong frames/framesOwned" + (r2.error ? " (lần 2 bị từ chối: đúng)" : ""));

  // ===== (6) dòng KHÔNG có grant_frame ⇒ không cấp khung =====
  delete S.getState().misc.framesOwned;
  S.syncFrameIds(S.getState());
  const r3 = claim(ID1);
  check(!r3.error && frames().indexOf(903) < 0 && frames().length === 0,
    "dòng $1 (không grant_frame) nhận được nhưng KHÔNG cấp khung (" + JSON.stringify(frames()) + ")");

  // ===== (7) 901/902 (quà BXH tuần) vẫn cấp đúng như cũ =====
  S.misc.lbReward = { nap: 1, pow: 1 };
  S.syncFrameIds(S.getState());
  const heads = (S.attr.lb_owned && S.attr.lb_owned.heads) || [];
  check(frames().indexOf(901) >= 0 && frames().indexOf(902) >= 0 && heads.join(",") === "9001,9002,9003,9004",
    "901/902/9001-9003 vẫn cấp như cũ (frames " + JSON.stringify(frames()) + ", heads " + JSON.stringify(heads) + ")");
  check(LB.owns(S.getState(), 901) && !LB.owns(S.getState(), 903) && LB.owns(S.getState(), 902),
    "lb_reward.owns: 901/902 đúng; 903 chưa mở ⇒ KHÔNG có quyền");
  S.misc.framesOwned = [903]; S.syncFrameIds(S.getState());
  check(LB.owns(S.getState(), 903) && LB.isLbId(903) && LB.isLbId(901) && LB.isLbId(9001) && !LB.isLbId(800),
    "mở vĩnh viễn: owns(903)/isLbId(903) đúng, avatar BXH 9001 + khung thường 800 không đổi");

  // ===== (7b) J285: avatar động 9004 = quà TOP 1 BXH NẠP (KHÔNG phải Lực chiến) =====
  S.misc.lbReward = { nap: 0, pow: 1 }; S.syncFrameIds(S.getState());
  let hd = (S.attr.lb_owned && S.attr.lb_owned.heads) || [];
  check(hd.join(",") === "9001,9002,9003", "chỉ TOP LỰC CHIẾN: heads 9001-9003, KHÔNG có 9004 (" + JSON.stringify(hd) + ")");
  check(!LB.owns(S.getState(), 9004) && LB.isLbId(9004) && !LB.isLbId(800), "chỉ pow: owns(9004)=false, isLbId(9004)=true, isLbId(800)=false");
  S.misc.lbReward = { nap: 1, pow: 0 }; S.syncFrameIds(S.getState());
  hd = (S.attr.lb_owned && S.attr.lb_owned.heads) || [];
  check(hd.length === 1 && hd[0] === 9004, "TOP 1 BXH NẠP: lb_owned.heads chứa 9004 (" + JSON.stringify(hd) + ")");
  check(LB.owns(S.getState(), 9004) && !LB.owns(S.getState(), 9001), "TOP 1 NẠP: owns(9004)=true, owns(9001)=false");
  const st2 = { misc: {}, attr: { icon: 903 * 100000 + 9004 }, heroes: { 10010: {} } };
  LB.applyHold(st2, { nap: 0, pow: 0 });
  check(st2.attr.icon % 100000 === 10010, "mất hạng Nạp: applyHold trả avatar 9004 về hero đầu (icon=" + st2.attr.icon + ")");

  // ===== (8) client: 903 khai bằng ĐÚNG 1 dòng CFG, ảnh đủ, không còn so cứng 901/902 =====
  const PL = fs.readFileSync(path.join(ROOT, "client/src/baseModel/Player.js"), "utf8");
  const SFV = fs.readFileSync(path.join(ROOT, "client/src/modules/aboard/SelectFrameView.js"), "utf8");
  const plist = fs.readFileSync(path.join(ROOT, "client/res/lb_reward/lb_srv.plist"), "utf8");
  const framesPlist = fs.readFileSync(path.join(ROOT, "client/res/lb_reward/lb_frames.plist"), "utf8");
  check(/f903: \{kind: "frame", id: 903, prefix: "lbf_n800_", n: 9/.test(PL), "Player.js LbReward.CFG có f903 (9 khung)");
  check((plist.match(/lbf_n800_\d\d\.png/g) || []).length >= 9 && (plist.match(/lbf_srv_\d\d\.png/g) || []).length === 4,
    "lb_srv.plist: đủ 9 khung n800 + 4 khung srv cũ");
  check((framesPlist.match(/lbf_nap_\d\d\.png/g) || []).length === 12, "lb_frames.plist: vẫn đủ 12 khung 901 (không mất)");
  const avPlist = fs.readFileSync(path.join(ROOT, "client/res/lb_reward/lb_avatars.plist"), "utf8");
  const cnt = (re) => (avPlist.match(re) || []).length;
  check(/h9004: \{kind: "head", id: 9004, prefix: "lba_kurama_", n: 9, dt: 0\.14/.test(PL), "Player.js LbReward.CFG có h9004 (lba_kurama_, 9 khung, 0.14 s)");
  check(cnt(/lba_kurama_\d\d\.png/g) === 9, "lb_avatars.plist: đủ 9 khung 9004 (lba_kurama_*)");
  check(cnt(/lba_naruto_\d\d\.png/g) === 12 && cnt(/lba_sasuke_\d\d\.png/g) === 12 && cnt(/lba_itachi_\d\d\.png/g) === 6,
    "avatar cũ giữ nguyên: naruto 12 / sasuke 12 / itachi 6");
  check(cnt(/lba_kurama_\d\d\.png/g) === 9 && /prefix: "lbf_nap_", n: 12/.test(PL) && /prefix: "lbf_srv_", n: 4/.test(PL),
    "khung cũ 901 (12) / 902 (4) vẫn khai đủ trong CFG");
  // J285: hole trong CFG f903 phải = lỗ THẬT đo từ sheet (cắt textureRect của lbf_n800_00..08 trong lb_srv.png).
  const PY = [
    "import plistlib,sys",
    "from PIL import Image",
    "d=plistlib.load(open(sys.argv[1],'rb'))",
    "im=Image.open(sys.argv[2]).convert('RGBA')",
    "bw=bh=10**9",
    "for k in range(9):",
    "  x,y,w,h=[int(v) for v in d['frames']['lbf_n800_%02d.png'%k]['textureRect'].replace('{','').replace('}','').replace(' ','').split(',')]",
    "  a=im.crop((x,y,x+w,y+h)).split()[3].load(); W,H=w,h; seen=set(); st=[(W//2,H//2)]; x0=y0=10**9; x1=y1=-1",
    "  while st:",
    "    p=st.pop()",
    "    if p in seen or p[0]<0 or p[1]<0 or p[0]>=W or p[1]>=H or a[p[0],p[1]]>20: continue",
    "    seen.add(p); x0=min(x0,p[0]); x1=max(x1,p[0]); y0=min(y0,p[1]); y1=max(y1,p[1])",
    "    st+=[(p[0]+1,p[1]),(p[0]-1,p[1]),(p[0],p[1]+1),(p[0],p[1]-1)]",
    "  bw=min(bw,x1-x0+1); bh=min(bh,y1-y0+1)",
    "print(bw,bh)",
  ].join("\n");
  const meas = execFileSync("python3", ["-I", "-c", PY, path.join(ROOT, "client/res/lb_reward/lb_srv.plist"), path.join(ROOT, "client/res/lb_reward/lb_srv.png")], { encoding: "utf8" }).trim().split(/\s+/).map(Number);
  const holeCfg = (PL.match(/f903: \{[^}]*hole: \[(\d+), (\d+)\]/) || []).slice(1).map(Number);
  check(meas[0] === holeCfg[0] && meas[1] === holeCfg[1], "CFG f903.hole = lỗ thật trong sheet (" + JSON.stringify(holeCfg) + " vs sheet " + JSON.stringify(meas) + ")");
  check(holeCfg[0] >= 100 && holeCfg[1] >= 100, "lỗ 903 gần vuông, cả 2 cạnh ≥ avatar 100 (" + JSON.stringify(holeCfg) + ")");
  check(!/tag\s*===\s*901/.test(SFV) && !/tag\s*==\s*901/.test(SFV) && !/config\.id\s*==\s*90[12]/.test(SFV),
    "SelectFrameView.js không còn so cứng 901/902");

  console.log((fails ? "FAIL" : "PASS") + " t283: " + passes + " pass, " + fails + " fail");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("FAIL t283 exception: " + (e && e.stack || e)); process.exit(1); });
