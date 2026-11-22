#!/usr/bin/env python3
"""J374 — làm lại Haku (10190) qua balance_patch (đi cập nhật nóng, KHÔNG đụng ConfigData.json).

Chạy lại được (idempotent): xoá các dòng J374 cũ rồi ghi lại theo bảng số dưới đây.
  python3 work/tools/balance/j374_haku_patch.py                     # ghi work/server/balance_patch.json
  python3 work/tools/balance/j374_haku_patch.py --out /tmp/p.json --set t1_base=1.0,t2_atk=0.05
Sau đó: node work/tools/balance/sync_patch.js (chép khối vá vào client + vendor engine).

1. Ô 8 (bậc 14 → 15, `hero_quality_up` new_skill 8 / del_skill 3): Haku là tướng DUY NHẤT có
   skill_id_3 nhưng skill_id_8 = 0 ⇒ lên Thức Tỉnh không có bản "+" của Makyouhyoushou. Dòng 30196
   (bản "+" của 20196, 2 mục tiêu) đã có trong ConfigData gốc nhưng số = bản thường ⇒ nâng var_1_base
   theo đúng tỉ lệ bản "+" gốc 30193 (286 → 686) rồi nối vào ô 8.
2. Thiên phú (ô 11/12, chọn 1 trong 2, Lv 1-6, nâng bằng hồn Haku + vàng theo TF_SKILL_UPGRADE_*):
   · 40191 "Ma Kính Băng Phong" (chủ động, đầu trận): sát thương Chakra 3 địch ngẫu nhiên + ĐÓNG BĂNG
     (SKILLEFFECT_STOP 23 — khống chế ngắt chiêu, GIẢI ĐƯỢC bằng giải khống; khác choáng 65 không giải
     được của Sasuke 40941). Hiệu ứng dùng lại 1037/1048 của Haku ⇒ mặc skin tự đổi sang bản băng trắng
     (Hero.SKIN_FX).
   · 40192 "Băng Kính Hộ Chủ" (chủ động, đầu trận): toàn đội MIỄN SÁT THƯƠNG ngắn (effect 13, khuôn Rikudo Kekkai
     40811 của 6P Naruto — 0.4→3.4s; Haku chỉ 0.25→0.85s) + giải khống chế (effect 62 như Shisui 40611), hiệu ứng 1038 + buff 2003 của Băng Kính 20192.
     Đã đo (tools/sim/j374_haku.js): bị động +công% vô tác dụng (Haku sát thương gốc thấp); giảm sát thương %/giải
     khống ≈ 47-55%; miễn 2.3s = 94% (quá mạnh), 1.2s = 82.5%, 0.6s = 62.5% ⇒ chốt 0.85s ở Lv6.
   · T1: sức mạnh nằm ở NGẮT CHIÊU mở trận (đóng băng 0.1s hay sát thương 0 vẫn ~83%, tung trễ 1 lượt còn 53%)
     ⇒ chỉnh bằng số mục tiêu: 1 = 59%, 2 = 76% (chốt), 3 = 80%.
"""
import json, sys, os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
P = {
    'slot8_base': 686,
    't1_base': 0.8, 't1_inc': 0.1, 't1_time': 1000, 't1_time_inc': 300, 't1_cd': 6, 't1_targets': 2, 't1_start': 0,
    't2_time': 250, 't2_time_inc': 120, 't2_cd': 7, 't2_start': 0,
}
args = sys.argv[1:]
out = os.path.join(ROOT, 'server/balance_patch.json')
src = out
for i, a in enumerate(args):
    if a == '--out': out = args[i + 1]
    if a == '--in': src = args[i + 1]
    if a == '--set':
        for kv in args[i + 1].split(','):
            k, v = kv.split('=')
            if k not in P: sys.exit('khoá lạ: ' + k)
            P[k] = float(v) if '.' in v else int(v)

p = json.load(open(src, encoding='utf-8'))
SK = (40191, 40192)

def blank_skill():
    t = next(x for x in p['rows_add']['skill'] if x['id'] == 40941)
    r = {k: (0 if isinstance(v, (int, float)) else ('0' if k in ('img_id',) else '')) for k, v in t.items()}
    for k in ('var_1_rat', 'var_2_rat', 'var_3_rat'): r[k] = 1
    return r

