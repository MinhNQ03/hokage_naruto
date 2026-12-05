// Bang hội (Guild) — toàn bộ lệnh client gửi cho màn Bang Hội (modules/union/*, modules/war/*).
//
// Loại lỗi (NGUYÊN TẮC SỐ 1, work/tools/dsh/LESSONS.md): "bấm nút mà không có gì xảy ra / danh sách
// luôn rỗng / báo thành công mà không lưu" — trước T11d các lệnh này trả `{}` hoặc "chưa có trong bản
// test local", nên không tạo được bang, không xin vào được, không lễ bái được, HUD tài nguyên hiện
// "[object Object]" (danh sách thật: bug #81-#86 ở work/tools/bugs.md).
//
// State CHUNG của server (danh sách bang, thành viên, đơn xin, quỹ/exp, tài nguyên, trạng thái bang
// chiến) nằm ở `guild_store.js` (server_store theo server_id + lưu Postgres); state theo NHÂN VẬT
// (cống hiến, lượt quyên góp/lễ bái trong ngày) nằm trong S.misc.guild — xem module đó.
//
// Luật + chỗ client đọc từng lệnh: work/docs/game_spec/bang_hoi.md.
// #142: đồng hồ server là giờ VN (VPS chạy UTC) — pin TZ trước mọi phép đọc giờ.
require("../vn_time");
const S = require("../state");
const { E } = require("../errors");
const G = require("../guild_store");

const NOW = () => Math.floor(Date.now() / 1000);
const save = () => G.save();
const growthError = (g, err) => Object.assign(G.growthView(g), { error: err.error });

// Trả lỗi nếu người đang chơi chưa ở trong bang / thiếu quyền (mọi lệnh cần bang đều đi qua đây).
function needEntry() {
  const entry = G.myEntry();
  if (!entry) return { error: E.guildNotIn() };
  G.refreshMe(entry.guild);
  return { entry };
}
const isBoss = (m) => Number(m && m.role) === G.ROLE.BOSS;
const isElder = (m) => Number(m && m.role) === G.ROLE.ELDER;
const canManage = (m) => isBoss(m) || isElder(m);
// Trả lỗi (E.guildRole) khi người đang chơi không có quyền quản lý bang.
function needManager(entry) {
  if (!canManage(entry.member)) return { error: E.guildRole() };
  return {};
}

// ---------------------------------------------------------------------------------------------
// Bang hội của tôi: group + playerGroup. Chưa có bang ⇒ `group: null, playerGroup: null` (UnionView.js
// :46 kiểm `if (this._data.playerGroup)` — object rỗng là truthy nên vào nhầm màn "đã có bang", #80).
// ---------------------------------------------------------------------------------------------
function playerGroupInfo() {
  const entry = G.myEntry();
  if (!entry) return { group: null, playerGroup: null };
  return { group: G.view(entry.guild), playerGroup: { group_id: entry.guild.id, role: entry.member.role } };
}

