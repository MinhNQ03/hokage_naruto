# T45c — tốc độ mô phỏng trận server (ca THẬT cỡ lớn)
Ca: 5 ninja lv270, sao tối đa (hero_quality), Bát Môn 200, 6 trang bị cấp cao, 6 bí kíp + 6 ngọc lv20, 6 nhẫn cụ, kỹ năng 99,
hai bên CÙNG đội (cân sức ⇒ kéo hết giờ trận engine), dựng bằng SNAP.snapshotTeam (`tools/battle/t45c_heavy.js`).
Vĩ thú không nằm trong snapshot (client chỉ đọc beast_star) nên không dựng riêng. Bench: `tools/battle/t45c_bench.js` (pool.simulate, taskset -c 0 nice 5, N=20).
## Số đo (1 CPU, mỗi ván 5v5, ms)
| | p50 | p95 | max | frame p50 | bytes p50 / max |
|---|---|---|---|---|---|
| TRƯỚC (vm.Context, bindExtra gốc) | 13402 | 15363 | 15363 | 5633 | 8,96 MB / 11,8 MB |
| SAU (new Function + accessor prototype) | 4964 | 5602 | 5602 | 5633 | 8,96 MB / 11,8 MB |
| SAU, 2 đội khác nhau (vary, N=20, có nhiễu song song) | 4543 | 7735 | 7735 | 5633 | 8,67 MB / 9,69 MB |
Tái hiện được ≥3 s (trước: 13–15 s). Nạp engine 620 → 230 ms. fight_data byte-identical (md5 trùng trước/sau).
## Profile (self time, trước): top = logic trận thật (loại c)
hasDissapear BattleUnit.js:2746 25% · hasDebuff :2894 8% · onProcess BattleUnit.js:3483 8% · hasFaintBuff :3339 7% · countSkillEffect BattleActionGenerater.js:397 7%
· bindExtra/accessor BattleSkillEffect.js:98-107 9% (a: chống gian lận client) · GC 4% · resumeBuff :4940 3% · zip_deflate Common.js:35 2% · pushFrame ReplayData.js:19 2% (b).
GỐC THẬT: các hàm quét đó tham chiếu biến toàn cục (SKILLEFFECT_*, cc, BattleManager…) mà trong vm.createContext mỗi tham chiếu đi qua interceptor ⇒ chậm ~2×.
## Đã sửa (chỉ engine_node.js, KHÔNG sửa vendor)
1. Ghép shim + file engine thành thân một `new Function` ⇒ biến top-level thành biến cục bộ closure (9,0 s → 4,5 s). `BATTLE_ENGINE_VM=1` quay lại vm cũ.
2. OPT_SHIM: accessor 14 trường BattleSkillEffect đặt MỘT lần trên prototype, bỏ updateCheckPw (clone+getPw mỗi lần gán; chỉ để chống gian lận bộ nhớ client) (−15%). `BATTLE_SHIM_OPT=0` tắt.
Không đụng: vòng quét hasDissapear/hasDebuff… (luật trận thật; memo cần bất biến theo isactive/actions — rủi ro lệch biên bản).
## Trần
pool.js TIMEOUT_MS 3000 → 10000 (p99 ca nặng ≈5,6–7,7 s ×~1,4 VPS chậm hơn dev, kẹp ≤10000); BATTLE_TIMEOUT_MS đè được. Quá trần: log `[battle] quá trần <NvN> <ms>` (frame/bytes chưa biết vì worker bị giết) rồi vẫn rơi local_fight.
## Bytes
8,96 MB p50 > 1,5 MB: 8,17 MB là khung vị trí `p` mỗi 16 ms cho MỌI đơn vị kể cả phân thân đã chết (hp cố định). KHÔNG cắt: client phát lại đọc data[t].p theo từng frame, golden so biên bản đầy đủ — cần đổi cả định dạng + client (hotfix) ⇒ báo lại, chưa làm. Không bật deflate (app không xin permessage-deflate).
## Test
t45_engine_node 14/14 byte-identical, t45v, t45b 26/26, t45c_dark 19/19, t45d 17/17, t45e 1/1, t45f 8/8, t56 9/9, click arena_server_exit slot 8 PASS (10/10; Thoát→MainScene 1369 ms).
