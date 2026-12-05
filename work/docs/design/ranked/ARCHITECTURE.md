# Đấu Hạng Nhẫn Giả (J462) — Kiến trúc, luồng, quà, mở rộng

Tài liệu để **một người tự sửa / mở rộng** Đấu Hạng. Thiết kế luật chơi: `RANKED_V4.md`. Lịch sử việc: `HANDOFF_J462.md`.
Cách test khi sửa: `RANKED_V4.md` mục "KIỂM THỬ KHI SỬA / MỞ RỘNG / BẢO TRÌ" (tóm tắt ở §8).

## 1. Bản đồ module

```mermaid
flowchart LR
  subgraph Client["client/src/modules/ranked"]
    RV[RankedView.js<br/>màn chính, Cấm–Chọn, loạt, Giải, popup quà]
    LB[baseModel/Player.js<br/>LbReward.CFG khung 911–914]
  end
  subgraph Server["server/"]
    H[handlers/zzz_ranked.js<br/>20 lệnh Ranked*]
    R[ranked.js<br/>mùa · RP · loạt Bo1/3/5 · đối thủ · chốt · quà bậc/mùa]
    C[ranked_cup.js<br/>Giải Thứ 7 · nhánh đấu · dự đoán]
    RW[ranked_rewards.js<br/>BẢNG QUÀ: mặc định + ghi đè admin]
    L[ranked_log.js<br/>[rank] journal + bảng ranked_log 45 ngày]
    F[ranked_logfmt.js<br/>định dạng 1 dòng log — hàm thuần]
    PE[pending_edits.js<br/>rankusd → applyUsd]
    AN[admin_notify.js<br/>ranked_rewards → RW.load true]
    J[(data/ranked.json<br/>số liệu mặc định)]
  end
  subgraph Admin["admin/"]
    AA[api/ranked.js]
    AP[public/ranked.js<br/>trang 'Đấu Hạng']
  end
  DB[(Postgres<br/>ranked_entries · server_state · ranked_log · mails)]
  RV -- WebSocket --> H --> R & C
  R & C --> RW --> J
  R & C --> L --> DB
  R --> PE
  AP --> AA --> RW
  AA -- NOTIFY ninja_admin@schema --> AN --> RW
  AA --> F
  L -. tools/dsh/ranked_trace.sh .-> F
  RW --> DB
```

| Lệnh (client → server) | Làm gì |
|---|---|
| RankedInfo / RankedMeta | trạng thái mùa, bậc, lượt, quà bậc (`tiers[].up/season`), `top_reward`, `rw_names` |
| RankedOpponents / RankedCard / RankedSeal | danh sách đối thủ (thật + Ảnh), thẻ đối thủ, Ấn Phong Thủ |
| RankedDraft / RankedLineup | Cấm–Chọn, đội thủ |
| RankedFight / RankedRevenge / RankedSerQuit | vào ván, phục thù, bỏ loạt |
| RankedBuy / RankedClaim | mua lượt, nhận quà thăng bậc |
| RankedBoard / RankedPeek / RankedHistory / RankedReplay | BXH, xem đội, lịch sử, xem lại |
| RankedCup / RankedCupVote / RankedCupReplay / RankedCupDev | Giải Thứ 7, dự đoán, xem lại, (dev) |

## 2. Một loạt trận (Bo1/Bo3/Bo5)

```mermaid
sequenceDiagram
  participant P as Người chơi
  participant S as ranked.js
  participant E as engine (simJob)
  participant DB as ranked_entries
  P->>S: RankedFight(foe, đội, cấm)
  S->>S: gate(): lượt, khoá nghỉ, chống bấm đúp, cùng đối thủ/ngày
  S->>S: start → log "start" (seed, đội, lực) — trừ lượt ở ván 1
  S->>E: mô phỏng ván (seed cố định ⇒ xem lại y hệt)
  E-->>S: thắng/thua (+ biên bản)
  S->>S: log "game"; loạt chưa xong ⇒ serView trả tỉ số, tướng bị khoá nghỉ
  alt hết loạt
    S->>S: settle(): Elo × gainMul × truy nã ⇒ RP công + RP thủ (trần ngày)
    S->>DB: lưu entry hai bên (barrier, một lần/loạt)
    S->>S: log "settle"
  end
  Note over S: engine lỗi ⇒ refund (trả lượt) · treo quá hạn ⇒ ttl/sweep chốt thua · địch rời ⇒ foegone
```

Bất biến (fuzz kiểm, `t462_ranked_fuzz.js`): RP không âm; một loạt chốt đúng một lần; lượt = daily + mua − dùng + hoàn; không ai nhận quà bậc hai lần trong một mùa.

## 3. Mùa và quà

