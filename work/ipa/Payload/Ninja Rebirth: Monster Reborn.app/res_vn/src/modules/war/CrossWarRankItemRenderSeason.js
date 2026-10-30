/**
 * Created by Administrator on 2014/10/14.
 */
ccui.Layout.extend = cc.Class.extend;

var CrossWarRankItemRenderSeason = ccui.Layout.extend({

    ctor : function(rank, obj) {
        this._super();

        var bg = null;
        if(rank <= 2) {
            bg = NumUnit.initImage(0, 0, "#rank_panel_" + (rank+1) + ".png", this);
            NumUnit.initImage(bg.x - bg.width/2 + 70, 0, "#rank_" + (rank+1) + ".png", this);
        } else {
            bg = NumUnit.initImage(0, 0, UnionRes.rank_panel, this);
            NumUnit.initLabelBMF(bg.x - bg.width/2 + 70, 20, this, 30, (rank+1), font.font_rank_fnt);
        }

        // 公会图标
        var union_head = NumUnit.initImageTwo(-bg.width/2 + 250, 0, "#equip_" + obj.icon + ".jpg", "#item_frame_3.png", this);
        union_head.setScale(0.8);

        NumUnit.initImage(union_head.x + 260, union_head.y + 20, UnionRes.war_score_name_bg, this);
        var name = NumUnit.initLabel(union_head.x + 150, union_head.y + 20, this, 24, obj.name, cc.color.WHITE, null, 0, 0, 0);
        var scoreString = cc.formatStr(LANSTR.WarRankItemRender_zhanji, obj.cs_season_win_count, obj.cs_season_lost_count);
        var score = NumUnit.initLabel(name.x, name.y - 40, this, 24, scoreString, cc.color.WHITE, null, 0, 0, 0);

        NumUnit.initLabel(union_head.x + 380, union_head.y + 20, this, 24, "S" + obj.server_id, cc.color.WHITE, null, 0, 0, 0);
    }
});
