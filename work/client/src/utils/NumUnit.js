/**
 * Created by Administrator on 2014/5/20.
 */

var NumUnit = {};

// WEB-ONLY: lớp phủ màu kiểu gốc = cc.Sprite.create() KHÔNG ảnh + setTextureRect + setColor/setOpacity (23 chỗ: lớp tối
// khi chọn ninja, greyMask trận...). Native vẽ khối màu; cocos2d-html5 KHÔNG vẽ sprite thiếu texture ⇒ web mất lớp tối
// (ninja đã chọn vẫn sáng, khó nhìn — người dùng 20/11). Vá MỘT chỗ: sprite chưa có texture khi đặt khung ⇒ gán ảnh
// trắng đúng cỡ khung (đệm theo cỡ) ⇒ màu/độ mờ tô lên như native. Native không đụng tới.
if (typeof cc !== "undefined" && cc.sys && !cc.sys.isNative && cc.Sprite && cc.Sprite.prototype.setTextureRect) {
    (function () {
        var orig = cc.Sprite.prototype.setTextureRect, cache = {};
        var whiteTex = function (w, h) {
            w = Math.max(2, Math.ceil(w)); h = Math.max(2, Math.ceil(h));
            var k = w + "x" + h;
            if (cache[k]) return cache[k];
            var cv = document.createElement("canvas"); cv.width = w; cv.height = h;
            var g = cv.getContext("2d"); g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
            var t = new cc.Texture2D(); t.initWithElement(cv); t.handleLoadedTexture();
            return (cache[k] = t);
        };
        cc.Sprite.prototype.setTextureRect = function (rect) {
            if (rect && !this._texture && rect.width > 0 && rect.height > 0 && !this._webWhite) {
                this._webWhite = true;
                try { this.setTexture(whiteTex(rect.width, rect.height)); } catch (e) { /* giữ hành vi cũ */ }
            }
            return orig.apply(this, arguments);
        };
    })();
}

/**
 * 文本
 * @param width     width == 0 无限长
 * @param height    height 超过此高度，缩小字体，最小为 2
 * @returns {LabelTTF}
 */
NumUnit.initLabel = function(xx, yy, parentContent, fontSize, str, fontColor, fontName, width, height, anchorXX, anchorYY) {

    fontColor = fontColor || cc.color.WHITE;
    fontName = fontName || font.font_name;//Arial  FZZhunYuan-M02S  Founder
    width = width || 0;
    height = height || 0;

    if (str === undefined) str = "";
    if (str === 0) str = "0";
    if (anchorXX === undefined) anchorXX = 0.5;
    if (anchorYY === undefined) anchorYY = 0.5;

    var label = cc.LabelTTF.create(str, fontName, fontSize);
    label.setDimensions(cc.size(width, 0));

    label.attr({
        anchorX: anchorXX,
        anchorY: anchorYY,
        x: xx,
        y: yy
    });
    label.setColor(fontColor);
    // 设置左对齐（C++上有用）
    label.setHorizontalAlignment(cc.TEXT_ALIGNMENT_LEFT);

    if (height > 0)
    {
        var hh = height;
        while (label.getContentSize().height > height)
        {
            if (label.getContentSize().height == hh)
                break;

            hh = label.getContentSize().height;
            label.setFontSize(--fontSize);
            if (fontSize <= 2)
                break;
        }
    }

    if (parentContent)
    {
        if (parentContent instanceof ccui.Widget)
            parentContent.addNode(label);
        else
            parentContent.addChild(label);
    }

    return label;
};

/**
 * Nhãn dài hơn khung cha (chuỗi tiếng Việt dài hơn chuỗi gốc của game) thì TỰ THU NHỎ cỡ chữ cho vừa
 * khung, thay vì tràn ra ngoài đè lên nhãn/huy hiệu khác (T3q9 #13/#20/#50 "chữ tràn / đè nhãn").
 * Chỉ áp dụng khi khung cha có bề rộng thật; dừng ở cỡ 10 để chữ còn đọc được.
 */
NumUnit.fitLabelToParent = function(label, parentContent, maxWidth) {
    if (!label)
        return;
    var pw = maxWidth || (parentContent && typeof parentContent.getContentSize === 'function'
        ? parentContent.getContentSize().width : 0);
    if (!(pw > 24))
        return;
    var room = pw - 6;
    var fs = label.getFontSize ? label.getFontSize() : 0;
    while (label.getContentSize().width > room && fs > 10)
        label.setFontSize(--fs);
};

/**
 * 创建一个需要解析的文本label
 * @param x
 * @param y
 * @param parent
 * @param str 解析文本
 * @param paras 参数
 * @param color
 * @param fontName
 * @param width
 * @param height
 * @param anchorX
 * @param anchorY
 * @returns {*}
 */
NumUnit.initLabelWithStrParser = function(x, y, parent, str, paras, color, fontName, width, height, anchorX, anchorY, outLineColor, outlineSize) {
    if (!str) return null;
    width = width || 0;
    color = color || cc.color.WHITE;
    fontName = fontName || font.font_name;
    if (anchorX === undefined || anchorX == null) anchorX = 0.5;
    if (anchorY === undefined || anchorY == null) anchorY = 0.5;

    var fontSize = null;
    var originContent = null;
    var originArr = str.match(/\[f\d*\]([\s\S]*)\[\/f\]/);
    if (originArr && originArr.length > 1)
    {
        originContent = originArr[1];
    } else
    {
        originContent = str;
    }
    var fontArr = str.match(/\[f(\d*)\]/);

    if (fontArr && fontArr.length > 1)
    {
        fontSize = fontArr[1];
    } else
    {
        fontSize = 0;
    }

    height = height || /*fontSize*/0;

    if (paras)
    {
        for (var i = 0; i < paras.length; i++)
        {
            originContent = originContent.replace("{$" + i + "}", paras[i]);
        }
    }
    var label = cc.LabelTTF.create(originContent, fontName, fontSize);
    label.setDimensions(cc.size(width, height));

    label.attr({
        anchorX: anchorX,
        anchorY: anchorY,
        x: x,
        y: y
    });
    label.setColor(color);
    // 设置左对齐（C++上有用）
    label.setHorizontalAlignment(cc.TEXT_ALIGNMENT_LEFT);

    if (outLineColor && outlineSize)
        label.enableStroke(outLineColor, outlineSize);

    if (parent)
    {
        if (parent instanceof ccui.Widget)
            parent.addNode(label);
        else
            parent.addChild(label);
    }

    return label;
};

/**
 * 解析带标记字符
 * @returns {*}
 */
NumUnit.stringParser = function() {
    var args = arguments;
    var l = args.length;
    if (l < 1)
        return "";

    var str = args[0];
    var strResult = str.match(/\[f\d*\]([\s\S]*)\[\/f\]/);
    if (strResult)
    {
        str = strResult[1];
    }

    var needToFormat = true;
    if (typeof str == "object")
    {
        needToFormat = false;
    }
    for (var i = 1; i < l; ++i)
    {
        var arg = args[i];
        if (needToFormat)
        {
            while (true)
            {
                var result = null;
                result = str.match(/\{\$\d*\}/);
                if (result)
                    str = str.replace("{$" + (i - 1) + "}", arg);
                else
                    str += "    " + arg;
                break;
            }
        } else
            str += "    " + arg;
    }
    return str;
};

/**
 * 描边文本
 * @param width     width == 0 无限长
 * @param height    height 多少都没用，无效果
 * @returns {LabelTTF}
 */
NumUnit.initLabelYellow = function(xx, yy, parentContent, fontSize, str, fontColor, fontName, width, height, anchorXX, anchorYY) {
    var label = NumUnit.initLabel(xx, yy, parentContent, fontSize, str, fontColor, fontName, width, height, anchorXX, anchorYY);
    label.enableStroke(gameColor.btn_yellow, 3);
    return label;
};

NumUnit.initLabelBlue = function(xx, yy, parentContent, fontSize, str, fontColor, fontName, width, height, anchorXX, anchorYY) {
    var label = NumUnit.initLabel(xx, yy, parentContent, fontSize, str, fontColor, fontName, width, height, anchorXX, anchorYY);
    label.enableStroke(gameColor.btn_blue, 3);
    return label;
};

NumUnit.initLabelBlack = function(xx, yy, parentContent, fontSize, str, fontColor, fontName, width, height, anchorXX, anchorYY) {
    var label = NumUnit.initLabel(xx, yy, parentContent, fontSize, str, fontColor, fontName, width, height, anchorXX, anchorYY);
    label.enableStroke(cc.color.BLACK, 3);
    return label;
};


/**
 * 两色文本  (只有一行)
 * @param anchorXX 只能是 0, 0.5, 1  (默认 0)    // 0.5 是两字中间 非全部字的中间
 * @returns 返回前、后部分的 Label 数组
 */
