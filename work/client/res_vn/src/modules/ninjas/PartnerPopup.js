/**
 * Created by Administrator on 2014/5/19.
 */
/**
 * "伙伴"弹窗
 *
 **/
var PartnerPopup = cc.Layer.extend({
    popup : null,
    content : null,

    ctor : function (btnType, hero) {
        this._super();

        this.popup = cc.Sprite.create(resPlist.ninjia_baseboard_skill);
        this.popup.setPosition(WINSIZE.width / 2, WINSIZE.height / 2);
        this.addChild(this.popup, 0);

        this.initData(btnType, hero);
    },

    initData : function (btnType, hero) {
        if(btnType == PARTNER.ATTRIBUTE)
        {
            this.content = new AttributeView(hero);
        }
        else if(btnType == PARTNER.MANNER)
        {
            this.content = new SkillView(hero);
        }
        else if(btnType == PARTNER.MANNERCOPY)
        {
            this.content = new ShowHiresSkill(hero);
        }
        else if (btnType == PARTNER.UPGRADE)
        {
            //this.content = new UpgradeView(hero);
        }
        else if(btnType == PARTNER.ADVANCE)
        {

        }
        else if(btnType == PARTNER.FRIENDLY)
        {

        }

        this.popup.addChild(this.content, 1);
    }
});