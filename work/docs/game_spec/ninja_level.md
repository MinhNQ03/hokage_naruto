# Ninja — lên cấp bằng sách EXP / tăng cấp nhanh — đặc tả

Nguồn: bảng `hero_level`, `hero_quality`, `hero`, `item`, `global_var` trong `ConfigData.json`; client
`modules/ninjas/UpgradeView.js`, `baseModel/Hero.js`, `MainScene`/`Player`.

## Lối vào
- Menu V → **Ninja** → chọn 1 ninja → tab **Tăng cấp** (`UpgradeView`). Không có điều kiện cấp đội để mở,
  nhưng guide dẫn tới đây sau trận đầu (guide bước 17-18: bấm nút Kỹ năng rồi dấu +; màn Tăng cấp mở từ
  nút trên thẻ ninja).
- Nút **Tăng cấp nhanh** trong cùng màn (`UpgradeView.js:461` `OneceupgradeLevel`).

## Lệnh & listener
| Lệnh | params | client gửi (file:dòng) | field reply client đọc (file:dòng) |
|---|---|---|---|
| `UseItem` | [bookId, heroId, count] | `UpgradeView.js:212, 219, 277` (bấm/giữ), `:490, :496` (tăng cấp nhanh) | `data.use_item_id` để cập nhật số sách (`UpgradeView.js:246-248`); hiệu lực thật nằm ở push `Item` + `Hero` |
| `GetHeros` | [] | LoginLogic.js:411 | map hero id → record (`Hero.initUpdate`: `lv, exp, quality, has_awake, skill_N_lv, equip_1..6, ninja_tool_1..6, stats`) |
| push `Hero` | — | server | record hero đầy đủ (`Player.js:172-176`) |
| `SkillUpgradeInfo` | [] | `SkillView` | điểm kỹ năng — xem `ninja_growth.md` |

## Quy tắc
### 1. Exp cần cho mỗi cấp (`hero_level.upg_exp`)
| Cấp | `upg_exp` |
|---|---|
| 1 | 10 |
| 2 | 25 |
| 3 | 35 |
| 4 | 45 |
| 5 | 50 |
| 269 | 160000 |
| 270 (trần) | 160000 |

`maxExp` của ninja = `hero_level[cấp hiện tại].upg_exp` (client tự tính, `Hero.js:780`); thanh exp =
`exp / maxExp` (`UpgradeView.js:70, 228`).

### 2. Ba loại sách EXP (`item`, cột `add_exp`, `item_type = 1`)
| id | Tên | `add_exp` | `sell_price` |
|---|---|---|---|
| 10010 | Thiên Đường | 100 | 300 |
| 10020 | Động Lực | 500 | 1000 |
| 10030 | Chiến Thuật | 1000 | 2000 |

Dùng 1 sách = +`add_exp` exp cho đúng 1 ninja; sách bị trừ ngay (`Item` push). Client dự đoán kết quả bằng
chính `Config.expItem[id].add_exp` (`UpgradeView.js:415-435`) nên server phải dùng cùng công thức.

### 3. Trần cấp ninja = `max(10, team_lv)`
- `HERO_UPGRADE_LIMIT = 10` (“伙伴等级低于小队等级仍可获得经验”).
- Client chặn: `team_lv <= 10 && hero.level >= 10` hoặc `team_lv > 10 && hero.level >= team_lv`
  → báo “EXP đã đầy” (`UpgradeView.js:380-386`); khi đang ở trần, exp dừng ở `maxExp`
  (`UpgradeView.js:418-424`).
- Popup lên cấp đội hiển thị đúng trần này (`TeamLevelUpView.js:62-70`).

### 4. Tăng cấp nhanh (một nút dùng nhiều sách)
`OneceupgradeLevel` (`UpgradeView.js:461-500`):
- `exp_need = maxExp - exp` rồi cộng thêm `hero_level[cấp+i].upg_exp` cho `i = 1..(team_lv - cấp)`
  — tức tính đủ exp cho các cấp còn thiếu tới trần.
- Duyệt `Config.expItem` (thứ tự bảng `item`), với từng sách: `needNum = ceil(exp_need / add_exp)`; nếu
  `needNum < số sách đang có` → gửi `UseItem [sách, hero, needNum]` rồi dừng; ngược lại gửi hết số đang có.
- Vì vậy server phải nhận `count` bất kỳ (1..n) và cộng `count × add_exp`.