NumUnit.initLabelTwoColor = function(xx, yy, parentContent, fontSize, str, fontColor, str2, fontColor2, anchorXX, anchorYY, fontName) {

    if (anchorXX === undefined) anchorXX = 0;
    if (anchorYY === undefined) anchorYY = 0;

    var txt = null;
    var txt2 = null;
    if (anchorXX == 0)
    {
        txt = NumUnit.initLabel(xx, yy, parentContent, fontSize, str, fontColor, fontName, 0, 0, 0, anchorYY);
        txt2 = NumUnit.initLabel(xx + txt.getContentSize().width, yy, parentContent, fontSize, str2, fontColor2, fontName, 0, 0, 0, anchorYY);
    } else if (anchorXX == 0.5)
    {
        txt = NumUnit.initLabel(xx, yy, parentContent, fontSize, str, fontColor, fontName, 0, 0, 1, anchorYY);
        txt2 = NumUnit.initLabel(xx, yy, parentContent, fontSize, str2, fontColor2, fontName, 0, 0, 0, anchorYY);
    } else if (anchorXX == 1)
    {
        txt2 = NumUnit.initLabel(xx, yy, parentContent, fontSize, str2, fontColor2, fontName, 0, 0, 1, anchorYY);
        txt = NumUnit.initLabel(xx - txt2.getContentSize().width, yy, parentContent, fontSize, str, fontColor, fontName, 0, 0, 1, anchorYY);
    }

    return [txt, txt2];
};

/**
 * 三段 两色文本  (只能左中对齐，且只有一行)
 * @returns txt
 */
NumUnit.initLabelThree = function(xx, yy, parentContent, fontSize, str1, str2, str3, fontColor1, fontColor2, fontName) {

    var txt = NumUnit.initLabel(xx, yy, parentContent, fontSize, str1, fontColor1, fontName, 0, 0, 0, 0.5);
    var txt2 = NumUnit.initLabel(txt.x + txt.getContentSize().width, yy, parentContent, fontSize, str2, fontColor2, fontName, 0, 0, 0, 0.5);
    var txt3 = NumUnit.initLabel(txt2.x + txt2.getContentSize().width, yy, parentContent, fontSize, str3, fontColor1, fontName, 0, 0, 0, 0.5);

    return txt;
};

/**
 * 闪红光文本
 * @returns  Label
 */
NumUnit.initLabelLight = function(xx, yy, parentContent, fontSize, str, fontColor, fontName, width, height, anchorXX, anchorYY) {
    var txt = NumUnit.initLabel(xx, yy, parentContent, fontSize, str, fontColor, fontName, width, height, anchorXX, anchorYY);

    var color_action = cc.TintBy.create(0.8, 0, -255, -255);
    var color_back = color_action.reverse();
    var seq = cc.Sequence.create(color_action, color_back);
    txt.runAction(cc.RepeatForever.create(seq));

    return txt;
};

/**
 * BMFont文本
 * @param fontName  font.font_green_fnt || font.font_red_fnt || font.font_yellow_fnt
 * @returns {Label}
 */
NumUnit.initLabelBMF = function(xx, yy, parentContent, fontSize, str, fontName, anchorXX, anchorYY) {
    if (anchorXX === undefined) anchorXX = 0.5;
    if (anchorYY === undefined) anchorYY = 0.5;

    var txt = cc.LabelBMFont.create(str, fontName);
    txt.anchorX = anchorXX;
    txt.anchorY = anchorYY;
    txt.scaleX = txt.scaleY = fontSize / 30;
    txt.setPosition(xx, yy);
    if (parentContent)
    {
        if (parentContent instanceof ccui.Widget)
            parentContent.addNode(txt);
        else
            parentContent.addChild(txt);
    }

    return txt;
};

/**
 * 按宽度裁切文本
 * 返回设定宽度的 一定数量的字符 数组
 * @returns {Array}
 */
NumUnit.splitStr = function(str, width, fontName, fontSize) {
    fontName = fontName || font.font_name;

    var getWidth = function(str) {
        var tmpLabel = cc.LabelTTF.create(str, fontName, fontSize);
        return tmpLabel.getContentSize().width;
    };

    var c = str.length,
        i = 0,
        l = parseInt(width / fontSize, 10),
        lines = [];

    while (i < c)
    {
        var last = current = '';

        while (true)
        {
            if (i + l > c)
            {
                break;
            }

            var s = str.substr(i, l);
            if (s.indexOf("\n") > 0)
            {
                l = s.indexOf("\n");
                str = str.replace(/\n/, "");
                break;
            }
            var w = getWidth(s);

            if (w != width)
            {
                if (w > width)
                {
                    current = '-';
                    l--;
                } else
                {
                    current = '+';
                    l++;
                }

                if (last && last != current)
                {
                    if (current == '+')
                    {
                        l--;
                    }
                    break;
                }

                last = current;

            } else
            {
                break;
            }
        }

        lines.push(str.substr(i, l));
        i += l;
    }

    return lines;
};

/** 将数字转成三个一逗号 */
NumUnit.formatNum = function(n) {
    var b = parseInt(n).toString();
    var len = b.length;
    if (len <= 3) { return b; }
    var r = len % 3;
    return r > 0 ? b.slice(0, r) + "," + b.slice(r, len).match(/\d{3}/g).join(",") : b.slice(r, len).match(/\d{3}/g).join(",");
};

/** 图片 sprite */
NumUnit.initImage = function(xx, yy, textureName, parentContent, index, anchorXX, anchorYY) {

    if (index === undefined)
        index = 0;
    if (anchorXX === undefined)
        anchorXX = 0.5;
    if (anchorYY === undefined)
        anchorYY = 0.5;

    var img = cc.Sprite.create(textureName);
    img.anchorX = anchorXX;
    img.anchorY = anchorYY;
    img.x = xx;
    img.y = yy;
    if (parentContent)
    {
        if (parentContent instanceof ccui.Widget)
            parentContent.addNode(img, index);
        else
            parentContent.addChild(img, index);
    }

    return img;
};

/**
 *  两图片合一
 *  scale 只缩小下层图
 */
NumUnit.initImageTwo = function(xx, yy, textureBottom, textureTop, parentContent, index, anchorXX, anchorYY, scale) {

    if (index === undefined)
        index = 0;
    if (scale === undefined)
        scale = 1;
    if (anchorXX === undefined)
        anchorXX = 0.5;
    if (anchorYY === undefined)
        anchorYY = 0.5;

    var img_bottom = null;
    if (typeof (textureBottom) === "string")
        img_bottom = cc.Sprite.create(textureBottom);
    else
        img_bottom = textureBottom;

    var img_top = null;
    if (typeof (textureTop) === "string")
        img_top = cc.Sprite.create(textureTop);
    else
        img_top = textureTop;

    var wid = img_bottom.width >= img_top.width ? img_bottom.width : img_top.width;
    var hei = img_bottom.height >= img_top.height ? img_bottom.height : img_top.height;

    var img = cc.Sprite.create();
    img.width = wid;
    img.height = hei;
    img.anchorX = anchorXX;
    img.anchorY = anchorYY;
    img.x = xx;
    img.y = yy;

    img_bottom.scale = scale;
    img_bottom.setPosition(wid / 2, hei / 2);
    img_top.setPosition(wid / 2, hei / 2);
    img.addChild(img_bottom);
    img.addChild(img_top);

    

    if (parentContent)
    {
        if (parentContent instanceof ccui.Widget)
            parentContent.addNode(img, index);
        else
            parentContent.addChild(img, index);
    }

    return img;
};

/** 图片 UI ImageView */
NumUnit.initImageUI = function(xx, yy, textureName, parentContent, index, anchorXX, anchorYY) {

    if (index === undefined)
        index = 0;
    if (anchorXX === undefined)
        anchorXX = 0.5;
    if (anchorYY === undefined)
        anchorYY = 0.5;

    var imageView = ccui.ImageView.create();
    var texType = ccui.Widget.LOCAL_TEXTURE;
    if (textureName[0] === "#")
    {
        texType = ccui.Widget.PLIST_TEXTURE;
        textureName = textureName.substr(1, textureName.length - 1);
    }

    imageView.loadTexture(textureName, texType);
    imageView.anchorX = anchorXX;
    imageView.anchorY = anchorYY;
    imageView.x = xx;
    imageView.y = yy;

    if (parentContent)
    {
        parentContent.addChild(imageView, index);
    }

    return imageView;
};

/**
 * 物品、装备裁切外框
 * @param textureBottom // 底图（被遮罩） string || cc.Sprite
 * @param textureTop    // 表面图 可为 null  || string || cc.Sprite
 * @param textureMask   // 遮罩图 UiRes.team_frame_mask || UiRes.hun_mask || UiRes.bag_ma
 * @param scale         // 只对 textureBottom / img_bottomsk
 */
