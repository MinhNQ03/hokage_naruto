// Group 3 mock handlers (GetPlayerId .. ReadMessage). Shapes come from client listeners in work/client/src.
// Fight-replay commands are not handled here (see report). Values are safe empties or minimal valid state.
const NOW = () => Math.floor(Date.now() / 1000);
const { E } = require("../errors");
const empty = () => ({});

module.exports = {
  GetPlayerId: (p) => ({ chat: p && p[0] ? p[0] : "", playerId: require("../state").currentPlayerId() }),
  GetPlayerInfo: (params = []) => {
    // Bấm tên người nói trong chat (ChatContentItemRender.js:122-134). Trước T4c lệnh này trả hồ sơ
    // "admin" cấp 50 / VIP 15 cho MỌI id — dữ liệu mồi cũ. Nay trả hồ sơ THẬT: không có id hoặc id của
    // mình → chính mình; id người khác → người đó nếu đang online cùng tiến trình; không thì báo rõ lý do.
    const S = require("../state");
    const { E } = require("../errors");
    const me = Number(S.currentPlayerId());
    const id = Number(params[0]) || me;
    const st = id === me ? { player: S.player, attr: S.attr } : S.onlineView(id);
    const shape = (pl, a) => ({
      player: Object.assign({}, pl, { team_lv: a.team_lv, vip_lv: a.vip_lv, icon: a.icon, team_name: a.team_name }),
      player_attr: { team_lv: a.team_lv, vip_lv: a.vip_lv, icon: a.icon, team_name: a.team_name },
    });
    if (st) return shape(st.player, st.attr);
    // T58: người OFFLINE vẫn có hồ sơ (để bấm avatar ở chat thế giới → nhắn riêng; tin riêng đã được
    // kho chat lưu cho người offline). Một SELECT theo khoá chính (O(1)) qua đường `__async` của index.js
    // — lệnh chỉ đọc, state không đổi nên ledger/persist không ghi gì. Không cần bộ đệm RAM: hiếm gọi.
    const { pool } = require("../db/config");
    const sid = Number(global.__server_id) || 1;
    return {
      __async: pool.query("SELECT id, server_id, name, level, data -> 'attr' AS attr FROM characters WHERE id = $1", [id]),
      done: (res, err) => {
        const r = res && res.rows && res.rows[0];
        if (err || !r || Number(r.server_id) !== sid || !String(r.name || "")) return E.invalidMsg("Không tìm thấy người chơi");
        const a = (r.attr && typeof r.attr === "object") ? r.attr : {};
        return shape({ id: Number(r.id) }, {
          team_lv: Number(a.team_lv) || Number(r.level) || 1, vip_lv: Number(a.vip_lv) || 0,
          icon: Number(a.icon) || 0, team_name: String(a.team_name || r.name),
        });
      },
    };
  },

  GetSoulShopInfo: () => ({ items: [], extraItems: [], refresh_time: NOW() }),
  GetTowerLayer: () => ({ layer: { layer: 1, has_pass: 0, box_1_id: 0, box_2_id: 0, box_3_id: 0, box_4_id: 0 } }),
  GetTreasureDropMulti: () => ({ mulit: 1 }),
  GetWorShipGold: () => ({ gold: 0 }),
  // `Goods2Crit` KHÔNG có handler ở đây: nó là PUSH của lượt mua vàng, sinh ra trong `BuyGoods2`
  // (zzz_shop.js + gold_crit.js) — client chỉ nghe (`ShopGold.js:80`), không bao giờ gửi lệnh này.
  // Shop nạp (ShopStone.js:344-346): client gửi danh sách id ("1001;1002;...") rồi đọc
  // `goodsId.split(";")` / `buyCount.split(",")` — trả `{goods: []}` là TypeError ngay khi mở tab (#32).
  GoodsInfo: (params = []) => {
    const CONF = require("../../decoded/res_vn/res/ConfigData.json");
    const byId = {};
    for (const g of CONF.goods) byId[g.id] = g;
    const asked = String((params && params[0]) || "").split(";").map((x) => x.trim()).filter(Boolean);
    const ids = asked.length ? asked : Object.keys(byId);
    const valid = ids.filter((id) => byId[id]);
    return {
      goodsId: valid.join(";"),
      buyCount: valid.map((id) => Number(byId[id].buy_count) || 0).join(","),
      goods: valid.map((id) => byId[id]),
    };
  },
  GroupApplyLogList: () => ({ logs: [] }),
  GroupEventLogs: () => ({ logs: [] }),
  GroupFightHistoryInfo: () => ({ history: [] }),
  GroupFightHistorys: () => ({ history: [] }),
  // #182 (listener_shape_audit): listener war/JoinWarView.js:161,163,325,525 đọc `_myData.group.icon|
  // name|id` và `_myData.opponent.length` không guard — `{}` làm listener văng "Có lỗi khi hiển thị dữ
  // liệu" (màn trống). Bang chiến chưa model ⇒ lỗi tiếng Việt rõ (error_42000) thay vì `{}`.
  GroupFightInfo: () => E.unsupported("Bang chiến"),
  GroupFightStatus: () => ({ status: 0, change_time: 0 }),
  GroupMembers: () => ({ members: [] }),
  GroupRank: () => ({ groups: [] }),
  GroupSetting: () => ({}),
  GroupStatus: () => ({ status: 0, cs_status: 0 }),
  HasSepcialChapterOpenInEvent: () => ({ hasOpenInEvent: 0 }),
  Hero: () => ({ hero: null }),
  Hero2Soul: () => ({ heroId: 0 }),
  HeroRecall: () => ({}),
  HireStatus: () => ({ hireStatus: 0 }),
  HireStatusInfo: () => ({ hireStatus: 0 }),
  Item: () => ({ item: null }),
  Lantern: () => ({ lantern: { type: 0, id: 0, num: 0 } }),
  LearnEquip: () => ({}),
  Lucky: () => ({ logs: [] }),
  LuckyInfo: () => ({ items: {}, luckys: {} }),
  LuckyLogs: () => ({ logs: [] }),
  MatcDarkhFighters: () => ({ fighters: [] }),
  MatchFighters: () => ({ fighters: [] }),
  MidnightGet: () => ({ key: "", value: 0 }),
  NinjaFightInfo: () => ({ fightWaves: [], hasPass3: 0, ninjaFight: { difficult: 1 } }),
  NinjaTool: () => ({ ninja_tool: null }),
  NoEndSkipLayer: () => ({}),
  NoEndTowerInfo: () => ({}),
  NoEndTowerRank: () => ({ ranks: [] }),
  OpenNinjaFightBox: () => ({ items: [] }),
  OpenNoEndTowerBox: () => ({ rewards: [] }),
  OpenTowerBox: () => ({ item: null, layer: { layer: 1, has_pass: 0 } }),
  OpponentInfo: () => ({}),
  PlayerArenaInfo: () => ({ def_heros: [], fight_value: 0, win_count: 0 }),
  PlayerAttr: () => ({}),
  PlayerDarkArenaInfo: () => ({}),
  PlayerGroupInfo: () => ({ group: null, playerGroup: null }),
  PlayerLuckyInfo: () => ({}),
  PlayerSchoolInfo: () => ({ playerSchool: {} }),
  PlayerTowerInfo: () => ({ tower: { cur_layer: 1 }, layer: { layer: 1, has_pass: 0, box_1_id: 0, box_2_id: 0, box_3_id: 0, box_4_id: 0 } }),
  PlayerTreasure: () => ({ treasures: [] }),
  PlunderHistoryInfo: () => ({}),
  PlunderHistorys: () => ({ historys: [] }),
  ReadMessage: () => ({}),
};
