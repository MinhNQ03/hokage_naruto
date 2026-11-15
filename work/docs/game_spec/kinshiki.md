# Kinshiki — dữ liệu gốc 1.0.3.74 (J239)

Nguồn: `/home/minhnq03/Downloads/kinshiki_assets/ConfigData_en_1.0.3.74.json`; đối chiếu cả 53 bảng với decoded bằng khóa của từng bảng, gồm khóa ghép. Không sửa ConfigData hoặc cân bằng lại chỉ số.

Hero 11070 có 12 kỹ năng: 21071–21075, 31071–31075, 41071–41072; 17 bậc phẩm. Hero 15319 và các skill/effect bổ sung cùng phiên bản được giữ nguyên số liệu. Bảng `hero_quality` dùng khóa `(hero_id,quality)`, `skill_effect` dùng `(id,index)`, `player_head` dùng `itme_id`, `goods2` dùng `(id,buy_count)`, `chapter_npc` dùng `(chapter_id,difficult,wave,hero_id)`.

`balance_patch.json.rows_add` bổ sung hero 2, skill 19, skill_effect 14, buff_effect 4, hero_quality 18, item 3, player_head 2, task 1, chapter_npc 3, box_drop 18, box 1, goods2 5. Hai `global_var` HERO_LIMIT_6/HERO_LIMIT_OTHER thêm 11070 đúng danh sách gốc qua `rows_update`. Equip 21404 và mảnh 31404 đã có, số liệu không đổi (chỉ khác ngôn ngữ). Goods2 21001 có 5 mức mua 3v3, không bán Kinshiki. Box 81156 được thêm vì drop 126099/126105 tham chiếu; thay đổi thưởng mùa giải hạng 11–20 sang box này không thuộc Kinshiki nên chưa áp.

Đường nhận mảnh có bằng chứng duy nhất trong config: hero.awake_task_ids=17191 → task.chapter_id=77211, box_id=98211 → box_drop 126106–126108. Nhiệm vụ tốn 8 thể lực, trả 30000 vàng, 6×10030, 1×31401 (type 7), 3×21070 (type 6). Ba NPC 10690/10720/10940 có cấp 150, phẩm 11, wave 1, difficult 7; giới hạn đội 11070;11030. UseItem với Hồn Kinshiki 21070 mở hero 11070 bằng đúng sum_soul=10 theo cơ chế ninja hiện hữu.

**Cách phát hành 10 mảnh ban đầu: chưa xác định.** Shop/goods/goods_drop/sign_in/activity và các bảng mới reset/cs_3v3arena_rank_box không có đường cấp 21070. Nhiệm vụ thức tỉnh không chứng minh cách sở hữu tướng lần đầu. Không thêm cửa hàng hoặc sự kiện tự đặt. Test chỉ gieo 7 mảnh làm fixture rồi kiểm 3 mảnh thưởng và tiêu thụ tổng 10.

Dựng lại: `node work/tools/balance/sync_patch.js --kinshiki /home/minhnq03/Downloads/kinshiki_assets [--kinshiki-vi <file-J240>]`. Mặc định bản dịch là `work/server/data/kinshiki_vi.json`; chỉ name/intro/intro2 được ghi đè tại một hàm. J239 nhập file đang có ở clone J240; không tự dịch.

Atlas riêng `hero_head_kinshiki.plist/png` chứa head_11070.jpg/head_11071.jpg. Character 11070/11071, effect_30815/effect_31071 là tệp thật, không thay symlink dùng chung. Hotfix lấy đúng 14 tệp qua whitelist. `Hero.getHeroAwakenIconId` chọn icon+1 khi thức tỉnh; `NumUnit` lấy skeleton/texture theo ID.

Âm thanh: FightDataManager.playSoundEffect (đường phát tại FightDataManager.js:743) yêu cầu `res/soundeffect/<id>.mp3`. Skill_effect Kinshiki dùng 31071–31074; chưa tìm thấy ở các đường tài nguyên chuẩn APK nguồn, không tạo âm thay thế.

Kiểm J239: t239 276 PASS/0 FAIL (sau khi giữ nguyên handlers); baseline aff9fba thiếu tướng đỏ 12 kiểm tra. T158/T206/T45v/T181 xanh. Gói thử 1.0.7.99 dựng từ APK 1.0.7 có đủ 14 tệp mới, không deploy. Click slot39 dừng trước mở màn vì fixture GM từ chối ninja11070 (config admin chưa nhận rows_add); chưa kiểm avatar/animation trực tiếp. Không sửa admin ngoài phạm vi. Regress rộng đã dừng sau lỗi môi trường không liên quan (cổng44722 bị chiếm, thiếu click slot5); không kết luận bộ rộng xanh.
