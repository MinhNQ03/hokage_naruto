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
LADDER = D['choco_kc_ladder']            # [[tới viên thứ, KC/viên], ...]; trần/ngày = mốc cuối
GOLD_TAT = SHOP[8]                       # Túi Tất (vàng): 10 Tất, 3/ngày, vàng tăng dần
GLADDER = D['choco_gold_ladder']
def ladder_cost(n, L=None):              # tổng KC (hoặc vàng, L=GLADDER) mua n viên đầu trong ngày; n kẹp ở trần
  tot = prev = 0
  n = min(n, (L or LADDER)[-1][0])
  for bound, price in (L or LADDER):
    tot += max(0, min(n, bound) - prev) * price; prev = bound
  return tot
def flat_cost(n): return 50 * n
HAKU, MQ = 20190, 10040

# 'kc_choco' = số Chocolate mua KC/ngày (thang giá); 'flat' = luật CŨ (giá phẳng 50, trần 3); 'gold_tat' = số Túi Tất mua bằng vàng/ngày
# kiểu: tỉ lệ ngày đăng nhập, tỉ lệ làm đủ nhiệm vụ, Chocolate mua KC/ngày, đổi Chocolate bằng Tất/ngày
PROFILES = {   # buys: goods_id -> 'daily' hoặc danh sách ngày mua (gói Lễ Hội, giá theo price_cents)
  'mien_phi_cham': dict(login=0.95, tasks=0.85, kc_choco=0, sock_choco=0, buys={}),
  'mien_phi_luoi': dict(login=0.7, tasks=0.5, kc_choco=0, sock_choco=0, buys={}),
  'nap_nho_10k_ngay': dict(login=0.95, tasks=0.9, kc_choco=0, sock_choco=1, buys={3301: 'daily'}),
  'nap_vua': dict(login=0.95, tasks=0.9, kc_choco=3, sock_choco=1, buys={3301: 'daily', 3302: [8], 3303: [13]}),
  'trung_binh': dict(login=0.95, tasks=0.85, kc_choco=20, gold_choco=5, sock_choco=0, buys={}),
  'ca_voi_kc': dict(login=1.0, tasks=1.0, kc_choco=100, gold_choco=20, sock_choco=0, buys={}),
  'giau_kc_cu(3/ngay)': dict(login=0.95, tasks=0.85, kc_choco=3, sock_choco=0, buys={}, flat=True),
  'giau_kc': dict(login=0.95, tasks=0.85, kc_choco=20, sock_choco=0, buys={}),
  'giau_vang': dict(login=0.95, tasks=0.85, kc_choco=0, sock_choco=0, buys={}, gold_tat=3),
  'ca_voi': dict(login=1.0, tasks=1.0, kc_choco=3, sock_choco=2, buys={3301: 'daily', 3302: [1, 8, 15], 3303: [13], 3304: [1]}),
}
def spin(rng):
  r = rng.random() * TOTW
  for c in CELLS:
    r -= c[3]
    if r < 0: return c
  return CELLS[-1]
def run(p, rng):
  socks = choco = spins = 0; usd = 0; rch = set(); bought = False; logins = 0; cal = 0; got100 = got760 = None; skin = None; kc = 0; earned = 0; gold = 0; haku = mq = 0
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
      choco += min(p['kc_choco'], LADDER[-1][0]); kc += (flat_cost if p.get('flat') else ladder_cost)(p['kc_choco'])
      choco += min(p.get('gold_choco', 0), GLADDER[-1][0]); gold += ladder_cost(p.get('gold_choco', 0), GLADDER)
      for i in range(p.get('gold_tat', 0)):
        socks += GOLD_TAT['rewards'][0][2]; gold += GOLD_TAT['cost_gold'][min(i, len(GOLD_TAT['cost_gold']) - 1)]
      PK = {pk['goods_id']: pk for pk in D.get('packs', [])}
      for gid, when in p['buys'].items():
        if when == 'daily' or day in when:
          for t, i, n in PK[gid]['drops']:
            if i == CHOCO: choco += n + (min(n, D.get('first_double_cap', n)) if not bought else 0)
            if i == SOCK: socks += n; earned += n
          bought = True; usd += PK[gid]['price_cents'] / 100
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
          if c[1] == HAKU: haku += c[2]
          if c[1] == MQ: mq += c[2]
      while choco >= 1:
        choco -= 1; spins += 1; c = spin(rng)
        if c[1] == SOCK: socks += c[2]; earned += c[2]
        if c[1] == HAKU: haku += c[2]
        if c[1] == MQ: mq += c[2]
      if skin is None and spins >= 150: skin = day
  ms_socks = sum(n for m in W['milestones'] if spins >= m['spins'] for t, i, n in m['rewards'] if i == SOCK)
  socks += ms_socks; earned += ms_socks
  if got760 is None and socks >= SHOP[1]['cost']: socks -= SHOP[1]['cost']; got760 = DAYS + 1
  set_day = max(got100, got760) if (got100 and got760) else None
  return dict(set_day=set_day, spins=spins, skin=skin, left=socks, earned=earned, kc=kc, usd=usd, gold=gold, haku=haku, mq=mq)