```mermaid
flowchart TD
  A[Chạm bậc mới trong mùa] -->|RankedClaim| B{đã nhận bậc này mùa này?}
  B -- có --> X[từ chối]
  B -- chưa --> C[RW.up tier]
  C --> D[splitUsd]
  D -->|vật phẩm / ngọc / khung| G[S.grantActive ngay<br/>ngọc→misc.secrets · khung 9xx→framesOwned]
  D -->|type 99 cent| U[applyUsd key u+mùa+bậc<br/>một lần / khoá]
  T[tick: hết mùa] --> R[rollover → payout mỗi người]
  R --> M{≥ season_min_fights loạt?}
  M -- không --> N[thư không quà]
  M -- có --> Q[RW.season bậc + topOf hạng liên server<br/>nếu đạt min_tier]
  Q --> D2[RW.splitMail]
  D2 -->|vật phẩm / ngọc| ML[thư mùa]
  D2 -->|cent không phải bot + KHUNG ĐỘNG| PU[grantUsd → pending_edits rankusd {cents, dyn}<br/>→ applyUsd: cộng ví + mở framesOwned, một lần/khoá]
  CUP[Giải Thứ 7 chốt] --> QM[queueMail RW.prize / RW.vote] --> SQ[sendQueue: splitMail → grantUsd + thư]
```

**Vì sao ví $ và KHUNG ĐỘNG không đi thư:** khung động (901–999) không có trong `ConfigData.item` ⇒ `MailReward.js` đọc `Config.item[id].icon_id` sẽ lỗi màn thư (mọi máy, kể cả chưa nhận gói nóng) — `RW.splitMail` tách ra, mở thẳng qua `pending_edits` (`dyn`), thư ghi "Đã mở vĩnh viễn: …" (unit kiểm). Còn ví $: thư chỉ chứa vật phẩm của bảng ActiveItem. $ là số dư ví, phải cộng vào state người chơi. `pending_edits` áp vào lần nạp state kế tiếp. Mỗi lần có khoá riêng (`s<mùa>`, `u<mùa>_<bậc>`, kind của Giải), lưu ở `misc.rankedUsd`, nên chạy lại `tick` hay gửi trùng cũng không cộng hai lần. Bot (`accounts.is_bot`) không bao giờ nhận $.

### 3.1 Một dòng quà
`[type, id, amount]` theo **bảng ActiveItem** (`S.grantActive`, KHÔNG phải mã box/task — xem ghi nhớ "3 bảng mã quà"):

| type | nghĩa | id | ví dụ |
|---|---|---|---|
| 1 | vật phẩm (`ConfigData.item`); 901–999 = khung động (mở vĩnh viễn) | item id | `[1,10040,5]` Mật Quyển ×5 · `[1,911,1]` khung |
| 2 | trang bị / ngọc / bí kíp (`ConfigData.equip`) | equip id | `[2,40110,1]` Lục ngọc lv10 |
| 3 | vàng | 0 | `[3,0,300000]` |
| 4 | kim cương | 0 | (không dùng — KC đã lạm phát) |
| 99 | ví $ (CENT) | 0 | `[99,0,10000]` = $100 |

### 3.2 Bảng quà mặc định và lý do (số liệu prod 05/12, 26 người hoạt động lv≥30)

| Thứ | Prod đang có | Kết luận |
|---|---|---|
| KC | trung vị S1 80k · S2 860k (p90 509 triệu) · S3 320k | vô giá trị ⇒ bỏ khỏi quà |
| Vàng | rất nhiều | chỉ để lót ở bậc thấp |
| Mật Quyển 10040 | trung vị 48 | khan ⇒ xương sống quà |
| Chìa sắt / bạc / vàng | 20 / 169 / 258 | chìa vàng dùng để rèn ngọc lv10 ⇒ có giá |
| Ngọc lv9 / lv10 | lv9 ~50 viên/người (12 người); lv10 chỉ 2–4 người | lv9/lv10 = quà đỉnh |
| Đồ tím/cam | hàng trăm | không hấp dẫn ⇒ không dùng |
| Ví $ | người chơi mua thẻ 3102–3106, gói 3008 | quà top thật sự hấp dẫn, có trần |

Chi phí $ một mùa 21 ngày: top khoảng $355 (100+70+50+2×30+5×15), Giải khoảng $30/tuần ⇒ khoảng $90 (≈ $630/tháng, <1% ví người chơi tiêu). Trần một dòng là $500 (validate) để chặn gõ nhầm số 0. Muốn giảm thì sửa ở admin, không cần phát bản.

## 4. Sửa quà từ admin (không cần deploy)

```mermaid
sequenceDiagram
  participant GM as GM (trang Đấu Hạng)
  participant A as admin/api/ranked.js
  participant RW as ranked_rewards.js
  participant DB as server_state(0,'rankedRewards')
  participant G as game server
  GM->>A: POST /api/ranked/rewards {value, reason}
  A->>RW: validate (id tồn tại, số lượng, ≤12 dòng, hạng không trùng, dự đoán không $)
  A->>DB: UPSERT + audit "ranked.rewards.save"
  A->>G: NOTIFY ninja_admin@schema {type:"ranked_rewards"}
  G->>RW: load(true) — áp ngay; quên NOTIFY thì cache 60 s cũng tự nạp
```