### 5. Chỉ số khi lên cấp (bảng `hero_quality`, dòng `hero_id + quality`)
`hp = hp + (lv-1)·hp_inc`, tương tự `atk/def/mp/mpdef` (client dùng công thức này cho unit:
`MonsterUnitGenerater.js:29-31`; với ninja của người chơi, **server phải gửi sẵn** `hp, atk, def, mp,
mp_def, cri, mp_cri` trong record hero — client `Hero.initUpdate` không tự tính). `cri`, `mp_cri` là hằng số
theo quality (không nhân theo cấp).
Ví dụ hero 10010 quality 1: `hp=539, hp_inc=53, atk=74, atk_inc=7`; Lv.2 → hp 592, atk 81.

### 6. Không tốn vàng/kim cương
Màn Tăng cấp không có giá tiền: chỉ tiêu sách EXP (`UpgradeView.js` toàn bộ luồng chỉ gửi `UseItem`).
Hết sách → client chặn, không gửi lệnh (`UpgradeView.js:388-390`).

## Hiệu ứng phụ
- Mỗi lần lên cấp: push `Hero` → màn Ninja và chiến lực cập nhật (`Player.js:172-176` +
  `EventConst.redMarkNinja`).
- Không thấy nhiệm vụ/thành tựu/battle pass nào tăng theo cấp ninja trong client (đã tìm `hero.level`,
  `UseItem`) — nhiệm vụ ngày/成就 thuộc TSb.

## Kỳ vọng cho tài khoản mới
- Ninja khởi đầu 10070 ở Lv.1, exp 0/10. Trần cấp = `max(10, team_lv)` = 10 ở cấp đội 1.
- Túi không có sách EXP (`INIT_ITEMS` rỗng) → phải kiếm sách từ rương/shop (xem `box_gacha.md`, `shop.md`).
  Vì vậy tài khoản mới **không thể** tự lên cấp ninja ngay khi vào game.

## Công thức cho oracle.js
- `heroRow(lv)` = `hero_level` dòng có `level === lv` → `{upg_exp}` (bảng có đủ 270 cấp).
- `heroLevelCap(teamLv)` = `Math.max(Number(GV.HERO_UPGRADE_LIMIT), teamLv)`.
- `expectedHeroLevelAfterExp(heroId, lv, exp, add, teamLv)`:
  `cap = heroLevelCap(teamLv)`; `exp += add`; trong khi `lv < cap` và `exp >= hero_level[lv].upg_exp`:
  `exp -= upg_exp; lv += 1`; nếu `lv >= cap` → `exp = Math.min(exp, hero_level[lv].upg_exp)` (đúng bằng
  maxExp — đó là điều kiện “EXP đã đầy” của client, `UpgradeView.js:382,418-424`);
  trả `{lv, exp}` (nguồn: `hero_level.upg_exp`, `HERO_UPGRADE_LIMIT`, `UpgradeView.js:418-424`).
- `heroStats(heroId, quality, lv)` = `hero_quality[heroId+":"+quality]` → `{hp: hp+(lv-1)*hp_inc, ...}`.
- `booksNeeded(bookId, missingExp)` = `Math.ceil(missingExp / item[bookId].add_exp)`.

Lệnh đã dùng:
```bash
cd work/decoded/res_vn/res && python3 -c "
import json;d=json.load(open('ConfigData.json'))
print([(x['level'],x['upg_exp']) for x in d['hero_level'][:5]])
print([(x['id'],x['name'],x['add_exp']) for x in d['item'] if x['item_type']==1])
q=[r for r in d['hero_quality'] if r['hero_id']==10010 and r['quality']==1][0]
print({k:q[k] for k in ('hp','hp_inc','atk','atk_inc','cri')})"
```

## Hiện trạng mock
| Lệnh | handler (file:dòng) | đúng/sai | ghi chú |
|---|---|---|---|
| `UseItem` sách EXP | `handlers/z_seed_heroes.js:22-27` | đúng | cộng `add_exp × count`, có push |
| Lên cấp + trần | `state.js:159-170` | đúng | `cap = max(HERO_UPGRADE_LIMIT, team_lv)`, exp dừng dưới `upg_exp` |
| Chỉ số sau lên cấp | `state.js:37-50` | đúng công thức | `base + (lv-1)*inc` + trang bị đang mặc |
| `UseItem` khi ninja đã ở trần | `state.js:164-168` | **sai (lệch 1)** | kẹp `exp = upg_exp - 1` trong khi client coi “đầy” là `exp >= upg_exp` (`UpgradeView.js:382`) → exp đứng ở 179/180, client vẫn cho dùng sách tiếp: mỗi lần mất 1 sách mà không đổi gì |
| `hero_level` / `hero_quality` đọc từ config | `state.js:22-29` | đúng | |
