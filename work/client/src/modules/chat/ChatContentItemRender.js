/**
 * Created by Administrator on 2014/7/30.
 */
ccui.Layout.extend = cc.Class.extend;

var ChatContentItemRender = ccui.Layout.extend({

    _targe : null,
    _obj : null,
    _type : null,       // 录像类型: 0 pk战斗录像，1 公会战录像

    ctor : function(obj, targe) {
        this._super();
        this._obj = obj;
        this._targe = targe;
        this.setSize(cc.size(700, 86));

        this.init_bg();
        this.init_content();
    },

    init_bg : function() {
        var line = NumUnit.initImage(0, -this.height/2, ChatRes.chat_line, this, 1);
        line.scaleX = this.width/line.width;
        line.setColor(cc.color(30, 42, 58));
        line.setOpacity(100);

        // Điểm nhấn màu kênh nhỏ ở mép trái
        var chIndicator = NumUnit.initImage(-this.width/2 + 8, 4, ChatRes.chat_line, this, 2);
        chIndicator.setScaleX(3 / chIndicator.width);
        chIndicator.setScaleY(32 / chIndicator.height);
        chIndicator.setColor(cc.color(0, 225, 240));

        // Avatar compact 48px + khung mảnh
        var icon_id = this._obj["player_icon"] > 0 ? this._obj["player_icon"] : 10010;
        var headImg = NumUnit.initImage(-this.width/2 + 55, 4, gamePlayer.getIcon(icon_id), this);
        headImg.scale = 0.52;

        var frame = gamePlayer.getFrame(icon_id);
        var btn = NumUnit.initButtonUI(frame, frame, this.heroMessagePopup, this);
        btn.setPosition(headImg.x, headImg.y);
        this.addChild(btn);
        btn.setScale(0.52);

        // Tên vàng nhạt không dùng đĩa tên thô dày
        var pName = (this._obj.player_name && this._obj.player_name !== "") ? this._obj.player_name : LANSTR.nonameteam;
        // J373: kênh Liên server — nhãn "S<số>" trước tên để biết người chat ở server nào (server gửi source_server).
        var nameX = -this.width/2 + 115;
        var sv = Number(this._obj.source_server) || 0;
        if (this._obj.lsv && sv > 0) {
            var svLabel = NumUnit.initLabel(nameX, headImg.y + 16, this, 20, "[S" + sv + "]", cc.color(120, 220, 255), null, 0, 0, 0, 0.5);
            nameX = svLabel.x + svLabel.width + 8;
        }
        var nameLabel = NumUnit.initLabel(nameX, headImg.y + 16, this, 22, pName, gameColor.gold, null, 0, 0, 0, 0.5);

        // Badge Level nhỏ cạnh tên
        var lvVal = this._obj.player_lv || 1;
        var lvBadge = NumUnit.initLabel(nameLabel.x + nameLabel.width + 12, nameLabel.y, this, 18, "Lv." + lvVal, cc.color(165, 195, 230), null, 0, 0, 0, 0.5);

        // Badge VIP nhỏ cạnh Level
        var vipLv = this._obj.player_vip || this._obj.vip_lv;
        var lastBadgeX = lvBadge.x + lvBadge.width;
        if (vipLv && vipLv > 0) {
            var vipBadge = NumUnit.initLabel(lastBadgeX + 10, nameLabel.y, this, 18, "VIP " + vipLv, cc.color(255, 215, 0), null, 0, 0, 0, 0.5);
            lastBadgeX = vipBadge.x + vipBadge.width;
        }

        // Thời gian gửi
        var myDate = new Date(this._obj.create_time*1000);
        var h = myDate.getHours();
        var m = myDate.getMinutes();
        var show_time = (h > 9 ? h : ("0" + h)) + ":" + (m > 9 ? m : ("0" + m));
        var timeTxt = NumUnit.initLabel(this.width/2 - 75, nameLabel.y, this, 18, show_time, cc.color(120, 140, 165), null, 0, 0, 0, 0.5);
    },

    init_content : function() {
        if(this._obj.fight_record_id == 0)  // 纯聊天信息
        {
            // Keep the message directly below the sender header.
            var msgY = 2;
            var shown = this._obj.msg;
            if (this._obj.coboss_room) {   // dòng mời Huyết Nguyệt: rút gọn cho vừa ô chat (2 dòng)
                shown = "[Huyết Nguyệt] Phòng " + this._obj.coboss_room + " - " + (this._obj.coboss_boss || "Boss") + " độ khó " + (this._obj.coboss_diff || 1) + " - cần thêm người";
            }
            var msg = NumUnit.initLabel(-this.width/2 + 115, msgY, this, 22, shown, cc.color.WHITE, null, 540, 0, 0, 1);
            ChatConst.applyVipTextEffect(msg, this._obj);
            this.initCoBossInviteTap(String(this._obj.msg || ""));
        }
        else if(this._obj.fight_record_id > 0)   // 战斗记录信息
        {
            var obj = null;
            try{
                obj = JSON.parse(this._obj.msg);
            } catch(err) {
                cc.log(err);
                NumUnit.initLabel(-this.width/2 + 115, 0, this, 22, LANSTR.ChatContentItemRender_luxiangxinxiyouwu, cc.color.WHITE, null, 530, 0, 0, 1);
                return;
            }

            var title = NumUnit.initLabel(-this.width/2 + 115, 6, this, 22, obj.titl, cc.color.YELLOW, null, 0, 0, 0, 1);
            if(!obj.msg)
                obj.msg = "";
            var msg = NumUnit.initLabel(-this.width/2 + 115, -16, this, 22, obj.msg, cc.color.WHITE, null, 530, 0, 0, 1);
            this._type = obj.type;

            var _this = this;
            var onTouch = cc.EventListener.create({
                event : cc.EventListener.TOUCH_ONE_BY_ONE,
                swallowTouches : true,

                onTouchBegan : function(touch, event) {
                    var target = event.getCurrentTarget();
                    var locationInNode = target.convertToNodeSpace(touch.getLocation());
                    var rect = cc.rect(title.x, -title.height - 30, title.width + 30, title.height + 60);

                    if(cc.rectContainsPoint(rect, locationInNode))
                        return true;
                    return false;
                },

                onTouchEnded : function(touch) {
                    // J435b: kéo cuộn khung chat ≠ bấm (lệch > 15 px ⇒ bỏ)
                    if (touch && cc.pDistance(touch.getStartLocation(), touch.getLocation()) > 15) return;
                    _this.showFightArray();
                }
            });
            cc.eventManager.addListener(onTouch, this);
        }
    },

    // Huyết Nguyệt: dòng mời "[Huyết Nguyệt Thảo Phạt] Phòng MÃ ..." (chat bang / thế giới) - bấm để vào phòng theo mã.
    initCoBossInviteTap : function(text) {
        var code = this._obj.coboss_room ? String(this._obj.coboss_room) : "";
        if (!code) {   // dự phòng: tách mã từ dòng chữ
            var mt = /\[Huy\u1ebft Nguy\u1ec7t[^\]]*\]\s*Ph\u00f2ng\s+(\d{6})/.exec(text);
            if (mt) code = mt[1];
        }
        if (!code || typeof CoBoss === "undefined") return;
        var _this = this;
        NumUnit.initLabel(this.width/2 - 150, -this.height/2 + 14, this, 18, "[Bấm để vào]", cc.color(120, 230, 170), null, 0, 0, 0, 0.5);
        var begun = false;
        cc.eventManager.addListener(cc.EventListener.create({
            event : cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches : false,
            onTouchBegan : function(touch, event) {
                var target = event.getCurrentTarget();
                var p = target.convertToNodeSpace(touch.getLocation());
                begun = cc.rectContainsPoint(cc.rect(-_this.width/2 + 100, -_this.height/2, _this.width - 100, _this.height), p);
                return begun;
            },
            onTouchEnded : function(touch) {
                if (!begun) return;
                begun = false;
                // J435b: kéo cuộn khung chat ≠ bấm (lệch > 15 px ⇒ bỏ)
                if (touch && cc.pDistance(touch.getStartLocation(), touch.getLocation()) > 15) return;
                try { CoBoss.joinByCode(code); } catch (e) { NumUnit.prompts("Không vào được phòng Huyết Nguyệt"); }
            }
        }), this);
    },

    heroMessagePopup : function(){
        if(this._obj.lsv) { NumUnit.prompts("Nhân vật thuộc S" + this._obj.source_server); return; }
        if(this._obj.player_id == gamePlayer.id)
            return;

        EventDispatcher.shared().addListener(SVRCMD.GetPlayerInfo, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetPlayerInfo);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if(errorcode) {
                return;
            }
            var layer = new ChatHeroPopup(this._obj, data.data);
            this._targe.addChild(layer, 30);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.GetPlayerInfo, [this._obj.player_id]);
    },

    // 查看录像双方阵容
    showFightArray : function() {
        if (this._obj.lsv) {
            if (this._openingLsv) return;
            this._openingLsv = true;
            EventDispatcher.shared().addListener("LsvChatReplay", function(cmd, packet) {
                EventDispatcher.shared().removeListenerByDelgate(this, "LsvChatReplay");
                this._openingLsv = false;
                if (pkgReader.getPkgError(packet)) return;
                try {
                    var history = packet.data && packet.data.history;
                    if (!history || !history.fight_data) throw new Error("Replay không có dữ liệu");
                    var replay = JSON.parse(history.fight_data);
                    if (!replay || typeof replay.bm !== "string" || !replay.bm) throw new Error("Replay không hợp lệ");
                    var vo = new PkNoteVo(history); vo._lsv = true;
                    var layer = new ShowBothArray(vo, history.atk_id);
                    this._targe.addChild(layer, 30);
                } catch (error) { NumUnit.prompts("Không thể mở replay này"); }
            }, this);
            this.scheduleOnce(function() { this._openingLsv = false; EventDispatcher.shared().removeListenerByDelgate(this, "LsvChatReplay"); }, 10);
            Netty.shared().sendPackage("LsvChatReplay", [this._obj.fight_record_id]);
            return;
        }


        // 获取聊天战斗数据
        if(this._type == ChatConst.VIEDO_TYPE_PK)   // pk战斗录像
        {
            EventDispatcher.shared().addListener(SVRCMD.GetChatFightData, function(cmd, data){
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GetChatFightData);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) {
                    return;
                }

                var historyData = (data && data.data) ? data.data.history : null;
                if (!historyData) {
                    NumUnit.prompts(LANSTR.ERROR_REPLAYDATA || "Không tìm thấy dữ liệu trận đấu");
                    return;
                }
                var vo = (historyData instanceof PkNoteVo) ? historyData : new PkNoteVo(historyData);
                var layer = new ShowBothArray(vo, this._obj.player_id);
                this._targe.addChild(layer, 30);

            }, this);

            Loading.add(LANSTR.Loading_txt4, 0.1);
            Netty.shared().sendPackage(SVRCMD.GetChatFightData, [this._obj.fight_record_id]);
        }
        else    // 部落站战斗录像
        {
            EventDispatcher.shared().addListener(SVRCMD.GroupFightHistoryInfo, function(cmd, data){
                EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.GroupFightHistoryInfo);
                Loading.remove();
                var errorcode = pkgReader.getPkgError(data);
                if (errorcode) {
                    return;
                }

                var historyData = (data && data.data) ? data.data.history : null;
                if (!historyData) {
                    NumUnit.prompts(LANSTR.ERROR_REPLAYDATA || "Không tìm thấy dữ liệu trận đấu");
                    return;
                }
                var vo = (historyData instanceof PkNoteVo) ? historyData : new PkNoteVo(historyData);
                var layer = new ShowBothArray(vo, this._obj.player_id);
                this._targe.addChild(layer, 30);

            }, this);

            Loading.add(LANSTR.Loading_txt4, 0.1);
            Netty.shared().sendPackage(SVRCMD.GroupFightHistoryInfo, [this._obj.fight_record_id]);
        }

    },

    onExit : function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        cc.eventManager.removeListeners(this);
        this._super();
    }
});