NumUnit.initClippingImage = function(xx, yy, textureBottom, textureTop, textureMask, parentContent, index, anchorXX, anchorYY, scale) {

    if (index === undefined)
        index = 0;
    if (anchorXX === undefined)
        anchorXX = 0.5;
    if (anchorYY === undefined)
        anchorYY = 0.5;
    if (scale === undefined)
        scale = 1;

    var img_bottom = null;
    if (typeof (textureBottom) === "string")
        img_bottom = cc.Sprite.create(textureBottom);
    else
        img_bottom = textureBottom;

    img_bottom.scale = scale;

    var wid = img_bottom.width;
    var hei = img_bottom.height;

    if (textureTop)
    {
        var img_top = null;
        if (typeof (textureTop) === "string")
            img_top = cc.Sprite.create(textureTop);
        else
            img_top = textureTop;

        wid = img_bottom.width >= img_top.width ? img_bottom.width : img_top.width;
        hei = img_bottom.height >= img_top.height ? img_bottom.height : img_top.height;
    }

    var img = cc.Node.create();
    img.width = wid;
    img.height = hei;
    img.anchorX = anchorXX;
    img.anchorY = anchorYY;
    img.x = xx;
    img.y = yy;

    // 裁切形状图
    var stencil = cc.Sprite.create(textureMask);
    stencil.setPosition(stencil.width / 2, stencil.height / 2);

    var clipper = cc.ClippingNode.create();
    clipper.attr({
        width: stencil.width,
        height: stencil.height,
        anchorX: 0.5,
        anchorY: 0.5,
        x: wid / 2,
        y: hei / 2
    });
    clipper.setAlphaThreshold(0);
    ////clipper.setInverted(true); // 显示裁切后的部分 true  或 裁切掉的部分 false

    clipper.setStencil(stencil);
    //clipper.addChild(stencil);

    img_bottom.setPosition(clipper.width / 2, clipper.width / 2);
    clipper.addChild(img_bottom);
    img.addChild(clipper);

    // 添加外框
    if (img_top)
    {
        img_top.setPosition(wid / 2, hei / 2);
        img.addChild(img_top);
    }

    if (parentContent)
    {
        if (parentContent instanceof ccui.Widget)
            parentContent.addNode(img, index);
        else
            parentContent.addChild(img, index);
    }

    return img;
};

/**
 *  弹窗底图，屏蔽下层点击，用于点击空白处关闭弹窗的地方
 *  textureName     string || cc.Node
 */
NumUnit.initPopupBg = function(xx, yy, textureName, parentContent, index) {
    if (index === undefined)
        index = 0;

    var bg = null;
    if (typeof (textureName) === "string")
        bg = cc.Sprite.create(textureName);
    else
        bg = textureName;

    bg.setPosition(xx, yy);
    if (parentContent)
    {
        parentContent.addChild(bg, index);
    }

    cc.eventManager.addListener(cc.EventListener.create({
        event: cc.EventListener.TOUCH_ONE_BY_ONE,
        swallowTouches: true,
        onTouchBegan: function(touch, event) {
            var target = event.getCurrentTarget();
            var locationInNode = target.convertToNodeSpace(touch.getLocation());
            var s = target.getContentSize();
            var rect = cc.rect(0, 0, s.width, s.height);

            // 点击到背景框
            if (cc.rectContainsPoint(rect, locationInNode))
            {
                return true;
            }
            return false;
        }
    }), bg);

    return bg;
};

/**
 * 9宫格
 * @param type aboard_explain_small.png(1)(小) || aboard_black.png(2)(黑) || aboard_bag.png(3) (小深色)
 *             aborad_panel.png(4)
 */
NumUnit.initScale9Sprite = function(xx, yy, wid, hei, parentContent, type, index, anchorXX, anchorYY) {
    if (type === undefined)
        type = 1;
    if (index === undefined)
        index = 0;
    if (anchorXX === undefined)
        anchorXX = 0.5;
    if (anchorYY === undefined)
        anchorYY = 0.5;

    var img = null;
    if (type == 1)
        img = cc.Scale9Sprite.createWithSpriteFrameName("aboard_explain_small.png", cc.rect(12, 12, 26, 26));
    else if (type == 2)
        img = cc.Scale9Sprite.createWithSpriteFrameName("aboard_black.png", cc.rect(20, 20, 20, 20));
    else if (type == 3)
        img = cc.Scale9Sprite.createWithSpriteFrameName("aboard_bag.png", cc.rect(12, 12, 16, 16));
    else if (type == 4)
        img = cc.Scale9Sprite.createWithSpriteFrameName("aborad_panel.png", cc.rect(15, 15, 30, 30));
    else if (type == 5)
        img = cc.Scale9Sprite.createWithSpriteFrameName("guild_panel.png", cc.rect(90, 30, 90, 30));
    else if (type == 6)
        img = cc.Scale9Sprite.createWithSpriteFrameName("text_di_red.png", cc.rect(350, 0, 100, 44));
    else if (type == 7)
        img = cc.Scale9Sprite.createWithSpriteFrameName("panel_normal_title.png", cc.rect(350, 0, 100, 44));
    else if (type == 8)
        img = cc.Scale9Sprite.createWithSpriteFrameName("mailbox_floor.png", cc.rect(100, 10, 100, 15));
    else if (type == 9)
        img = cc.Scale9Sprite.createWithSpriteFrameName("war_text_bg.png", cc.rect(100, 10, 10, 5));
    else if (type == 10)
        img = cc.Scale9Sprite.createWithSpriteFrameName("war_team_bg.png", cc.rect(100, 20, 10, 5));
    else if (type == 11)
        img = cc.Scale9Sprite.createWithSpriteFrameName("war_map_name_floor.png", cc.rect(30, 10, 5, 4));
    else if (type == 12)
        img = cc.Scale9Sprite.createWithSpriteFrameName("aboard_select.png", cc.rect(20, 20, 20, 20));
    else if (type == 13)
        img = cc.Scale9Sprite.createWithSpriteFrameName("aboard_server.png", cc.rect(20, 20, 10, 10));
    else if (type == 14)
        img = cc.Scale9Sprite.createWithSpriteFrameName("shadow_defend_bg.png", cc.rect(12, 12, 5, 5));
    else if (type == 15)
        img = cc.Scale9Sprite.createWithSpriteFrameName("aboard_explain.png", cc.rect(30, 30, 40, 40));
    else if (type == 16)
        img = cc.Scale9Sprite.createWithSpriteFrameName("mainScene_sudoku.png", cc.rect(15, 15, 10, 5));
    else if (type == 17)
        img = cc.Scale9Sprite.createWithSpriteFrameName("aboard_activity.png", cc.rect(15, 15, 10, 5));

    img.width = wid;
    img.height = hei;
    img.anchorX = anchorXX;
    img.anchorY = anchorYY;

    img.setPosition(xx, yy);

    if (parentContent)
    {
        if (parentContent instanceof ccui.Widget)
            parentContent.addNode(img, index);
        else
            parentContent.addChild(img, index);
    }

    return img;
};

/**
 * J383: z để gắn popup lên TRÊN CÙNG scene (trên mọi màn đang mở, vd Hub Giáng Sinh z 10000 + vòng quay z 10001).
 * Popup gắn z thấp (0/100) bị màn sự kiện che ⇒ chỉ hiện sau khi đóng màn.
 */
NumUnit.topZ = function(minZ) {
    var z = minZ || 0, scene = cc.director.getRunningScene();
    var ch = scene ? scene.getChildren() : [];
    for (var i = 0; i < ch.length; i++)
        if (ch[i].getLocalZOrder() >= z) z = ch[i].getLocalZOrder() + 1;
    return z;
};

/**
 *  提示信息条
 */
NumUnit.prompts = function(str) {
    if (typeof (str) !== "string")
        return;
    if (str.length <= 0)
        return;

    // J462: câu dài tràn 2 mép màn (1 dòng) ⇒ xuống dòng trong khung WINSIZE − 120
    var maxW = WINSIZE.width - 120;
    var txt = NumUnit.initLabel(0, 0, null, 32, str);
    if (txt.getContentSize().width > maxW) txt = NumUnit.initLabel(0, 0, null, 32, str, null, null, maxW);
    txt.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);

    var bg = NumUnit.initScale9Sprite(WINSIZE.width / 2, WINSIZE.height / 2 - 100, txt.getContentSize().width + 20, txt.getContentSize().height + 14, null, 2);
    var scene = cc.director.getRunningScene();
    scene.addChild(bg, NumUnit.topZ(100));

    txt.setPosition(bg.width / 2, bg.height / 2);
    bg.addChild(txt);

    var action = cc.MoveTo.create(0.3, cc.p(WINSIZE.width / 2, WINSIZE.height / 2));
    var delay = cc.DelayTime.create(3.0);
    var delay2 = cc.DelayTime.create(3.3);
    var fade = cc.FadeTo.create(1.0, 0);
    var remove = function() {
        bg.removeFromParent();
    };
    bg.runAction(cc.Sequence.create(action, delay, fade, cc.CallFunc.create(remove)));
    txt.runAction(cc.Sequence.create(delay2, fade.clone()));
};

/**
 *  提示信息条  无底框 加颜色
 */
NumUnit.promptsColor = function(str, fontName) {
    fontName = fontName || font.font_yellow_fnt;

    var txt = NumUnit.initLabelBMF(0, 0, null, 32, str, fontName);
    txt.setPosition(WINSIZE.width / 2, WINSIZE.height / 2 - 100);
    var scene = cc.director.getRunningScene();
    scene.addChild(txt, 100);

    var action = cc.MoveTo.create(0.3, cc.p(WINSIZE.width / 2, WINSIZE.height / 2));
    var delay = cc.DelayTime.create(3.0);
    var fade = cc.FadeTo.create(1.0, 0);
    var remove = function() {
        txt.removeFromParent();
    };
    txt.runAction(cc.Sequence.create(action, delay, fade, cc.CallFunc.create(remove)));
};

