/**
 * Created by Administrator on 2014/6/24.
 */

var SelectHeadView = BaseLayer.extend({

    _bg:null,
    _headH:100,     // 单个头像高度
    gap:10,         // 间距
    scroll_W:0,     // 滚动条宽 高
    scroll_H:0,
    _icons:null,    // 所有不重复ICON

    ctor: function () {
        this._super();
        this.bgTouch = true;

        var sprite = NumUnit.initScale9Sprite(0,0, 640, 500, null, 4);
        var bg = this._bg = NumUnit.initPopupBg(WINSIZE.width / 2, WINSIZE.height / 2, sprite, this);

        this.scroll_W = bg.width - 60;
        this.scroll_H = bg.height - 90;
        this._icons = [];

        var title_floor = NumUnit.initImage(bg.width/2, bg.height-40, resPlist.title_floor, bg);

        NumUnit.initLabel(title_floor.width/2, title_floor.height/2, title_floor, 26, LANSTR.SelectHeadView_choose_head, gameColor.gold);

        var right_1 = NumUnit.initImage(title_floor.width/2 + 160, title_floor.height/2, resPlist.team_zhuangshi, title_floor);
        var left_1 = NumUnit.initImage(title_floor.width/2 - 160, title_floor.height/2, resPlist.team_zhuangshi, title_floor);
        left_1.scaleX = -1;

        this.initScroll();
    },

    initScroll:function() {
        var unHaveicons = []
        var allIcons = []

        for(var id in Config.player_head) {
            var headInfo = Config.player_head[id];
            var data = {}
            data.icon = headInfo.icon_id

            if(headInfo.type1 == 1) //英雄拥有 
            {
                if(gamePlayer.findHeroById(headInfo.hero_id) != null)
                {
                    data.isHave = true
                    allIcons.push(data);
                }
            }

            if(headInfo.type2 == 1 && !data.isHave) // 觉醒英雄拥有 
            {
                var hero = gamePlayer.findHeroById(headInfo.hero_id)
                if(hero != null && hero.quality.quality >= Hero.QUALITY_JUEXING)
                {
                    data.isHave = true
                    allIcons.push(data);
                }
            }

            if(headInfo.type3 == 1 && !data.isHave) // 道具条件
            {
                if(gamePlayer.findItemNum(headInfo.item_id) > 0)
                {
                    data.isHave = true
                    allIcons.push(data);
                }
            }
            
            if(!data.isHave)
            {
                data.isHave = false
                unHaveicons.push(data)
            }

        }

        // T185: avatar động quà top 1 BXH Lực chiến (có thì lên đầu phần đã có, chưa có thì xuống phần khoá)
        var lbHeads = LbReward.list("head");
        for(var q = 0; q < lbHeads.length; q++) {
            var lbd = {icon: lbHeads[q].id, isHave: lbHeads[q].owned};
            if(lbd.isHave) allIcons.splice(q, 0, lbd); else unHaveicons.unshift(lbd);   // ô đầu tiên
        }

        for(var i = 0; i < unHaveicons.length; i++)
        {
            allIcons.push(unHaveicons[i]);
        }


        var len = allIcons.length;
        if(len <= 0)
            return ;
        var all_heroH = (this._headH + this.gap) * Math.ceil(len/5);      // 全部 head 的总高度
        if(all_heroH < this.scroll_H)
            all_heroH = this.scroll_H;

        // 创建滚动条
        var scrollView = ccui.ScrollView.create();

        for(var i in allIcons) {
            var data = allIcons[i];
            var img = NumUnit.initImage(this.scroll_W * (i%5*3 + 2) / 16, all_heroH - this._headH / 2 - (this._headH + this.gap) * Math.floor(i/5), gamePlayer.getIcon(data.icon), scrollView);
            img.scale = 0.75;
            var frame = gamePlayer.getFrame(data.icon);
            var head = NumUnit.initButtonUI(frame, frame, this.onSelect, this);
            head.setPosition(img.x, img.y);
            head.tag = data.icon; // icon 存入 tag
            head.scale = 0.75;
            head.isHave = data.isHave

            scrollView.addChild(head, 1);
            if(!data.isHave) {
                head.setColor(cc.color(80, 80, 80))
                img.setColor(cc.color(80, 80, 80))
                NumUnit.initImage(head.x + 45, head.y - 35, resPlist.icon_lock, scrollView, 1);
            }
        }

        // 设置滑动方向
        scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
        // 可视区域大小
        scrollView.setSize(cc.size(this.scroll_W, this.scroll_H));
        // 总区域大小
        scrollView.setInnerContainerSize(cc.size(this.scroll_W, all_heroH));
        scrollView.setPosition(cc.p(this._bg.x - this._bg.width / 2 + 30, this._bg.y - this._bg.height / 2 + 20));
        // 是否回弹
        //this.scrollView.setBounceEnabled(true);
        this.addChild(scrollView, 2);
    },

    onSelect:function(targe) {
        if(!targe.isHave)
        {
            if(targe.tag==9001||targe.tag==9002||targe.tag==9003||targe.tag==9004){ NumUnit.prompts(LbReward.tip("head", Number(targe.tag))); return; }   // T185/J285
            NumUnit.prompts(LANSTR.FriendshipItemRender_weijihuo);
            return
        }
        EventDispatcher.shared().addListener(SVRCMD.ChangeIcon, function (cmd, data) {
            EventDispatcher.shared().removeListenerByDelgate(this, SVRCMD.ChangeIcon);
            Loading.remove();
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode) {
                return;
            }

            this.onClose();
        }, this);

        Loading.add();
        Netty.shared().sendPackage(SVRCMD.ChangeIcon, [parseInt(targe.tag), 1]);   // T303: 1 = người chơi tự chọn (server phân biệt với lệnh tự động của MainScene.checkPlayerHead)
    },

    onExit : function() {
        if(this._bg)
            cc.eventManager.removeListeners(this._bg);
        this._super();
    }
});