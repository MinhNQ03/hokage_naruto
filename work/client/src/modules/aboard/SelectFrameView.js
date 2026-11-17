/**
 * Created by Administrator on 2014/9/29.
 */

var SelectFrameView = BaseLayer.extend({

    _listView: null,
    _framesData:null,
    _vipFramesData:null,
    _activityFramesData:null,

    ctor : function () {
        this._super();
        this.bgTouch = true;

        this.initData();
        this.initBg();
    },

    initData:function(){
        this._framesData = {};
        this._vipFramesData = {};
        this._activityFramesData = {};
        for(var i in Config.item) {
            if(Config.item[i].item_type == ITEMTYPE_HEADFRAME){
                var fid=Number(Config.item[i].id);if(fid>=801&&fid<=811&&(gamePlayer.avatar_frame_ids||[]).indexOf(fid)<0)continue;
                if(fid>=801&&fid<=811)gamePlayer.getFrame(fid*100000+10020);
                // SVIP 1..5 correspond to cumulative VIP levels 16..20.
                if (Config.item[i].id >= 21 && Config.item[i].id <= 25) {
                    Config.item[i].quality = 1;
                    Config.item[i].sell_price = Config.item[i].id - 5;
                }
                this._framesData[i] = Config.item[i];
                if(Config.item[i].quality == 1) //get by vip level
                    this._vipFramesData[i] =  Config.item[i];
                if(Config.item[i].quality == 2) //get by activity
                    this._activityFramesData[i] = Config.item[i];
            }
        }
    },

    initBg: function () {
        var sprite = NumUnit.initScale9Sprite(0,0, 510, 540, null, 4);
        var bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, sprite, this);

        this._listView = new ccui.ListView();
        this._listView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        this._listView.setGravity(ccui.ListView.GRAVITY_CENTER_HORIZONTAL);
        this._listView.setSize(cc.size(sprite.width, sprite.height - 6));
        this._listView.setPosition(0, 3);
        bg.addChild(this._listView, 1);

        // 拥有的头像框
        this.addTitle(LANSTR.AboardView_unlockFrame);
        var config_0 = {id: 0, icon_id: 0, name: LANSTR.AboardView_normalFrame};
        this.addFrame(config_0, false);

        // T185: khung động quà BXH — ô ĐẦU TIÊN (đã có: ngay sau Khung thường; chưa có: đầu phần khoá)
        var lbFrames = LbReward.list("frame");
        for(var q = 0; q < lbFrames.length; q++) if(lbFrames[q].owned) this.addFrame(lbFrames[q], false);

        var locks = [];
        for(var i  in this._vipFramesData){  // vip头像框
            if(gamePlayer.vip_lv >= this._vipFramesData[i].sell_price){
                this.addFrame(this._vipFramesData[i], false);
            }else{
                locks.push(i);
            }
        }

        for(var i in this._activityFramesData) {
            var had = false;
            for(var k = 0; k < gamePlayer.items.length; k++) {
                if(gamePlayer.items[k].id == i) {
                    var config = gamePlayer.items[k].config;
                    this.addFrame(config, false);
                    had = true;
                    break ;
                }
            }
            if(!had)
                locks.push(i);
        }

        // 未有的头像框
        this.addTitle(LANSTR.AboardView_lockFrame);
        for(var q2 = 0; q2 < lbFrames.length; q2++) if(!lbFrames[q2].owned) this.addFrame(lbFrames[q2], true);   // T185

        for(var j = 0; j < locks.length; j++) {
            var config = Config.item[locks[j]];
            this.addFrame(config, true);
        }
    },

    // 标题栏
    addTitle: function(name) {
        var bg = new ccui.Layout();
        bg.setContentSize(510, 70);

        var title_floor = NumUnit.initImage(bg.width / 2, bg.height / 2, resPlist.title_floor, bg);
        var right_1 = NumUnit.initImage(title_floor.width/2 + 160, title_floor.height/2, resPlist.team_zhuangshi, title_floor);
        var left_1 = NumUnit.initImage(title_floor.width/2 - 160, title_floor.height/2, resPlist.team_zhuangshi, title_floor);
        left_1.scaleX = -1;

        NumUnit.initLabel(title_floor.width/2, title_floor.height/2, title_floor, Cache.languageConfig.SelectFrame, name, gameColor.gold);

        this._listView.pushBackCustomItem(bg);
    },

    // 头像框
    addFrame: function (config, isLock) {
        var bg = new ccui.Layout();
        // T189/J283: khung động = CÓ trong LbReward.CFG (901/902/903…) — thêm khung mới chỉ cần 1 dòng CFG,
        // không sửa file này nữa. `fit` = cạnh lớn ảnh khung, dùng khi sprite chưa có width/height.
        var lbCfg = (typeof LbReward !== "undefined" && LbReward._cfgOf) ? LbReward._cfgOf("frame", config.id) : null;
        var dyn = !!lbCfg;   // T189: khung động quà BXH — ô cao hơn, khung ĐẦY ĐỦ cỡ ngang khung thường
        bg.setContentSize(510, 140);

        var texture = "#item_" + config.icon_id + ".png";
        var frame;
        if(isLock)
            frame = NumUnit.initButtonUI(texture, texture, this.onTip, this);
        else
            frame = NumUnit.initButtonUI(texture, texture, this.onSelect, this);
        frame.setPosition(170, bg.height / 2);
        frame.tag = config.id;
        frame.setScale(dyn ? 144 / Math.max(frame.width || lbCfg.fit || 180, frame.height || lbCfg.fit || 180) : 0.8);   // T216: khung động fit đúng ô 144x144 của khung thường (180×0.8)   // T187: khung động đầy đủ vừa hàng 140, nhãn ở x+90
        frame._lbFull = true;                                           // ô chọn khung: luôn xem bản đầy đủ
        bg.addChild(frame);
        var nameLb = NumUnit.initLabel(frame.x + 90, frame.y, bg, Cache.languageConfig.SelectFrame, config.name, gameColor.gold, null,0,0,0);
        if(dyn && nameLb && nameLb.width > 240) nameLb.setScale(240 / nameLb.width);   // T189: cùng x/cỡ như khung thường; tên dài quá thì tự thu, không ra mép

        if(isLock) {
            if(dyn) NumUnit.initImage(frame.x + frame.width * frame.scaleX * 0.5 - 10, frame.y - frame.height * frame.scaleY * 0.5 + 22, resPlist.icon_lock, bg, 1);
            else NumUnit.initImage(frame.x + 45, frame.y - 35, resPlist.icon_lock, bg, 1);
        }

        this._listView.pushBackCustomItem(bg);
    },

    // 选中头像框
    onSelect: function(targe) {
        EventDispatcher.shared().addListener(SVRCMD.ChangeFrame, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ChangeFrame);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this.onClose();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ChangeFrame, [parseInt(targe.tag)]);
    },

    // 提示获得方式
    onTip: function (targe) {
        // J81 — giờ thật của chủ game (giờ Việt Nam): khung top 1 Đấu trường (30) chốt hạng 20:00, khung
        // top 1 Lôi Đài (40) 21:00. Chuỗi `frame_tip_*` nằm trong gói ngôn ngữ nên KHÔNG cập nhật nóng
        // được ⇒ sửa câu chữ ngay chỗ dùng bằng String.replace.
        // T185/J283: khung động = CÓ trong LbReward.CFG (901/902/903…), không so cứng id ở đây nữa.
        if(typeof LbReward !== "undefined" && LbReward._cfgOf && LbReward._cfgOf("frame", Number(targe.tag))){ NumUnit.prompts(LbReward.tip("frame", Number(targe.tag))); return; }
        var tip = LANSTR['frame_tip_'+targe.tag];
        if(targe.tag==30)
            tip = String(tip).replace("21 giờ", "20 giờ").replace("21:00", "20:00");
        else if(targe.tag==40)
            tip = String(tip).replace("20 giờ", "21 giờ").replace("20:00", "21:00");
        NumUnit.prompts(targe.tag>=801&&targe.tag<=811?'Mua khung qua Discord tại server được mở bán.':tip);
    }
});