/**
 * 提示信息条  非字符串
 * @param node
 */
NumUnit.promptsNode = function(node) {
    var bg = NumUnit.initScale9Sprite(WINSIZE.width / 2, WINSIZE.height / 2 - 100, node.width + 20, node.height + 14, null, 2);
    var scene = cc.director.getRunningScene();
    scene.addChild(bg, NumUnit.topZ(100));

    node.setPosition(bg.width / 2, bg.height / 2);
    bg.addChild(node);

    var action = cc.MoveTo.create(0.3, cc.p(WINSIZE.width / 2, WINSIZE.height / 2));
    var delay = cc.DelayTime.create(3.0);
    var delay2 = cc.DelayTime.create(3.3);
    var fade = cc.FadeTo.create(1.0, 0);
    var remove = function() {
        bg.removeFromParent();
    };
    bg.runAction(cc.Sequence.create(action, delay, fade, cc.CallFunc.create(remove)));
    var childs = node.getChildren();
    for (var i in childs)
    {
        childs[i].runAction(cc.Sequence.create(delay2.clone(), fade.clone()));
    }
    node.runAction(cc.Sequence.create(delay2.clone(), fade.clone()));
};

/**
 *  提示弹窗
 */
NumUnit.confirm = function(msg, func, showCancelBtn, cancelFunc, customSureBtn, customCancelBtn) {

    cancelFunc = cancelFunc || null;
    customSureBtn = customSureBtn || null;
    customCancelBtn = customCancelBtn || null;

    if (showCancelBtn === undefined)
        showCancelBtn = true;

    var confirm = new Confirm(msg, func, showCancelBtn, cancelFunc, customSureBtn, customCancelBtn);
    cc.director.getRunningScene().addChild(confirm, 200);
    return confirm;
};

/**
 *  提示弹窗 new
 *  size    字体大小
 *  targe   func对象
 */
NumUnit.confirmNew = function(msg, func, targe, size, showCancelBtn, cancelFunc) {

    cancelFunc = cancelFunc || null;

    if (showCancelBtn === undefined)
        showCancelBtn = true;
    if (size === undefined)
        size = 22;

    var confirm = new ConfirmNew(msg, func, targe, size, showCancelBtn, cancelFunc);
    cc.director.getRunningScene().addChild(confirm, 200);
};

/**
 *  给秒数 获取时间  reutrn "00:00"
 */
NumUnit.getTimeString = function(time) {
    if (time < 0)
        return 0;

    var tm = Math.floor(time / 60);
    var ts = Math.floor(time % 60);
    var str = tm < 10 ? "0" + tm : tm;
    str += ":";
    str += ts < 10 ? "0" + ts : ts;

    return str;
};

/**
 *  给秒数 获取时间  return "00:00:00"
 */
NumUnit.getHourString = function(time) {
    if (time < 0)
        return 0;

    var th = Math.floor(time / 3600);
    var tm = Math.floor((time % 3600) / 60);
    var ts = Math.floor((time % 3600) % 60);
    if (th < 10) th = "0" + th;
    if (tm < 10) tm = "0" + tm;
    if (ts < 10) ts = "0" + ts;

    return th + ":" + tm + ":" + ts;
};

/**
 *  给时间搓 获取时间  return "00-00-00 00:00:00"
 */
/**
 * Chuẩn hoá giá trị thời gian trước khi dựng Date. Engine JS của iOS (JSB SpiderMonkey 52)
 * KHÔNG parse chuỗi "YYYY-MM-DD HH:mm:ss" (trả Invalid Date) trong khi V8/web parse được, nên
 * mọi chỗ nhận thời gian từ server/config phải đi qua đây.
 * Nhận: Date | số ms | chuỗi số | chuỗi ngày "YYYY-MM-DD[ HH:mm[:ss]]" (cũng nhận "/" ".").
 */
NumUnit.toDate = function(value) {
    if (value instanceof Date)
        return value;
    if (typeof value === "number")
        return new Date(value);
    if (typeof value === "string")
    {
        var str = value.replace(/^\s+|\s+$/g, "");
        if (/^-?\d+(\.\d+)?$/.test(str))
            return new Date(parseFloat(str));
        var m = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
        if (m)
        {
            // tách số rồi dựng Date theo thành phần — không phụ thuộc bộ parse chuỗi của engine
            return new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10),
                parseInt(m[4] || 0, 10), parseInt(m[5] || 0, 10), parseInt(m[6] || 0, 10));
        }
    }
    return new Date(value);
};

NumUnit.getTimeDesc = function(time) {
    if (time <= 0)
        return 0;

    var allTime = NumUnit.toDate(time);
    var hh = allTime.getHours();
    var mm = allTime.getMinutes();
    var ss = allTime.getSeconds();

    var YY = allTime.getFullYear() + '-';
    var MM = (allTime.getMonth() + 1 < 10 ? '0' + (allTime.getMonth() + 1) : allTime.getMonth() + 1) + '-';
    var DD = (allTime.getDate() < 10 ? '0' + (allTime.getDate()) : allTime.getDate());

    hh = hh < 10 ? ("0" + hh) : hh;
    mm = mm < 10 ? ("0" + mm) : mm;
    ss = ss < 10 ? ("0" + ss) : ss;

    return YY + MM + DD + " " + hh + ":" + mm + ":" + ss;
};

/**
 *  给时间搓 获取时间  return "00-00 00:00:00"
 */
NumUnit.getTimeDesc2 = function(time) {
    if (time <= 0)
        return 0;

    var allTime = NumUnit.toDate(time);
    var hh = allTime.getHours();
    var mm = allTime.getMinutes();
    var ss = allTime.getSeconds();

    var MM = (allTime.getMonth() + 1 < 10 ? '0' + (allTime.getMonth() + 1) : allTime.getMonth() + 1) + '-';
    var DD = (allTime.getDate() < 10 ? '0' + (allTime.getDate()) : allTime.getDate());

    hh = hh < 10 ? ("0" + hh) : hh;
    mm = mm < 10 ? ("0" + mm) : mm;
    ss = ss < 10 ? ("0" + ss) : ss;

    return MM + DD + " " + hh + ":" + mm + ":" + ss;
};

/**
 *  给时间搓 获取时间  return "00:00:00"
 */
NumUnit.getHourAll = function(time) {
    if (time <= 0)
        return 0;

    var allTime = NumUnit.toDate(time);
    var hh = allTime.getHours();
    var mm = allTime.getMinutes();
    var ss = allTime.getSeconds();

    hh = hh < 10 ? ("0" + hh) : hh;
    mm = mm < 10 ? ("0" + mm) : mm;
    ss = ss < 10 ? ("0" + ss) : ss;

    return hh + ":" + mm + ":" + ss;
};

/**
 *  给时间搓 获取时间  return "00:00"
 */
NumUnit.getTimeAll = function(time) {
    if (time <= 0)
        return 0;

    var allTime = NumUnit.toDate(time);
    var hh = allTime.getHours();
    var mm = allTime.getMinutes();

    hh = hh < 10 ? ("0" + hh) : hh;
    mm = mm < 10 ? ("0" + mm) : mm;

    return hh + ":" + mm;
};

/**
 * 字符串开头匹配
 * @param str       要匹配的字符串
 * @param startStr  开头字符串
 * @returns {boolean}
 */
NumUnit.startWith = function(str, startStr) {
    var reg = new RegExp("^" + startStr);
    return reg.test(str);
};


/**
 * 通过角度 获取圆上的坐标
 * @param point 圆心
 * @param r     圆的半径
 * @param du    半径的旋转度数
 * @returns {cc.Point}
 */
NumUnit.getPointByDu = function(point, r, du) {
    var fDushu = du * Math.PI / 180.0;

    var x = (point.x + r * Math.cos(fDushu));
    var y = (point.y + r * Math.sin(fDushu));

    return cc.p(x, y);;
};

/**
 *  创建UIButton
 *  没有 addChild
 */
