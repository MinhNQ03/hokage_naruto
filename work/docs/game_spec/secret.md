# Bí kíp (secret / 秘籍) — đặc tả

## Lối vào
- Nút "Học viện" ở sân chính: `MainScene.goSchool` (`MainScene.js:2340-2352`), mở khi `team_lv >= global_var.SCHOOL_OPEN_LV = 52` (`MainScene.js:2341-2344`; giá trị bảng `global_var.SCHOOL_OPEN_LV`).
- `SchoolView` có 3 tab: 忍术训练 / 秘籍镶嵌 / 秘籍合成 (`SchoolConst.js:8-10`, `SchoolView.js:109-124`). Bí kíp dùng ở tab "秘籍镶嵌" (`InlayView.js`: khảm vào ninja) và tab "秘籍合成" (`CompoundView.js`: ăn bí kíp khác để nâng cấp).
- Dữ liệu bí kíp nạp ngay sau khi login xong bag/hero: client gửi `GetSecrets` (`LoginLogic.js:298`, listener `LoginLogic.js:303-314`).
- Không có màn "Secret" riêng; bí kíp cũng hiện trong túi đồ nghề của ninja (`Tactic.getTacticsByHeroId`, `Tactic.js:63-76`).

## Lệnh & listener
| Lệnh | params | client gửi (file:dòng) | field reply client đọc (file:dòng) |
|---|---|---|---|
| GetSecrets | `[]` | `LoginLogic.js:298` | `data.data.secrets[]` → `gamePlayer.updateTactics` (`LoginLogic.js:311-314`, `Player.js:573-589`) |
| Secret (server push) | — | server → client | `data.data.secret` (1 record) → `Player.js:139-146` (gọi `updateTactics` `Player.js:145`) |
| DeleteSecret (server push) | — | server → client | `data.data.secret` = **id** bí kíp bị xoá → `Player.js:149-156` (`updateTactics(...,true)` `Player.js:155`) |
| DeleteSecret (client gửi) | — | **không có chỗ nào gửi** (chỉ có listener `Player.js:150`, `CompoundView.js:209`) | — |
| UpgradeSecret | `[id_bí_kíp_đích, "id1,id2,..."]` (chuỗi id liệu, phẩy phân cách) | `CompoundView.js:643` | chỉ đọc `pkg.error` (`CompoundView.js:616-620`); dữ liệu mới đến qua push `Secret`/`DeleteSecret` |
| WearSecret | `[heroId, pos, secretId]`, pos 1..6 | `InlayView.js:162` (bí kíp); `PartnerGem.js:441` (ngọc: pos = `skill_pos + 100`) | chỉ đọc lỗi (`InlayView.js:150-158`); cập nhật qua push `Secret` |
| UnWearSecret | `[secretId]` | `InlayView.js:115` (bí kíp); `PartnerGem.js:459` (ngọc) | chỉ đọc lỗi (`InlayView.js:102-110`); cập nhật qua push `Secret` |

Record client dựng từ reply (`Tactic` constructor, `Tactic.js:22-29`):
`id` (id phiên bản bí kíp), `lv`, `exp`, `pos` (ô 1..6, 0 = chưa khảm), `status` (0 chưa khảm / 1 đã khảm, `SchoolConst.js:21-22`), `hero_id` (0 = chưa gắn), `equip_id` (id dòng bảng `equip`, type 2).

