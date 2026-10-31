/**
 * Created by YanNX on 2014/6/20.
 */

var DragonBonesNode = cc.Sprite.extend({

    update: function(dt) {

        if (this.mArmature)
            this.mArmature.advanceTime(dt);
    },

    ctor: function() {
        this._super();

        this.setCascadeColorEnabled(true);
        this.setCascadeOpacityEnabled(true);
    },

    updateDisplayedColor: function(parentColor) {

        this._super(parentColor);
    },

    getArmature: function() {
        return this.mArmature;
    },

    getDisplayNode: function() {

        return this.mArmature.getDisplay();
    },

    addEventListener: function(type, listener) {
        this.mArmature.addEventListener(type, listener);
    },

    hasEventListener: function(type) {
        return this.mArmature.hasEventListener(type);
    },

    dispatchEvent: function(event) {
        this.mArmature.dispatchEvent(event);
    },

    cleanup: function() {
        this.getDisplayNode().release();
        this.mArmature.removeAllEventListeners();
        this.mArmature.dispose();
        this._super();
    },

    gotoAndPlay: function(animationName, fadeInTime, duration, loop, layer, group, fadeOutMode, displayControl, pauseFadeOut, pauseFadeIn) {

        if (!animationName)
        {
            this.mArmature.animation.play();
            return;
        }
        this.mArmature.animation.gotoAndPlay(animationName, fadeInTime, duration, loop, layer, group, fadeOutMode, displayControl, pauseFadeOut, pauseFadeIn);
    },

    initWithArmature: function(arm) {
        this.mArmature = arm;
        this.addChild(this.mArmature.getDisplay());
    },

    getBoundingBox: function() {
        var minx = 0, miny = 0, maxx = 0, maxy = 0;
        var first = true;
        var boundingBox = cc.rect(0, 0, 0, 0);
        var children = this.getDisplayNode().getChildren();
        for (var i = 0; i < children.length; i++)
        {
            var bone = children[i];
            //            if (bone instanceof dragonBones) {
            var r = bone.getBoundingBox();
            if (first)
            {
                minx = cc.rectGetMinX(r);
                miny = cc.rectGetMinY(r);
                maxx = cc.rectGetMaxX(r);
                maxy = cc.rectGetMaxY(r);

                first = false;
            }
            else
            {
                minx = cc.rectGetMinX(r) < cc.rectGetMinX(boundingBox) ? cc.rectGetMinX(r) : cc.rectGetMinX(boundingBox);
                miny = cc.rectGetMinY(r) < cc.rectGetMinY(boundingBox) ? cc.rectGetMinY(r) : cc.rectGetMinY(boundingBox);
                maxx = cc.rectGetMaxX(r) > cc.rectGetMaxX(boundingBox) ? cc.rectGetMaxX(r) : cc.rectGetMaxX(boundingBox);
                maxy = cc.rectGetMaxY(r) > cc.rectGetMaxY(boundingBox) ? cc.rectGetMaxY(r) : cc.rectGetMaxY(boundingBox);
            }
            boundingBox = cc.rect(minx, miny, maxx - minx, maxy - miny);
            //            }
        }
        return cc.RectApplyAffineTransform(boundingBox, this.nodeToParentTransform());
    }

});


DragonBonesNode.buildArmature = function(skeletonFile, textureFile, armatureName, animationName, dragonBonesName) {

    var textureData = NumUnit.getJsonData(textureFile);
    if (!textureData)
    {
        cc.log(textureFile + "该文件尚未加载！");
        return;
    }

    var texturePath = cc.path.changeBasename(textureFile, textureData.imagePath || ".png");

    var texture = cc.textureCache.addImage(texturePath);
    var skeletonData = NumUnit.getJsonData(skeletonFile);

    var factory = new dragonBones.factorys.Cocos2DFactory();
    factory.addSkeletonData(dragonBones.objects.DataParser.parseSkeletonData(skeletonData));
    factory.addTextureAtlas(new dragonBones.textures.Cocos2DTextureAtlas(texture, textureData), armatureName);
    var armature = factory.buildArmature(armatureName, animationName, dragonBonesName);
    return armature;
};


DragonBonesNode.create = function(skeletonFile, textureFile, dragonBonesName, armatureName, animationName) {

    skeletonFile = "res/character/" + skeletonFile + ".json";
    textureFile = "res/character/" + textureFile + ".json";
    // Native factory (dragonBones JSB cũ) chỉ dùng khi engine thật sự có; app iOS đóng gói binding
    // mới (script/jsb_dragonbones_auto_api.jsc: dgb.Armature + cc.DragonBonesNode) nên rơi xuống
    // nhánh JS bên dưới — cùng implementation đang chạy trên web, tránh TypeError khi tạo nhân vật.
    var nativeFactory = DragonBonesNode.nativeFactory();
    if (cc.sys.isNative && nativeFactory)
    {
        var factory = nativeFactory.getInstance();
        var node = factory.buildArmature(skeletonFile, textureFile, dragonBonesName, "", dragonBonesName);
        if (node)
        {
            return node;
        }
        cc.log("龙骨动画" + dragonBonesName + "创建失败！");
        return null;
    } else
    {
        var pNew = new DragonBonesNode();
        if (pNew)
        {
            var armature = DragonBonesNode.buildArmature(skeletonFile, textureFile, dragonBonesName, armatureName, animationName);
            if (!armature)
            {
                cc.log("龙骨动画" + dragonBonesName + "创建失败！");
                return null;
            }
            pNew.initWithArmature(armature);
            return pNew;
        }
    }
    return null;
};


/**
 * Factory armature native (dragonBones JSB cũ); null nếu engine không có. App iOS đóng gói binding
 * mới (script/jsb_dragonbones_auto_api.jsc: dgb.Armature + cc.DragonBonesNode) nên trả null.
 */
DragonBonesNode.nativeFactory = function() {
    return (typeof dgb !== "undefined" && dgb.Cocos2dxFactory) ? dgb.Cocos2dxFactory : null;
};

/**
 * Armature hiện tại có phải loại NATIVE (có getEventDispatcher) không. Mọi nhánh "native" của
 * dragonBones phải hỏi hàm này thay vì cc.sys.isNative, nếu không trên iOS (armature là object JS
 * như web) sẽ gọi getEventDispatcher() trên object JS → TypeError làm hiệu ứng/trận đứng.
 */
DragonBonesNode.hasNativeArmature = function() {
    return !!(cc.sys.isNative && DragonBonesNode.nativeFactory());
};
