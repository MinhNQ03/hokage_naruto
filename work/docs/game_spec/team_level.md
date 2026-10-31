# Cấp đội (team level) và mở khoá theo cấp — đặc tả

Nguồn: bảng `level`, `chapter`, `global_var` trong `ConfigData.json`; client `MainScene.js`,
`baseModel/Player.js`, `modules/aboard/TeamLevelUpView.js`.

## Lối vào
- HUD màn chính: thanh/thẻ cấp đội + thể lực `sp / level[team_lv].init_sp` (`MainScene.js:922-923`).
- Popup lên cấp: tự mở khi `PlayerAttr` cho thấy `team_lv` tăng (`Player.js:87-107`), nội dung lấy từ
  `Config.level` (`TeamLevelUpView.js:40-70`). Trong trận thì hoãn 6 s (`Player.js:88-95`).
- Không có nút “lên cấp”: exp đội chỉ đến từ thắng ải (bảng `chapter.team_exp`) và các hoạt động khác.

## Lệnh & listener
| Lệnh | params | client gửi (file:dòng) | field reply client đọc |
|---|---|---|---|
| `PlayerInfo` | [] | LoginLogic.js:526 | `player_attr.team_lv`, `.team_exp`, `.sp` (`Player.js:307-313`) |
| `PlayerAttr` (push) | — | server đẩy | như trên (`Player.js:80-118`) |
| `SpInfo` | [] | MainScene.js:1513 | `sp`, `spTime` (`MainScene.js:1480-1508`) |
| `DailyGet` | [key] | MainScene.js (sp buy times) | `value` (`MainScene.js:1258`) |

## Quy tắc
### 1. Exp cần để lên cấp (bảng `level`, cột `upg_exp`) và trần thể lực (cột `init_sp`)
| Cấp | `upg_exp` | `init_sp` (trần thể lực) |
|---|---|---|
| 1 | 10 | 60 |
| 2 | 25 | 62 |
| 3 | 35 | 64 |
| 4 | 45 | 66 |
| 5 | 50 | 68 |
| 268 | 160000 | 594 |
| 269 | 160000 | 596 |
| 270 (trần) | 160000 | 598 |

→ Mỗi cấp lên: trần thể lực +2 (từ cấp 1), exp cần = `level[cấp hiện tại].upg_exp`.
Trần cấp đội = 270 (dòng cuối bảng `level`); trần cấp ninja = 270 (bảng `hero_level`).
Thanh exp đội trong AboardView đọc đúng `Config.level[team_lv].upg_exp` và cấp kế (`AboardView.js:80-81`).

### 2. Nguồn exp đội
- Thắng ải: `chapter.team_exp` của ải (ải 1-1 `50011` “Muốn Làm Hokage”: `team_exp=6`, `hero_exp=12`,
  `coin=500`, `cost_sp=6`, `per_day_count=50`, `lv_limit=1`). Có 592 dòng `chapter` có `team_exp > 0`.
- Vì `upg_exp` cấp 1 = 10, thắng ải 1-1 hai lần là lên cấp đội 2 (6+6 ≥ 10).

### 3. Thể lực (sp)
- Trần = `level[team_lv].init_sp` (60 ở cấp 1, +2 mỗi cấp).
- Hồi: `INTERVAL_SP = 60` giây/1 điểm, `PER_SP_ADD = 1` điểm mỗi lần (`global_var`, remark “体力回复时间(秒)”,
  “每次体力回复增加的数量”). Client tự đếm ngược từ `spTime` server trả (`MainScene.js:1516-1531`).
- Tiêu: mỗi lượt ải trừ `chapter.cost_sp` (ải 1-1 = 6).
- Mua thể lực: nút “+” cạnh thanh thể lực → `ShopSp` → `BuyGoods2 [ConfigGoods2.ID_SP]`
  (`modules/shop/ShopSp.js:78`); số lượt đã mua đọc từ `DailyGet` (`MainScene.js:1258`). Trần/ngày = `vip_lv*2+1` (`ShopSp.js:41,46`; khớp `goods2[1001]` `need_vip_lv`: VIP 8 → 17 bậc).
  Lưu ý client tự mâu thuẫn: tooltip thể lực ở HUD ghi `x/(vip_lv+1)` (`MainScene.js:940` → /9 ở VIP 8) còn màn mua ghi `/17` — số đúng theo config là 17. Bảng giá: `shop.md`.

### 4. Mở khoá tính năng theo cấp đội (bảng `global_var`, client kiểm ở `MainScene.js` và `Player.js`)
| Khoá | Cấp | Client kiểm |
|---|---|---|
| `DIFF_2_OPEN_LV` (ải khó/ưu tú) | 5 | `Player.js:221` |
| `DIFF_3_OPEN_LV` (ải anh hùng) | 10 | `Player.js:225` |
| `ARENA_OPEN_LV` (đấu trường) | 10 | `MainScene.js:318,552` |
| `SHOULIE_OPEN_LV` (rừng săn) | 14 | `MainScene.js:337,653` |
| `MYSTERY_SHOP_OPEN_LV` (shop bí ẩn) | 15 | (client đã comment `MainScene.js:372,573`) |
| `CHAT_OPEN_LV` (chat) | 20 | `global_var` (chat dùng ở `ChatWorldView`) |
| `RENZHE_SHILIAN_OPEN_LV` (thí luyện) | 25 | `MainScene.js:358,643` |
| `GROUP_OPEN_LV` (bang) | 30 | `MainScene.js:392,628` |
| `TREASURE_OPEN_LV` (kho báu/据点) | 30 | `MainScene.js:399,608` |
| `LIUDAO_SHOP_OPEN_LV` (shop Lục Đạo) | 30 | `MainScene.js:385,598` |
| `NINJA_FIGHT_OPEN_LV` (tranh bá) | 30 | `MainScene.js:365,674` |
| `TASK_OPEN_LV` (nhiệm vụ ninja) | 40 | `MainScene.js:378,583` |
| `BEAST_FIGHT_OPEN_LV` (đánh Vĩ thú) | 45 | `MainScene.js:344,664` |
| `DARK_ARENA_OPEN_LV` (đấu trường bóng tối) | 52 | `MainScene.js:519,562` |
| `SCHOOL_OPEN_LV` (học viện) | 52 | `MainScene.js:541` |
| `TOWER_OPEN_LV` (tháp) | 60 | `MainScene.js:406,618` |
| `CS_ARENA_OPEN_LV` / `CS_DARK_ARENA_OPEN_LV` (liên server) | 70 | `MainScene.js:519` |
| `WAR_OPEN_LV` (chiến tranh) | 70 | `global_var` |
| `GEM_OPEN_LV` (ngọc) | 80 | `global_var` (xem `equip_gem.md`) |
| `BEAST_OPEN_LV` (hệ Vĩ thú) | 1 | `MainScene.js:351` |
| `FRIEND_OPEN_LV` (bạn bè) | 1 | `Player.js:229` |