## Quy tắc
- **Bí kíp là dòng bảng `equip` có `type = 2`** (`Tactic.tacticType = 2`, `Tactic.js:257`; 48/186 dòng `equip` có type 2 — truy vấn python bên dưới). Không phải `item`: hằng `ITEMTYPE_SOUL=2` của bảng item là hồn ninja, khác nghĩa (`ConfigItem.js:9`).
- Ví dụ dòng cấu hình: `equip.id 30101` "Nhẫn thuật cơ bản" quality 2, `forge_coin 10`, `skill 50001`, `skill_pos "1/2/3/4/5"`; `30102` `skill_pos "6"`; `30105` "Bí Kíp Ninja" `forge_coin 1000`, `skill_pos "1/2/3/4/5/6"` (bảng `equip`, truy vấn python bên dưới).
- **Ô khảm**: 6 ô cố định, pos 1..6 (`InlayView.js:38-46`, `_inlayArr`). Bí kíp chỉ khảm được vào ô nằm trong `equip.skill_pos` (`Tactic.getTacticsByPos`, `Tactic.js:81-100`).
- **Ngọc dùng chung lệnh WearSecret** với pos = `equip.skill_pos + Tactic.gemPosStart(100)` (`Tactic.js:258-259`, `PartnerGem.js:441`) → pos 101..106 là ô ngọc, 1..6 là ô bí kíp.
- **Trần cấp**: `quality === 6 ? 20 : 15` (`SchoolConst.js:14-18`, hàm `getTacticMaxLevel`).
- **EXP mỗi cấp**: `equip_level[lv][quality].exp` (`Config.js:1012-1025`; vd quality 2: lv1 120, lv2 240, lv3 480, …; quality 6: lv1 25000 … lv15-19 500000, lv20 0 = trần — bảng `equip_level`, truy vấn python bên dưới).
- **Nâng cấp = ăn bí kíp khác làm liệu**, EXP 1 liệu =
  `liệu.equip.forge_coin + liệu.exp + Σ_{i=1..liệu.lv-1} equip_level[i][liệu.quality].exp`
  (`CompoundView.js:154-159`, công thức nguyên văn: `data[0] * (forge_coin + curExp + upgradeExp)`).
