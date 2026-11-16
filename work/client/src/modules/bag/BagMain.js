/**
 * Created by Administrator on 2014/6/10.
 *
 * "背包"主界面
 */
var BagMainLayer = BaseLayer.extend({

    _bg: null,
    _select: 0, // 当前选中页签
    _sprite_select: null,  // 页签选中时，加一层图在上面
    _sprite_select_txt: null,
    _layer: null,

    _scrollView: null,
    _scroll_W: 0,     // 滚动条宽 高
    _scroll_H: 0,
    _itemH: 100, // 单个物品的高度
    _gap: 10, // 滚动条间个物品间距

    _all_arr: null,   // 全部物品
    _soul_arr: null,  // 魂魄
    _consume_arr: null,  // 消耗品（加经验道具、扫荡劵、卖钱道具）
    _chip_arr: null,  // 碎片
    _equip_arr: null, // 忍术

    _now_all: null, // 当前滚动条显示数组

    tabName: [],
    //        [LANSTR.BagMainLayer_tabName01, LANSTR.BagMainLayer_tabName02, LANSTR.BagMainLayer_tabName03, LANSTR.BagMainLayer_tabName04, LANSTR.BagMainLayer_tabName05, LANSTR.BagMainLayer_tabName06],

    ctor: function() {
        this.onEase = false;
        this._super();
    },

    addRes: function() {
        this._super(res_bag);
    },

    initLayer: function() {
        this._super();

        this.tabName.push(LANSTR.BagMainLayer_tabName01);
        this.tabName.push(LANSTR.BagMainLayer_tabName02);
        this.tabName.push(LANSTR.BagMainLayer_tabName03);
        this.tabName.push(LANSTR.BagMainLayer_tabName04);
        this.tabName.push(LANSTR.BagMainLayer_tabName05);
        this.tabName.push(LANSTR.BagMainLayer_tabName06);

        MAINSCENE.currentViewStatus = MAINSCENE.FIGHT_AREA_VIEW;

        this.init_bg();

        this._all_arr = [];
        this._soul_arr = [];
        this._consume_arr = [];
        this._chip_arr = [];
        this._equip_arr = [];
        BagMainLayer.USE_ITEM = false;

        for (var i = 0; i < gamePlayer.items.length; i++)
        {
            if (gamePlayer.items[i].bag_type == ITEMTYPE_HEADFRAME)
                continue;
            this._all_arr.push(gamePlayer.items[i]);
        }
        for (var j = 0; j < gamePlayer.equips.length; j++)
        {
            this._all_arr.push(gamePlayer.equips[j]);
        }
        this.init_data();
    },

    init_bg: function() {

        this._bg = NumUnit.initImage(WINSIZE.width / 2 + 140, WINSIZE.height / 2 - 30, BagRes.bag_mainpanel, this, 1);
        NumUnit.initBtnBack(50, WINSIZE.height - 50, this, this.onClose, 1);

        this._scroll_W = this._bg.width - 60;
        this._scroll_H = this._bg.height - 60;

        // 页签
        var tablt_select = cc.Menu.create();
        for (var i = 0; i < BAGCONST.BAG_TAB_NUM; i++)
        {
            var btn = new cc.MenuItemImage(resPlist.tap_up, resPlist.tap_up, this.onTableSelect, this);
            btn.anchorX = 1;
            btn.x = this._bg.x + this._bg.width / 2 + btn.width - 35;
            btn.y = this._bg.y + this._bg.height / 2 - 75 * (i + 1);
            btn.tag = BAGCONST.BAG_TAB_ALL + i;
            NumUnit.initLabelBlack(btn.width - 50, btn.height / 2, btn, Cache.languageConfig.BagMainLayer_labelSize, this.tabName[i], null, null, 0, 0);
            tablt_select.addChild(btn);
        }
        tablt_select.setPosition(0, 0);
        this.addChild(tablt_select, 0);

        // 选中页签时加一层假的覆盖其上
        this._sprite_select = NumUnit.initImage(btn.x, this._bg.y + this._bg.height / 2 - 75 * (this._select % 1000 + 1), resPlist.tap_down, this, 2, 1);
        this._sprite_select_txt = NumUnit.initLabelBlack(this._sprite_select.width - 50, this._sprite_select.height / 2, this._sprite_select, Cache.languageConfig.BagMainLayer_labelSize, this.tabName[0], gameColor.brown, null, 0, 0);

        var _this = this;
        // 监听背包忍术（装备）数据
        EventDispatcher.shared().addListener(SVRCMD.Equip, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
                return;

            if (BagMainLayer.USE_ITEM)
                return;
            _this.updateBagEquip(data.data);
        }, Delgate.delgate_BagView);

        // 监听背包道具数据
        EventDispatcher.shared().addListener(SVRCMD.Item, function(cmd, data) {
            var errorcode = pkgReader.getPkgError(data);
            if (errorcode)
                return;
            if (BagMainLayer.USE_ITEM)
                return;
            _this.updateBagItem(data.data);
        }, Delgate.delgate_BagView);

        // 更新背包
        EventDispatcher.shared().addListener(EventConst.updateBag, function() {
            _this._all_arr = [];
            for (var i = 0; i < gamePlayer.items.length; i++)
            {
                if (gamePlayer.items[i].bag_type == ITEMTYPE_HEADFRAME)
                    continue;
                _this._all_arr.push(gamePlayer.items[i]);
            }
            for (var j = 0; j < gamePlayer.equips.length; j++)
            {
                _this._all_arr.push(gamePlayer.equips[j]);
            }
            _this.init_data();
        }, Delgate.delgate_BagView);

        // 删除背包左侧界面
        EventDispatcher.shared().addListener(EventConst.delBagPopup, function() {
            if (_this._layer)
            {
                _this._layer.removeFromParent();
                _this._layer = null;
            }
        }, Delgate.delgate_BagView);
    },

    // 背包物品数据
    init_data: function() {

        this._now_all = [];
        if (this._select == BAGCONST.BAG_TAB_ALL)         // 全部
        {
            this._now_all = this._all_arr;
            this._now_all.sort(function(a, b){
                if(a.bag_type == ITEMTYPE_BOX_SINGLE)
                    return -1;
                else if(b.bag_type == ITEMTYPE_BOX_SINGLE)
                {
                    return 1
                }
                else{
                    return 0
                }
            });
        }
        else if (this._select == BAGCONST.BAG_TAB_SOUL)   // 魂魄
        {
            for (var i = 0; i < this._all_arr.length; i++)
            {
                if (this._all_arr[i].bag_type == ITEMTYPE_SOUL)
                    this._now_all.push(this._all_arr[i]);
            }
        }
        else if (this._select == BAGCONST.BAG_TAB_NINJUTSU)   // 忍术
        {
            for (var i = 0; i < this._all_arr.length; i++)
            {
                if (this._all_arr[i].bag_type == BAGCONST.GAG_TYPE_EQUIP)
                    this._now_all.push(this._all_arr[i]);
            }
        }
        else if (this._select == BAGCONST.BAG_TAB_ANIMAL)   // 尾兽
        {
            for (var i = 0; i < this._all_arr.length; i++)
            {
                if (this._all_arr[i].bag_type == ITEMTYPE_ANIMAL)
                    this._now_all.push(this._all_arr[i]);
            }
        }
        else if (this._select == BAGCONST.BAG_TAB_CONSUMABLES)   // 消耗品
        {
            for (var i = 0; i < this._all_arr.length; i++)
            {
                if (this._all_arr[i].bag_type == ITEMTYPE_EXP || this._all_arr[i].bag_type == ITEMTYPE_MOPUP ||
                    this._all_arr[i].bag_type == ITEMTYPE_SELLMONEY || this._all_arr[i].bag_type == ITEMTYPE_TREASURE || this._all_arr[i].bag_type == ITEMTYPE_BOX_SINGLE)
                    this._now_all.push(this._all_arr[i]);
            }


            this._now_all.sort(function(a, b){
                if(a.bag_type == ITEMTYPE_BOX_SINGLE)
                    return -1;
                else if(b.bag_type == ITEMTYPE_BOX_SINGLE)
                {
                    return 1
                }
                else{
                    return 0
                }
            });
        }
        else if (this._select == BAGCONST.BAG_TAB_CHIP)   // 碎片
        {
            for (var i = 0; i < this._all_arr.length; i++)
            {
                if (this._all_arr[i].bag_type == ITEMTYPE_CHIP)
                    this._now_all.push(this._all_arr[i]);
            }
        }

        var len = this._now_all.length; // 物品个数
        if (len <= 0)
            return;
        var all_bag_height = (this._itemH + this._gap) * (Math.ceil(len / 4)); // 全部物品总高度

        if (all_bag_height < this._scroll_H)
            all_bag_height = this._scroll_H;

        // 创建滚动条 + các ô dùng lại: chỉ tạo MỘT lần, các lần sau chỉ đổi dữ liệu và vẽ lại ô đang thấy
        if (!this._scrollView)
        {
            this._scrollView = ccui.ScrollView.create();
            // 设置滑动方向
            this._scrollView.setDirection(ccui.ScrollView.DIR_VERTICAL);
            // 可视区域大小
            this._scrollView.setSize(cc.size(this._scroll_W, this._scroll_H));
            // 总区域大小 (giữ đủ chiều cao để thanh cuộn dài ĐÚNG như bản cũ)
            this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, all_bag_height));
            this._scrollView.setPosition(cc.p(this._bg.x - this._bg.width / 2 + 30, this._bg.y - this._bg.height / 2 + 30));
            // 裁切类型(及遮罩)
            this._scrollView.setClippingType(ccui.Layout.CLIPPING_SCISSOR);
            // 是否回弹
            this.addChild(this._scrollView, 2);
            this._cells = [];
            this._cellUsed = 0;
            this._renderKey = "";
            this._bakedHeads = {};
            // 3 lớp con: nút (dưới) → ảnh đầu/mảnh (giữa) → khung/huy hiệu/số (trên)
            // Bản cũ: mỗi ô một ClippingNode ⇒ mỗi frame phải vẽ stencil cho từng ô (~1,4 ms/ô trên WebGL).
            // Nay ảnh đầu được "nướng" sẵn (cắt theo mask) một lần cho mỗi icon ⇒ chỉ còn sprite thường.
            var inner = this._scrollView.getInnerContainer();
            this._btnLayer = cc.Node.create();
            inner.addChild(this._btnLayer);
            this._headLayer = cc.Node.create();
            inner.addChild(this._headLayer);
            this._topLayer = cc.Node.create();
            inner.addChild(this._topLayer);
            // 每帧 kiểm tra vùng nhìn — chỉ vẽ lại khi vùng thấy / dữ liệu đổi
            this.schedule(this.onCellTick, 0);
        }
        else
        {
            this._scrollView.setInnerContainerSize(cc.size(this._scroll_W, all_bag_height));
            this._scrollView.jumpToTop();
            this._renderKey = "";
        }

        this._bag_height = all_bag_height;
        this.refreshCells(true);
    },

    // 每帧 gọi — refreshCells tự so vùng thấy nên gần như không tốn gì
    onCellTick: function() {
        this.refreshCells(false);
    },

    // Tính dòng đầu/cuối đang thấy (cộng 1 dòng đệm mỗi phía) rồi vẽ lại nếu vùng thấy đổi
    refreshCells: function(force) {
        if (!this._scrollView || !this._cells || !this._now_all)
            return;
        var len = this._now_all.length;
        var allH = this._bag_height;
        if (len <= 0 || !allH)
            return;
        var rowH = this._itemH + this._gap;
        var rows = Math.ceil(len / 4);
        // đáy khung nhìn quy về toạ độ innerContainer (đúng dù ScrollView nằm ở đâu)
        var inner = this._scrollView.getInnerContainer();
        var p = inner.convertToNodeSpace(this._scrollView.convertToWorldSpace(cc.p(0, 0)));
        var base = allH - this._itemH / 2 + this._gap / 2 - 10;
        var top = p.y + this._scroll_H;
        var first = Math.floor((base - this._itemH / 2 - top) / rowH) - 1;
        var last = Math.ceil((base + this._itemH / 2 - p.y) / rowH) + 1;
        if (first < 0)
            first = 0;
        if (last > rows - 1)
            last = rows - 1;
        var key = first + "|" + last + "|" + len + "|" + allH + "|" + this._select;
        if (!force && key == this._renderKey)
            return;
        this._renderKey = key;
        this.showCells(first, last);
    },

    // Chỉ dựng các ô trong [firstRow, lastRow]; ô thừa ẩn đi nhưng giữ lại để dùng lại
    showCells: function(firstRow, lastRow) {
        var len = this._now_all.length;
        var used = 0;
        for (var r = firstRow; r <= lastRow; r++)
        {
            for (var c = 0; c < 4; c++)
            {
                var idx = r * 4 + c;
                if (idx >= len)
                    break;
                this.fillCell(this.cellAt(used), idx);
                used++;
            }
        }
        for (var i = used; i < this._cellUsed; i++)
            this.hideCell(this._cells[i]);
        this._cellUsed = used;
    },

    // Ẩn ô (giữ lại node để dùng lại)
    hideCell: function(cell) {
        cell.btn.setVisible(false);
        cell.head.setVisible(false);
        cell.top.setVisible(false);
        cell.frame.setVisible(false);
        cell.badge.setVisible(false);
        cell.green.setVisible(false);
        cell.label.setVisible(false);
    },

    // Lấy ô thứ i, chưa có thì tạo mới
    cellAt: function(i) {
        var cell = this._cells[i];
        if (!cell)
        {
            cell = this.createCell();
            this._cells[i] = cell;
        }
        return cell;
    },

    // Tạo 1 ô dùng lại. Thứ tự/hình giữ ĐÚNG bản cũ (nút → ảnh đầu → khung → huy hiệu → dấu tích → nhãn số)
    // nhưng ảnh đầu là sprite thường đã cắt sẵn theo mask, không cần ClippingNode mỗi ô.
    createCell: function() {
        var cell = {headTex: "", topTex: "", frameTex: "#item_frame_1.png", badgeTex: "", amount: null};

        var btn = ccui.Button.create();
        btn.anchorX = btn.anchorY = 0.5;
        btn.addTouchEventListener(this.touchEvent, this);
        this._btnLayer.addChild(btn);
        cell.btn = btn;

        cell.head = NumUnit.initImage(0, 0, UiRes.hun_mask, this._headLayer);
        cell.head.setVisible(false);

        // Lớp trên: khung chất lượng (img_top) / khung vật phẩm / huy hiệu / dấu tích / số lượng
        cell.top = NumUnit.initImage(0, 0, UiRes.hun_mask, this._topLayer);
        cell.top.setVisible(false);
        cell.frame = NumUnit.initImage(0, 0, "#item_frame_1.png", this._topLayer);
        cell.frame.setVisible(false);
        cell.badge = NumUnit.initImage(0, 0, UiRes.bag_icon_hun, this._topLayer);
        cell.badge.setVisible(false);
        cell.green = NumUnit.initImage(0, 0, BagRes.bag_icon_greenconfirm, this._topLayer);
        cell.green.setVisible(false);
        cell.label = NumUnit.initLabel(0, 0, this._topLayer, 26, 0, cc.color.WHITE, null, 0, 0, 1);
        cell.label.setVisible(false);

        return cell;
    },

    // Lấy sprite frame ĐỒNG BỘ từ cache (setTexture/create bằng chuỗi nạp bất đồng bộ ⇒ size 0 lúc dựng ô)
    spFrame: function(name) {
        if (!name)
            return null;
        var n = name.charAt(0) == "#" ? name.substring(1) : name;
        return cc.spriteFrameCache.getSpriteFrame(n);
    },

    // Ảnh HTML gốc của texture (để vẽ vào canvas)
    texImage: function(tex) {
        if (!tex)
            return null;
        if (tex.getHtmlElementObj && tex.getHtmlElementObj())
            return tex.getHtmlElementObj();
        return tex.image || tex._htmlTexture || null;
    },

    // Đổi ảnh sprite, chỉ khi ảnh khác lần trước
    setImg: function(cell, key, sp, name) {
        if (cell[key] === name)
            return;
        var sf = this.spFrame(name);
        if (sf)
            sp.setSpriteFrame(sf);
        else
            sp.setTexture(name);
        cell[key] = name;
    },

    // "Nướng" ảnh đầu đã cắt theo mask, MỘT lần cho mỗi icon rồi dùng sprite thường.
    // Bản cũ dùng ClippingNode cho từng ô; stencil này là chi phí lớn nhất mỗi frame trên WebGL.
    // Kết quả giống hệt: ảnh đầu nằm ở tâm ô, cửa sổ cắt = mask 84x86 cũng ở tâm ô (mask lệch lên 1px
    // vì bản gốc đặt ảnh ở (clipper.width/2, clipper.width/2) cho cả x lẫn y).
    bakedHead: function(bottomName) {
        if (this._bakedHeads[bottomName] !== undefined)
            return this._bakedHeads[bottomName];
        this._bakedHeads[bottomName] = null;

        var psf = this.spFrame(bottomName);
        var msf = this.spFrame(UiRes.hun_mask);
        if (!psf || !msf)
            return null;
        var pr = psf.getRect(), mr = msf.getRect();
        var pw = pr.width, ph = pr.height, mw = mr.width, mh = mr.height;
        if (!pw || !ph || !mw || !mh)
            return null;

        // cửa sổ cắt trong ảnh đầu (toạ độ ảnh, y hướng xuống)
        var srcX = Math.round(pw / 2 - mw / 2);
        var srcY = Math.round(ph / 2 - mh / 2 - (mh / 2 - mw / 2));
        var dstX = 0, dstY = 0, dw = mw, dh = mh;
        if (srcX < 0) { dstX = -srcX; dw += srcX; srcX = 0; }
        if (srcY < 0) { dstY = -srcY; dh += srcY; srcY = 0; }
        if (srcX + dw > pw) dw = pw - srcX;
        if (srcY + dh > ph) dh = ph - srcY;
        if (dw <= 0 || dh <= 0)
            return null;

        var himg = this.texImage(psf.getTexture());
        var mimg = this.texImage(msf.getTexture());
        if (!himg || !mimg)
            return null;

        var cv = document.createElement("canvas");
        cv.width = mw;
        cv.height = mh;
        var ctx = cv.getContext("2d");
        ctx.drawImage(himg, pr.x + srcX, pr.y + srcY, dw, dh, dstX, dstY, dw, dh);

        // mask: giữ đúng phần mask có alpha > 0 (stencil cũ bỏ hẳn pixel alpha = 0)
        var mcv = document.createElement("canvas");
        mcv.width = mw;
        mcv.height = mh;
        var mctx = mcv.getContext("2d");
        mctx.drawImage(mimg, mr.x, mr.y, mw, mh, 0, 0, mw, mh);
        var md = mctx.getImageData(0, 0, mw, mh).data;
        var hd = ctx.getImageData(0, 0, mw, mh);
        var hpx = hd.data;
        for (var i = 3; i < hpx.length; i += 4)
            if (md[i] < 1)
                hpx[i] = 0;
        ctx.putImageData(hd, 0, 0);

        var tex = new cc.Texture2D();
        tex.initWithElement(cv);
        tex.handleLoadedTexture();
        var sf = cc.SpriteFrame.create(tex, cc.rect(0, 0, mw, mh));
        this._bakedHeads[bottomName] = sf;
        return sf;
    },

    // Dựng ảnh đầu/mảnh cho ô hồn/mảnh: ảnh đã cắt đặt đúng tâm ô như bản cũ, khung chất lượng đè lên trên
    layoutClip: function(cell, px, py, bottomName, topName) {
        var baked = this.bakedHead(bottomName);
        if (baked)
        {
            if (cell.headTex != bottomName)
            {
                cell.head.setSpriteFrame(baked);
                cell.headTex = bottomName;
            }
            cell.head.setPosition(px, py);
        }
        cell.head.setVisible(!!baked);
        var ts = this.spFrame(topName);
        if (ts)
        {
            this.setImg(cell, "topTex", cell.top, topName);
            cell.top.setPosition(px, py);
        }
        cell.top.setVisible(!!ts);
    },

    // Vẽ vật phẩm thứ idx vào 1 ô (dùng lại node)
    fillCell: function(cell, idx) {
        var it = this._now_all[idx];
        var btn = cell.btn;
        btn.tag = idx;

        // Vị trí: 4 ô 1 dòng — giữ nguyên công thức bản cũ
        var index = idx % 4;
        var px = 0;
        if (index == 0)
            px = this._scroll_W / 8;
        else if (index == 1)
            px = this._scroll_W / 8 * 3;
        else if (index == 2)
            px = this._scroll_W / 8 * 5;
        else
            px = this._scroll_W / 8 * 7;
        var py = this._bag_height - this._itemH / 2 - (this._itemH + this._gap) * parseInt(idx / 4) + this._gap / 2 - 10;
        btn.setPosition(px, py);

        var type = it.bag_type;
        var known = true;
        if (type == ITEMTYPE_SOUL || type == ITEMTYPE_CHIP)  // 魂魄 / 碎片
            btn.loadTextures("bag_hun_iconlevel_" + it.config.quality + ".png", "bag_hun_iconlevel_" + it.config.quality + ".png", "", ccui.Widget.PLIST_TEXTURE);
        else if (type == ITEMTYPE_EQUIP)   // 忍术
            btn.loadTextures("equip_" + it.config.img_id + ".jpg", "equip_" + it.config.img_id + ".jpg", "", ccui.Widget.PLIST_TEXTURE);
        else if (type == ITEMTYPE_ANIMAL || type == ITEMTYPE_EXP || type == ITEMTYPE_MOPUP || type == ITEMTYPE_SELLMONEY
            || type == ITEMTYPE_TREASURE || type == ITEMTYPE_BOX_ALl || type == ITEMTYPE_BOX_SINGLE)   // 尾兽 / 消耗品
            btn.loadTextures("item_" + it.config.icon_id + ".jpg", "item_" + it.config.icon_id + ".jpg", "", ccui.Widget.PLIST_TEXTURE);
        else
            known = false;   // loại lạ: bản cũ không nạp ảnh cho nút (nút rỗng)

        btn.setVisible(known);
        var bw = known ? btn.width : 0;
        var bh = known ? btn.height : 0;

        if (type == ITEMTYPE_SOUL)  // 魂魄
        {
            this.layoutClip(cell, px, py, "#head_" + it.config.icon_id + ".jpg", "#bag_hun_iconlevel_" + it.config.quality + ".png");
            cell.frame.setVisible(false);
            cell.badge.setVisible(true);
            this.setImg(cell, "badgeTex", cell.badge, UiRes.bag_icon_hun);
            cell.badge.setPosition(px - bw / 2 + 25, py + bh / 2 - 20);
            cell.green.setVisible(false);
        }
        else if (type == ITEMTYPE_CHIP)   // 碎片
        {
            this.layoutClip(cell, px, py, "#equip_" + it.config.icon_id + ".jpg", "#bag_hun_iconlevel_" + it.config.quality + ".png");
            cell.frame.setVisible(false);
            cell.badge.setVisible(true);
            this.setImg(cell, "badgeTex", cell.badge, UiRes.bag_icon_piece);
            cell.badge.setPosition(px - bw / 2 + 20, py + bh / 2 - 20);
            var piece = Config.equip[it.config.merge_id];
            if (piece && it.amount >= piece.forge_amount)
            {
                cell.green.setVisible(true);
                cell.green.setPosition(px - bw / 2 + 15, py - bh / 2 + 15);
            }
            else
                cell.green.setVisible(false);
        }
        else
        {
            cell.head.setVisible(false);
            cell.top.setVisible(false);
            cell.badge.setVisible(false);
            cell.green.setVisible(false);
            cell.frame.setVisible(true);
            cell.frame.setPosition(px, py);
            this.setImg(cell, "frameTex", cell.frame, "#item_frame_" + it.config.quality + ".png");
        }

        var num = cell.label;
        if (cell.amount !== it.amount)
        {
            num.setString("" + it.amount);
            cell.amount = it.amount;
        }
        num.setPosition(px + bw / 2 - 10, py - bh / 2 + 15);
        num.visible = it.amount > 1;
    },
    // 选择页签
    onTableSelect: function(btn) {
        if (this._select == btn.tag)
            return;
        this._select = btn.tag;
        this.init_data();
        this._sprite_select.y = this._bg.y + this._bg.height / 2 - 75 * (this._select + 1);
        this._sprite_select_txt.setString(this.tabName[this._select]);
        cc.log("切页" + btn.tag);
    },

    // 点击按钮 左侧弹出弹窗
    touchEvent: function(sender, type) {
        switch (type)
        {
            case ccui.Widget.TOUCH_ENDED:
                if (this._layer)
                {
                    this._layer.removeFromParent();
                    // 删除监听
                    EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_BagItem);

                    this._layer = new BagItemPopup(this._now_all[sender.tag]);
                    this._layer.setPosition(this._bg.x - this._bg.width / 2 - 195, this._bg.y);
                    this.addChild(this._layer);

                    return;
                }

                this._layer = new BagItemPopup(this._now_all[sender.tag]);
                this._layer.setPosition(0, this._bg.y);
                this.addChild(this._layer);

                var action1 = cc.MoveTo.create(0.3, cc.p(this._bg.x - this._bg.width / 2 - 195, this._layer.y));
                this._layer.runAction(cc.Sequence.create(action1));

                break;
            default:
                break;
        }
    },

    // 更新忍术
    updateBagEquip: function(data) {
        var isNewEquip = true;  // 更新的装备是否为新装备 true为是
        for (var i in this._all_arr)
        {
            if (this._all_arr[i].id == data.equip.equip_id)
            {
                isNewEquip = false;
                if (data.equip.amount <= 0)
                {
                    this._all_arr.splice(i, 1);
                    this._layer.removeFromParent();
                    // 删除监听
                    EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_BagItem);
                    this._layer = null;
                    this.init_data();
                    return;
                }
                this._all_arr[i].amount = data.equip.amount;
                this.init_data();
                EventDispatcher.shared().dispatchEvent(EventConst.updateBagEquipAmount, data.equip);
            }
        }
        // 碎片合成装备（当前背包没有该装备时）
        if (isNewEquip && Config.equip[data.equip.equip_id] && data.equip.amount > 0)
        {
            var equip = new Equip(Config.equip[data.equip.equip_id]);
            equip.bag_type = ITEMTYPE_EQUIP;
            equip.amount = data.equip.amount;
            this._all_arr.push(equip);
            this.init_data();
            EventDispatcher.shared().dispatchEvent(EventConst.updateBagEquipAmount, data.equip);
        }
    },

    // 更新道具
    updateBagItem: function(data) {
        var isNewItem = true;
        for (var i in this._all_arr)
        {
            if (this._all_arr[i].id == data.item.item_id)
            {
                isNewItem = false;
                if (data.item.amount <= 0)
                {
                    this._all_arr.splice(i, 1);
                    this._layer.removeFromParent();
                    // 删除监听
                    EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_BagItem);
                    this._layer = null;
                    this.init_data();
                    return;
                }
                this._all_arr[i].amount = data.item.amount;
                this.init_data();
                EventDispatcher.shared().dispatchEvent(EventConst.updateBagItemAmount, data.item);
                return;
            }
        }
        if (isNewItem && Config.item[data.item.item_id] && data.item.amount > 0)
        {
            var item = new Item(Config.item[data.item.item_id]);
            item.bag_type = item.config.item_type;
            item.amount = data.item.amount;
            this._all_arr.push(item);
            this.init_data();
            EventDispatcher.shared().dispatchEvent(EventConst.updateBagItemAmount, data.item);
        }
    },

    onClose: function() {
        this.parent.selectNone();
        if (MainSceneLayer.openDropMenu && this.parent.drop_menu)
            this.parent.drop_menu.openMenu();
        this._super();
    },

    onExit: function() {
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_BagView);
        EventDispatcher.shared().removeListenerByDelgate(Delgate.delgate_BagItem);
        EventDispatcher.shared().dispatchEvent(EventConst.redMarkActivity);
        EventDispatcher.shared().dispatchEvent(EventConst.updateDefTeam, [gameArmy.pk_def_str]);
        EventDispatcher.shared().dispatchEvent(EventConst.updateUnionWarArmy, [gameArmy.union_war_str]);
        this._super();
    }
});


BagMainLayer.USE_ITEM = false;  // 使用道具获得物品
