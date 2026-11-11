# Bản đồ chỉ số ninja — đổi chỉ số / thêm cơ chế phải chạm những đâu

Mục đích: mỗi lần thêm nguồn chỉ số (duyên, hệ số cân bằng, bí truyền…) hay đổi công thức, biết NGAY phải sửa/kiểm chỗ nào, không sót.
Kiểm bằng code: `work/tools/tests/t_stat_paths.js` (lệnh gọi mới không có trong danh sách dưới ⇒ ĐỎ).

## 1. Chuỗi tính (server)
`newHero` → `refreshStats(h)` (state.js ~231: hero_quality + equip + ba_men; GHI vào bản ghi, KHÔNG có nguồn theo chủ)
→ `withFriendship(view, owner)` (state.js:141, cộng vào BẢN SAO theo đúng chủ — mọi nguồn "theo chủ" mới đặt CẠNH hàm này)
→ `tfSelected(...)` (hero_snapshot.js:199 / state.js:66: chọn trường gửi client).
Luật: `snapshotTeam(recs, x, null)` CHỈ cho thẻ đội thủ ĐÃ LƯU (đã cộng duyên lúc lưu bằng owner — cộng lại = 2 lần) hoặc NPC; dựng từ state sống PHẢI truyền owner (t_stat_paths SHORT_OK đếm các chỗ null).
Luật: bản ghi DB = chỉ số gốc; phần theo chủ (duyên, VIP, hệ số) chỉ ở bản sao đầu ra. NPC không bao giờ có phần theo chủ.

## 2. Đầu ra (mỗi chỗ là một đường người chơi thấy/đánh)
| Đầu ra | Chỗ | Chủ |
|---|---|---|
| Push Hero của mình | state.js:158 pushHero, state.js:515 syncFriendship | current |
| Lệnh GetHeros/Hero (z_seed_heroes.js heroView) | z_seed_heroes.js heroView | current |
| Push Hero khi bận/rảnh đổi (zz_modes.js pushHeroBusy) | zz_modes.js:404 | current |
| Toàn bộ state lúc đăng nhập | index.js:574 sendFullState | current |
| Đội PvP người chơi (đấu trường, Lôi Đài, liên server, boss LSV, đấu trường giới hạn) | `snapshotTeam(recs, secrets, owner)` hero_snapshot.js:239 ← zz_arena.js:64,141,334 · dark_arena.js:332,376,382,525,526,808 · cross_arena.js:200,260,269,640 · cs_boss.js:281 · limited_arena.js:322 | chủ đội (DB) |
| Lính thuê bang | zzz_guild_hires.js:31-32,111 | người phái |
| NPC (tháp, đội thủ NPC, boss) | npcHeroQ: arena_ladder.js:291 · cs_boss.js:183 · dark_arena.js:204 | KHÔNG có |
| Lưu DB | db/persist.js:57,75,254 heroSnapshot · db/characters.js:70 | chỉ gốc |
| Engine trận | server/battle/vendor (bản sao client BattleActionGenerater) | đọc chỉ số đã truyền vào |

## 3. Phía client (chỗ dễ sót nhất)
- Màn thông tin ninja / màn Duyên tự tính từ ConfigData ⇒ thêm nguồn chỉ số ở server mà không hotfix màn đó = con số hiển thị lệch chỉ số thật.
- PvE đánh local dùng chỉ số push; PvP dùng kết quả server.
- Engine client và server/battle/vendor phải đổi CÙNG lúc (máy cũ không nhận hotfix ⇒ lệch trận). Từ 1.0.6 bỏ hỗ trợ 1.0.1–1.0.4.
- ConfigData / Config*.js / ngôn ngữ: chỉ đổi qua gói mới.

## 4. Checklist khi thêm nguồn chỉ số / đổi cơ chế
1. Đặt phần theo chủ cạnh `withFriendship` (bản sao), không ghi DB, không cho NPC.
2. Chạy `t_stat_paths` + `t163_friendship` + `t15e_hero_persist` + `t45_engine_node` (golden) + `t28b_arena_power`.
3. Client hiển thị: màn ninja, màn đội hình, lực chiến đối thủ — cần hotfix không?
4. Cân bằng: `node work/tools/balance/sim.js` — đội gốc giữ tướng mạnh nhất, thay slot khác (bài học Baryon 11/11), N ≥ 200 (sai số ±3,5 điểm), so trước/sau.
5. Đổi công thức trận: sửa cả client + vendor, chạy t45 + sim.
