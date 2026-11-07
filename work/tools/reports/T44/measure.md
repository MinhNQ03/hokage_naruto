# T44 — số đo "Thoát chiến đấu" ngay đầu trận (Chrome desktop, slot 68, mốc performance.now tạm)

| Đoạn (ms) | Đấu trường 1 ván | Lôi Đài 3 ván |
|---|---|---|
| Mô phỏng nốt (engine, bước 16 ms) | 51 (589 bước) | 18 + 70 + 46 = 134 (223 / 1218 / 884 bước) |
| Dựng biên bản (arenaReplayJson, stringify) | 4 (262 KB) | 0 + 4 + 3 = 7 (349 KB / 258 KB; ván 1 rỗng) |
| Gửi report (sendPackage, không chờ reply) | ~0 | ~0 |
| loadRes(res_main) | 396 | 442 |
| Từ bấm Thoát tới MainScene hiện (đo ngoài) | 1388 | 1587 |

Nhận xét: mô phỏng + biên bản < 150 ms trên Chrome; đoạn lớn nhất là loadRes(res_main) ~0.4 s (+ dựng MainScene ~0.5 s còn lại).
Trận thử ngắn (fixture mạnh); trận dài 90 s ~5600 bước ước ~0.5 s Chrome. Đã tạm hoãn tối ưu: người dùng chọn cách B (server tính).
Lưu ý đo: Lôi Đài đóng 0h–8h (server giờ +7) nên phải dịch Date.now của mock +9h khi đo.
