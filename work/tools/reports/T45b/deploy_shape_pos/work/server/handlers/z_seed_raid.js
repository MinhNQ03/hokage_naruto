// RAID BOSS screen (MainScene.js RaidTeam / RaidTeamView, ~3369-3600). The screen stores pkg.data
// wholesale, so every reply returns the full state: serverNow, keyCount, rules, bosses, room.
// room: {raidId, code, bossId, hostId, state('waiting'|'simulating'|'replay'), members[{playerId,name,heroId}],
//        rewardPreview, rewardItemId, win, reward, damage}. The fight itself needs a real battle replay
// (RaidReplay -> fightData with bm/maxframetime), which this mock cannot produce, so RaidStart and
// RaidReplay return an error and the room stays in 'waiting' (never enters 'replay').
// The client finds "me" in the room by gamePlayer.id (MainScene.js:3504,3613,3644-3657), which is
// the DB character id (state.currentPlayerId).
const S = require("../state");
const bosses = [
  { id: 1, name: "Dễ", heroId: 17001, tailId: 16101, lineup: "Kaguya + Nhất Vĩ", reward: 20 },
  { id: 2, name: "Thường", heroId: 17001, tailId: 16201, lineup: "Kaguya + Nhị Vĩ", reward: 30 },
  { id: 3, name: "Khó", heroId: 17001, tailId: 16301, lineup: "Kaguya + Tam Vĩ", reward: 40 },
  { id: 4, name: "Ác Mộng", heroId: 17001, tailId: 16401, lineup: "Kaguya + Tứ Vĩ", reward: 60 },
];
const RULES = { rewardItemId: 10210 };
// Keys and the room the player is in belong to the character; room ids are numbered per server.
const forServer = require("../server_store").forServer;
const { E } = require("../errors");
const LIVE = require("../live_state");
const state = () => S.miscGet("raid", () => ({ keyCount: 10, room: null }));
const nextRaidId = () => {
  const s = forServer(global.__server_id);
  s.nextRaidId = (s.nextRaidId || 0) + 1;
  return s.nextRaidId;
};

const bossOf = (id) => bosses.find((b) => b.id === Number(id)) || bosses[0];
// The error carries the full screen state (the client stores the reply wholesale), so the reason must
// be attached after view() is built.
const fail = (err) => Object.assign({ error: err.error }, view());

function view() {
  return { serverNow: Date.now(), keyCount: state().keyCount, rules: RULES, bosses, room: state().room };
}

function newRoom(bossId) {
  const boss = bossOf(bossId);
  return {
    raidId: nextRaidId(),
    code: String(100000 + Math.floor(Math.random() * 900000)),
    bossId: boss.id,
    hostId: S.currentPlayerId(),
    state: "waiting",
    members: [{ playerId: S.currentPlayerId(), name: String(S.attr.team_name || ""), heroId: 0 }],
    // Mốc tạo phòng: live_state.js dùng nó cho hạn tự huỷ (phòng bị bỏ đi sau TTL.RAID_ROOM).
    at: Math.floor(Date.now() / 1000),
    rewardPreview: boss.reward,
    rewardItemId: RULES.rewardItemId,
    win: 0,
    reward: 0,
    damage: 0,
  };
}

module.exports = {
  RaidInfo: () => view(),
  RaidCreate: (params) => {
    // Phòng cũ quá hạn coi như đã bỏ (T3q3): người chơi không bị khoá ở phòng của lần chơi trước.
    LIVE.sweep(S.getState());
    if (state().room) return fail(E.invalid("bạn đang ở trong một phòng Raid — hãy rời phòng trước"));
    if (state().keyCount <= 0) return fail(E.noUses("đánh Raid Boss vì đã hết chìa khoá sắt", false));
    state().room = newRoom(params && params[0]);
    return view();
  },
  RaidJoin: (params) => {
    const code = String((params && params[0]) || "").trim();
    if (state().room && state().room.code === code) return view();
    return fail(E.itemMissing("Phòng Raid có mã này"));
  },
  RaidSelect: (params) => {
    if (!state().room) return fail(E.invalid("bạn chưa vào phòng Raid nào"));
    const me = state().room.members.find((m) => m.playerId === S.currentPlayerId());
    me.heroId = Number(params && params[0]) || 0;
    return view();
  },
  RaidStart: () => {
    if (!state().room) return fail(E.invalid("bạn chưa vào phòng Raid nào"));
    if (state().room.members.some((m) => !m.heroId)) return fail(E.invalid("cả đội cần chọn ninja trước khi bắt đầu"));
    return fail(E.unsupported("đánh Raid Boss"));
  },
  RaidReplay: () => fail(E.unsupported("xem lại trận Raid Boss")),
  RaidLeave: () => {
    state().room = null;
    return view();
  },
};