- Ghi đè **theo phần** (`up`, `season`, `top`, `prize`, `vote`, `win_gold`, `lose_gold`). Phần không ghi đè dùng `ranked.json`. "Về mặc định" xoá toàn bộ ghi đè.
- Bản ghi đè hỏng (sửa tay DB) bị bỏ cả bản kèm log `[ranked_rewards]`, nên dữ liệu sai không bao giờ tới đường phát quà.
- Tab **Nhật ký người chơi**: nhập ID, đọc mọi sự kiện 45 ngày (VÀO VÁN → KẾT QUẢ → CHỐT RP, HOÀN, BỎ KẾT QUẢ, quà, ví $), kèm tóm tắt RP. Dùng để xử khiếu nại. Tab BXH bấm tên để mở nhật ký.
- Quyền: xem = viewer, ghi = gm, lý do ≥ 3 ký tự, mọi lần ghi vào nhật ký admin.

## 5. Khung động 911–914

| id | tên | nhận khi |
|---|---|---|
| 911 | Khung Truyền Thuyết | lên Truyền Thuyết / cuối mùa Truyền Thuyết |
| 912 | Khung Kage Đấu Hạng | cuối mùa bậc Kage |
| 913 | Khung Đệ Nhất Nhẫn Giả | top 1 liên server |
| 914 | Khung Vô Địch Giải Tuần | vô địch Giải Thứ 7 |

Art = GIF Gemini (`~/Pictures/ranked_gemini/khung_<id>_*.gif`, prompt `GEMINI_FRAMES.md`) ⇒ dựng bằng `tools/ranked/frames_gemini.py` (venv master: `…/master/work/venv/bin/python -I tools/ranked/frames_gemini.py --gif <thư mục xem trước>`): tách nền magenta (tông `warm`/`cool` cho khói đỏ/băng xanh), khoá tâm lỗ, chèn hình hoà trộn ×2 (9 → 18 hình), co lỗ 100 px, sheet PNG 256 màu (~400 KB, như khung 905). `frames_ranked.py` = bản vẽ tạm bằng code (không dùng nữa). Kết quả là `client/res/lb_reward/lb_fx_<id>.{png,plist}` và dòng CFG in ra để dán vào `LbReward.CFG` (`client/src/baseModel/Player.js`). Tên server đặt ở `server/lb_ids.js`. Muốn art đẹp hơn thì dùng prompt trong `GEMINI_FRAMES.md`.

**Thêm một khung mới:** thêm 1 dòng `SPEC` → chạy script → dán CFG → thêm tên vào `lb_ids.js` → dùng `[1,<id>,1]` trong bảng quà (admin hoặc ranked.json). Gói nóng phải mang theo png + plist + Player.js.

## 6. Nhật ký và truy vết

- Mỗi sự kiện là một dòng `[rank] {json}` trong journal và một dòng trong bảng `ranked_log(t,pid,ev,d)` (giữ 45 ngày).
- Có thể đọc bằng: `tools/dsh/ranked_trace.sh <pid>` (dòng lệnh, VPS) hoặc admin tab Nhật ký. Cả hai dùng chung `server/ranked_logfmt.js`.
- **Thêm sự kiện mới:** `L.log("ev", {...})` ở server, rồi thêm một `case` trong `ranked_logfmt.cells()`. Nếu sự kiện dính người thứ hai thì sửa thêm `involves()`.

## 7. Hướng dẫn mở rộng (làm gì ⇒ sửa đâu ⇒ test gì)

| Muốn | Sửa | Test |
|---|---|---|
| Đổi số quà | admin trang Đấu Hạng (prod), hoặc `ranked.json` (mặc định cho bản sau) | unit 61 + flow 8e–8j |
| Thêm loại quà mới (vd. thể lực) | `ranked_rewards.js` `TYPES` + `AMOUNT_MAX` + `nameOf`; nơi phát (`addItems`); client `rewardText` | unit: validate + claim |
| Thêm bậc | `ranked.json tiers[]` (`up/season` phải đủ số bậc, validate kiểm); huy hiệu `client/res/ranked/crest_N.png` | unit + fuzz |
| Đổi luật RP | `ranked.js` `winGain/lossCost/gainMul/settle` + `ranked.json elo/bounty` | fuzz (bất biến) + `--full` |
| Thêm mốc top | admin tab Top (`rank`, `min_tier`, quà) | unit topOf |
| Thêm vòng Giải | `ranked.json cup.rounds/place_name/prize` + `PLACES` trong `ranked_rewards.js` | flow Giải + web D* |
| Thêm sự kiện log | §6 | `ranked_trace.sh` trên mock |
| Thêm màn/nút client | `RankedView.js` (tọa độ test ở bảng `XY` của `j462_ranked_web.js`) | web 31 bước |

## 8. Test nhanh

```bash
bash tools/tests/t462_all.sh               # unit + flow + fuzz + load + perf  (--full = fuzz dài + perf 3000; --only unit,flow)
node tools/click/scenarios/j462_ranked_web.js --slot 7   # bấm thật trên web (cần: bash tools/click/env.sh up 7)
```
Báo cáo ghi vào `tools/reports/t462/<giờ>/`. Không chạy hai bộ t462 song song vì chúng dùng chung schema slot.
