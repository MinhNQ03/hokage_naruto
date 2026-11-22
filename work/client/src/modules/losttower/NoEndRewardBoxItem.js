/**
 * Created by chen36 on 2015/5/5.
 */
var NoEndRewardBoxItem = cc.Layer.extend({

    _openBox : null,
    _box_btn : null,
    _rewardImg : null,       // 奖励物品
    _rewardName : null,
    _rewardNum : null,
    _costTxt : null,
    _stoneImg : null,
    _arrowsImg : null,
    _layer : 0,

    index : 0,


    // J359: cùng phép với server towerVcRows/towerVcPumpkin (zz_modes.js): Bí đỏ rương Tháp Vô Cực theo tầng.
    towerVcRows : function (rows, layer, cfg) {
        var base = Number(cfg.pumpkin_base) || 0, step = Math.max(1, Number(cfg.pumpkin_step) || 1);
        var n = base > 0 ? Math.min(Number(cfg.pumpkin_cap) || 0, base + Math.floor((Math.max(1, Number(layer) || 1) - 1) / step)) : 0;
        var pmf = Number(cfg.pumpkin_mul_from) || 0, pm = Number(cfg.pumpkin_mul) || 1;
        if (n > 0 && pmf > 0 && Math.max(1, Number(layer) || 1) >= pmf && pm > 0) n = Math.round(n * pm);   // J377b
        // J377: cùng phép server towerVcMul/towerVcKeys — quà tăng theo bậc tầng (trừ KC) + Chìa bạc từ tầng key_from.
        var L = Math.max(1, Number(layer) || 1);
        var mul = Math.min(Math.max(1, Number(cfg.reward_cap) || 1), 1 + Math.max(0, Number(cfg.reward_grow) || 0) * Math.floor((L - 1) / Math.max(1, Number(cfg.reward_step) || 1)));
        var kf = Number(cfg.key_from) || 0, kb = Number(cfg.key_base) || 0, lk = Number(layer) || 0;
        var k = (kf > 0 && kb > 0 && lk >= kf) ? Math.min(Number(cfg.key_cap) || 0, kb + Math.floor((lk - kf) / Math.max(1, Number(cfg.key_step) || 1))) : 0;
        var out = [];
        for (var i = 0; i < rows.length; i++) {
            var r = rows[i], t = Number(r.type), id = Number(r.item_id);
            if (t == 1 && (id == 10140 || id == 10420)) continue;
            var scale = t == 4 || t == 1 || t == 2 || t == 7;
            out.push({type: r.type, item_id: r.item_id, amount: scale ? Math.max(1, Math.round((Number(r.amount) || 0) * mul)) : r.amount});
        }
        if (n > 0) out.push({type: 1, item_id: 10140, amount: n});
        if (k > 0) out.push({type: 1, item_id: 10420, amount: k});
        return out;
    },

    // Cùng phép biến đổi với server towerExRows (zz_modes.js): hiển thị == nhận.
    towerExRows : function (rows, cfg) {
        var out = [], hasPumpkin = false;
        for (var i = 0; i < rows.length; i++) {
            var r = rows[i];
            var x = {type: r.type, item_id: r.item_id, amount: r.amount};
            var t = Number(r.type), id = Number(r.item_id);
            if (t == 1 && id == 10140) {
                hasPumpkin = true;
                if (!(cfg.pumpkin > 0)) continue;
                x.amount = cfg.pumpkin;
            } else if (t == 1 && id == 10420) {
                if (cfg.silver_key > 0) x.amount = cfg.silver_key;
            } else if (t == 4) {
                x.amount = Math.max(0, Math.round((Number(r.amount) || 0) * cfg.gold_mul));
            } else if (t == 5) {
                x.amount = Math.max(0, Math.round((Number(r.amount) || 0) * cfg.stone_mul));
            }
            out.push(x);
        }
        if (!hasPumpkin && cfg.pumpkin > 0) out.push({type: 1, item_id: 10140, amount: cfg.pumpkin});
        return out;
    },

    ctor : function (chapterId, difficult, towerEx, towerVc) {
        this._super();
        this._chapterId = chapterId;
        this._difficult = difficult
        this._towerEx = towerEx || null;
        this._towerVc = towerVc || null;
        this.initBoxClose(1);
    },

    // 显示宝箱关闭状态
    initBoxClose : function(len) {
        this._bg = NumUnit.initScale9Sprite(0, 0, 650, 260, this, 16);

        this.node = cc.Node.create()
        this._bg.addChild(this.node)
        this._box_btn = NumUnit.initButtonUI(LostTowerRes.losttower_reward_close, LostTowerRes.losttower_reward_close, this.toOpenBox, this);
        this._box_btn.setPosition(325, 80);
        this.node.addChild(this._box_btn);

        // 箭头图标
        this._arrowsImg = NumUnit.initImage(325, 160, LostTowerRes.losttower_reward_pointing, this.node);
        var move = cc.MoveBy.create(0.5, cc.p(0, 15));
        var action = cc.RepeatForever.create(cc.Sequence.create(move, move.reverse()));
        this._arrowsImg.runAction(action);


    },


    // 开宝箱
    toOpenBox : function () {
        EventDispatcher.shared().addListener(SVRCMD.OpenNoEndTowerBox,function(cmd,data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.OpenNoEndTowerBox);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            var target = cc.director.getRunningScene();

            var box_id_arr = [];
            for (var i in Config.chapter_box[this._chapterId])
            {
                box_id_arr.push(Config.chapter_box[this._chapterId][i].box_id);
            }

            var boxId = box_id_arr[0]
            // Use server-granted amounts; old servers retain their original display.
            var rewards = (data.data && data.data.rewards) || Config.box_drop[boxId];
            if (!(data.data && data.data.rewards) && this._towerEx && rewards) rewards = this.towerExRows(rewards, this._towerEx);
            if (!(data.data && data.data.rewards) && this._towerVc && rewards) rewards = this.towerVcRows(rewards, this._chapterId - 85000, this._towerVc);
            var layer = new NOEndRewardView(rewards);
            target.addChild(layer, 1);

            EventDispatcher.shared().dispatchEvent(EventConst.LostOpenBox, data.data);
            this.node.removeFromParent();
            NumUnit.initLabel(this._bg.width / 2, this._bg.height / 2, this._bg, 24, LANSTR.LostTowerView_rewardover);
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.OpenNoEndTowerBox, [this._difficult]);
    },

    onExit:function() {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }
});