NumUnit.initButtonUI = function(normal, selected, callback, targe, disabled) {
    if (disabled === undefined)
        disabled = "";

    var uiButton = ccui.Button.create();

    var texType = ccui.Widget.LOCAL_TEXTURE;
    if (normal[0] === "#")
    {
        texType = ccui.Widget.PLIST_TEXTURE;
        normal = normal.substr(1, normal.length - 1);
        selected = selected.substr(1, selected.length - 1);
        if (disabled.length > 0)
            disabled = disabled.substr(1, disabled.length - 1);
    }

    uiButton.loadTextures(normal, selected, disabled, texType);
    // J210 — khung/avatar động quà BXH nằm trong ccui.Button: trên JSB ảnh của nút là sprite C++ (không qua cửa tạo cc.Sprite
    // mà LbReward đã bọc) ⇒ đứng im. Vẽ thêm một cc.Sprite alias làm con của nút (nút vẫn nhận bấm), ẩn ảnh gốc của nút.
    if (texType === ccui.Widget.PLIST_TEXTURE && typeof LbReward !== "undefined" && LbReward.byAlias && LbReward.byAlias(normal)) {
        try {
            var dynSp = cc.Sprite.create("#" + normal);
            // T305: ẩn CẢ 3 ảnh của nút (thường / đang bấm / khoá). Trước chỉ ẩn ảnh đang hiện ⇒ giữ tay trên khung, ccui.Button
            // (UIButton.js _onPressStateChangedToPressed) đổi sang ảnh "đang bấm" = khung tĩnh CỠ GỐC ⇒ khung to ra, thả mới co lại.
            // JSB: getRendererNormal/Clicked/Disabled; web: trường _button*Renderer. Thiếu hết ⇒ ảnh đang hiện (cách cũ).
            var rs = [], fns = ["getRendererNormal", "getRendererClicked", "getRendererDisabled"], ri;
            for (ri = 0; ri < fns.length; ri++) if (typeof uiButton[fns[ri]] === "function") { try { rs.push(uiButton[fns[ri]]()); } catch (eR) { /* bản cũ */ } }
            if (!rs.length) rs = [uiButton._buttonNormalRenderer, uiButton._buttonClickedRenderer, uiButton._buttonDisableRenderer];
            if (!rs[0] && uiButton.getVirtualRenderer) rs = [uiButton.getVirtualRenderer()];
            var hid = 0;
            // _lbVeilOp = 0: ảnh nút cũng được LbReward gắn cờ khung ⇒ lần "hiện lại sau khi khớp" (T304 _unveil) phải giữ 0.
            for (ri = 0; ri < rs.length; ri++) if (rs[ri] && rs[ri].setOpacity) { rs[ri].setOpacity(0); rs[ri]._lbVeilOp = 0; rs[ri]._lbHidden = true; hid++; }
            if (dynSp && hid) {
                dynSp.setPosition(uiButton.width / 2, uiButton.height / 2);
                uiButton.addChild(dynSp, 1);
            }
        } catch (eLb) { /* thiếu API ⇒ giữ ảnh tĩnh của nút */ }
    }

    var touchEvent = function(sender, type) {
        switch (type)
        {
            case ccui.Widget.TOUCH_BEGAN:
                //cc.log("btn_began");
                break;
            case ccui.Widget.TOUCH_MOVED:
                break;
            case ccui.Widget.TOUCH_ENDED:
                //cc.log(sender.tag);
                callback.call(targe, sender);
                break;
            case ccui.Widget.TOUCH_CANCELED:
                break;
            default:
                break;
        }
    };

    uiButton.addTouchEventListener(touchEvent, targe);

    return uiButton;
};

/**
 * 关闭按钮
 * @param zz  层级
 */
NumUnit.initBtnClose = function(xx, yy, parent, callback, zz, targe) {
    if (targe === undefined)
        targe = parent;
    if (zz === undefined)
        zz = 0;

    var btn = new cc.MenuItemImage(UiRes.button_close_up, UiRes.button_close_down, function() {
        SoundManager.playEffect(res.sndBtnClose);
        callback.call(targe);
    }, targe);
    var menu = cc.Menu.create(btn);
    menu.setPosition(xx, yy);
    parent.addChild(menu, zz);

    return menu;
};

/**
 * 回退按钮
 * @param zz  层级
 */
NumUnit.initBtnBack = function(xx, yy, parent, callback, zz, targe) {
    if (targe === undefined)
        targe = parent;
    if (zz === undefined)
        zz = 0;

    var btn = new cc.MenuItemImage(UiRes.button_back_up, UiRes.button_back_down, function() {
        SoundManager.playEffect(res.sndBtnBack);
        callback.call(targe);
    }, targe);
    var menu = cc.Menu.create(btn);
    menu.setPosition(xx, yy);
    parent.addChild(menu, zz);
};

/**
 * 弹窗缓动效果
 * @param targe
 */
NumUnit.easeLayer = function(targe) {
    targe.scaleX = targe.scaleY = 0.7;
    var scale = cc.ScaleTo.create(0.3, 1);
    var ease = cc.EaseBackOut.create(scale);
    targe.runAction(ease);
};

/**
 * 一次动画效果
 * @param parent
 */
NumUnit.onEffectOnce = function(parent, xx, yy, res_skeleton, res_texture, res_name, callback, targe) {
    var effect = DragonBonesNode.create(res_skeleton, res_texture, res_name);
    if (effect)
    {
        effect.setPosition(xx, yy);
        if (parent instanceof ccui.Widget)
            parent.addNode(effect);
        else
            parent.addChild(effect);

        // 忍者动作还原
        var animationEnd = function(event) {
            if (effect.visible)
            {
                effect.visible = false;
                if (callback)
                    callback.call(targe);
            }
        };

        if (cc.sys.isNative)
        {
            var listener = cc.EventListenerCustom.create(dragonBones.events.AnimationEvent.LOOP_COMPLETE, animationEnd);
            effect.getEventDispatcher().addEventListenerWithSceneGraphPriority(listener, effect);
        } else
        {
            effect.addEventListener(dragonBones.events.AnimationEvent.LOOP_COMPLETE, animationEnd);
        }

        effect.gotoAndPlay("effect");
        juggler.add(effect);
    }

    return effect;
};

/**
 * 无限动画效果
 * @param parent
 */
NumUnit.onEffectforever = function(parent, xx, yy, res_skeleton, res_texture, res_name, zz) {
    var effect = DragonBonesNode.create(res_skeleton, res_texture, res_name);
    if (effect)
    {
        effect.setPosition(xx, yy);
        if (zz === undefined)
            zz = 0;
        if (parent instanceof ccui.Widget)
            parent.addNode(effect, zz);
        else
            parent.addChild(effect, zz);

        effect.gotoAndPlay("effect");
        juggler.add(effect);
    }

    return effect;
};

/**
 * 在其它时区，获取服务器时间
 * @param tt    时间搓
 * @returns {Date}
 */
NumUnit.getServerTimeByZone = function() {
    var serverTime = Cache.getServerTime() + Cache.timezoneOffset * 1000 + new Date().getTimezoneOffset() * 60000;
    return new Date(serverTime);
};

/**
 * 根据前缀获取序列帧
 * @param prefix
 * @returns {Array}
 */
NumUnit.getFramesByPrefix = function(prefix) {

    var i = 1;
    var frames = [];
    var frame = null;
    do
    {

        frame = cc.spriteFrameCache.getSpriteFrame(prefix + "_" + (i > 9 ? i : ("0" + i)) + ".png");
        if (frame)
        {
            frames.push(frame);
        } else
        {
            break;
        }

    } while (i++);

    if (frames.length > 0)
    {
        return frames;
    }
    else
    {
        //        cc.log("找不到前缀名为"+prefix+"的图片资源！");
        return null;
    }
};

/**
 * 获取icon图片
 * @param data
 * @returns {null}
 */
NumUnit.getIconImageByData = function(data, scale) {
    if (!data) return null;
    var img = null;
    if (data instanceof ConfigItem)
    {
        switch (data.item_type)
        {
            case ITEMTYPE_SOUL:
                img = NumUnit.initClippingImage(0, 0, "#head_" + data.icon_id + ".jpg", "#bag_hun_iconlevel_" + data.quality + ".png", UiRes.hun_mask);
                NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_hun, img);
                break;
            case ITEMTYPE_CHIP:
                img = NumUnit.initClippingImage(0, 0, "#equip_" + data.icon_id + ".jpg", "#bag_hun_iconlevel_" + data.quality + ".png", UiRes.hun_mask);
                NumUnit.initImage(20, img.height - 20, UiRes.bag_icon_piece, img);
                break;
            default:
                img = NumUnit.initImageTwo(0, 0, "#item_" + data.icon_id + ".jpg", "#item_frame_" + data.quality + ".png");
                break;
        }
        return img;
    } else if (data instanceof ConfigEquip)
    {
        img = NumUnit.initImageTwo(0, 0, "#equip_" + data.img_id + ".jpg", "#item_frame_" + data.quality + ".png");
        return img;
    }
    if (scale && img)
    {
        img.setScale(scale);
    }

    return null;
};


NumUnit.getJsonData = function(fileName) {
    //    var filePath = cc.fileUtils.fullPathForFilename( fileName);
    //    var dataString = cc.fileUtils.getStringFromFile(filePath);
    //    return JSON.parse(dataString);

    var fileContent = cc.loader.getRes(fileName);
    return fileContent;
};

/**
 * 本场战斗攻防阵容是否包含指定 heroId
 */
NumUnit.hasHeroId = function(bm, heroId) {
    if (!bm || !bm.attackGroup || !bm.defenceGroup) return false;
    var units = bm.attackGroup.concat(bm.defenceGroup);
    for (var i = 0; i < units.length; i++)
    {
        var unit = units[i];
        if (unit && unit.hero && unit.hero.config && unit.hero.config.id == heroId)
            return true;
    }
    return false;
};

/**
 * 战斗所需人物和技能资源
 * @param bmlist
 * @returns {Array}
 */
