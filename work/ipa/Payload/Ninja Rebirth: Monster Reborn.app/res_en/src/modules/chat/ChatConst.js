/**
 * Created by Administrator on 2014/7/29.
 */

var ChatConst = {

    CHAT_TOTAL_COUNT : 10,      // 世界聊天免费总次数

    TAB_NUM : 5,                // 页签总个数

    // 页签
    TAB_LSV : 4,
    TYPE_LSV : -4,
    TAB_WORLD : 0,              // 世界
    TAB_SOCIETY : 1,            // 公会
    TAB_PRIVATE : 2,            // 私聊
    TAB_SHOUT : 3,              // 喊话

    // 聊天窗口类型
    TYPE_WORLD : 0,             // 世界聊天
    TYPE_SOCIETY : -1,          // 公会聊天
    TYPE_PRIVATE : -2,          // 私聊
    TYPE_SHOUT : -3,            // 喊话

    // 战斗录像类型
    VIEDO_TYPE_PK : 0,          // pk战斗录像
    VIEDO_TYPE_WAR : 1          // 部落站战斗录像

};

// Cosmetics use only the VIP sent by the authenticated backend.
ChatConst.senderVip = function(message) {
    var vip = message && message.player_vip;
    return typeof vip === "number" && isFinite(vip) && vip === Math.floor(vip) && vip >= 0 && vip <= 20 ? vip : 0;
};

ChatConst.copyVipLabel = function(label) {
    var copy = cc.LabelTTF.create(label.getString(), font.font_name, label.getFontSize());
    copy.setAnchorPoint(0, 0);
    copy.setPosition(0, 0);
    if (label.getDimensions) copy.setDimensions(label.getDimensions());
    copy.setHorizontalAlignment(cc.TEXT_ALIGNMENT_LEFT);
    return copy;
};

ChatConst.addVipGlow = function(label) {
    if (label._vipGlow || !cc.LabelTTF || !label.addChild || !label.getString) return;
    var glow = ChatConst.copyVipLabel(label);
    if (!glow.enableStroke) return;
    glow.setColor(cc.color(255,145,195));
    glow.enableStroke(cc.color(255,145,195), 3);
    glow.setOpacity(48);
    label.addChild(glow, -1);
    label._vipGlow = glow;
};

ChatConst.applyVipTextEffect = function(label, message) {
    if (!label) return;
    var vip = ChatConst.senderVip(message);
    if (!vip) return;
    label.setColor(vip === 10 ? gameColor.gold : vip >= 11 ? cc.color(255,145,195) : cc.color(110,235,225));
    if (vip >= 16) ChatConst.addVipGlow(label);
    if (vip >= 13) ChatConst.applyVipChatWave(label, message);
};

// Color bands use copies of the complete wrapped message, preserving Vietnamese shaping.
// Only content is styled; sender names and the original text layout remain unchanged.
ChatConst.applyVipChatWave = function(label, message) {
    var vip = ChatConst.senderVip(message);
    if (!label || vip < 13) return;
    label.setColor(cc.color(255,145,195));
    if (vip >= 16) ChatConst.addVipGlow(label);
    if (label._vipWave || !cc.ClippingNode || !cc.ClippingNode.create || !cc.DrawNode || !cc.DrawNode.create || !cc.Node) return;
    var size = label.getContentSize();
    if (!size.width || !size.height) return;
    var group = new cc.Node();
    var bands = [];
    var count = 6;
    for (var i = 0; i < count; i++) {
        var stencil = cc.DrawNode.create();
        var left = size.width * i / count;
        var right = size.width * (i + 1) / count;
        stencil.drawPoly([{x:left,y:-2},{x:right,y:-2},{x:right,y:size.height+2},{x:left,y:size.height+2}], cc.color.WHITE, 0, cc.color.WHITE);
        var clip = cc.ClippingNode.create();
        clip.setStencil(stencil);
        var copy = ChatConst.copyVipLabel(label);
        clip.addChild(copy);
        group.addChild(clip);
        bands.push(copy);
    }
    label.addChild(group, 1);
    label._vipWave = group;
    var elapsed = Math.random() * Math.PI * 2;
    var paint = function() {
        for (var j = 0; j < bands.length; j++) {
            var blend = (Math.sin(elapsed - j * 0.65) + 1) / 2;
            bands[j].setColor(cc.color(Math.round(200 + 55 * blend), Math.round(125 + 85 * blend), Math.round(255 - 35 * blend)));
        }
    };
    paint();
    group.schedule(function(dt) {
        var owner = label;
        while (owner) {
            if (owner.isVisible && !owner.isVisible()) return;
            owner = owner.getParent ? owner.getParent() : null;
        }
        elapsed += Math.min(Math.max(dt || 0.05, 0), 0.15) * 1.6;
        paint();
    }, 0.05);
};