module.exports = {
  PlayerGroupInfo: playerGroupInfo,

  // Thành viên của bang: player_id, role, team_lv, team_name, icon, last_signin_time
  // (UnionMemberItemRender.js:21-49, LastOnlineItemRender.js:26-54). Không ở trong bang ⇒ rỗng.

  GroupMembers: (params = []) => {
    const entry = G.myEntry();
    const id = Number(params && params[0]);
    if (!entry || id !== entry.guild.id) return { members: [] };
    return { members: G.memberViews(entry.guild) };
  },

  // Tab "Gia nhập Bang Hội": danh sách bang HIỆN CÓ (JoinUnionView.js:20-63) + đơn tôi đã xin
  // (`logs[].group_id`, JoinUnionItemRender.js:60-79 đổi nút thành "Hủy mời").

  BestMatchGroups: () => ({ groups: G.list().map((g) => G.view(g)), logs: G.appliedGroups(S.currentPlayerId()) }),

  // Tab "Tìm Bang Hội": tìm theo số hiệu bang (FindUnionView.js:45-74). Không thấy ⇒ groups rỗng.

  SearchGroup: (params = []) => {
    const id = Number(params && params[0]);
    const g = id > 0 ? G.guildById(id) : null;
    return { groups: g ? [G.view(g)] : [], logs: G.appliedGroups(S.currentPlayerId()) };
  },

  // Tạo bang: cần cấp đội >= GROUP_OPEN_LV = 30 và CREATE_GROUP_STONE = 1000 kim cương
  // (MainScene.js:2460, CreateUnionView.js:49,91, global_var). Tên tối đa 8 ký tự (Cache.js:186).

  CreateGroup: (params = []) => {
    const name = String((params && params[0]) === undefined || params[0] === null ? "" : params[0]).trim();
    const icon = Number((params && params[1]) || 0);
    if (G.myEntry()) return E.guildAlready();
    const openLv = G.OPEN_LV();
    if ((Number(S.attr.team_lv) || 1) < openLv) return E.guildLevel(openLv);
    if (!name || name.length > G.NAME_MAX) return E.guildNameInvalid();
    if (G.nameTaken(name)) return E.guildNameTaken();
    const cost = G.CREATE_STONE();
    const paid = S.charge(2, cost);
    if (paid) return paid;
    G.create(name, icon);
    save();
    return {};
  },

  // Xin vào bang: join_type 1 = chờ duyệt, 2 = vào ngay, 3 = không cho vào (UnionConst.js:26-28;
  // JoinUnionItemRender.js:88-120). Kiểm cấp đội tối thiểu + sức chứa trước khi nhận đơn.

  ApplyGroup: (params = []) => {
    const id = Number(params && params[0]);
    const me = S.currentPlayerId();
    if (G.myEntry()) return E.guildAlready();
    const g = G.guildById(id);
    if (!g) return E.guildMissing();
    if (Number(g.join_type) === G.JOIN.CLOSED) return E.guildClosed();
    const need = Number(g.min_lv) || G.MIN_LV.DEFAULT;
    if ((Number(S.attr.team_lv) || 1) < need) return E.guildMinLevel(need);
    if (G.size(g) >= Number(g.capacity || G.CAPACITY)) return E.guildFull();
    if (Number(g.join_type) === G.JOIN.FREE) {
      G.join(g, me, G.ROLE.NORMAL);
      G.addLog(g, G.LOG.APPLY_SUCCESS, [G.snapshot(me) ? G.snapshot(me).name : ""]);
    } else {
      G.apply(g, me);
    }
    save();
    return {};
  },

  CancelApplyGroup: (params = []) => {
    const id = Number(params && params[0]);
    const g = G.guildById(id);
    const me = S.currentPlayerId();
    if (!g || !g.applies[me]) return E.invalid("Bạn chưa xin vào bang hội này");
    G.cancelApply(g, me);
    save();
    return {};
  },

  // Danh sách đơn xin vào (UnionManageView.js:59-75 → InitiationApplyView). Chỉ quản lý bang xem được.

  GroupApplyLogList: (params = []) => {
    const entry = G.myEntry();
    const id = Number(params && params[0]);
    if (!entry || id !== entry.guild.id || !canManage(entry.member)) return { logs: [] };
    return { logs: G.applyLogs(entry.guild) };
  },

  // Duyệt / từ chối đơn: [player_id, 1 duyệt / 0 từ chối] (InitiationApplyItemRender.js:40-72).
  // Duyệt ⇒ thành viên thường (role 4), xoá đơn, ghi nhật ký; bang đầy thì báo rõ, đơn vẫn còn.

  AduitGroupApplyLog: (params = []) => {
    const need = needEntry();
    if (need.error) return need.error;
    const denied = needManager(need.entry);
    if (denied.error) return denied.error;
    const g = need.entry.guild;
    const target = Number((params && params[0]) || 0);
    const approve = Number((params && params[1]) || 0) === 1;
    const application = g.applies[target];
    if (!application) return E.guildApplyMissing();
    // T175: người xin đã vào bang khác (đơn cũ còn sót trước bản vá) ⇒ huỷ đơn, không cho vào bang thứ hai.
    if (approve && G.entryOf(target)) {
      G.cancelApply(g, target);
      save();
      return E.invalidMsg("Người chơi này đã vào bang khác — đơn xin đã được huỷ");
    }
    if (approve) {
      if (G.size(g) >= Number(g.capacity || G.CAPACITY)) return E.guildFull();
      G.join(g, target, G.ROLE.NORMAL, application);
      const actor = G.snapshot(S.currentPlayerId());
      G.addLog(g, G.LOG.JOIN_GROUP, [actor ? actor.name : "", application.player_name]);
      G.addLog(g, G.LOG.APPLY_SUCCESS, [application.player_name]);
    } else {
      G.cancelApply(g, target);
    }
    save();
    return { logs: G.applyLogs(g) };
  },

  // Rời bang (tự rời) / đá thành viên / giải tán bang.
  // UnionManageView.js:178-200: chủ bang gửi ExitGroup [gamePlayer.id] ⇒ giải tán bang.
  // ManageLookPopup.js:262-274: đá người khác (ExitGroup [player_id]).

  ExitGroup: (params = []) => {
    const need = needEntry();
    if (need.error) return need.error;
    const g = need.entry.guild;
    const me = S.currentPlayerId();
    const target = Number((params && params[0]) || me);
    if (target === me) {
      if (isBoss(need.entry.member)) {
        G.dissolve(g);
      } else {
        G.leave(g, me);
        G.addLog(g, G.LOG.EXIT_BY_SELF, [G.snapshot(me) ? G.snapshot(me).name : ""]);
      }
      save();
      return {};
    }
    const denied = needManager(need.entry);
    if (denied.error) return denied.error;
    const victim = g.members[target];
    if (!victim) return E.guildMemberMissing();
    if (isBoss(victim) || (isElder(need.entry.member) && isElder(victim))) {
      return E.guildRole();
    }
    const actor = G.snapshot(me);
    G.leave(g, target);
    G.addLog(g, G.LOG.EXIT_BY_OTHER, [actor ? actor.name : "", victim.name || ""]);
    save();
    return {};
  },

  // Đổi thông báo bang (AlterNoticeView.js:63): Chủ Bang / Trưởng Lão.

  SetGroupNotice: (params = []) => {
    const need = needEntry();
    if (need.error) return need.error;
    const denied = needManager(need.entry);
    if (denied.error) return denied.error;
    const text = String((params && params[0]) === undefined || params[0] === null ? "" : params[0]).trim().slice(0, 60);
    need.entry.guild.notice = text;
    const actor = G.snapshot(S.currentPlayerId());
    G.addLog(need.entry.guild, G.LOG.CHANGE_NOTICE, [need.entry.member.role, actor ? actor.name : ""]);
    save();
    return {};
  },

  // Phân quyền: SetGroupRole [player_id, 2 trưởng lão / 3 Anbu / 4 thường] (ManageLookPopup.js:160-260).

  SetGroupRole: (params = []) => {
    const need = needEntry();
    if (need.error) return need.error;
    const g = need.entry.guild;
    if (!isBoss(need.entry.member)) return E.guildRole();
    const target = Number((params && params[0]) || 0);
    const role = Number((params && params[1]) || 0);
    const victim = g.members[target];
    if (!victim) return E.guildMemberMissing();
    if (target === S.currentPlayerId() || isBoss(victim)) return E.guildRole();
    if ([G.ROLE.ELDER, G.ROLE.DARK, G.ROLE.NORMAL].indexOf(role) < 0) return E.invalid("Chức vụ phải là 2, 3 hoặc 4");
    const oldRole = Number(victim.role) || G.ROLE.NORMAL;
    victim.role = role;
    const actor = G.snapshot(S.currentPlayerId());
    G.addLog(g, G.LOG.ROLE_CHANGE, [oldRole, actor ? actor.name : "", victim.name || "", role]);
    save();
    return {};
  },

  // Nhường ngôi Chủ Bang (ManageLookPopup.js:200-230): chỉ Chủ Bang, chỉ cho Trưởng Lão.

  TransferBoss: (params = []) => {
    const need = needEntry();
    if (need.error) return need.error;
    const g = need.entry.guild;
    if (!isBoss(need.entry.member)) return E.guildRole();
    const target = Number((params && params[0]) || 0);
    const victim = g.members[target];
    if (!victim) return E.guildMemberMissing();
    if (target === S.currentPlayerId()) return E.guildRole();
    if (!isElder(victim)) return E.invalid("Chỉ có thể nhường ngôi Chủ Bang cho Trưởng Lão");
    victim.role = G.ROLE.BOSS;
    need.entry.member.role = G.ROLE.NORMAL;
    const actor = G.snapshot(S.currentPlayerId());
    G.addLog(g, G.LOG.TRANSFER, [actor ? actor.name : "", victim.name || ""]);
    save();
    return {};
  },

  // Kế thừa bang (ExtendGroupBoss): Trưởng Lão thay Chủ Bang khi chủ bang không online
  // >= GROUP_BOSS_EXTEND_DAY = 15 ngày (UnionManageView.js:156-175, UnionManageView_onlyinherit).

  ExtendGroupBoss: () => {
    const need = needEntry();
    if (need.error) return need.error;
    const g = need.entry.guild;
    if (!isElder(need.entry.member)) return E.guildRole();
    const bossId = Object.keys(g.members).find((key) => isBoss(g.members[key]));
    const boss = bossId ? g.members[bossId] : null;
    if (!boss) return E.guildMemberMissing();
    const days = Number(S.GV.GROUP_BOSS_EXTEND_DAY) || 15;
    const last = Number(boss.last_online) || 0;
    if (last && NOW() - last < days * 86400) return E.guildExtendWait(days);
    boss.role = G.ROLE.NORMAL;
    need.entry.member.role = G.ROLE.BOSS;
    const actor = G.snapshot(S.currentPlayerId());
    G.addLog(g, G.LOG.TRANSFER, [actor ? actor.name : "", boss.name || ""]);
    save();
    return {};
  },

  // Thiết lập bang [icon, join_type, min_lv] (SetUnionView.js:129-143): lưu THẬT (bug #84),
  // chỉ Chủ Bang (UnionManageView.js:133-138 chặn trước ở client).

  GroupSetting: (params = []) => {
    const need = needEntry();
    if (need.error) return need.error;
    const g = need.entry.guild;
    if (!isBoss(need.entry.member)) return E.guildRole();
    const icon = Number((params && params[0]) || 0);
    const joinType = Number((params && params[1]) || 0);
    const minLv = Number((params && params[2]) || 0);
    if ([G.JOIN.CONFIRM, G.JOIN.FREE, G.JOIN.CLOSED].indexOf(joinType) < 0) return E.guildSettingType();
    if (!(minLv >= G.MIN_LV.MIN && minLv <= G.MIN_LV.MAX)) return E.guildSettingMinLv();
    const oldType = Number(g.join_type);
    const oldMin = Number(g.min_lv);
    if (icon > 0) g.icon = icon;
    g.join_type = joinType;
    g.min_lv = minLv;
    const actor = G.snapshot(S.currentPlayerId());
    if (minLv !== oldMin) G.addLog(g, G.LOG.CHANGE_MIN_LV, [actor ? actor.name : "", minLv]);
    if (joinType !== oldType) G.addLog(g, G.LOG.CHANGE_JOIN_TYPE, [actor ? actor.name : "", joinType]);
    save();
    return {};
  },

  // Nhật ký bang (UnionView.js:226-232, 394-408): client ghép câu từ msg_type + params.

  GroupEventLogs: () => {
    const entry = G.myEntry();
    return { logs: entry ? entry.guild.logs.slice().reverse() : [] };
  },

  // Màn thông tin bang của bang chiến (UnionWarView.js:325-355 đọc data.group.last_*) ⇒ cần bang.

  GetGroupInfo: () => {
    const need = needEntry();
    if (need.error) return need.error;
    return { group: G.view(need.entry.guild) };
  },

  // HUD tài nguyên bang (UnionWarView.js:307-313 `cc.formatStr(..., this._resource)`; phép so
  // `resource < GROUP_FIGHT_RESOURCE` của CrossUnionWarView.js:498). Trả SỐ, không phải object
  // (bug #85: `{}` ⇒ HUD hiện "[object Object]" và phép so thành NaN nên qua được điều kiện).

  GetGroupResource: () => {
    const entry = G.myEntry();
    return { resource: entry ? Number(entry.guild.resources) || 0 : 0 };
  },

  // Đã khiêu chiến chưa (WarConst.STATUS_WAR_NONE = 0 / STATUS_WAR_YET = 1).

  GroupStatus: () => {
    const entry = G.myEntry();
    return { status: entry && Number(entry.guild.war_status) === 1 ? 1 : 0, cs_status: 0 };
  },

  // Giai đoạn bang chiến: LUÔN trong 1..5 (WarConst.js:10-15). Trước đây trả 0 ⇒
  // `_warTimeStatus != GROUP_FIGHT_STATUS_FREE` nên nút "Tham chiến" báo "Đã bỏ mất thời gian tham
  // chiến" và không bao giờ gửi Registration (bug #86).

  GroupFightStatus: () => {
    const entry = G.myEntry();
    return G.warPhase(entry ? entry.guild : null, NOW());
  },

  // Không ghép được phải trả null: UnionWarView kiểm !data.data để hiện thư bồi thường.
  OpponentInfo: () => {
    const entry = G.myEntry();
    const g = entry && entry.guild;
    if (!g || Number(g.war_status) !== 1 || G.warPhase(g, NOW()).status < 3) return null;
    const other = G.guildById(g.opponent_id);
    if (!other) return null;
    const members = Object.entries(other.members);
    const leader = members.find(([, m]) => isBoss(m));
    const leaderInfo = leader && G.snapshot(Number(leader[0]));
    return { group: { id: other.id, name: other.name, level: other.level,
      member_count: G.size(other),
      power: members.reduce((sum, [pid, m]) => sum + G.warMemberPower(Number(pid), m), 0),
      leader_name: leader ? (leaderInfo ? leaderInfo.name : String(leader[1].name || "")) : "",
      server_id: Number(S.server_id) || 1 }, opponent: [] };
  },

  // Khiêu chiến (UnionWarView.js:374-404 → Registration): Chủ Bang/Trưởng Lão, trước 18h, bang có
  // >= GROUP_FIGHT_MIN_NIUM = 10 người, tài nguyên >= GROUP_FIGHT_RESOURCE = 5000
  // (DeclareWarRuleView_01..05, CrossUnionWarView.js:498-503). Trừ tài nguyên khi thành công.

  Registration: () => {
    const need = needEntry();
    if (need.error) return need.error;
    const denied = needManager(need.entry);
    if (denied.error) return denied.error;
    const g = need.entry.guild;
    if (Number(g.war_status) === 1) return E.guildWarDeclared();
    const hour = new Date(NOW() * 1000).getHours();
    if (hour >= 18) return E.guildWarTime();
    const minMembers = Number(S.GV.GROUP_FIGHT_MIN_NIUM) || 10;
    if (G.size(g) < minMembers) return E.guildWarMembers(minMembers);
    const cost = Number(S.GV.GROUP_FIGHT_RESOURCE) || 5000;
    if (!G.spendResource(g, cost)) return E.guildWarResource(cost);
    g.war_status = 1;
    g.war_at = NOW();
    g.war_day = G.vnDay(g.war_at);
    save();
    return {};
  },

  // Bảng xếp hạng bang chiến (WarRankView → WarRankItemRender.js:21-27: icon, name, win/lost).
  // Bản test không có trận nào (AfterGroupFight cần replay thật) nên thành tích là 0 — nhưng danh
  // sách là bang THẬT của server, không phải dữ liệu mẫu.

  GroupRank: () => ({
    groups: G.list().slice().sort((a, b) => (Number(b.win_count) || 0) - (Number(a.win_count) || 0))
      .map((g) => ({ icon: g.icon, name: g.name, win_count: Number(g.win_count) || 0, lost_count: Number(g.lost_count) || 0 })),
  }),

  // ---------------------------------------------------------------------------------------------
  // Lễ bái (thờ thần) — WorshipChangeItemRender.js:34-63, WorshipView.js:29-60.
  //   Worship [player_id, 1|2|3]: trừ 0 vàng / 3000 vàng / 100 KC, +thể lực NGƯỜI ĐI LỄ BÁI
  //   (15/30/100) và +vàng CHỜ NHẬN cho NGƯỜI ĐƯỢC lễ bái (1000/3000/10000).
  //   GetWorShipGold: { gold: vàng chờ nhận, count2: số lần đã lễ bái hôm nay }.
  //   ReceiveWorship: nhận số vàng đó.
  // ---------------------------------------------------------------------------------------------

  Worship: (params = []) => {
    const need = needEntry();
    if (need.error) return need.error;
    const g = need.entry.guild;
    const me = S.currentPlayerId();
    const target = Number((params && params[0]) || 0);
    const type = Number((params && params[1]) || 0);
    const row = G.WORSHIP[type];
    if (!row) return E.guildWorshipType();
    const victim = g.members[target];
    if (!victim) return E.guildMemberMissing();
    if (target === me) return E.guildWorshipSelf();
    const live = G.snapshot(target);
    const victimLv = live ? live.level : Number(victim.level) || 1;
    if (victimLv < (Number(S.attr.team_lv) || 1) + 3) return E.guildWorshipLow();
    const p = G.progress();
    if (Number(p.worship) >= G.WORSHIP_PER_DAY) return E.noUses("lễ bái");
    if (row.cost) {
      const paid = S.charge(type === 2 ? 1 : 2, row.cost());
      if (paid) return paid;
    }
    const sp = row.sp();
    S.giveRewards([{ type: 5, amount: sp }], "active");       // thể lực cho người đi lễ bái
    G.addPendingGold(g, target, row.gold());                   // vàng cho người được lễ bái
    p.worship = Number(p.worship) + 1;
    save();
    return {};
  },

  // Vàng chờ nhận của CHÍNH người chơi (WorshipView.js:44-60 đặt nhãn về 0 sau khi nhận).

  ReceiveWorship: () => {
    const need = needEntry();
    if (need.error) return need.error;
    const gold = G.takePendingGold(need.entry.guild, S.currentPlayerId());
    if (gold > 0) S.giveRewards([{ type: 3, amount: gold }], "active");
    save();
    return { gold: 0 };
  },

  GetWorShipGold: () => {
    const need = needEntry();
    if (need.error) return need.error;
    return { gold: G.pendingGold(S.currentPlayerId()), count2: G.progress().worship };
  },

  // ---------------------------------------------------------------------------------------------
  // Phát triển bang (UnionView.js:667-734): quỹ + exp + cống hiến; state bang nằm trong guild_store.
  // ---------------------------------------------------------------------------------------------

  GuildGrowthInfo: () => G.growthView(G.myEntry() ? G.myEntry().guild : null),

  GuildDonate: (params = []) => {
    const need = needEntry();
    if (need.error) return growthError(null, need.error);
    const g = need.entry.guild;
    const kind = String((params && params[0]) || "");
    const d = G.DONATIONS[kind];
    if (!d) return growthError(g, E.invalid("Kiểu quyên góp phải là vàng hoặc kim cương"));
    const p = G.progress();
    if (Number(p.used[kind]) >= d.limit) return growthError(g, E.noUses("quyên góp bang hội"));
    const paid = S.charge(d.field === "gold" ? 1 : 2, G.donateCost(kind, g));   // 16/11: phí theo cấp bang
    if (paid) return growthError(g, paid);
    p.used[kind] = Number(p.used[kind]) + 1;
    p.contribution = Number(p.contribution) + d.contribution;
    g.fund = Number(g.fund) + d.fund;
    G.addGuildExp(g, d.exp);
    save();
    return G.growthView(g);
  },

  // Nâng kỹ năng bang bằng quỹ bang (UnionView.js:717-730): trần = level × 2, giá 500 × (lv+1).

  GuildSkillUpgrade: (params = []) => {
    const need = needEntry();
    if (need.error) return growthError(null, need.error);
    const g = need.entry.guild;
    const key = String((params && params[0]) || "");
    const skill = g.skills.find((s) => s.key === key);
    if (!skill) return growthError(g, E.skillMissing());
    if (Number(skill.level) >= G.skillCap(g)) return growthError(g, E.skillMax());
    const cost = G.skillCost(skill.level);
    if (Number(g.fund) < cost) return growthError(g, E.noItem("quỹ bang", cost));
    g.fund = Number(g.fund) - cost;
    skill.level = Number(skill.level) + 1;
    save();
    G.powerStale(Object.keys(g.members || {}));   // J470: cả bang đổi lực chiến
    return G.growthView(g);
  },
};

// Lazy reset/ghép ở lệnh bang đầu tiên; dùng giao thức async sẵn có của index.js.
for (const [name, handler] of Object.entries(module.exports)) {
  module.exports[name] = (params) => {
    const pending = G.syncWar(NOW());
    if (!pending) return handler(params);
    return { __async: pending, done: (_value, err) => {
      if (err) throw err;
      return handler(params);
    } };
  };
}