NumUnit.prepareLoadingRes = function(bmlist) {
    var heros = [];
    for (var i in bmlist)
    {
        heros = heros.concat(bmlist[i].attackGroup);
        heros = heros.concat(bmlist[i].defenceGroup);
    }

    var heroIcons = [];
    var heroSkillEffects = [];


    // var m = testBattleData
    // for (i in m["agroup"])
    // {
    //     heroData = m["agroup"][i]
    //     if (heroData.heroQuality>=Hero.QUALITY_JUEXING) {
    //         heroIcons.push(heroData.heroId + 1)
    //     } else {
    //         heroIcons.push(heroData.heroId)
    //     }
    // }

    // if (m["dgroup"]) {
    //     for (i in m["dgroup"])
    //     {
    //         heroData = m["dgroup"][i]
    //         if (heroData.heroQuality>=Hero.QUALITY_JUEXING) {
    //             heroIcons.push(heroData.heroId + 1)
    //         } else {
    //             heroIcons.push(heroData.heroId)
    //         }
    //     }
    // } else
    // {
    //     var waveData = Config.chapter_npc[m.chapter_id][m.difficulty][m.wave]

    //     for (i in waveData)
    //     {
    //         heroData = waveData[i]
    //         if (heroData.hero_quality>=Hero.QUALITY_JUEXING) {
    //             heroIcons.push(heroData.hero_id + 1)
    //         } else {
    //             heroIcons.push(heroData.hero_id)
    //         }
    //     }
    // }

    // var heroSkillEffects = [1232];

    // for (i in heroIcons)
    // {
    //     var dd = Config.hero[Math.floor(heroIcons[i] / 10) * 10]
    //     if (dd == null) {
    //         continue
    //     }
    //     for (i = 1; i <= 5; ++i)
    //     {
    //         var k_s = "skill_id_" + i;
    //         var cfg = Config.skill[dd[k_s]]
    //         if (! cfg) {
    //             continue
    //         }

    //         if (cfg.getValByKey("var_1_effect") == SKILLEFFECT_CALL)
    //         {
    //             if (cfg.getValByKey("var_1_base") > 0 && heroIcons.indexOf(cfg.getValByKey("var_1_base")) < 0)
    //             {
    //                 heroIcons.push(cfg.getValByKey("var_1_base"));
    //             }
    //         }
    //         //不死之身特殊buff效果
    //         if (cfg.id == 20324 && heroSkillEffects.indexOf(1096) < 0)
    //         {
    //             heroSkillEffects.push(1096);
    //         }
    //         //佩恩死后复活技能
    //         if (cfg.id == 20384 && heroSkillEffects.indexOf(1158) < 0)
    //         {
    //             heroSkillEffects.push(1158);
    //         }
    //         //佩恩饿鬼道技能
    //         if (cfg.id == 20382 && heroSkillEffects.indexOf(2021) < 0)
    //         {
    //             heroSkillEffects.push(2021);
    //         }
    //         //猿飞土龙技能
    //         if (cfg.id == 20413)
    //         {
    //             if (heroSkillEffects.indexOf(1176) < 0)
    //             {
    //                 heroSkillEffects.push(1176);
    //             }
    //             if (heroSkillEffects.indexOf(2023) < 0)
    //             {
    //                 heroSkillEffects.push(2023);
    //             }
    //         }
    //         //秽土转生buff
    //         if (cfg.id == 20114 && heroSkillEffects.indexOf(1115) < 0)
    //         {
    //             heroSkillEffects.push(1115);
    //         }

    //         //木叶丸吐火技能
    //         if (cfg.id == 20423 && heroSkillEffects.indexOf(2022) < 0)
    //         {
    //             heroSkillEffects.push(2022);
    //         }

    //         //再不斩技能
    //         if (cfg.id == 20065 && heroSkillEffects.indexOf(1236) < 0)
    //         {
    //             heroSkillEffects.push(1236);
    //         }

    //         var skillEffectInfo = FightDataManager.instance().getSkillEffectInfo(cfg.id);
    //         if (!skillEffectInfo) continue;
    //         if (skillEffectInfo.fly_effect_id > 0 && skillEffectInfo.fly_type > 0 && heroSkillEffects.indexOf(skillEffectInfo.fly_effect_id) < 0)
    //         {
    //             heroSkillEffects.push(skillEffectInfo.fly_effect_id);
    //         }
    //         if (skillEffectInfo.hurt_id_1 > 0 && skillEffectInfo.hurt_type_1 > 0 && heroSkillEffects.indexOf(skillEffectInfo.hurt_id_1) < 0)
    //         {
    //             heroSkillEffects.push(skillEffectInfo.hurt_id_1);
    //         }
    //         if (skillEffectInfo.hurt_id_2 > 0 && skillEffectInfo.hurt_type_2 > 0 && heroSkillEffects.indexOf(skillEffectInfo.hurt_id_2) < 0)
    //         {
    //             heroSkillEffects.push(skillEffectInfo.hurt_id_2);
    //         }
    //         var buffEffectInfo = FightDataManager.instance().getBuffEffectInfo(cfg.id);
    //         if (buffEffectInfo && buffEffectInfo.type && buffEffectInfo.effect_id > 0 && heroSkillEffects.indexOf(buffEffectInfo.effect_id) < 0)
    //         {
    //             heroSkillEffects.push(buffEffectInfo.effect_id);
    //         }
    //     }
    // }

    for (i in heros)
    {
        var heroIcon = Hero.getModelId(heros[i].hero);   // J366: skin trong trận
        if (heroIcons.indexOf(heroIcon) < 0)
        {
            heroIcons.push(heroIcon);
        }
        var skills = heros[i].hero.getSkills();
        for (var j in skills)
        {
            if (skills[j].status == 0)
            {
                if (skills[j].config.getValByKey("var_1_effect") == SKILLEFFECT_CALL)
                {
                    if (skills[j].config.getValByKey("var_1_base") > 0 && heroIcons.indexOf(skills[j].config.getValByKey("var_1_base")) < 0)
                    {
                        var heroId = skills[j].config.getValByKey("var_1_base")
                        var callhero = Config.hero[heroId]
                        heroIcons.push(callhero.icon);
                    }
                }
                //不死之身特殊buff效果
                if (skills[j].config.id == 20324 && heroSkillEffects.indexOf(1096) < 0)
                {
                    heroSkillEffects.push(1096);
                }
                //佩恩死后复活技能
                if (skills[j].config.id == 20384 && heroSkillEffects.indexOf(1158) < 0)
                {
                    heroSkillEffects.push(1158);
                }
                //佩恩饿鬼道技能
                if (skills[j].config.id == 20382 && heroSkillEffects.indexOf(2021) < 0)
                {
                    heroSkillEffects.push(2021);
                }
                //猿飞土龙技能
                if (skills[j].config.id == 20413)
                {
                    if (heroSkillEffects.indexOf(1176) < 0)
                    {
                        heroSkillEffects.push(1176);
                    }
                    if (heroSkillEffects.indexOf(2023) < 0)
                    {
                        heroSkillEffects.push(2023);
                    }
                }
                //秽土转生buff
                if (skills[j].config.id == 20114 && heroSkillEffects.indexOf(1115) < 0)
                {
                    heroSkillEffects.push(1115);
                }

                //木叶丸吐火技能
                if (skills[j].config.id == 20423 && heroSkillEffects.indexOf(2022) < 0)
                {
                    heroSkillEffects.push(2022);
                }

                //再不斩技能
                if (skills[j].config.id == 20065 && heroSkillEffects.indexOf(1236) < 0)
                {
                    heroSkillEffects.push(1236);
                }

                var skillEffectInfo = FightDataManager.instance().getSkillEffectInfo(skills[j].config.id);
                if (!skillEffectInfo) continue;
                if (skillEffectInfo.fly_effect_id > 0 && skillEffectInfo.fly_type > 0 && heroSkillEffects.indexOf(skillEffectInfo.fly_effect_id) < 0)
                {
                    heroSkillEffects.push(skillEffectInfo.fly_effect_id);
                }
                if (skillEffectInfo.hurt_id_1 > 0 && skillEffectInfo.hurt_type_1 > 0 && heroSkillEffects.indexOf(skillEffectInfo.hurt_id_1) < 0)
                {
                    heroSkillEffects.push(skillEffectInfo.hurt_id_1);
                }
                if (skillEffectInfo.hurt_id_2 > 0 && skillEffectInfo.hurt_type_2 > 0 && heroSkillEffects.indexOf(skillEffectInfo.hurt_id_2) < 0)
                {
                    heroSkillEffects.push(skillEffectInfo.hurt_id_2);
                }
                var buffEffectInfo = FightDataManager.instance().getBuffEffectInfo(skills[j].config.id);
                if (buffEffectInfo && buffEffectInfo.type && buffEffectInfo.effect_id > 0 && heroSkillEffects.indexOf(buffEffectInfo.effect_id) < 0)
                {
                    heroSkillEffects.push(buffEffectInfo.effect_id);
                }
            }
        }

        var tacticSkills = heros[i].hero.getTacticSkills();
        if (tacticSkills)
        {
            for (var j in tacticSkills)
            {
                for (var index = 1; index <=3; ++index)
                {
                    if (tacticSkills[j].cfg.getValByKey("var_"+index+"_effect") == SKILLEFFECT_CALL)
                    {
                        if (tacticSkills[j].cfg.getValByKey("var_"+index+"_base") > 0 && heroIcons.indexOf(tacticSkills[j].cfg.getValByKey("var_"+index+"_base")) < 0)
                        {
                            var heroId = tacticSkills[j].cfg.getValByKey("var_"+index+"_base")
                            var callhero = Config.hero[heroId]
                            heroIcons.push(callhero.icon);
                        }
                    }
                }
            }
        }
    }

    var loadRes = [];
    for (i in heroIcons)
    {
        loadRes.push("res/character/texture_" + heroIcons[i] + ".json");
        loadRes.push("res/character/texture_" + heroIcons[i] + ".png");
        loadRes.push("res/character/skeleton_" + heroIcons[i] + ".json");
    }
    // J366: có ninja mặc skin (mô hình "<id>s<n>") ⇒ nạp sẵn hiệu ứng chiêu theo skin (Hero.SKIN_FX),
    // không thì lần tung chiêu đầu chưa có file và rơi về hiệu ứng gốc. Hiện chỉ 4 tệp của Haku.
    try {
        var skinned = false;
        for (i in heroIcons) if (String(heroIcons[i]).indexOf("s") > 0) skinned = true;
        if (skinned && Hero.SKIN_HIT_SNOW) { loadRes.push("res/xmas/snow_flake.png"); loadRes.push("res/xmas/snow_dot.png"); }
        if (skinned && typeof Hero !== "undefined" && Hero.SKIN_FX) {
            for (var fx in Hero.SKIN_FX) if (heroSkillEffects.indexOf(fx) < 0) heroSkillEffects.push(fx);
        }
    } catch (e) {}
    for (i in heroSkillEffects)
    {
        loadRes.push("res/character/texture_effect_" + heroSkillEffects[i] + ".json");
        loadRes.push("res/character/texture_effect_" + heroSkillEffects[i] + ".png");
        loadRes.push("res/character/skeleton_effect_" + heroSkillEffects[i] + ".json");
    }

    return loadRes;
};

