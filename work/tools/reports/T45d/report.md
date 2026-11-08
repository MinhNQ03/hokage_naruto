# T45d — HYBRID: client tự đánh (gói nhỏ) + server mô phỏng NỀN rồi tự chốt
Lý do: trận thật top1/top2 ~5 s/ván (1 CPU), fight_data 9–12 MB/ván ⇒ gửi biên bản cho điện thoại là sai.
## Thiết kế
- ArenaFight/DarkArenaFight/CrossArenaFight/CrossDarkArenaFight: trừ lượt đồng bộ, trả NGAY `local_fight` + `server_settle:1` (engine usable), đăng ký JOB NỀN (battle/bg_settle.js).
- B (khoá): job giữ state bằng "socket ảo" (state.holdOnline) ⇒ thoát/rớt mạng không nhả state; Login lại giữa chừng dùng CHUNG state sống (registerOnline) ⇒ không có 2 bản state, không bản cũ đè bản mới. Job xong áp (hạng, lịch sử 2 bên, REPLAY Z1) + persist, rồi nhả (sessionEnd nếu là socket cuối). Không cần handleLogin chờ.
- C: ArenaFightReport gặp job đang chạy ⇒ GIỮ reply (async, ≤12 s) rồi trả kết quả SERVER (log `[battle] lệch client=x server=y`); job lỗi/bỏ/quá trần ⇒ chốt theo client như cũ (takeOver, idempotent); báo muộn/ngược sau khi server chốt ⇒ trả kết quả server.
- D: pool.simulate nhận {kind,maxWaitMs,maxQueue}: chờ >15 s hoặc hàng ≥8 ⇒ BỎ job (BATTLE_DROPPED/BUSY). Mỗi ván một job (Lôi Đài 3 job, 7v7 tuần tự ≤7). Job lỗi và không ai báo trong 20 s (hoặc người chơi đã offline) ⇒ HOÀN lượt+CD và lưu. Log `[battle] nền <kind> sim= chờ= hàng= ván= tổng=` / `bỏ` / `quá trần`.
- F: reply không còn biên bản. Chế độ test cũ (reply đồng bộ có fight_data) chỉ khi MOCK_TEST=1 + BATTLE_SYNC_REPLY=1 (harness/regress đặt mặc định cho test cũ; t45g/click/VPS dùng hybrid).
- Sửa kèm: cross legacy report tính lượt+CD LẦN 2 sau local_fight (T45b nhân đôi) ⇒ cờ receipt.charged.
- Client (ES5): reply có server_settle ⇒ bm.serverSettle / match.serverSettle ⇒ Thoát giữa trận KHÔNG runOutBattle, KHÔNG gửi ArenaFightReport; hết trận tự nhiên vẫn báo.
## Số đo
reply: Đấu trường 3,2 KB · Lôi Đài 9,0 KB · Liên server 1v1 2,1 KB (test 9,4 KB) · 7v7 5,3 KB (test 24,5 KB, mang 7 đội thủ). Thoát→MainScene: 1320 / 1423 / 1334 / 1492 ms (arena/dark/1v1/7v7). Server chốt nền (đội yếu click): sim 43–88 ms, tổng 49–349 ms; ca nặng ~5 s/ván.
JS client xử lý reply ArenaFight: dispatch <5 ms, JSON.parse không >5 ms; dựng cảnh trận __BATTLELOGINITEVENT 40 ms (longtask 61 ms, như PvE).
## Test
t45g_hybrid (main 17, timeout 7, queue 5; đối chứng âm nosettle ĐỎ 5 kiểm, nohold ĐỎ), t45g_dark 13, t45g_cross 13; t45_engine_node, t45v, t45b/c/d/e/f, t56, t28a, t15d_loi_dai_fight, t51 xanh (t45b/c/t12f đổi kỳ vọng: client báo khác kết quả server ⇒ nhận kết quả server thay vì lỗi 18006; t45e theo hybrid).
regress_par BASE=41961: PASS 188 FAIL 4 (t22_mail_hours, t4b_reconnect đỏ sẵn; t12f sửa kỳ vọng; t3q2 flake song song, riêng xanh).
Click slot 7: arena_server_exit 11/11, dark_server_exit 15/15, cross_1v1_server_exit 13/13, cross_7v7_server_exit 13/13, arena_flow (hết trận tự nhiên → bảng kết quả → lịch sử → xem lại) 13/13, arena_client_cost.
## Client cho cập nhật nóng
modules/pk/PkTeamSet.js, modules/battle/FightScene.js, modules/Shadow/ShadowEmbattleView.js, modules/crossPK/CrossPKEmbattleView.js
## Rủi ro
Server dừng/restart giữa job ⇒ mất kết quả (lượt đã trừ; như luồng cũ khi client biến mất). 7v7 ca nặng tuần tự tới 7×5 s trong hàng nền. Chưa thử iOS thật; client cũ (<1.0.5) bỏ qua cờ ⇒ tự đánh + báo như cũ, server vẫn giữ job (kết quả server thắng nếu lệch).
