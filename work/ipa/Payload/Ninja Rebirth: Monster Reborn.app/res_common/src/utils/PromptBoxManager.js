/**
 * Created by YanNX on 2015/2/7.
 */

var _promptBoxManagerInstance = null;

var PromptBoxManager = cc.Class.extend({

    _curPromptBox:null,

    /**
     * 给指定显示node增加提示框
     * @param targetNode
     * @param data
     */
    addPrompBoxToTarget: function (targetNode, data) {
        if(!targetNode || !data) return;

        // 按住掉落图标时 显示提示
        var _this = this;
        var curScene = cc.director.getRunningScene();
        var onTouch = cc.EventListener.create({
            event : cc.EventListener.TOUCH_ONE_BY_ONE,
            swallowTouches : true, // 只会触发一个
            onTouchBegan : function(touch, event) {
                var target = event.getCurrentTarget();
                var locationInNode = target.convertToNodeSpaceAR(touch.getLocation());
                var img_wid = targetNode.width?targetNode.width:90;
                var img_hei = targetNode.height?targetNode.height:90;
                var rect = cc.rect(-targetNode.getAnchorPoint().x*img_wid, -targetNode.getAnchorPoint().y*img_hei, img_wid, img_hei);

                if(cc.rectContainsPoint(rect, locationInNode))
                {
                    var popup = _this.getPromptContent(data);
                    popup.setScale(0.8);
                    curScene.addChild(popup);
                    _this._curPromptBox = popup;
                    var curPos = targetNode.parent.convertToWorldSpace(targetNode.getPosition());
                    curPos.x += (0.5 -targetNode.getAnchorPoint().x) * img_wid;
                    curPos.y += popup.height * 0.8/2 + (1 - targetNode.getAnchorPoint().y) * img_hei;
                    popup.setPosition(curPos);
                    return true;
                }
                return false;
            },

            onTouchEnded : function () {
                if(_this._curPromptBox) {
                    _this._curPromptBox.removeFromParent();
                    _this._curPromptBox = null;
                }
            }
        });
        cc.eventManager.addListener(onTouch, targetNode);
    },

    getPromptContent: function (data) {
        if(!data) return;

        var txt_name;
        var item_num;
        var txt_intro;
        var txt_intro2;
        var txt_intro2_height = 0;

        if(data instanceof ConfigItem){
            txt_name = NumUnit.initLabel(20, 0, null, 18, data.name + "\n", cc.color.WHITE, null, 240, 0, 0, 1);
            txt_intro = NumUnit.initLabel(20, 0, null, 18, data.func + "\n\n" + data.intro, cc.color.WHITE, null, 240, 0, 0, 1);
            if(data.intro2.length > 0)
            {
                txt_intro2 = NumUnit.initLabel(20, 0, null, 18, data.intro2, gameColor.gold, null, 240, 0, 0, 1);
                txt_intro2_height = txt_intro2.height;
            }
            item_num = gamePlayer.findItemNum(data.id);

        }else if(data instanceof ConfigEquip){
            txt_name = NumUnit.initLabel(20, 0, null, 18, data.name + "\n", cc.color.WHITE, null, 240, 0, 0, 1);
            txt_intro = NumUnit.initLabel(20, 0, null, 18, data.intro, cc.color.WHITE, null, 240, 0, 0, 1);
            item_num = gamePlayer.findEquipNum(data.id);
        }else if(data instanceof Tactic){
            txt_name = NumUnit.initLabel(20, 0, null, 18, data.equipData.name + "\n", cc.color.WHITE, null, 240, 0, 0, 1);
            txt_intro = NumUnit.initLabel(20, 0, null, 18, data.equipData.intro, cc.color.WHITE, null, 240, 0, 0, 1);
            var property_txt = Tactic.getTacticProperty(data, data.level);
            txt_intro2 = NumUnit.initLabel(20, 0, null, 18, property_txt, gameColor.gold, null, 240, 0, 0, 1);
            txt_intro2_height = txt_intro2.height;
        }

        var txt_num = null;
        if(!(data instanceof Tactic) && !(data instanceof ConfigEquip && data.type == ConfigEquip.TYPE_TACTIC)) {
            txt_num = NumUnit.initLabel(235, 0, null, 18, LANSTR.FightGoView_hasnum + item_num, gameColor.gold, null, 0,0,1,1);
        }

        // 随文字大小而变
        var hei_name = txt_name.getContentSize().height;
        var hei = txt_intro.getContentSize().height;
        var hei_num = txt_num ? txt_num.getContentSize().height + 5 : 0;
        var popup = NumUnit.initScale9Sprite(0, 0, 280, hei_name + hei + txt_intro2_height + hei_num + 40, null, 2);

        txt_name.y = popup.height - 20;
        txt_intro.y = popup.height - hei_name - 20;
        popup.addChild(txt_name);
        popup.addChild(txt_intro);
        if(txt_num){
            popup.addChild(txt_num);
            txt_num.y = popup.height - hei_name - hei - txt_intro2_height - 25;
        }
        if(txt_intro2) {
            txt_intro2.y = popup.height - hei_name - hei - 20;
            popup.addChild(txt_intro2);
        }
        return popup;
    }


});


PromptBoxManager.instance = function () {
    return _promptBoxManagerInstance || new PromptBoxManager();
};