/**
 * 替换emoji表情符号
 * @param text
 */
NumUnit.replaceEmojiCharacter = function(text) {

    // Split on surrogate pairs, and preserve the surrogates; this will give
    // you an array that alternates between BMP text and a single surrogate
    // pair: [text, emoji, text, emoji, text...]
    var chunks = text.split(/([\uD800-\uDBFF][\uDC00-\uDFFF])/);

    // A DocumentFragment is a DOM tree that can be manipulated freely without
    // causing a reflow, so it's more performant for heavy tree-building and a
    // good habit to get into
    var rValue = "";

    for (var i = 0, l = chunks.length; i < l; i++)
    {
        if (i % 2 == 0)
        {
            // Even-numbered chunks are plain text
            rValue += chunks[i];
        }
        else
        {
            // Odd-numbered chunks are surrogate pairs
            // We have TWO characters, but we want one codepoint; this is how
            // you decode UTF-16  :(
            var pair = chunks[i];
            var codepoint = (
                0x10000
                | ((pair.charCodeAt(0) - 0xD800) << 10)
                | (pair.charCodeAt(1) - 0xDC00)
            );
            var hex = codepoint.toString(16);  // now it's in hex
            rValue += "?";
        }
    }
    //去除回车和换行
    rValue = rValue.replace(/[\r\n]/g, "");
    return rValue;
};

/**
 * 将阿拉伯数字转为中文字符
 * @param num
 * @returns {*}
 */
NumUnit.numToCharacter = function(num) {
    if (num <= 0 || num > 9)
    {
        return "";
    }
    return LANSTR["num_0" + num];
};

/**
 * 数字转为星期计数
 * @param num
 * @returns {*}
 */
NumUnit.numToWeek = function(num) {
    if (num <= 0 || num > 7)
    {
        return "";
    }
    return LANSTR["week_0" + num];
};


/**
 * 获取单位字符 "元"
 * @returns {string}
 */
NumUnit.getYuanStr = function() {
    if (Cache.currentSdkName == "gv" || Cache.currentSdkName == "2funfun" || Cache.currentSdkName == "2funfun_two"
        || Cache.currentSdkName == "ios_2funfun" || Cache.currentSdkName == "fun_en" || Cache.currentSdkName == "2funfun_ad"
        || Cache.currentSdkName == "ufo" || Cache.currentSdkName == "ufo_ios")
    {
        return " USD";
    } else if (Cache.currentSdkName == "gv_thailand")
    {
        return "ดอลลาร์";
    } else if (Cache.currentSdkName == "vietnam" || Cache.currentSdkName == "vietnamios")
    {
        return " USD";
    }
    return " USD";
};

/**
 * 获取元件绝对位置
 * @param view
 * @returns {*}
 */
NumUnit.getRealPosintionInScreen = function(view) {
    if (view == null)
    {
        return null;
    }
    var rtn = { x: 0, y: 0 };
    //
    //    while(view!=null){
    //        rtn.x += view.x;
    //        rtn.y += view.y;
    //        view = view.getParent();
    //    }

    return view.convertToWorldSpace(view.getPosition());
};

NumUnit.getLevelPart = function(lv)
{
    return lv
};

NumUnit.getLevelPartStr = function(lv)
{
    var level = NumUnit.getLevelPart(lv)
    if(level == 60)
        return "60~70";
    else
        return level + "~" + (level + 9)
};

// J426: node native còn sống? (web/không có isObjectValid ⇒ chỉ cần khác null). Dùng trước khi đụng node giữ lâu.
NumUnit.nodeAlive = function (node) {
    if (!node) return false;
    if (cc.sys && cc.sys.isNative && cc.sys.isObjectValid) {
        try { return !!cc.sys.isObjectValid(node); } catch (e) { return false; }
    }
    return true;
};
// J426: xoá node an toàn — node đã bị giải phóng/đã gỡ thì bỏ qua, không ném lỗi.
NumUnit.safeRemove = function (node, cleanup) {
    if (!NumUnit.nodeAlive(node)) return false;
    try { node.removeFromParent(cleanup !== false); return true; } catch (e) { return false; }
};

NumUnit.getBamenSprite = function(lv){
    var index = Math.ceil(lv/25)
    var sprite = "#bamen_icon_"+index+".png"
    return sprite
};

NumUnit.getBamenAddSpeed = function(lv){
    var speed = 0
    if(Config.bamen){
        for(var i = 1; i <= lv; i++)
        {
            var bamenData = Config.bamen[i]
            if(bamenData)
            {
                speed += bamenData.speed;
            }
        }
    }

    return Math.floor(speed*100) /100
};


/**
* 获取 数字表示的字符串
**/
NumUnit.getNumberStr = function(num){
    if(num <= 99999)
    {
        return num
    }
    else if(num <= 9999999)
    {
        return Math.floor(num / 1000) + "k"
    }
    else if(num <= 9999999999)
    {
        return Math.floor(num / 1000000) + "M"
    }
    else
    {
        return Math.floor(num / 1000000000) + "G"
    }

};


/**
 * Thanh kéo chọn số nguyên [min, max] tự dựng (dự án không có ccui.Slider/ControlSlider).
 * Track dùng thanh tiến độ sẵn có của game (progressbar_board/experience, rơi về scale9 nếu plist chưa nạp),
 * phần ĐÃ CHỌN tô màu; nút kéo to dễ bấm. Chạm/kéo trong vùng track đổi giá trị (chạm nhảy tới vị trí).
 * onChange(n) gọi mỗi khi đổi (setValue từ ngoài thì KHÔNG gọi). Trả về {node, getValue, setValue, setRange}.
 */
NumUnit._barScale9 = function(frameName, fallbackType, w, h, parent, z, ax) {
    var s = null;
    if (cc.spriteFrameCache.getSpriteFrame(frameName)) {
        s = cc.Scale9Sprite.createWithSpriteFrameName(frameName, cc.rect(8, 6, 95, 10));
        s.setContentSize(cc.size(w, h));
        s.setAnchorPoint(ax === undefined ? 0.5 : ax, 0.5);
        parent.addChild(s, z);
    } else {
        s = NumUnit.initScale9Sprite(0, 0, w, h, parent, fallbackType, z, ax === undefined ? 0.5 : ax, 0.5);
    }
    return s;
};

