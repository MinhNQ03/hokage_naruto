#!/usr/bin/env python3
"""J411 — mô phỏng v4b (3 chặng): lịch 3 vòng + nhiệm vụ chặng + x2 Đêm Thánh + quà Người Tuyết Khổng Lồ.
So SÁNH 2 phiên bản trên cùng mô hình: 'cũ' = lịch 14 ô + 6 nhiệm vụ cố định (65 Tất/ngày); 'v4b' = dữ liệu hiện tại.
Đích (V4_SKIN_PATHS.md, J410): Toneri 1.600 Tất, Boruto 80 Băng Tinh; ngày 1 = 26/11. Tất tiêu ở món tuần/khung 760 bỏ qua (như sim J410).
Boss Guild bị bỏ khỏi nhiệm vụ chặng 3 (giả định chưa có bang ⇒ 59 Tất/ngày). Chạy: python3 -I work/tools/xmas/sim_v4b.py"""
import json, os, datetime
D = json.load(open(os.path.join(os.path.dirname(__file__), '../../server/data/xmas_2026.json')))
SOCK, CHOCO = D['socks_id'], D['choco_id']
W = D['wheel']; TOTW = sum(c[3] for c in W['cells'])
TAT_PER_SPIN = sum(c[2] * c[3] for c in W['cells'] if c[1] == SOCK) / TOTW
START = datetime.date(2026, 11, 26); END = datetime.date(2027, 1, 3)
DAYS = (END - START).days + 1
TONERI, BORUTO = 1600, 80
PK = {p['goods_id']: p for p in D['packs']}
STAGES = [(int(s['n']), datetime.date(s['from'] // 10000, s['from'] // 100 % 100, s['from'] % 100), datetime.date(s['to'] // 10000, s['to'] // 100 % 100, s['to'] % 100)) for s in D['stages']]
def stage_of(dt):
  n = 1
  for k, f, t in STAGES:
    if dt >= f: n = k
  return n
def rows_val(rows):
  tat = ch = ice = 0
  for _, i, n in rows:
    if i == SOCK: tat += n
    elif i == CHOCO: ch += n
    elif i == 'ICE': ice += n
  return tat, ch, ice
def cal_rows(L, v4b):                      # ô thứ L (1-based tổng) của người đã vào L ngày
  if v4b:
    r = (L - 1) // 14
    if r >= 3: return []
    rounds = [D['calendar']] + D['calendar_rounds'][1:]
    return rounds[r][(L - 1) % 14]['rewards']
  return D['calendar'][L - 1]['rewards'] if L <= 14 else []
def task_tat(dt, v4b, boss, help_ok):
  if not v4b: return 65, 1
  n = stage_of(dt); tot = sum(t['socks'] for t in D['tasks'])
  for t in D['stage_tasks'][str(n)]:
    if t['type'] == 'guild_boss': continue                      # không bang
    if t['type'] == 'boss_win' and not boss: continue
    if t['type'] == 'boss_help' and not help_ok: continue
    tot += t['socks']
  if dt in (datetime.date(2026, 12, 24), datetime.date(2026, 12, 25)): tot += sum(t['socks'] for t in D['tasks']) + sum(t['socks'] for t in D['stage_tasks'][str(n)] if t['type'] != 'guild_boss')   # x2 phần nhiệm vụ
  return tot, 1
# kiểu: login, tasks (tỉ lệ ngày làm nhiệm vụ), boss thắng/ngày (Băng Tinh min(3, ..)), help (trợ giúp 2/ngày), packs {gid: 'daily'|[ngày]}
PROFILES = {
  'khong_nap_cham': dict(login=1.0, tasks=1.0, boss=3, help=True, packs={}),
  'khong_nap_luoi': dict(login=0.8, tasks=0.5, boss=1, help=False, packs={}),
  'goi_ngay':       dict(login=1.0, tasks=1.0, boss=3, help=True, packs={3301: 'daily'}),
  'ca_voi':         dict(login=1.0, tasks=1.0, boss=3, help=True, packs={3301: 'daily', 3302: [1, 8, 15], 3303: [13], 3304: [1]}),
}
PACK_ICE = {3301: 1, 3302: 8, 3303: 0, 3304: 15}          # J410 (V4_SKIN_PATHS.md): Băng Tinh từ gói
def run(p, v4b, comm):
  tat = ice = choco = 0.0; logins = 0; eta_t = eta_b = None; cal = 0; first = True
  for day in range(1, DAYS + 1):
    dt = START + datetime.timedelta(days=day - 1)
    do_login = int(p['login'] * day) > int(p['login'] * (day - 1))
    if do_login:
      logins += 1
      t, c, i = rows_val(cal_rows(logins, v4b)); tat += t; choco += c; ice += i
      if int(p['tasks'] * day) > int(p['tasks'] * (day - 1)):
        t, c = task_tat(dt, v4b, p['boss'] > 0, p['help']); tat += t; choco += c
      else:
        tat += 10 if not v4b else (D['tasks'][0]['socks'] * (2 if dt in (datetime.date(2026, 12, 24), datetime.date(2026, 12, 25)) else 1)) ; 
      ice += min(3, p['boss'])
      for gid, when in p['packs'].items():
        if when == 'daily' or day in when:
          for _, i, n in PK[gid]['drops']:
            if i == SOCK: tat += n
            elif i == CHOCO: choco += n
          ice += PACK_ICE[gid]
    for k, f, t in STAGES:
      if v4b and comm and dt == t and p['tasks'] >= 0.5:        # đạt mốc 1 cuối chặng (Tất 60); mốc 2/3 không tính (cần cả server)
        tat += 60
    tat += choco * TAT_PER_SPIN; choco = 0                      # Chocolate đem quay hết, thu Tất kỳ vọng
    if eta_t is None and tat >= TONERI: eta_t = day
    if eta_b is None and ice >= BORUTO: eta_b = day
  return eta_t, eta_b, tat
def fmt(e): return ('ngày %2d (%s)' % (e, (START + datetime.timedelta(days=e - 1)).strftime('%d/%m'))) if e else 'không kịp'
print('Ngày 1 = 26/11, mùa tới %s (%d ngày). Toneri = 1.600 Tất, Boruto = 80 Băng Tinh. Quà quay Tất: %.1f/lượt.' % (END.strftime('%d/%m'), DAYS, TAT_PER_SPIN))
print('%-16s | %-22s %-22s | %-22s %-22s' % ('hồ sơ', 'Toneri CŨ', 'Toneri v4b (+cộng đồng)', 'Boruto CŨ', 'Boruto v4b'))
for name, p in PROFILES.items():
  a = run(p, False, False); b = run(p, True, True); c = run(p, True, False)
  print('%-16s | %-22s %-22s | %-22s %-22s   (v4b không cộng đồng: Toneri %s)' % (name, fmt(a[0]), fmt(b[0]), fmt(a[1]), fmt(b[1]), fmt(c[0])))
