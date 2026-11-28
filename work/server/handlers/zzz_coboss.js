// T279a — Huyết Nguyệt Thảo Phạt (boss đội, luật work/tools/reports/T279_coboss_design.md mục 3-4).
// Toàn bộ luật nằm ở work/server/coboss.js (hàm thuần, test được); file này CHỈ nối tên lệnh.
//  · CoBossInfo    []                     → {now, lv, open_lv, turns{left,help}, week{boss,heroes,bonus_pct,endsAt,key},
//                                            diffs[{id,unlocked,hp_mul,atk_mul,reward}], room|null,
//                                            invites[{code,from{pid,name},boss,diff,expireAt}], lastBattle|null, rules}
//  · CoBossList    [diff]                 → {rooms[{code,diff,open,state,host,host_name,members,quota,slots,version}], now}
//  · CoBossCreate  [diff, public 0/1]     → {room}
//  · CoBossJoin    [code]                 → {room}          (push CoBossRoom cho cả phòng)
//  · CoBossQuick   [diff]                 → {room}          (vào phòng công khai còn chỗ, không có thì lập phòng)
//  · CoBossSelect  [heroIds…]             → {room}          (kiểm ô / trùng trong phòng / ninja đang bận)
//  · CoBossReady   [0/1, roomVersion]     → {room}          (version cũ ⇒ từ chối, client bỏ snapshot cũ)
//  · CoBossSetDiff [diff]                 → {room}          (chủ phòng, chỉ độ khó đã MỞ theo người)
//  · CoBossLeave   []                     → {room|null}     (chủ rời ⇒ chuyển chủ; người cuối rời ⇒ giải tán)
//  · CoBossKick    [pid]                  → {room}          (chỉ chủ phòng)
//  · CoBossInvite  ['guild'|'friend', pid?] → {sent, code, expireAt}  (push CoBossInvited; 'friend' bị từ chối —
//                                            game này KHÔNG có danh sách bạn bè, xem work/docs/game_spec/ban_be.md)
//  · CoBossDecline [code]                 → {ok}
//  · CoBossStart   [requestId]            → {battle{battleId,playAt,fightData,diff}} + push CoBossBattle/CoBossResult
//  · CoBossResult  [battleId?]            → {battleId,diff,at,win,ms,bossHpPct,bossName,rows[…],rewards,self}
//  · CoBossRank    [week 0|-1]            → {week,key,closesAt,rows,total,self,bands}
"use strict";
const CB = require("../coboss");

const TUNE = require("../tunables");
const { E } = require("../errors");
// J324 — công tắc phát hành: coboss.enabled = 0 (mặc định) ⇒ từ chối mọi lệnh CoBoss*, CoBossInfo báo closed.
const isOpen = () => Number(TUNE.get("coboss.enabled")) === 1;
const guard = (fn, closedReply) => (...a) => (isOpen() ? fn(...a) : (closedReply ? closedReply() : E.invalidMsg("Huyết Nguyệt Thảo Phạt chưa mở")));

const handlers = {
  CoBossInfo: () => CB.info(),
  CoBossList: (params = []) => CB.list(params),
  CoBossCreate: (params = []) => CB.create(params),
  CoBossJoin: (params = []) => CB.join(params),
  CoBossQuick: (params = []) => CB.quick(params),
  CoBossSelect: (params = []) => CB.select(params),
  CoBossReady: (params = []) => CB.ready(params),
  CoBossAutoReady: (params = []) => CB.autoReady(params),   // J430: [0/1] tự sẵn sàng sau mỗi trận
  CoBossSetDiff: (params = []) => CB.setDiff(params),
  CoBossLeave: () => CB.leave(),
  CoBossKick: (params = []) => CB.kick(params),
  CoBossInvite: (params = []) => CB.invite(params),
  CoBossDecline: (params = []) => CB.decline(params),
  CoBossResult: (params = []) => CB.result(params),
  CoBossRank: (params = []) => CB.rank(params),
  CoBossStart: (params = []) => CB.start(params),
};
const out = {};
for (const k of Object.keys(handlers)) {
  out[k] = guard(handlers[k], k === "CoBossInfo" ? () => ({ closed: 1, enabled: 0 }) : null);
}
module.exports = out;
