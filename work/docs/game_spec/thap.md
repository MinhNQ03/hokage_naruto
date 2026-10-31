# Tháp Thất Lạc & Tháp Vô Hạn — TSb

Nguồn: `ConfigData.json` bảng `tower`, `chapter` (difficult 10–14), `chapter_npc`, `box_drop`, `goods2`,
`global_var`; client `modules/losttower/*`, `baseModel/Chapter.js`.

Hai chế độ nằm chung một nút vào: `LostTowerChooseView` (chọn "Tháp" hoặc "Vô Hạn").

## Lối vào

| Việc | Nút / màn | Điều kiện mở | Nguồn |
|---|---|---|---|
| Mở Tháp Thất Lạc | nút "Tháp Thất Lạc" ở làng → `LostTowerChooseView` | cấp đội ≥ `TOWER_OPEN_LV` = **60** | `MainScene.js:2552-2560`; `global_var.TOWER_OPEN_LV=60` |
| Tháp thường (35 tầng) | nút trong `LostTowerChooseView` → `PlayerTowerInfo` → `LostTowerView` | như trên | `LostTowerChooseView.js:87-113` |
| Tháp vô hạn | nút "Vô Hạn" → `NoEndTowerInfo` → `NOEndTowerView` | như trên | `LostTowerChooseView.js:153-170` |
| Xem hạng | nút "Xếp hạng" → `NoEndTowerRank` → `NoEndRankView` | — | `NOEndTowerView.js:453-467` |

## Lệnh client gửi và field client đọc

| Lệnh | Params | Reply — field client đọc | Nguồn |
|---|---|---|---|
| `PlayerTowerInfo` | `[]` | `tower.cur_layer`, `layer{layer,has_pass,heros(JSON),player_name,player_lv,player_icon,box_1_id..box_4_id}`, `max`, `refreshTime` | `LostTowerChooseView.js:87-113`, `LostTowerView.js:160-210` |
| `GetTowerLayer` | `[layer]` | `layer{...}` (cùng dạng) | `LostTowerView.js:388-408` |
| `CheckTowerTime` | `[]` | không đọc field (chỉ cần không lỗi) | `LostTowerView.js:423-436` |
| `BeforeTowerFight` | `[layer, heroIds, ...]` | `sign`, `items`, `seed` | `LostTowerView.js` (qua `EmbattlePanel`) |
| `AfterTowerFight` | `[sign, isWin, star]` | state tháp mới (`tower.cur_layer`, `layer`) | như trên |
| `OpenTowerBox` | `[layer]` | `layer`, `item` (món nhận) | `LostTowerRewardBoxItem.js:143-162` |
| `NoEndTowerInfo` | `[difficult]` | `layer` (tầng đã qua), `max_layer`, `status` (0 = đang mở) | `NOEndTowerView.js:63-73` |
| `BeforeNoEndTowerFight` | `[chapterId, difficult, heroIds]` | `sign`, `seed` | `NoEndEmbattleView` |
| `AfterNoEndTowerFight` | `[sign, isWin, star]` | `layer`, `max_layer`, `status` | `NOEndTowerView.js` |
| `NoEndTowerRank` | `[difficult]` | `ranks[]` (client tự gán `rank = i+1`) | `NoEndRankView.js:21-53` |
| `NoEndSkipLayer` | `[difficult]` | `max_layer`... (state mới) | `NOEndTowerView.js:474-492` |
| `OpenNoEndTowerBox` | `[difficult]` | `rewards[]` | `NoEndRewardBoxItem.js` |
| `BuyGoods2` | `[17001]` (17001/19001..19004 = mã làm mới) | `{}` | `NOEndTowerView.js:505-515` |

## Quy tắc

### 1. Tháp Thất Lạc (35 tầng)
| Quy tắc | Giá trị | Nguồn |
|---|---|---|
| Số tầng | **35** (client chặn cứng) | `LostTowerView.js:373` (`layer >= 35` → "tầng cuối") |
| Phải qua tầng trước mới xem tầng sau | `layer.has_pass` = 1 → không cho đánh | `LostTowerView.js:395-398` |
| Làm mới | 7 ngày (chu kỳ tuần) — nếu `refreshTime >= 24h` thì hiện "reset chủ nhật" | `LostTowerView.js:187-196` |
| Giá mở rương 1→4 (kim cương) | `TOWER_BOX_1_STONE=0`, `TOWER_BOX_2_STONE=100`, `TOWER_BOX_3_STONE=150`, `TOWER_BOX_4_STONE=200` | `global_var`; client đọc `TOWER_BOX_(5-len)_STONE` tại `LostTowerRewardBoxItem.js:95` |
| Rương nhận sau mỗi tầng | id trong `layer.box_1_id..box_4_id`, nội dung ở `box_drop` theo box_id | `z_seed_rest`/`zz_modes`; config `box_drop` |
| Đội thủ | dữ liệu server trả (`heros` JSON: `hero_id, quality, lv, has_awake`), không lấy từ config client | `LostTowerView.js:198-205` |

### 2. Tháp Vô Hạn (5 loại tháp)
Mã độ khó và id ải bắt đầu (`Chapter.js:14-34`, `:37-57`):

| Loại | difficult | id ải bắt đầu | Tầng N → chapter id |
|---|---|---|---|
| Tháp vô hạn (mở từ UI) | 10 | 85001 | `85000 + N` |
| Tháp 11 | 11 | 90001 | `90000 + N` |
| Tháp 12 | 12 | 95001 | `95000 + N` |
| Tháp 13 | 13 | 100001 | `100000 + N` |
| Tháp 14 | 14 | 105001 | `105000 + N` |