### 5. Trần cấp ninja phụ thuộc cấp đội
- `HERO_UPGRADE_LIMIT = 10`: “伙伴等级低于小队等级仍可获得经验” — ninja dưới cấp 10 vẫn lên cấp được.
- Trần cấp ninja = `max(10, team_lv)` — popup lên cấp hiện đúng luật này (`TeamLevelUpView.js:62-70`) và
  client chặn dùng sách EXP khi tới trần (`UpgradeView.js:380-386`). Xem `ninja_level.md`.

## Hiệu ứng phụ
- Lên cấp đội: popup thông báo (cấp, thể lực, trần thể lực, trần cấp ninja) và mở icon làng
  (`EventConst.updateTeamLevel`, `Player.js:107`); SDK native gửi thông tin cấp (`Player.js:110-112`).
- Không thấy nhiệm vụ/thành tựu/battle pass nào tăng theo cấp đội trong client (đã tìm `team_lv` trong
  `work/client/src`: chỉ dùng để mở khoá và trần cấp ninja).

## Kỳ vọng cho tài khoản mới
- Cấp 1, exp 0/10, thể lực 60/60. Thắng ải 1-1: exp đội +6, thể lực −6, vàng +500 (×3 nếu 3 sao lần đầu),
  mỗi ninja +12 exp. Thắng 2 lần → cấp 2 (trần thể lực 62).
- Cấp 1 chỉ mở: Vĩ thú (`BEAST_OPEN_LV=1`), bạn bè (`FRIEND_OPEN_LV=1`), cốt truyện, Ninja, Túi, shop
  thường. Đấu trường/ải khó/phó bản còn khoá.

## Công thức cho oracle.js
- `teamLevelRow(lv)` = dòng `level` có `level === lv` → `{upg_exp, init_sp}`.
- `teamExpToNext(lv)` = `level[lv].upg_exp`; `staminaCap(lv)` = `level[lv].init_sp`.
- `teamLevelUnlocks(lv)` → object `{tên: mở/không}` theo bảng mục 4 (đọc `global_var` `*_OPEN_LV`).
- `afterTeamExp(lv, exp, add)` → mô phỏng: exp += add; trong khi `exp >= level[lv].upg_exp` và `level[lv+1]`
  tồn tại → exp -= upg_exp, lv += 1; trả `{lv, exp}`.
- `staminaAt(spTime, now, sp, lv)` → `Math.min(cap, sp + floor((now-spTime)/INTERVAL_SP)*PER_SP_ADD)`.

Lệnh đã dùng:
```bash
cd work/decoded/res_vn/res && python3 -c "
import json;d=json.load(open('ConfigData.json'))
print([(x['level'],x['upg_exp'],x['init_sp']) for x in d['level'][:5]])
print([(x['level'],x['upg_exp'],x['init_sp']) for x in d['level'][267:]])
print({r['k']:r['v_string'] for r in d['global_var'] if r['k'].endswith('_OPEN_LV') or r['k'] in ('INTERVAL_SP','PER_SP_ADD','HERO_UPGRADE_LIMIT')})
print({k:d['chapter'][1][k] for k in ('id','name','cost_sp','team_exp','hero_exp','coin','per_day_count')})"
```

## Hiện trạng mock
| Lệnh / hành vi | handler (file:dòng) | đúng/sai | ghi chú |
|---|---|---|---|
| Exp đội khi thắng ải | `handlers/z_seed_fight.js` (`AfterFight`) | đúng | cộng `chapter.team_exp` |
| Lên cấp đội | `state.js:148-156` | gần đúng | dùng `level[lv].upg_exp` đúng; **cộng thêm 10 thể lực không có nguồn config** (dòng 153: `+ 10`); không có cơ chế reset exp khi chạm trần 270 (`state.js:155`) |
| Trần thể lực | `state.js:61` | đúng | `sp = level[1].init_sp` = 60 |
| Hồi thể lực theo thời gian | `handlers/z_seed_shop.js:43` | **sai** | `spTime: NOW()` mỗi lần gọi → đồng hồ hồi luôn reset, `sp` không bao giờ tăng; đúng phải là mốc hồi cuối + cộng `PER_SP_ADD` mỗi `INTERVAL_SP=60`s tới trần |
| Mở khoá theo cấp | client tự kiểm `MainScene.js` | đúng (không cần server) | server chỉ cần trả `team_lv` |
| Trần cấp ninja | `state.js:159-170` | đúng | `cap = max(HERO_UPGRADE_LIMIT, team_lv)` |
