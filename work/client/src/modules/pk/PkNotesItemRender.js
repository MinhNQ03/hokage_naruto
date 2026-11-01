/**
 * Created by Administrator on 2014/7/3.
 */

ccui.Layout.extend = cc.Class.extend;

var PkNotesItemRender = ccui.Layout.extend({

    _data:null,
    _targe : null,
    _isMove:false,

    ctor:function(data, targe) {
        this._super();

        this._data = data;
        this._targe = targe;
        this.initBg();
    },

    initBg:function() {
        var bg = NumUnit.initImage(0,0,resPlist.pvp_panel, this, 0,0,0);
        this.setSize(cc.size(bg.width, bg.height));

        if(this._data.is_win == 1) {
            NumUnit.initImage(55, bg.height/2, resPlist.pvp_icon_win, this);
            if(this._data.rank_change > 0) {
                var img_up = NumUnit.initImage(120, 65, resPlist.pvp_icon_up, this);
                NumUnit.initLabel(img_up.x+3, img_up.y - 42, this, 26, this._data.rank_change, gameColor.gold);
            }
        } else {
            NumUnit.initImage(55, bg.height/2, resPlist.pvp_icon_lose, this);
            if(this._data.is_win == 0 && this._data.rank_change > 0) {
                var img_down = NumUnit.initImage(120, 65, resPlist.pvp_icon_down, this);
                NumUnit.initLabel(img_down.x+3, img_down.y - 42, this, 26, this._data.rank_change, gameColor.gold);
            }
        }

        // 头像
        var icon = NumUnit.initImageTwo(210, bg.height/2, gamePlayer.getIcon(this._data.icon_id), gamePlayer.getFrame(this._data.icon_id), this);
        icon.setScale(0.75);

        var name_floor = NumUnit.initImage(320, 70, resPlist.rank_name_floor, this, 0, 0);
        var foe_name = this._data.foe_name;
        if(foe_name == "")
            foe_name = LANSTR.nonameteam;
        var txt_name = NumUnit.initLabel(name_floor.width/2, name_floor.height/2, name_floor, 24, foe_name);
        var img_level = NumUnit.initImage(name_floor.x, name_floor.y, resPlist.lv_iron_floor, this);
        var txt_level = NumUnit.initLabel(img_level.x + 20, img_level.y, this, 24, this._data.foe_lv, cc.color.BLACK);
        var txt_time = NumUnit.initLabel(img_level.x - img_level.width/2, 20, this, 26, this._data.time_gap, null, null, 0,0,0);

        // 分享
        var btn_share = NumUnit.initButtonUI(resPlist.pvp_button_share, resPlist.pvp_button_share, this.onShare, this);
        btn_share.setPosition(730, bg.height/2);
        this.addChild(btn_share);

        // 回放
        var btn_video = NumUnit.initButtonUI(resPlist.pvp_button_video, resPlist.pvp_button_video, this.onVideo, this);
        btn_video.setPosition(820, bg.height/2);
        this.addChild(btn_video);
    },

    onShare:function() {
        cc.log("onShare");

        var layer = new PkSharePopup(this._data, this._targe);
        this._targe.addChild(layer, 10);
    },

    onVideo:function() {
        // Tái hiện trận đấu trực tiếp (Live FightScene Replay) từ 2 đội hình trong lịch sử đấu
        EventDispatcher.shared().addListener(SVRCMD.GetChatFightData, function(cmd, data){
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetChatFightData);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            // #119: `history` có thể KHÔNG có biên bản (trận chưa/không lưu được replay — vd bản cũ bỏ
            // qua giữa trận). Phải đọc có kiểm: trước đây `data.data.history.fight_data` với history
            // rỗng ⇒ getVideoBattleRecData(undefined) ném TypeError trong listener ⇒ toast chung "Có lỗi
            // khi hiển thị dữ liệu, vui lòng thử lại" (đúng lỗi người dùng báo).
            var hist = (data && data.data) ? data.data.history : null;
            var allstr = (hist && hist.fight_data) ? hist.fight_data : "";
            if (allstr === "") {
                NumUnit.prompts(LANSTR.REPLAY_NOT_FOUND || "Trận này không có dữ liệu xem lại");
                return;
            }

            var datasource = getVideoBattleRecData(allstr);
            if(datasource == ""){
                NumUnit.prompts(LANSTR.ERROR_REPLAYDATA);
                return;
            }

            var bm = BattleModle.getModleFromString(datasource.bm.split(","));

            bm.atk_name = this._data.atk_name;
            bm.atk_lv = this._data.atk_lv;
            bm.def_name = this._data.def_name;
            bm.def_lv = this._data.def_lv;
            var defGroup = bm.defenceGroup;
            var atkGroup = bm.attackGroup;

            bm.attackGroup = atkGroup;
            bm.defenceGroup = defGroup;
            var rpd = new ReplayData(bm);
            rpd.data = datasource;
            bm.replaydata = rpd;
            bm.result = rpd.data.result;

            if(this._data.atk_id != gamePlayer.id) {
                bm.isAttackAvatar = false;
            }

            bm.resetForReplay();

            cc.log("开始播放录像");

            var bg = Cache.pkBg;
            var resources = NumUnit.prepareLoadingRes([bm]);
            resources = resources.concat(res_fight);
            resources = resources.concat([bg]);
            Loading.loadRes(resources, function () {
                var rs = new ReplayScene();
                rs.setReplayData(bg,bm,false);
                cc.director.runScene(rs);
            });

        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GetChatFightData, [this._data.id]);
    }
});