NumUnit.createQtySlider = function(parent, xx, yy, width, min, max, value, onChange) {
    var H = 22, KW = 40, KH = 46;
    var track = NumUnit._barScale9("progressbar_board.png", 2, width, H, parent, 2);
    track.setPosition(xx, yy);
    // Phần đã chọn: dải vàng cam (đồng bộ tông nút Xác nhận) + vệt sáng nửa trên.
    var fill = new cc.LayerColor(cc.color(240, 150, 20, 255), 10, H - 8);
    fill.setPosition(4, 4);
    track.addChild(fill, 3);
    var shine = new cc.LayerColor(cc.color(255, 220, 110, 255), 10, (H - 8) / 2);
    shine.setPosition(4, H / 2);
    track.addChild(shine, 4);
    var knob = cc.Sprite.create(UiRes.button_small_blue_up);
    knob.setScale(KW / knob.width, KH / knob.height);
    track.addChild(knob, 5);
    var st = { min: min, max: max, value: value };

    function clampV(n) {
        n = Math.round(n);
        if (n < st.min) n = st.min;
        if (n > st.max) n = st.max;
        return n;
    }
    function refresh() {
        var ratio = st.max > st.min ? (st.value - st.min) / (st.max - st.min) : 1;
        var px = ratio * width;
        knob.setPosition(px, H / 2);
        var fw = Math.max(6, px - 4);
        fill.setContentSize(cc.size(fw, H - 8));
        shine.setContentSize(cc.size(fw, (H - 8) / 2));
    }
    function setFromTouch(touch) {
        var p = track.convertToNodeSpace(touch.getLocation());
        var ratio = Math.max(0, Math.min(1, p.x / width));
        var n = clampV(st.min + ratio * (st.max - st.min));
        if (n != st.value) {
            st.value = n;
            refresh();
            if (onChange) onChange(n);
        }
    }

    cc.eventManager.addListener(cc.EventListener.create({
        event: cc.EventListener.TOUCH_ONE_BY_ONE,
        swallowTouches: true,
        onTouchBegan: function(touch, event) {
            var target = event.getCurrentTarget();
            var p = target.convertToNodeSpace(touch.getLocation());
            // Vùng chạm: track + đệm 30px trên/dưới + 26px hai đầu (nút kéo rộng 40).
            if (!cc.rectContainsPoint(cc.rect(-26, -30, width + 52, H + 60), p))
                return false;
            setFromTouch(touch);
            return true;
        },
        onTouchMoved: function(touch) {
            setFromTouch(touch);
        }
    }), track);

    refresh();
    return {
        node: track,
        getValue: function() { return st.value; },
        setValue: function(n) { st.value = clampV(n); refresh(); },
        setRange: function(a, b) { st.min = a; st.max = b; st.value = clampV(st.value); refresh(); }
    };
};

/**
 * Popup chọn số lượng: nền tối + tiêu đề, xem trước, số lớn, thanh kéo, −/+/Max, Xác nhận.
 * opts: {title, min, max, value (mặc định max), preview: function(n) -> chuỗi (tối đa 3 dòng),
 *        format: function(n) -> chuỗi số lớn (mặc định "n / max"), confirmText,
 *        emptyMsg (toast khi max < min), onConfirm: function(n)}
 * Mở bằng QtyPicker.open(opts) — max < min ⇒ không mở, toast emptyMsg.
 */
// NumUnit.js nạp TRƯỚC BaseLayer.js ⇒ chỉ dựng lớp khi mở lần đầu.
NumUnit._makeQtyPickerClass = function() { return BaseLayer.extend({
    ctor: function(opts) {
        this._super();
        this._opts = opts;
        this._min = opts.min;
        this._max = opts.max;
        this._n = (opts.value === undefined) ? opts.max : Math.max(opts.min, Math.min(opts.max, opts.value));
        this._build();
    },

    _build: function() {
        var self = this;
        var size = cc.director.getWinSize();
        var o = this._opts;

        // Nền tối mờ toàn màn, nuốt chạm (không lẫn nút của màn dưới).
        var dim = new cc.LayerColor(cc.color(0, 0, 0, 150), size.width, size.height);
        this.addChild(dim, -1);
        cc.eventManager.addListener(cc.EventListener.create({
            event: cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches: true,
            onTouchBegan: function() { return true; }
        }), dim);

        var w = 520, h = 450;
        var bg = this._bg = NumUnit.initScale9Sprite(size.width / 2, size.height / 2, w, h, this, 15);

        NumUnit.initBtnClose(bg.x + w / 2 - 12, bg.y + h / 2 - 12, this, this.onClose, 1);
        NumUnit.initLabel(w / 2, h - 42, bg, 32, o.title || "", gameColor.gold);
        this._preview = NumUnit.initLabel(w / 2, h - 106, bg, 24, "", cc.color(255, 236, 150), null, w - 70);
        this._preview.setHorizontalAlignment(cc.TEXT_ALIGNMENT_CENTER);
        this._numTxt = NumUnit.initLabel(w / 2, 276, bg, 44, "", cc.color.WHITE);

        this._slider = NumUnit.createQtySlider(bg, w / 2, 222, w - 100, this._min, this._max, this._n, function(n) {
            self._setN(n);
        });

        var mk = function(x, txt, fs, cb) {
            var b = new cc.MenuItemImage(UiRes.button_small_blue_up, UiRes.button_small_blue_down, cb, self);
            b.setPosition(x, 140);
            NumUnit.initLabel(b.width / 2, b.height / 2, b, fs, txt, cc.color.WHITE);
            return b;
        };
        var minus = mk(w / 2 - 140, "-", 38, function() { self._setN(self._n - 1, true); });
        var add = mk(w / 2, "+", 38, function() { self._setN(self._n + 1, true); });
        var mx = mk(w / 2 + 140, "Max", 28, function() { self._setN(self._max, true); });

        var ok = new cc.MenuItemImage(UiRes.button_big_up, UiRes.button_big_down, function() {
            var n = self._n;
            self.onClose();
            if (o.onConfirm) o.onConfirm(n);
        }, this);
        ok.setPosition(w / 2, 58);
        NumUnit.initLabelYellow(ok.width / 2, ok.height / 2, ok, 30, o.confirmText || "Xác nhận");

        var menu = cc.Menu.create(minus, add, mx, ok);
        menu.setPosition(0, 0);
        bg.addChild(menu);
        this._setN(this._n, true);
    },

    _setN: function(n, syncSlider) {
        n = Math.max(this._min, Math.min(this._max, Math.round(n)));
        this._n = n;
        if (syncSlider) this._slider.setValue(n);
        this._numTxt.setString(this._opts.format ? this._opts.format(n) : (n + " / " + this._max));
        this._preview.setString(this._opts.preview ? this._opts.preview(n) : "");
    },

    getValue: function() { return this._n; }
}); };

var QtyPicker = {};
QtyPicker.open = function(opts) {
    if (opts.max < opts.min) {
        NumUnit.prompts(opts.emptyMsg || "Không đủ điều kiện");
        return null;
    }
    if (!NumUnit._qtyPickerCls) NumUnit._qtyPickerCls = NumUnit._makeQtyPickerClass();
    var layer = new NumUnit._qtyPickerCls(opts);
    cc.director.getRunningScene().addChild(layer, 20000);
    return layer;
};

// J441 — Hợp thành nhanh mảnh nhẫn thuật (EquipView + BagCompoundPopup, cùng lệnh UseItem [mảnh, 0, số món]).
// Đủ ≥ 2 món ⇒ thanh kéo chọn số món (mặc định tối đa); đủ đúng 1 ⇒ ghép luôn như cũ (không thêm bước).
// opts: {chipId, per (mảnh/món), coin (vàng/món), name, send: function(k)}
QtyPicker.compound = function(opts) {
    var have = gamePlayer.findItemNum(opts.chipId) || 0;
    var per = Math.max(1, Number(opts.per) || 1), coin = Number(opts.coin) || 0;
    var max = Math.floor(have / per);
    if (coin > 0) max = Math.min(max, Math.floor((Number(gamePlayer.gold) || 0) / coin));
    max = Math.min(max, 999);
    if (max <= 1) { opts.send(1); return null; }
    return QtyPicker.open({
        title: "Hợp thành nhanh",
        min: 1,
        max: max,
        value: max,
        format: function(k) { return "×" + k; },
        preview: function(k) {
            return (opts.name || "") + " ×" + k + "\nTốn " + (per * k) + " mảnh (có " + have + ")" +
                (coin ? (", " + NumUnit.getNumberStr(coin * k) + " vàng") : "");
        },
        confirmText: "Hợp thành",
        onConfirm: function(k) { opts.send(k); }
    });
};

/**
 * J316 — Cắt tỉa dòng ngoài khung nhìn của danh sách cuộn (web: mỗi dòng ngoài khung vẫn bị duyệt + vẽ ⇒ 38 dòng nạp
 * = 1589 nút, 735 lệnh vẽ/khung). Dòng nằm ngoài [khung nhìn ± margin] bị setVisible(false); hiện lại khi cuộn tới.
 * Chỉ đổi cờ hiển thị (không đổi toạ độ/kích thước ⇒ giao diện giống hệt); dùng được cả app lẫn web.
 * @param scroll  ccui.ScrollView dọc
 * @param Cls     chỉ cắt tỉa con của innerContainer thuộc lớp này (instanceof)
 * @param rowH    chiều cao 1 dòng (px) — nửa trên + nửa dưới quanh toạ độ y của dòng
 * @param margin  đệm px mỗi phía (mặc định = rowH)
 */
NumUnit.cullScroll = function(scroll, Cls, rowH, margin) {
    if (!scroll || !Cls)
        return;
    var pad = margin == null ? rowH : margin;
    var inner = scroll.getInnerContainer();
    var lastY = null, lastN = -1, lastH = -1;
    var tick = function() {
        var y = inner.y, ch = inner.getChildren(), n = ch.length, vh = scroll.getContentSize().height;
        if (y === lastY && n === lastN && vh === lastH)
            return;
        lastY = y; lastN = n; lastH = vh;
        var lo = -y - pad, hi = -y + vh + pad;
        for (var i = 0; i < n; i++)
        {
            var c = ch[i];
            if (!(c instanceof Cls))
                continue;
            var show = c.y + rowH / 2 >= lo && c.y - rowH / 2 <= hi;
            if (c.isVisible() !== show)
                c.setVisible(show);
        }
    };
    scroll.schedule(tick, 0);
    tick();
};