def main():
  runs = int(sys.argv[sys.argv.index('--runs') + 1]) if '--runs' in sys.argv else 500
  rng = random.Random(366)
  print('%-19s %9s %8s %10s %8s %9s %8s %9s %8s %8s %6s' % ('kiểu', 'đủ Bộ GS', 'ngày(tb)', 'lượt quay', 'skin %', 'Tất dư', 'KC tiêu', 'vàng(k)', 'Hồn Haku', 'MậtQuyển', '$ (≈đ)'))
  for name, p in PROFILES.items():
    rs = [run(p, rng) for _ in range(runs)]
    ok = [r['set_day'] for r in rs if r['set_day']]
    sk = [r for r in rs if r['skin']]
    print('%-19s %8.0f%% %8s %10.0f %7.0f%% %9.0f %8.0f %9.0f %8.0f %8.0f %6.0f' % (name, 100 * len(ok) / runs,
      ('%.1f' % st.mean(ok)) if ok else '-', st.mean(r['spins'] for r in rs), 100 * len(sk) / runs,
      st.mean(r['left'] for r in rs), st.mean(r['kc'] for r in rs), st.mean(r['gold'] for r in rs) / 1000, st.mean(r['haku'] for r in rs), st.mean(r['mq'] for r in rs), st.mean(r['usd'] for r in rs)) + '  ≈%dk đ' % (st.mean(r['usd'] for r in rs) * 250 / 1000))
    if sk: print('%-19s   skin ngày tb %.1f (sớm nhất %d)' % ('', st.mean(r['skin'] for r in sk), min(r['skin'] for r in sk)))
if '--v4' not in sys.argv: main()

# ---- Soát kẽ hở (vòng lặp đổi qua lại có lời ⇒ cày vô hạn) ----
def audit():
  sh = {s['id']: s for s in D['shop']}
  ev = lambda iid: sum(c[2] * c[3] for c in CELLS if c[1] == iid) / TOTW
  tat_per_spin = ev(SOCK)
  choco_cost_tat = sh[2]['cost']
  print('\nSOÁT KẼ HỞ')
  print('  Tất → Chocolate (Tiệm %d Tất) → quay: thu về %.1f Tất/lượt ⇒ %s' % (choco_cost_tat, tat_per_spin,
        'LỖ %.0f Tất/vòng — không cày được' % (choco_cost_tat - tat_per_spin) if tat_per_spin < choco_cost_tat else 'CÓ LỜI — PHẢI SỬA'))
  kc = LADDER[0][1]
  print('  KC → Chocolate (từ %d KC, bậc cao nhất %d KC) → quay: thu %.1f Tất + %.2f chìa vàng + %.3f Mật Quyển / lượt (không có ô KC ⇒ không vòng KC)' % (kc, LADDER[-1][1], tat_per_spin, ev(10430), ev(10040)))
  print('  Vàng → Tất (Túi Tất vàng): 10 Tất cho %d..%d vàng; Tất không đổi ra vàng được nữa (đã bỏ món id 7) ⇒ không vòng lặp' % (GOLD_TAT['cost_gold'][0], GOLD_TAT['cost_gold'][-1]))
  for pk in D['packs']:
    usd = pk['price_cents'] / 100; kcv = sum(n for t, i, n in pk['drops'] if t == 5)
    print('  %-22s %6.0f$ ≈ %7sđ  KC %6d = %.0f KC/$ (gói KC thường 100)  + quà sự kiện' % (pk['name'], usd, '{:,}'.format(int(usd * 250)), kcv, kcv / usd))
  print('  Mật Quyển: ô quay %.2f%%/lượt; mốc Tích Nạp tổng %d; BXH Nạp top1 40/kỳ (đối chiếu)' % (100 * ev(10040), sum(n for tr in D['recharge_tiers'] for t, i, n in tr['rewards'] if i == 10040)))