- UI trong build này chỉ mở tháp difficult **10** (`LostTowerChooseView.js:155`).
- Số tầng mỗi tháp = số ải của difficult đó trong `chapter` (đếm: 300/200/200/200/200).
- Đánh tầng N (chưa qua) = ải `startId + N`; đã qua thì tầng hiện tại = `startId + layer` (`NOEndTowerView.js:262-263`).
- Nút "Skip" (bỏ tầng) giá `NOEND_TOWER_SKIP_COST_COIN` = **900** (icon `UiRes.icon_money`), gửi `NoEndSkipLayer`
  (`NOEndTowerView.js:128-136`, `:470-492`).
- Làm mới: `BuyGoods2` mã **17001** (tháp 10) / **19001–19004** (tháp 11–14) — `Chapter.GetNoendTowerRefreshId`
  (`Chapter.js:59-75`), 1 lần/tháng (`NOEndTowerView.js:497-499`).
- Thưởng hạng (bảng `tower`): 35 dòng phủ hạng 1..1000, mỗi dòng 4 rương + trọng số:

| Hạng | Rương (id) | Trọng số |
|---|---|---|
| 951–1000 | 82001 / 82002 / 82003 / 82003 | 10 / 40 / 80 / 81 |
| 501–550 | 82004 / 82005 / 82003 / 82003 | 10 / 40 / 75 / 76 |
| 301–340 | 82006 / 82007 / 82008 / 82009 | 10 / 55 / 30 / 150 |
| 101–140 | 82010 / 82011 / 82012 / 82009 | 10 / 50 / 25 / 120 |
| 11–20 | 82013 / 82014 / 82015 / 82016 | 10 / 55 / 30 / 100 |
| 2 | 82021 / 82022 / 82023 / 82024 | 9 / 85 / 55 / 25 |
| 1 | 82021 / 82022 / 82023 / 82024 | 9 / 85 / 55 / 25 |

(`ConfigData.tower`; hạng 1 và 2 cùng bộ rương nhưng khác trọng số.)
- Nội dung rương 82001: 45 dòng `box_drop` (nhiều món, vd `type=7` mảnh thuật 30901 ×2, weight 400).

## Hiệu ứng phụ
- Qua tầng tháp thường: mở rương tầng (4 rương, rương 1 miễn phí, rương 2–4 mất kim cương theo bảng trên).
- Qua tầng vô hạn: nhận rương tầng (`OpenNoEndTowerBox`), điểm xếp hạng; cuối kỳ server gửi thưởng hạng qua thư.
- Điểm danh/nhiệm vụ ngày có thể tăng (không thấy link trực tiếp trong client).

## Kỳ vọng cho tài khoản mới
- Cấp đội < 60: nút "Tháp Thất Lạc" báo "cần cấp 60" (`MainScene.js:2554-2558`) — **không** mở được.
- Đủ cấp 60: tháp thường mở tầng 1, `cur_layer=1`, chưa có tầng nào qua để mở rương.

## Hiện trạng mock (đối chiếu)

| Hạng mục | Handler | Đúng/sai |
|---|---|---|
| `PlayerTowerInfo` | `zz_modes.js:194` (`towerInfo`) | Đúng dạng (`tower/layer/max/refreshTime`); `max` = 35 = đúng đặc tả; `refreshTime` = 3600s (đặc tả: chu kỳ tuần) → **sai đơn vị/chu kỳ** |
| `GetTowerLayer` | `zz_modes.js:195` | Đúng dạng (`layer{...}`) |
| `AfterTowerFight` | `zz_modes.js:196-199` | Đúng: tăng `cur_layer`; **thiếu** chặn khi đã 35 tầng |
| `OpenTowerBox` | `zz_modes.js:200-206` | **Sai**: không trừ kim cương theo `TOWER_BOX_*_STONE`, không kiểm thứ tự 4 rương, chỉ trả 1 món |
| `CheckTowerTime` | `g1.js:41` trả `{}` | Đúng dạng (client không đọc field) |
| `NoEndTowerInfo` | `zz_modes.js:211-216` | Đúng dạng; **sai** khi chương tầng kế không tồn tại |
| `AfterNoEndTowerFight` | `zz_modes.js:217-223` | Có tăng tầng; **không** trừ thể lực/giới hạn tầng theo config |
| `NoEndSkipLayer` | `zzz_unmodeled.js:39` → lỗi "chưa có" | **Sai**: không bỏ tầng được (đáng lẽ trừ 900) |
| `OpenNoEndTowerBox` | `zz_modes.js:224-229` | Có trao đồ; **sai** thưởng theo hạng: rương hạng lấy theo bảng `tower` chứ không phải theo tầng |
| `NoEndTowerRank` | `g3.js:44` trả `{ranks: []}` | **Sai**: bảng xếp hạng tháp vô hạn luôn trống |
| Làm mới tháp (`BuyGoods2 [17001]`) | `zzz_shop.js:48-56` | **Sai**: 17001 (type 19) / 19001–19004 (type 21) không có trong `GOODS_SUPPORTED`/`REFRESH_SHOP` → báo "Bản test chưa hỗ trợ mua mục này" |

Chi tiết lỗi: `work/tools/reports/TSb_bugs.md` mục Tháp.