- Không giới hạn số liệu 1 lần: `CompoundView.use_tactics` nhận mọi bí kíp được chọn (`CompoundItemRender.js:82`), không thấy cap.
- **Không tốn vàng/kim cương**: `CompoundView.toUpgrade` (`CompoundView.js:586-643`) chỉ kiểm trần cấp, có liệu, liệu không đang khảm; không có lệnh trừ tiền.
- Không cho lấy bí kíp **đang khảm** làm liệu (`CompoundView.js:601-606`, prompt `CompoundView_yizhuangbeimijibunengzuoweicailiao`).
- Bí kíp "cuộn EXP" 30104/30105/30106/30107: cả 4 **không được khảm** (`InlayView.js:133-139`) và bị loại khỏi danh sách bí kíp **ĐÍCH** (`CompoundView.js:61,197,389`; `refreshInventoryMaterials` `CompoundView.js:652`). **30105 "Bí Kíp Ninja" VẪN LÀM LIỆU được**: dòng 652 chỉ lọc đích, `getAssistTactic` (danh sách liệu) không loại nó, config `30105` có `forge_coin 1000` ⇒ exp như mọi cuộn khác (J84 #158 sửa luật J61 đọc sai).
- **Nguồn lấy bí kíp**: chưa xác định (lý do: client không có màn mua bí kíp riêng; trong `work/server` không có store bí kíp, không lệnh nào push `Secret`). Có nhiệm vụ ngày "Mua bí kíp – mua 5 bí kíp tại cửa hàng bí kíp" (`daily_task.task_type = 2`) ⇒ tồn tại cửa hàng bí kíp ở server thật nhưng client không có UI riêng (đã tìm: `grep -rn "ShopTactic|ID_SHOP" work/client/src`).
- Python đã dùng:
  `python3 -c "import json;d=json.load(open('ConfigData.json'));print([r for r in d['equip'] if r.get('type')==2][:6])"`
  `python3 -c "...;print([(r['quality'],r['level'],r['exp']) for r in d['equip_level']])"`
  `python3 -c "...;print(d['global_var'][] k=='SCHOOL_OPEN_LV')"`

## Hiệu ứng phụ
- Chấm đỏ ninja: mọi push `Secret`/`DeleteSecret` đều `dispatchEvent(EventConst.redMarkNinja)` (`Player.js:143,153`).
- Sự kiện `EventConst.TacticUpgrade` sau nâng cấp → `InlayView.onTacticUpgrade` vẽ lại bảng cộng thuộc tính (`CompoundView.js:639`, `InlayView.js:80,87-91`).
- Nhiệm vụ ngày loại 2 "Mua bí kíp" (bảng `daily_task`, `task_type=2`, `amount=5`, thưởng 500 kim cương + 200 exp đội + 100 SP theo `award_type_*`).
- Không thấy thành tựu / battle pass / thư liên quan bí kíp (đã tìm: bảng `achievement` 322 dòng theo từ khoá 秘籍; `grep -rn "Tactic" work/client/src` không có Mail/BattlePass).

## Kỳ vọng cho tài khoản mới
- `team_lv = 1` (`work/server/state.js:60`) < `SCHOOL_OPEN_LV = 52` ⇒ **chưa mở Học viện**, do đó không có bí kíp nào, không khảm/nâng cấp được.
- Ngay cả tài khoản admin test (`MOCK_ADMIN=1`) cũng chỉ có `team_lv = 50` (`state.js:57`) < 52 ⇒ Học viện vẫn khoá.
- Khi mở được: bí kíp đầu tiên phải có ít nhất 1 dòng record `secret`; chưa xác định id bí kíp khởi đầu (client không hard-code, phụ thuộc drop server thật).

## Công thức cho oracle.js
- `secretMaxLevel(quality)` = `quality === 6 ? 20 : 15` — `SchoolConst.js:16-18`.
- `secretLevelExp(level, quality)` = `equip_level[level][quality].exp` — `Config.js:1012-1025`.
- `secretMaterialExp(material)` = `equip[material.equip_id].forge_coin + material.exp + Σ_{i=1..material.lv-1} secretLevelExp(i, equip[material.equip_id].quality)` — `CompoundView.js:154-159`.
- `secretUpgrade(target, materials)` = cộng `secretMaterialExp` từng liệu vào `target.exp`, tràn cấp theo `secretLevelExp` (mỗi cấp trừ đúng exp của cấp đó, dừng ở `secretMaxLevel`), liệu bị xoá hết — `CompoundView.js:172-183`.
- `secretCanWear(equipId, pos)` = `String(equip[equipId].skill_pos).split('/').map(Number).includes(pos)` — `Tactic.js:86-89`.

## Hiện trạng mock
| Lệnh | handler (file:dòng hiệu lực) | đúng/sai/thiếu so với đặc tả | ghi chú |
|---|---|---|---|
| GetSecrets | `work/server/handlers/zzz_secrets.js` (kho `state.js` `secretsList`) | **đúng** (J61 #138) | trả đủ bản ghi trong `misc.secrets`; bí kíp rơi từ Học viện đi vào kho này (`state.grantEquip`), KHÔNG vào túi nhẫn |
| Secret (push) | `state.js` `pushSecret` (mọi đường đổi bí kíp) | **đúng** (J61 #138) | một bản ghi `{id,lv,exp,pos,status,hero_id,equip_id}`, push TRƯỚC reply |
| DeleteSecret (push) | `state.js` `pushSecretDelete` (liệu bị ăn) | **đúng** (J61 #138) | payload = chính ID; client không gửi lệnh này |
| UpgradeSecret | `work/server/handlers/zzz_secrets.js` + `secrets_store.js` | **đúng** (J61 #138, sửa J84 #158) | EXP liệu theo `CompoundView.js:154-159`, trần cấp `SchoolConst`, liệu bị XOÁ; từ chối bí kíp đang khảm; **30105 làm liệu được** nhưng không làm ĐÍCH |
| WearSecret | `work/server/handlers/zzz_secrets.js` | **đúng phần bí kíp** (J61 #138) | ô theo `equip.skill_pos`; pos 101..106 (NGỌC) vẫn lỗi "chưa hỗ trợ" — ngọc còn nằm trong túi nhẫn (`UpgradeGem`) |
| UnWearSecret | `work/server/handlers/zzz_secrets.js` | **đúng** (J61 #138) | về `pos 0 / status 0 / hero_id 0` |
