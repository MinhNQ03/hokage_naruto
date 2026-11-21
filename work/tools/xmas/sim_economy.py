#!/usr/bin/env python3
"""J366 M2 — mô phỏng kinh tế Lễ Hội Tuyết Trắng từ server/data/xmas_2026.json.
3 kiểu người chơi × 23 ngày (12/12 → 03/01) + 2 ngày tiêu nốt. Mỗi kiểu chạy N lần (vòng quay ngẫu nhiên).
In: ngày đủ Bộ Giáng Sinh (khung 100 + 760), lượt quay, ngày đạt mốc 150 (skin), Tất dư cuối mùa.
Chạy: python3 -I work/tools/xmas/sim_economy.py [--runs 500]"""
import json, random, sys, os, statistics as st
D = json.load(open(os.path.join(os.path.dirname(__file__), '../../server/data/xmas_2026.json')))
SOCK, CHOCO = D['socks_id'], D['choco_id']
DAYS = 23
W = D['wheel']; CELLS = W['cells']; TOTW = sum(c[3] for c in CELLS)
SHOP = {s['id']: s for s in D['shop']}
# kiểu: tỉ lệ ngày đăng nhập, tỉ lệ làm đủ nhiệm vụ, Chocolate mua KC/ngày, đổi Chocolate bằng Tất/ngày
PROFILES = {
  'mien_phi_cham': dict(login=0.95, tasks=0.85, kc_choco=0, sock_choco=0),
  'mien_phi_luoi': dict(login=0.7, tasks=0.5, kc_choco=0, sock_choco=0),
  'nap_nho_goi_ngay': dict(login=0.95, tasks=0.9, kc_choco=0, sock_choco=1, daily_pack=1),
  'nap_vua':       dict(login=0.95, tasks=0.9, kc_choco=3, sock_choco=1, daily_pack=1),
  'ca_voi':        dict(login=1.0, tasks=1.0, kc_choco=3, sock_choco=2, daily_pack=1, big_packs=1),
}
def spin(rng):
  r = rng.random() * TOTW
  for c in CELLS:
    r -= c[3]
    if r < 0: return c
  return CELLS[-1]
def run(p, rng):
  socks = choco = spins = 0; usd = 0; rch = set(); logins = 0; cal = 0; got100 = got760 = None; skin = None; kc = 0; earned = 0
  for day in range(1, DAYS + 1):
    if rng.random() < p['login']:
      logins += 1
      if cal < len(D['calendar']) and logins > cal:
        c = D['calendar'][cal]; cal += 1
        for t, i, n in c['rewards']:
          if i == SOCK: socks += n; earned += n
          if i == CHOCO: choco += n
          if i == 100 and got100 is None: got100 = day
      if rng.random() < p['tasks']:
        s = sum(t['socks'] for t in D['tasks']); socks += s; earned += s; choco += 1
      else:
        s = D['tasks'][0]['socks'] + 15; socks += s; earned += s
      choco += p['kc_choco']; kc += p['kc_choco'] * 50
      PK = {pk['goods_id']: pk for pk in D.get('packs', [])}
      if p.get('daily_pack') and 3301 in PK:
        for t, i, n in PK[3301]['drops']:
          mul = 2 if (i == CHOCO and not usd) else 1
          if i == CHOCO: choco += n * mul
          if i == SOCK: socks += n; earned += n
        usd += 5
      if p.get('big_packs') and day in (1, 8, 15):
        for t, i, n in PK[3302]['drops']:
          if i == CHOCO: choco += n
          if i == SOCK: socks += n; earned += n
        usd += 25
      if p.get('big_packs') and day == 1:
        for t, i, n in PK[3304]['drops']:
          if i == CHOCO: choco += n
          if i == SOCK: socks += n; earned += n
        usd += 100
      for tr in D.get('recharge_tiers', []):
        if usd >= tr['usd'] and tr['usd'] not in rch:
          rch.add(tr['usd'])
          for t, i, n in tr['rewards']:
            if i == CHOCO: choco += n
            if i == SOCK: socks += n; earned += n
          if tr.get('skin') and skin is None: skin = day
      # ưu tiên khung 760, rồi Chocolate bằng Tất
      if got760 is None and socks >= SHOP[1]['cost']: socks -= SHOP[1]['cost']; got760 = day
      for _ in range(p['sock_choco']):
        if got760 is not None and socks >= SHOP[2]['cost']: socks -= SHOP[2]['cost']; choco += 1
      while choco >= 10:
        choco -= 9
        for _ in range(10):
          c = spin(rng); spins += 1
          if c[1] == SOCK: socks += c[2]; earned += c[2]
      while choco >= 1:
        choco -= 1; spins += 1; c = spin(rng)
        if c[1] == SOCK: socks += c[2]; earned += c[2]
      if skin is None and spins >= 150: skin = day
  ms_socks = sum(n for m in W['milestones'] if spins >= m['spins'] for t, i, n in m['rewards'] if i == SOCK)
  socks += ms_socks; earned += ms_socks
  if got760 is None and socks >= SHOP[1]['cost']: socks -= SHOP[1]['cost']; got760 = DAYS + 1
  set_day = max(got100, got760) if (got100 and got760) else None
  return dict(set_day=set_day, spins=spins, skin=skin, left=socks, earned=earned, kc=kc, usd=usd)
def main():
  runs = int(sys.argv[sys.argv.index('--runs') + 1]) if '--runs' in sys.argv else 500
  rng = random.Random(366)
  print('%-17s %9s %8s %10s %8s %9s %7s %6s' % ('kiểu', 'đủ Bộ GS', 'ngày(tb)', 'lượt quay', 'skin %', 'Tất dư', 'KC', '$'))
  for name, p in PROFILES.items():
    rs = [run(p, rng) for _ in range(runs)]
    ok = [r['set_day'] for r in rs if r['set_day']]
    sk = [r for r in rs if r['skin']]
    print('%-17s %8.0f%% %8s %10.0f %7.0f%% %9.0f %7.0f %6.0f' % (name, 100 * len(ok) / runs,
      ('%.1f' % st.mean(ok)) if ok else '-', st.mean(r['spins'] for r in rs), 100 * len(sk) / runs,
      st.mean(r['left'] for r in rs), st.mean(r['kc'] for r in rs), st.mean(r['usd'] for r in rs)))
    if sk: print('%-17s   skin ngày tb %.1f (sớm nhất %d)' % ('', st.mean(r['skin'] for r in sk), min(r['skin'] for r in sk)))
main()