if '--v4' not in sys.argv: audit()

# ---- J410 v4: Băng Tinh + 2 skin mới (Toneri 1.600 Tất, Boruto 80 Băng Tinh). Chạy: python3 -I sim_economy.py --v4
# Ngày 1 = 26/11, 38 ngày tới 03/01. Mô hình theo kỳ vọng (không ngẫu nhiên): người chơi đã đăng nhập từ 23/11 (lịch đã mở 3 ô).
# Hàng '+khung' = mua khung 1.200 Tất trước rồi mới gom Toneri; hàng còn lại: không mua khung. Bỏ qua Tất tiêu ở các món tuần; Chocolate nhận được đem quay hết, Tất từ ô quay tính theo kỳ vọng.
def v4():
  ICE = D['ice_id']; BI = D['boss_ice']; DAYS4 = 38
  ev_tat = sum(c[2] * c[3] for c in CELLS if c[1] == SOCK) / TOTW
  sk_tat = next(s for s in D['shop'] if s.get('skin') and not s.get('cost_item'))
  sk_ice = next(s for s in D['shop'] if s.get('skin') and s.get('cost_item'))
  tier = next((t for t in D['recharge_tiers'] if t.get('skin') and t['usd'] == 1000), None)
  PK = {pk['goods_id']: pk for pk in D['packs']}
  prof = {   # tasks: tỉ lệ nhiệm vụ làm; boss: số trận thắng có tiêu chìa/ngày (mức 5-8); buys: gói -> 'daily' | danh sách ngày
    'khong_nap_cham': dict(tasks=1.0, boss=3, buys={}),
    'khong_nap_luoi': dict(tasks=0.5, boss=1, buys={}),
    'goi_ngay': dict(tasks=1.0, boss=3, buys={3301: 'daily'}),
    'ca_voi': dict(tasks=1.0, boss=3, buys={3301: 'daily', 3302: [1, 2, 3], 3304: [1]}),
  }
  print('\nJ410 v4 - ngày đạt skin (ngày 1 = 26/11; "-" = không kịp trong %d ngày, tới 03/01)' % DAYS4)
  print('%-16s %14s %14s %10s %10s' % ('hồ sơ', 'Toneri (Tất)', 'Boruto (Băng)', 'Tất dư', 'Băng dư'))
  for name, p in [(n + ('+khung' if fr else ''), dict(q, frame=fr)) for fr in (0, 1) for n, q in prof.items()]:
    socks = ice = 0.0; cal = 3; usd = 0; got_t = got_b = None; choco = 0.0; fr_done = False
    for day in range(1, DAYS4 + 1):
      if cal < len(D['calendar']):
        for t, i, n in D['calendar'][cal]['rewards']:
          if i == SOCK: socks += n
          if i == CHOCO: choco += n
        cal += 1
      tk = sum(t['socks'] for t in D['tasks']) * p['tasks'] + (D['tasks'][0]['socks'] * (1 - p['tasks']))
      socks += tk; choco += p['tasks'] * sum(n for t, i, n in D['task_all_bonus'] if i == CHOCO)
      ice += min(BI['per_day'], p['boss'] * BI['per_win'])
      for gid, when in p['buys'].items():
        if when == 'daily' or day in when:
          for t, i, n in PK[gid]['drops']:
            if i == SOCK: socks += n
            if i == CHOCO: choco += n
            if i == ICE: ice += n
          usd += PK[gid]['price_cents'] / 100
          if tier and usd >= tier['usd'] and got_t is None: got_t = day
      spins = int(choco); choco -= spins; socks += spins * ev_tat
      if p['frame'] and not fr_done and socks >= SHOP[1]['cost']: socks -= SHOP[1]['cost']; fr_done = True      # quay hết Chocolate nhận được
      if got_t is None and (fr_done or not p['frame']) and socks >= sk_tat['cost']: socks -= sk_tat['cost']; got_t = day
      if got_b is None and ice >= sk_ice['cost']: ice -= sk_ice['cost']; got_b = day
    print('%-16s %14s %14s %10.0f %10.0f' % (name, got_t or '-', got_b or '-', socks, ice))
  print('Mục tiêu thiết kế: chăm Toneri ~30 / Boruto ~27; lười -/-; gói ngày ~15 / ~20; cá voi 1 / ~2-3')
if '--v4' in sys.argv: v4()
