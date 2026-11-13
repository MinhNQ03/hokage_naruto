/**
 * Created by Administrator on 2014/9/28.
 */
ccui.Layout.extend = cc.Class.extend;

var MercenaryCampViewItem = ccui.Layout.extend({

    _obj : null,
    _hero : null,
    _isdispatch : false, // true已派出，false未派出

    ctor : function(obj) {
        this._super();

        this._obj = obj;
        if(this._obj)
        {
            this._isdispatch = true;
            this._hero = JSON.parse(this._obj.hero);
        }

        this.init_bg();
    },

    init_bg : function() {

        if(this._isdispatch)    // 已派出佣兵
        {
            var bg = NumUnit.initImage(0, 0, UnionRes.hire_floor, this);

            var icon_id = Hero.getIconByHeroIdNQuality(this._obj.hero_id, this._hero.quality);

            var head = NumUnit.initImageTwo(bg.x - bg.width/2 + 90, bg.y, "#head_" + icon_id + ".jpg", "#head_quality_" + this._hero.quality + ".png", this);
            var icon_lv = NumUnit.initImage(head.x - head.width/2 + 20, head.y - head.height/2 + 20, UiRes.team_level, this, 1);
            var txt_lv = NumUnit.initLabel(icon_lv.width/2, icon_lv.height/2, icon_lv, 26, this._hero.lv);
            icon_lv.scale = 0.8;

            // T182: lực chiến lúc phái + giá thuê + cống hiến đã nhận (chữ nhỏ, hàng trên cùng, không đè thu nhập)
            var powerStr = "Lực chiến " + (this._obj.power || 0) + "   Giá thuê " + (this._obj.cost_gold || 0)
                + ((this._obj.hire_point || 0) > 0 ? "   Cống hiến +" + this._obj.hire_point : "");
            NumUnit.initLabel(head.x + head.width/2 + 20, bg.y + 46, this, 22, powerStr, cc.color.BLACK, null, 0,0,0);
            // 累计收入
            var incomeTxt = NumUnit.initLabel(head.x + head.width/2 + 20, bg.y + 2, this, 22, LANSTR.MercenaryCampViewItem_leijishouru, cc.color.BLACK, null, 0,0,0);
            var goldImg = NumUnit.initImage(incomeTxt.x + incomeTxt.width + 10, incomeTxt.y, UiRes.icon_gold, this, null, 0);
            goldImg.setScale(0.8);
            var camp_gold = NumUnit.initLabel(goldImg.x + goldImg.width + 10, incomeTxt.y, this, 22, (this._obj.camp_gold + this._obj.hire_gold) + "/" + this._obj.max_gold, cc.color.YELLOW, null, 0, 0, 0);
            if((this._obj.camp_gold + this._obj.hire_gold) > this._obj.max_gold) {
                camp_gold.setString(this._obj.max_gold + "/" + this._obj.max_gold);
            }

            // 守营时间
            var time = Cache.getServerTime()/1000 - this._obj.hire_time;
            if(time <= 0)
                time = 0;
            var h = Math.floor(time / 3600);
            var m = Math.floor((time - h*3600) / 60);
            var campTimeTxt = NumUnit.initLabel(incomeTxt.x, incomeTxt.y - 44, this, 22, LANSTR.MercenaryCampViewItem_campTime, cc.color.BLACK, null, 0,0,0);
            var campTime = NumUnit.initLabel(incomeTxt.x + incomeTxt.width + 10, campTimeTxt.y, this, 22, h + LANSTR.MercenaryCampViewItem_campHour + m + LANSTR.MercenaryCampViewItem_campMinute, cc.color.RED, null, 0,0,0);

            var return_btn = NumUnit.initButtonUI(UiRes.button_middle_up, UiRes.button_middle_down, this.returnCamp, this);
            return_btn.setPosition(bg.x + bg.width/2 - 100, bg.y - 10);
            this.addChild(return_btn);
            NumUnit.initLabelWithStrParser(bg.x + bg.width/2 - 100, return_btn.y, this, LANSTR.MercenaryCampViewItem_guidui, null, null, null, 0, 0, null, null, gameColor.btn_yellow, 3);
        }
        else        // 未派出佣兵
        {
            var bg = NumUnit.initButtonUI(UnionRes.hire_floor, UnionRes.hire_floor, function() {
                this.onChooseMercenary();
            }, this);
            bg.anchorX = bg.anchorY = 0.5;
            this.addChild(bg);

            // T182: engine cắt chữ có dấu GIỮA từ ⇒ tự xuống dòng theo TỪ (≤ 24 ký tự/dòng), label không tự cắt (width 0)
            var words = String(LANSTR.MercenaryCampViewItem_str).split(" "), lines = [], cur = "";
            for(var wi = 0; wi < words.length; wi++) {
                if(cur && (cur + " " + words[wi]).length > 26) { lines.push(cur); cur = words[wi]; }
                else cur = cur ? cur + " " + words[wi] : words[wi];
            }
            if(cur) lines.push(cur);
            var str = NumUnit.initLabel(bg.x - 130, bg.y, this, 20, lines.join("\n"), cc.color.BLACK, null, 0,0,0);
            var panel = NumUnit.initImage(bg.x - bg.width/2 + 90, bg.y, UnionRes.guild_panel_addyongbing, this);
            NumUnit.initImage(panel.x, panel.y, UnionRes.union_add_green, this);
            NumUnit.initLabel(panel.x, panel.y-40, this, 22, LANSTR.MercenaryCampViewItem_paichuyongbing, cc.color.GREEN);
        }
    },

    onChooseMercenary : function() {
        EventDispatcher.shared().dispatchEvent(EventConst.clickDispatchHires, []);
    },

    returnCamp : function() {
        var time = Cache.getServerTime()/1000 - this._obj.hire_time;
        if(time < 1800){
            var m = 30 - Math.floor(time / 60);
            NumUnit.prompts(LANSTR.MercenaryCampViewItem_yingxionghaiyou + m + LANSTR.MercenaryCampViewItem_fenzhongguidui);
            return;
        }

        EventDispatcher.shared().addListener(SVRCMD.RemoveHire, function(cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.RemoveHire);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }
            cc.log("立即归队");
            EventDispatcher.shared().dispatchEvent(EventConst.dispathcHire, []);// 抛事件：更新itemRender
            var target = cc.director.getRunningScene();
            var commission = new CommissionRewardView(data.data, this._obj.max_gold);
            target.addChild(commission);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.RemoveHire, [this._obj.hero_id]);
    }
});