t1 = blank_skill(); t1.update({
    'id': 40191, 'img_id': '40191', 'name': 'Ma Kính Băng Phong', 'quality': 6, 'type': 4, 'max_level': 6, 'init_skp': 1,
    'intro': 'Haku dựng trận Ma Kính Băng Tinh ngay đầu trận: phóng băng châm vào %d kẻ địch ngẫu nhiên, gây sát thương Chakra và đóng băng chúng (giải được bằng kỹ năng giải khống chế).' % P['t1_targets'],
    'intro2': 'Gây ${var_1} sát thương Chakra, đóng băng ${time}s.', 'intro3': 'Sát thương +%d%%, đóng băng +%ss' % (round(P['t1_inc'] * 100), P['t1_time_inc'] / 1000),
    'arng': 5, 'lauch_num': P['t1_targets'], 'priority': 1, 'start_rnd': P['t1_start'], 'cd_rnd': P['t1_cd'],
    'dam_time': 800, 'dam_times': 1, 'hit_recover_time': 900, 'target_point': 1000,
    'var_1_effect': 2, 'var_1_type': 1, 'var_1_base': P['t1_base'], 'var_1_inc': P['t1_inc'],
    'var_2_effect': 23, 'time': P['t1_time'], 'time_inc': P['t1_time_inc'],
})
t2 = blank_skill(); t2.update({
    'id': 40192, 'img_id': '40192', 'name': 'Băng Kính Hộ Chủ', 'quality': 6, 'type': 4, 'max_level': 6, 'init_skp': 1,
    'intro': 'Haku dựng tường gương băng che chở đồng đội như từng che chở Zabuza: ngay đầu trận toàn đội miễn mọi sát thương trong chốc lát và được giải trừ khống chế.',
    'intro2': 'Toàn đội miễn sát thương ${time}s, giải khống chế.', 'intro3': '+%ss miễn sát thương' % (P['t2_time_inc'] / 1000),
    'arng': 10, 'lauch_num': 1, 'priority': 1, 'start_rnd': P['t2_start'], 'cd_rnd': P['t2_cd'],
    'dam_time': 250, 'dam_times': 1, 'hit_recover_time': 1000, 'target_point': 1000,
    'var_1_effect': 13,
    'var_2_effect': 62, 'var_2_type': 1, 'var_2_base': 1,
    'time': P['t2_time'], 'time_inc': P['t2_time_inc'],
})
# Hiệu ứng 40191: chép khuôn 20196 (Makyouhyoushou 2 mục tiêu: hoạt ảnh index 4, bay 1037) + trúng 1048.
te = next(x for x in p['rows_add']['skill_effect'] if x['id'] == 40941)
eff = {k: (0 if isinstance(v, (int, float)) else '0') for k, v in te.items()}
eff.update({'id': 40191, 'index': 4, 'type': 5, 'fly_sound': '191', 'caster_next_time': 0.25, 'fly_effect_id': 1037,
            'fly_type': 1, 'fly_route_type': 1, 'fly_need_target': 1, 'pause_time': 1500,
            'hurt_type_1': 1, 'hurt_id_1': 1048, 'hurt_need_target_1': 1})

ra = p['rows_add']
ra['skill'] = [x for x in ra['skill'] if x['id'] not in SK] + [t1, t2]
eff2 = {k: (0 if isinstance(v, (int, float)) else '0') for k, v in te.items()}
eff2.update({'id': 40192, 'index': 3, 'hurt_sound': '192', 'caster_next_time': 0.25, 'pause_time': 1500,
             'hurt_type_1': 1, 'hurt_id_1': 1038, 'hurt_posX_1': 60, 'hurt_need_target_1': 1})
ra['skill_effect'] = [x for x in ra['skill_effect'] if x['id'] not in SK] + [eff, eff2]
be = [x for x in ra['buff_effect'] if x.get('skill_id') not in SK]
bid = 40192  # id riêng, xa mọi id buff_effect gốc (max 3030) và patch (278-281)
ra['buff_effect'] = be + [{'skill_id': 40192, 'pos_type': 0, 'effect_id': 2003, 'posX': 0, 'posY': 120, 'type': 1, 'id': bid}]
hu = [x for x in p['rows_update']['hero'] if x['key'].get('id') != 10190]
hu.append({'key': {'id': 10190}, 'values': {'skill_id_8': 30196, 'skill_id_11': 40191, 'skill_id_12': 40192}})
p['rows_update']['hero'] = hu
p['skill']['30196'] = {'var_1_base': P['slot8_base']}
if 'J374' not in p['note']:
    p['note'] += ' J374: Haku 10190 — ô 8 = 30196 (Makyouhyoushou+ base 686, trước đây trống) + thiên phú 40191 Ma Kính Băng Phong / 40192 Băng Kính Hộ Chủ (tools/balance/j374_haku_patch.py).'
json.dump(p, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
open(out, 'a').write('\n')
print('ghi', out, json.dumps(P))
