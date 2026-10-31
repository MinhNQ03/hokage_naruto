# Ninja Tool (dụng cụ nhẫn giả) — đặc tả

Nguồn: bảng `ninja_tool` (134 dòng), `box_drop`/`box` (type 13 = ninja tool); client `modules/ninjas/{PartnerNinjaTool,PartnerNinjaToolUpgrade}.js`,
`baseModel/Hero.js:612`.

## Lối vào và điều kiện mở
- Màn ninja → nút ninja tool (`PartnerMain.refreshNinjaToolButton`, `goNinjaToolLayer` `PartnerMain.js:1329`). Không có biến `global_var` mở theo cấp (grep `NINJA_TOOL` = 0) → mở từ đầu.
- 6 ô, ô j nhận tool có `ninja_tool.type = j` (client gửi `type` của tool, `PartnerNinjaTool.js:466`). Số tool theo `type` 1..6 = 32/20/20/12/38/12 (`ninja_tool.type`).

## Lệnh
| Lệnh | params | reply / push |
|---|---|---|
| `WearNinjaTool` | `[heroId, type, toolId]` (`PartnerNinjaTool.js:466`) | `{}`; push `Hero` (`ninja_tool_<type>`) + `NinjaTool` |
| `UnWearNinjaTool` | `[heroId, type]` (`:496`) | `data.ninja_tool` |
| `UpgradeNinjaTool` | `[toolId, "id,id,..."]` (`PartnerNinjaToolUpgrade.js:169`) | `data.items` (popup `PartnerNinjaToolPopup`) |

## Quy tắc
- Nâng cấp (ghép): cần `forge_amount + 1` bản cùng `forge_id` (client `toolNum < forge_amount+1` → lỗi `error_68000`, `PartnerNinjaToolUpgrade.js:131`);
  trừ `forge_coin` vàng, `forge_stone` kim cương, `forge_item` ("id,số", "0" = không); ra `target_item` + 1 lần quay `forge_box` làm thưởng thêm.
  Ví dụ tool 100001 "Băng đô": `forge_amount=2`, `forge_coin=500000`, `forge_stone=50`, `target_item=100002`, `forge_box=130001`.
- Tool có `forge_id = 0` (21 dòng) là bậc tối đa → client báo `Max_quality` (`PartnerNinjaTool.js:439`).
- Chỉ số tool: cột `fight_value`, `intro2` (ví dụ "HP+4.5%") và `skill` (kỹ năng tool cộng chiến lực, `Hero.js:684`). Cột `level` (40/50…) chỉ để hiển thị; client không kiểm cấp ninja khi mặc (grep `.level` trong `PartnerNinjaTool.js` = 0).
- Nhận tool: thưởng hòm `box_drop.type=13`, rương `forge_box`.

## Hiệu ứng phụ
- Cộng `fight_value` vào chiến lực. Không có task/achievement nối trực tiếp (config không có loại tương ứng).

## Kỳ vọng cho tài khoản mới
- Không có tool nào (`INIT_*` không khai báo), 6 ô trống, danh sách "chưa có" rỗng.

## Hiện trạng mock
| Lệnh | handler | đúng/sai | ghi chú |
|---|---|---|---|
| `WearNinjaTool` | `handlers/zzz_hero_growth.js:75-90` | đúng | tháo tool cũ về túi |
| `UnWearNinjaTool` | `zzz_hero_growth.js:92-103` | đúng | |
| `UpgradeNinjaTool` | `zzz_hero_growth.js:105-133` | đúng | trừ `need+1` tool, vàng, kim cương, `forge_item`; thưởng `forge_box` |
| nhận tool từ rương | `state.js:185` (`case 13`) | đúng | |
