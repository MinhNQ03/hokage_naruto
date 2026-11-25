var check_h5_resource = function(rrr) {
    if (!cc.sys.isNative)
    {
        if (resource_language.length <= 0)
        {
            cc.log("==== 未找到语言包的资源。")
            return
        }

        for (var k in rrr)
        {
            for (i = 0; i < resource_language.length; ++i)
            {
                lanres = resource_language[i]
                if (rrr[k].indexOf(lanres) != -1)
                {
                    rrr[k] = rrr[k].replace("res/", "res_" + h5_language + "/")
                }
            }
        }
    }
}

var res = {
    Skin_ui_plist: "res/skin_ui/skin_ui.plist",
    // 16/11: atlas màn chọn Liên server — bộ asset "Chương" của người dùng (work/tools/gen_cross_choose_atlas.py).
    CrossChoose_plist: "res/cross_choose/cross_choose.plist",
    CrossChoose_png: "res/cross_choose/cross_choose.png",
    Skin_ui_png: "res/skin_ui/skin_ui.png",
    MainScene_plist: "res/main_scene.plist",
    MainScene_png: "res/main_scene.png",
    MainScene_pvr_ccz: "res/main_scene.pvr.ccz",

    Ui_plist: "res/ui.plist",
    Ui_png: "res/ui.png",
    Zhuanpan_plist: "res/zhuanpan.plist",
    Zhuanpan_png: "res/zhuanpan.png",

    Map_1_plist: "res/map_1.plist",
    Map_1_png: "res/map_1.png",
    Map_2_plist: "res/map_2.plist",
    Map_2_png: "res/map_2.png",
    Map_content_plist: "res/map_content.plist",
    Map_content_png: "res/map_content.png",

    Ui_fight_plist: "res/ui_fight.plist",
    Ui_fight_png: "res/ui_fight.png",

    Chat_plist: "res/chat.plist",
    Chat_png: "res/chat.png",

    Aboard_plist: "res/aboard.plist",
    Aboard_png: "res/aboard.png",

    Activity_plist: "res/activity.plist",
    Activity_png: "res/activity.png",
    Activity_common_plist: "res/act_common.plist",
    Activity_common_png: "res/act_common.png",

    Hero_head_plist: "res/hero_head.plist",
    Hero_head_png: "res/hero_head.png",
    Hero_head_kinshiki_plist: "res/hero_head_kinshiki.plist",
    Hero_head_kinshiki_png: "res/hero_head_kinshiki.png",
    Hero_head_beast_plist: "res/hero_head_beast.plist",
    Hero_head_beast_png: "res/hero_head_beast.png",
    Skill_ex_kinshiki_plist: "res/skill_ex_kinshiki.plist",
    Skill_ex_kinshiki_png: "res/skill_ex_kinshiki.png",
    Skill_plist: "res/skill.plist",
    Skill_png: "res/skill.png",
    Skill_ex_plist: "res/skill_ex.plist",
    Skill_ex_png: "res/skill_ex.png",
    Equip_plist: "res/equip.plist",
    Equip_png: "res/equip.png",
    Gem_new_plist: "res/gem_new/gem_new.plist",
    Gem_new_png: "res/gem_new/gem_new.png",
    Lb_frames_plist: "res/lb_reward/lb_frames.plist",
    Lb_frames_png: "res/lb_reward/lb_frames.png",
    Lb_avatars_plist: "res/lb_reward/lb_avatars.plist",
    Lb_avatars_png: "res/lb_reward/lb_avatars.png",
    Lb_heroes_plist: "res/lb_reward/lb_heroes.plist",   // J399 đầu ninja động
    Lb_heroes_png: "res/lb_reward/lb_heroes.png",
    Lb_srv_plist: "res/lb_reward/lb_srv.plist",
    Lb_srv_png: "res/lb_reward/lb_srv.png",
    Lb_glow_png: "res/lb_reward/lb_glow.png",
    Item_plist: "res/item.plist",
    Item_png: "res/item.png",
    Custom_frame_plist: "res/custom_frame.plist",
    Custom_frame_png: "res/custom_frame.png",
    Body_plist: "res/body.plist",
    Body_png: "res/body.png",
    Body_1_plist: "res/body_1.plist",
    Body_1_png: "res/body_1.png",
    Tactic_plist: "res/tactic.plist",
    Tactic_png: "res/tactic.png",

    Comic_plist: "res/comic.plist",
    Comic_png: "res/comic.png",

    Landing_plist: "res/landing.plist",
    Landing_png: "res/landing.png",

    Mission_plist: "res/mission.plist",
    Mission_png: "res/mission.png",

    Tails_plist: "res/tails.plist",
    Tails_png: "res/tails.png",

    pay_plist: "res/pay.plist",
    pay_png: "res/pay.png",
    Shop_plist: "res/shop.plist",
    Shop_png: "res/shop.png",
    SignIn_plist: "res/sign_in.plist",
    SignIn_png: "res/sign_in.png",
    Pvp_plist: "res/pvp.plist",
    Pvp_png: "res/pvp.png",
    Shadow_plist: "res/shadow.plist",
    Shadow_png: "res/shadow.png",
    NinjaMain_plist: "res/ninja_main.plist",
    NinjaMain_png: "res/ninja_main.png",
    Bag_plist: "res/bag.plist",
    Bag_png: "res/bag.png",
    Main_bg_plist: "res/main_bg.plist",
    Main_bg_png: "res/main_bg.png",
    Treasure_plist: "res/treasure.plist",
    Treasure_png: "res/treasure.png",
    Mail_plist: "res/mail.plist",
    Mail_png: "res/mail.png",
    Mineral_plist: "res/mineral.plist",
    Mineral_png: "res/mineral.png",

    Touming_png: "res/touming.png",

    fight_skillAnimation_plist: "res/skillanimation.plist",
    fight_skillAnimation_png: "res/skillanimation.png",
    fight_skill_particle_plist: "res/bigskill.plist",
    fight_skill_particle_png: "res/bigskill.png",
    Exp_bottom_png: "res/exp_bottom.png",
    Exp_top_png: "res/exp_top.png",

    Fight_map_main_plist: "res/fight_map_main.plist",
    Fight_map_main_png: "res/fight_map_main.png",

    Fight_end_plist: "res/fight_end.plist",
    Fight_end_png: "res/fight_end.png",

    Training_plist: "res/training.plist",
    Training_png: "res/training.png",

    Crusade_plist: "res/crusade.plist",
    Crusade_png: "res/crusade.png",

    Friendship_plist: "res/friendship.plist",
    Friendship_png: "res/friendship.png",

    Union_plist: "res/union.plist",
    Union_png: "res/union.png",

    War_plist: "res/war.plist",
    War_png: "res/war.png",

    Ninjamission_plist: "res/ninjamission.plist",
    Ninjamission_png: "res/ninjamission.png",

    MissionReward_plist: "res/missionreward.plist",
    MissionReward_png: "res/missionreward.png",

    Gift_plist: "res/gift.plist",
    Gift_png: "res/gift.png",

    Lottery_plist: "res/lottery.plist",
    Lottery_png: "res/lottery.png",

    Tree_plist: "res/tree.plist",
    Tree_png: "res/tree.png",

    School_plist: "res/school.plist",
    School_png: "res/school.png",


    ninja_tool_plist: "res/ninja_tool.plist",
    ninja_tool_png: "res/ninja_tool.png",

    SchoolReward_plist: "res/schoolreward.plist",
    SchoolReward_png: "res/schoolreward.png",

    LostTower_plist: "res/losttower.plist",
    LostTower_png: "res/losttower.png",

    BianTai_plist: "res/biantai.plist",
    BianTai_png: "res/biantai.png",
    Gem_plist : "res/gem.plist",
    Gem_png : "res/gem.png",

    mainbgm: "res/BGM/main_bg.mp3",
    unionbg: "res/BGM/unionbg.mp3",
    cross_unionbg: "res/BGM/cross_unionbg.mp3",
    battlebgm: "res/BGM/battle_bg.mp3",
    battlewinbgm: "res/BGM/battle_win.mp3",
    battlefailbgm: "res/BGM/battle_fail.mp3",
    loginBgm: "res/BGM/login_bg.mp3",
    guideBgm: "res/BGM/guide_bg.mp3",
    pkBgm: "res/BGM/pk_bg.mp3",
    battleStartBgm: "res/BGM/battle_start.mp3",
    battleApplauseBgm: "res/BGM/battle_applause.mp3",
    sndBtnClose: "res/BGM/snd_btn_close.mp3",
    sndBtnBack: "res/BGM/snd_btn_back.mp3",
    sndMapFlip: "res/BGM/snd_map_flip.mp3",
    icon_vipexp: "res/icon_vipexp.png",
    war_battle: "res/BGM/war_battle.mp3",
    cross_war_battle: "res/BGM/cross_war_battle.mp3",
    hero11060Bgm: "res/BGM/hero_11060_battle.mp3",
    BaMen_plist:"res/bamen.plist",
    BaMen_png:"res/bamen.png",
    commonRes_plist:"res/common_res.plist",
    commonRes_png:"res/common_res.png",
    seasonRes_plist:"res/season.plist",
    seasonRes_png:"res/season.png"
};

check_h5_resource(res);

// .plist 内的图片名
var resPlist = {
    // main_bg.plist
    mainbg_land_1: "#mainbg_land_1.png",
    mainbg_land_2: "#mainbg_land_2.png",
    scene_sky: "#scene_sky.jpg",
    scene_mountain: "#scene_mountain.png",
    mainbg_grass_1: "#mainbg_grass_1.png",
    mainbg_grass_2: "#mainbg_grass_2.png",
    mainbg_mail: "#mainbg_mail.png",
    mainbg_mail_busy: "#mainbg_mail_busy.png",
    mainbg_shop: "#mainbg_shop.png",
    mainbg_liudao: "#mainbg_liudao.png",
    mainbg_shenmi: "#mainbg_shenmi.png",
    mainbg_panel: "#mainbg_panel.png",
    mainbg_fight: "#mainbg_fight.png",
    mainbg_shadow: "#mainbg_shadow.png",
    mainbg_juanzhou: "#mainbg_juanzhou.png",
    mainbg_juanzhou_di: "#mainbg_juanzhou_di.png",
    mainbg_boren: "#mainbg_boren.png",
    lock: "#lock.png",
    mainbg_mission: "#mainbg_mission.png",
    pk1v1:"#1v1.png",
    pk7v7:"#7v7.png",

    // main_scene.plist
    button_menu_down: "#button_menu_down.png",
    button_menu_close: "#button_menu_up.png",
    button_menu_open: "#button_menu_up_02.png",
    button_menu_diwen: "#diwen.png",
    icon_add: "#icon_add.png",
    icon_ninja: "#icon_ninja.png",
    icon_pet: "#icon_pet.png",
    icon_bag: "#icon_bag.png",
    icon_honor: "#icon_honor.png",
    icon_mission: "#icon_mission.png",
    icon_choose: "#icon_choose.png",
    icon_pay: "#icon_pay.png",
    icon_activity: "#icon_activity.png",
    icon_sign_in: "#icon_sign_in.png",
    up_frame: "#up_frame.png",
    icon_libao: "#icon_libao.png",
    icon_libao_v5: "#icon_libao_v5.png",
    icon_libao_v9: "#icon_libao_v9.png",
    icon_libao_v11: "#icon_libao_v11.png",
    icon_libao_v13: "#icon_libao_v13.png",
    icon_lvup: "#icon_lvup.png",
    lvup_popup: "#lvup_popup.png",
    lvup_title: "#lvup_title.png",
    hire_tap_down: "#hire_tap_down.png",
    hire_tap_up: "#hire_tap_up.png",
    shop_mainpanel: "#shop_mainpanel.png",
    name_floor_1: "#name_floor_1.png",
    name_floor_2: "#name_floor_2.png",
    shop_gold_floor: "#shop_gold_floor.png",
    lv_iron_floor: "#lv_iron_floor.png",
    stagepointer: "#stagepointer.png",
    name_frame: "#name_frame.png",
    mission_popup: "#mission_popup.png",
    mainbg_school: "#mainbg_school.png",
    mainScene_bg: "#mainScene_bg.png",
    mainScene_sudoku: "#mainScene_sudoku.png",
    num_yellow_h: "#num_yellow_h.png",
    num_yellow_g: "#num_yellow_g.png",
    head_vip: "#head_vip.png",
    head_vip2: "#head_vip2.png",
    head_vip_floor: "#head_vip_floor.png",

    // ninja_main.plist
    add_green: "#add_green.png",
    add_blue: "#add_blue.png",
    add_green_big: "#add_green_big.png",
    add_blue_big: "#add_blue_big.png",
    equip_floor: "#equip_floor.png",
    kuang_little: "#kuang_little.png",
    kuang_wen: "#kuang_wen.png",
    ninjia_bg: "#ninjia_bg.png",
    ninjia_kuang_down: "#ninjia_kuang_down.png",
    ninjia_kuang_up: "#ninjia_kuang_up.png",
    tap_down: "#tap_down.png",
    tap_up: "#tap_up.png",
    progressbar_hun: "#progressbar_hun.png",
    progressbar_hun_full: "#progressbar_hun_full.png",
    progressbar_hun_board: "#progressbar_hun_board.png",
    button_skill_add_down: "#button_skill_add_down.png",
    button_skill_add_up: "#button_skill_add_up.png",
    button_skill_buy: "#button_skill_buy.png",
    ninjia_baseboard: "#ninjia_baseboard.png",
    ninjia_baseboard_skill: "#ninjia_baseboard_skill.png",
    progressbar_exp: "#progressbar_exp.png",
    progressbar_exp_baseboard: "#progressbar_exp_baseboard.png",
    board_explain: "#board_explain.png",
    icon_nature: "#icon_nature.png",
    pretty_line: "#pretty_line.png",
    skill_floor_light: "#skill_floor_light.png",
    skill_floor_grey: "#skill_floor_grey.png",
    remain_skill_point: "#remain_skill_point.png",
    ninja_name: "#ninja_name.png",
    ninja_exp: "#ninja_exp.png",
    ninja_exp_floor: "#ninja_exp_floor.png",
    atk_floor: "#atk_floor.png",
    icon_hp: "#icon_hp.png",
    icon_atk: "#icon_atk.png",
    icon_def: "#icon_def.png",
    gold_cost: "#gold_cost.png",
    create_name_bg: "#create_name_bg.png",
    tails_icon: "#tails_icon.png",
    tails_icon_dark: "#tails_icon_dark.png",
    text_kehecheng: "#text_kehecheng.png",
    text_kezhuangbei: "#text_kezhuangbei.png",
    text_weizhuangbei: "#text_weizhuangbei.png",
    text_wuzhuangbei: "#text_wuzhuangbei.png",
    ninja_level_frame: "#ninja_level_frame.png",
    text_exp: "#text_exp.png",
    text_fight: "#text_fight.png",
    text_level: "#text_level.png",
    board_explain_from: "#board_explain_from.png",
    frame_point: "#frame_point.png",
    icon_small_arrow: "#icon_small_arrow.png",
    bar_hun: "#bar_hun.png",
    bar_hun_floor: "#bar_hun_floor.png",
    icon_hecheng: "#icon_hecheng.png",
    hun_coming_bg: "#hun_coming_bg.png",
    hun_coming_line: "#hun_coming_line.png",
    hun_coming_panel: "#hun_coming_panel.png",
    board_explain_hecheng: "#board_explain_hecheng.png",
    awaken_light: "#awaken_light.png",
    awaken_bg: "#awaken_bg.png",
    awaken_title: "#awaken_title.png",
    awaken_task_bg: "#awaken_task_bg.png",
    awaken_making: "#awaken_making.png",
    awake_friendAwakenTxt: "#awake_friendAwakenTxt.png",
    heroqulity_board : "#heroqulity_board.png",
    btn_quality : "#btn_quality.png",

    // aboard.plist
    sys_set: "#sys_set.png",
    set_bg: "#set_bg.png",
    set_title: "#set_title.png",
    voice_close: "#voice_close.png",
    voice_open: "#voice_open.png",
    blackList_icon: "#blackList_icon.png",
    exchange_icon: "#exchange_icon.png",
    blackListTitle: "#blackListTitle.png",
    number_txt: "#number_txt.png",
    button_long_down: "#button_long_down.png",
    button_long_up: "#button_long_up.png",
    title_bg: "#title_bg.png",
    kuang_change_text: "#kuang_change_text.png",
    change_frame: "#change_frame.png",
    team_zhuangshi: "#team_zhuangshi.png",
    title_floor: "#title_floor.png",
    icon_lock: "#icon_lock.png",

    // mission.plist
    icon_award: "#icon_award.png",
    mission_panel: "#mission_panel.png",
    mission_panel_light: "#mission_panel_light.png",
    mission_bg: "#mission_bg.png",
    txt_over: "#txt_over.png",
    txt_reward: "#txt_reward.png",
    mission_popup_floor: "#mission_popup_floor.png",

    // pay.plist
    pay_bar: "#pay_bar.png",
    pay_VIP: "#pay_VIP.png",
    pay_VIP2: "#pay_VIP2.png",
    pay_bar_panel: "#pay_bar_panel.png",
    pay_panel_up: "#pay_panel_up.png",
    pay_panel_down: "#pay_panel_down.png",
    pay_title_floor: "#pay_title_floor.png",
    pay_sellout: "#pay_sellout.png",
    pay_zhigou_floor:"#pay_zhigou_floor.png",
    pay_btn_buy:"#pay_btn_buy.png",
    pay_zhigou_name_floor:"#pay_zhigou_name_floor.png",
    pay_zhigou_name_1001:"#pay_zhigou_name_1.png",
    pay_zhigou_name_1002:"#pay_zhigou_name_5.png",
    pay_zhigou_name_1003:"#pay_zhigou_name_10.png",
    pay_zhigou_name_1004:"#pay_zhigou_name_20.png",
    pay_zhigou_name_1005:"#pay_zhigou_name_50.png",
    pay_zhigou_name_1006:"#pay_zhigou_name_100.png",
    pay_zhigou_name_1007:"#pay_zhigou_name_150.png",
    pay_btn_down:"#pay_btn_down.png",
    pay_btn_up:"#pay_btn_up.png",



    // pvp.plist
    pvp_button_share: "#pvp_button_share.png",
    pvp_button_video: "#pvp_button_video.png",
    pvp_icon_down: "#pvp_icon_down.png",
    pvp_icon_up: "#pvp_icon_up.png",
    pvp_icon_lose: "#pvp_icon_lose.png",
    pvp_icon_win: "#pvp_icon_win.png",
    pvp_panel: "#pvp_panel.png",
    pvp_foe_floor: "#pvp_foe_floor.png",
    pvp_panel_vs: "#pvp_panel_vs.png",
    pvp_vs: "#pvp_vs.png",
    pvp_note_title: "#pvp_note_title.png",
    pvp_rank_title: "#pvp_rank_title.png",
    rank_floor: "#rank_floor.png",
    rank_name_floor: "#rank_name_floor.png",
    //    pk_kuang_landing_text : "#pk_kuang_landing_text.png",
    pvp_end_bg: "#pvp_end_bg.png",
    pvp_group_bg: "#pvp_group_bg.png",
    txt_def_team: "#txt_def_team.png",
    txt_last_time: "#txt_last_time.png",
    txt_rank: "#txt_rank.png",
    txt_rank_my: "#txt_rank_my.png",
    txt_fight_count: "#txt_fight_count.png",

    // shop.plist
    shop_panel_gold: "#shop_panel_gold.png",
    shop_ninja: "#shop_ninja.png",
    shop_pk: "#shop_pk.png",
    shop_mystery: "#shop_mystery.png",
    shop_liudao: "#shop_liudao.png",
    shop_war: "#shop_war.png",
    shop_union: "#shop_union.png",
    shop_shadow: "#shop_shadow.png",
    shop_bg: "#shop_bg.png",
    shop_ninja_bg: "#shop_ninja_bg.png",
    icon_shuaxin: "#icon_shuaxin.png",
    shop_title_normal: "#shop_title_normal.png",
    shop_talk_bg: "#shop_talk_bg.png",
    shop_liudao_head: "#shop_liudao_head.png",
    shop_mystery_head: "#shop_mystery_head.png",
    shop_ninja_head: "#shop_ninja_head.png",
    shop_pk_head: "#shop_pk_head.png",
    shop_union_head: "#shop_union_head.png",
    shop_war_head: "#shop_war_head.png",
    shop_shadow_head: "#shop_shadow_head.png",
    shop_boren: "#shop_boren.png",
    shop_boren_head: "#shop_boren_head.png",
    shop_title_floor: "#shop_title_floor.png",
    shop_tips_hei: "#shop_tips_hei.png",
    shop_sell_out: "#shop_sell_out.png",
    shop_panel_grey: "#shop_panel_grey.png",
    shop_panel_boren: "#shop_panel_boren.png",
    shop_box_close: "#shop_box_close.png",
    shop_box_panel: "#shop_box_panel.png",
    shop_box_open: "#shop_box_open.png",
    shop_cs_shadow: "#shop_cs_shadow.png",

    // sign_in.plist
    signin_mainpanel: "#signin_mainpanel.png",
    signin_title: "#signin_title.png",
    double_red: "#double_red.png",
    icon_signin_done: "#icon_signin_done.png",
    signin_panel_00: "#signin_panel_00.png",
    signin_panel_01: "#signin_panel_01.png",
    signin_panel_02: "#signin_panel_02.png",
    signin_panel_03: "#signin_panel_03.png",
    signin_panel_04: "#signin_panel_04.png",

    // treasure.plist
    new_ninja_bg: "#new_ninja_bg.jpg",
    nine_lose: "#nine_lose.png",
    new_ninja_txt: "#new_ninja_txt.png",
    treasure_back: "#treasure_back.png",
    treasure_bg_1: "#treasure_bg_1.png",
    treasure_bg_2: "#treasure_bg_2.png",
    treasure_bg_3: "#treasure_bg_3.png",
    treasure_title_1: "#treasure_title_1.png",
    treasure_title_2: "#treasure_title_2.png",
    treasure_title_3: "#treasure_title_3.png",

    // tails.plist
    tails_bar: "#tails_bar.png",
    tails_bar_panel: "#tails_bar_panel.png",
    tails_main_panel: "#tails_main_panel.png",
    tails_star_dark: "#tails_star_dark.png",
    tails_star_light: "#tails_star_light.png",
    tails_equip: "#tails_equip.png",
    tails_blur: "#tails_blur.png",
    icon_jian: "#icon_jian.png",

    // gift.plist
    libao_any_money: "#libao_any_money.png",
    libao_dalibao: "#libao_dalibao.png",
    libao_frame_decorate: "#libao_frame_decorate.png",
    libao_frame_gift: "#libao_frame_gift.png",
    libao_mainpanel: "#libao_mainpanel.png",
    libao_panel_title: "#libao_panel_title.png",
    libao_panel_title_v5: "#libao_panel_title_v5.png",
    libao_panel_title_v9: "#libao_panel_title_v9.png",
    libao_panel_title_v11: "#libao_panel_title_v11.png",
    VIP_5: "#VIP_5.png",
    VIP_9: "#VIP_9.png",
    VIP_11: "#VIP_11.png",

    // mineral.plist
    judian_scene_0: "#judian_scene_0.jpg",
    judian_frame: "#judian_frame.png",
    judian_panel: "#judian_panel.png",
    judian_text_frame: "#judian_text_frame.png",
    judian_text_judian: "#judian_text_judian.png",
    judian_text_plunder: "#judian_text_plunder.png",
    judian_text_hold: "#judian_text_hold.png",
    icon_plunder: "#icon_plunder.png",
    icon_hold: "#icon_hold.png",
    judian_icon_forest: "#judian_icon_forest.png",
    judian_icon_sea: "#judian_icon_sea.png",
    judian_icon_village: "#judian_icon_village.png",
    judian_point: "#judian_point.png",
    judian_bone: "#judian_bone.png",
    judian_book: "#judian_book.png",
    judian_gold: "#judian_gold.png",
    judian_stone: "#judian_stone.png",
    judian_find: "#judian_find.png",
    judian_hold_floor: "#judian_hold_floor.png",
    judian_item1 : "#judian_item1.png",
    judian_item1_small : "#judian_item1_small.png",

    // comic.plist
    comic_floor: "#comic_floor.png",
    comic_skip: "#comic_skip.png",

    // activity.plist
    activity_bg: "#activity_bg.png",
    activity_line: "#activity_line.png",
    btn_wood_down: "#btn_wood_down.png",
    btn_wood_up: "#btn_wood_up.png",
    btn_wood_select: "#btn_wood_select.png",
    activity_get: "#activity_get.png",
    activity_getyet: "#activity_getyet.png",
    activity_details: "#activity_details.png",
    activity_content: "#activity_content.png",
    activity_join: "#activity_join.png",
    activity_plan: "#activity_plan.png",
    activity_plan_bg: "#activity_plan_bg.png",
    activity_reward_back: "#activity_reward_back.png",

    // act_common.plist
    act_bar_title_1: "#act_bar_title_1.png",
    act_bar_title_2: "#act_bar_title_2.png",
    act_bar_title_3: "#act_bar_title_3.png",
    act_bar_title_4: "#act_bar_title_4.png",
    act_bar_title_99: "#act_bar_title_99.png",
    act_button_plus: "#act_button_plus.png",
    act_button_sub: "#act_button_sub.png",
    icon_big_1: "#icon_big_1.png",
    icon_big_2: "#icon_big_2.png",
    icon_big_3: "#icon_big_3.png",
    icon_big_4: "#icon_big_4.png",
    icon_big_99: "#icon_big_99.png",

    // mail.plist
    mailbox_frame: "#mailbox_frame.png",
    mailbox_line: "#mailbox_line.png",
    mailbox_letter_close: "#mailbox_letter_close.png",
    mailbox_letter_open: "#mailbox_letter_open.png",
    mailbox_bg: "#mailbox_bg.png",
    mailbox_title: "#mailbox_title.png",
    mailbox_title2: "#mailbox_title2.png",

    // biantai.plist
    biantai_bg: "#biantai_bg.png",
    biantai_bjg: "#biantai_bjg.png",
    biantai_guangbiao: "#biantai_guangbiao.png",

    // zhuanpan.plist
    dlamondZhuan: "#dlamondZhuan.png",
    goldZhuan: "#goldZhuan.png",
    itemZhuan: "#itemZhuan.png",
    fbGroup: "#FB-Group.png",
    fbPage: "#FB-Page.png",
    Lottery_reward_bg2: "#Lottery_reward_bg2.png",
    lottery_turntable_x10:"#lottery_turntable_x10.png",
    tool_page: "#tool_page.png",

    // gem.plist
    btn_yijian_1 : "#btn_yijian_1.png",
    btn_yijian_2 : "#btn_yijian_2.png",
    gem_board : "#gem_board.png",
    gem_choose : "#gem_choose.png",
    gem_page_back  : "#gem_page_back.png",
    gem_page : "#gem_page.png",
    gem_title : "#gem_title.png",
    gem1 : "#gem1.png",
    gem2 : "#gem2.png",
    gem3 : "#gem3.png",
    gem4 : "#gem4.png",
    gem5 : "#gem5.png",
    gem6 : "#gem6.png",

    // ninja_tool
    tool_aboard_3 : "#tool_aboard_3.png",
    tool_aboard : "#tool_aboard.png",
    tool_aboard2 : "#tool_aboard2.png",
    tool_page_back : "#tool_page_back.png",
    tool_item_bg : "#tool_item_bg.png"

};

// 字体
var font = {
    font_green_fnt: "res/font/green.fnt",
    font_green_png: "res/font/green.png",
    font_red_fnt: "res/font/red.fnt",
    font_red_png: "res/font/red.png",
    font_yellow_fnt: "res/font/yellow.fnt",
    font_yellow_png: "res/font/yellow.png",
    font_white_fnt: "res/font/white.fnt",
    font_white_png: "res/font/white.png",
    font_grey_fnt: "res/font/grey.fnt",
    font_grey_png: "res/font/grey.png",
    font_blue_fnt: "res/font/blue.fnt",
    font_blue_png: "res/font/blue.png",
    font_rank_fnt: "res/font/rank.fnt",
    font_rank_png: "res/font/rank.png",
    font_gift_fnt: "res/font/gift.fnt",
    font_gift_png: "res/font/gift.png",
    font_name: "Arial"   //Arial  FZZhunYuan-M02S  Founder FZHei-B01S  res/font/CustomFont.ttf
};

check_h5_resource(font);

// 登陆界面 除 Landing_plist 其它常在
var res_logo = [
    "res/character/skeleton_guide_area.json",
    "res/character/texture_guide_area.json",
    "res/character/texture_guide_area.png",
    "res/character/skeleton_hero_up_2.json",
    "res/character/texture_hero_up_2.json",
    "res/character/texture_hero_up_2.png",
    "res/character/skeleton_fight_end_light.json",
    "res/character/texture_fight_end_light.json",
    "res/character/texture_fight_end_light.png",

    //font.font_name,

    font.font_green_fnt,
    font.font_green_png,
    font.font_red_fnt,
    font.font_red_png,
    font.font_yellow_fnt,
    font.font_yellow_png,
    font.font_white_fnt,
    font.font_white_png,
    font.font_grey_fnt,
    font.font_grey_png,
    font.font_blue_fnt,
    font.font_blue_png,
    font.font_rank_fnt,
    font.font_rank_png,
    font.font_gift_fnt,
    font.font_gift_png,

    "res/shaders/gray.vsh",
    "res/shaders/gray.fsh",

    res.Ui_plist,
    res.Ui_png,

    res.Hero_head_plist,
    res.Hero_head_png,
    res.Hero_head_kinshiki_plist,
    res.Hero_head_kinshiki_png,
    res.Hero_head_beast_plist,
    res.Hero_head_beast_png,
    res.Skill_ex_kinshiki_plist,
    res.Skill_ex_kinshiki_png,
    res.Item_plist,
    res.Item_png,
    res.Custom_frame_plist,
    res.Custom_frame_png,
    res.Equip_plist,
    res.Equip_png,
    res.Gem_new_plist,
    res.Gem_new_png,
    res.Lb_frames_plist,
    res.Lb_frames_png,
    res.Lb_avatars_plist,
    res.Lb_avatars_png,
    res.Lb_heroes_plist,
    res.Lb_heroes_png,
    res.Lb_srv_plist,
    res.Lb_srv_png,
    res.Lb_glow_png,
    res.Body_plist,
    res.Body_png,
    res.Body_1_plist,
    res.Body_1_png,
    res.Tactic_plist,
    res.Tactic_png,

    res.Landing_plist,
    res.Landing_png,

    res.Touming_png

    //    res.mainbgm
];

// 选服界面
var res_landing = [
    res.Hero_head_plist,
    res.Hero_head_png,

    res.Landing_plist,
    res.Landing_png
];

// 新手关
var res_newChapter = [
    "res/character/skeleton_fight_scene.json",
    "res/character/texture_fight_scene.json",
    "res/character/texture_fight_scene.png",
    "res/character/skeleton_guochang.json",
    "res/character/texture_guochang.json",
    "res/character/texture_guochang.png",
    "res/character/skeleton_guide_bi.json",
    "res/character/texture_guide_bi.json",
    "res/character/texture_guide_bi.png",

    res.Comic_plist,
    res.Comic_png
];

// 主场景
var res_main = [
    "res/character/skeleton_mainscene_main.json",
    "res/character/texture_mainscene_main.json",
    "res/character/texture_mainscene_main.png",
    "res/character/skeleton_mainscene_tree.json",
    "res/character/texture_mainscene_tree.json",
    "res/character/texture_mainscene_tree.png",
    "res/character/skeleton_mainscene_door.json",
    "res/character/texture_mainscene_door.json",
    "res/character/texture_mainscene_door.png",
    "res/character/skeleton_mainscene_tower.json",
    "res/character/texture_mainscene_tower.json",
    "res/character/texture_mainscene_tower.png",
    "res/character/skeleton_mainscene_tails.json",
    "res/character/texture_mainscene_tails.json",
    "res/character/texture_mainscene_tails.png",
    "res/character/skeleton_hero_up_1.json",
    "res/character/texture_hero_up_1.json",
    "res/character/texture_hero_up_1.png",
    "res/character/skeleton_mainscene_mine.json",
    "res/character/texture_mainscene_mine.json",
    "res/character/texture_mainscene_mine.png",
    "res/character/skeleton_mainscene_god.json",
    "res/character/texture_mainscene_god.json",
    "res/character/texture_mainscene_god.png",
    "res/character/skeleton_mainscene_treasure.json",
    "res/character/texture_mainscene_treasure.json",
    "res/character/texture_mainscene_treasure.png",
    "res/character/skeleton_mainscene_union.json",
    "res/character/texture_mainscene_union.json",
    "res/character/texture_mainscene_union.png",
    "res/character/skeleton_hero_up_3.json",
    "res/character/texture_hero_up_3.json",
    "res/character/texture_hero_up_3.png",
    "res/character/skeleton_hero_up_4.json",
    "res/character/texture_hero_up_4.json",
    "res/character/texture_hero_up_4.png",
    "res/character/skeleton_hero_develop.json",
    "res/character/texture_hero_develop.json",
    "res/character/texture_hero_develop.png",
    "res/character/skeleton_skill_upgrade.json",
    "res/character/texture_skill_upgrade.json",
    "res/character/texture_skill_upgrade.png",
    "res/character/skeleton_develop_btn.json",
    "res/character/texture_develop_btn.json",
    "res/character/texture_develop_btn.png",
    "res/character/skeleton_wear_equip.json",
    "res/character/texture_wear_equip.json",
    "res/character/texture_wear_equip.png",
    //    "res/character/skeleton_open_box_up.json",
    //    "res/character/texture_open_box_up.json",
    //    "res/character/texture_open_box_up.png",
    "res/character/skeleton_open_box_blue.json",
    "res/character/texture_open_box_blue.json",
    "res/character/texture_open_box_blue.png",
    "res/character/skeleton_open_box_purple.json",
    "res/character/texture_open_box_purple.json",
    "res/character/texture_open_box_purple.png",
    //    "res/character/skeleton_open_box_star.json",
    //    "res/character/texture_open_box_star.json",
    //    "res/character/texture_open_box_star.png",
    "res/character/skeleton_hero_new_down.json",
    "res/character/texture_hero_new_down.json",
    "res/character/texture_hero_new_down.png",
    "res/character/skeleton_hero_new_up.json",
    "res/character/texture_hero_new_up.json",
    "res/character/texture_hero_new_up.png",
    "res/character/skeleton_tails_star.json",
    "res/character/texture_tails_star.json",
    "res/character/texture_tails_star.png",
    "res/character/skeleton_training_water.json",
    "res/character/texture_training_water.json",
    "res/character/texture_training_water.png",
    "res/character/skeleton_training_smoke.json",
    "res/character/texture_training_smoke.json",
    "res/character/texture_training_smoke.png",
    "res/character/skeleton_box_show.json",
    "res/character/texture_box_show.json",
    "res/character/texture_box_show.png",
    "res/character/skeleton_tails_1.json",
    "res/character/texture_tails_1.json",
    "res/character/texture_tails_1.png",
    "res/character/skeleton_tails_2.json",
    "res/character/texture_tails_2.json",
    "res/character/texture_tails_2.png",
    "res/character/skeleton_tails_3.json",
    "res/character/texture_tails_3.json",
    "res/character/texture_tails_3.png",
    "res/character/skeleton_tails_4.json",
    "res/character/texture_tails_4.json",
    "res/character/texture_tails_4.png",
    "res/character/skeleton_tails_5.json",
    "res/character/texture_tails_5.json",
    "res/character/texture_tails_5.png",
    "res/character/skeleton_tails_6.json",
    "res/character/texture_tails_6.json",
    "res/character/texture_tails_6.png",
    "res/character/skeleton_tails_7.json",
    "res/character/texture_tails_7.json",
    "res/character/texture_tails_7.png",
    "res/character/skeleton_tails_8.json",
    "res/character/texture_tails_8.json",
    "res/character/texture_tails_8.png",
    "res/character/skeleton_tails_9.json",
    "res/character/texture_tails_9.json",
    "res/character/texture_tails_9.png",
    "res/character/skeleton_main_recharge.json",
    "res/character/texture_main_recharge.json",
    "res/character/texture_main_recharge.png",
    "res/character/skeleton_ninja_hun.json",
    "res/character/texture_ninja_hun.json",
    "res/character/texture_ninja_hun.png",
    "res/character/skeleton_tails_new_open.json",
    "res/character/texture_tails_new_open.json",
    "res/character/texture_tails_new_open.png",
    "res/character/skeleton_tails_new_wait.json",
    "res/character/texture_tails_new_wait.json",
    "res/character/texture_tails_new_wait.png",
    "res/character/skeleton_hold_blue.json",
    "res/character/texture_hold_blue.json",
    "res/character/texture_hold_blue.png",
    "res/character/skeleton_hold_green.json",
    "res/character/texture_hold_green.json",
    "res/character/texture_hold_green.png",
    "res/character/skeleton_hold_red.json",
    "res/character/texture_hold_red.json",
    "res/character/texture_hold_red.png",
    "res/character/skeleton_openbox_down_1.json",
    "res/character/texture_openbox_down_1.json",
    "res/character/texture_openbox_down_1.png",
    "res/character/skeleton_openbox_down_2.json",
    "res/character/texture_openbox_down_2.json",
    "res/character/texture_openbox_down_2.png",
    "res/character/skeleton_openbox_star_1.json",
    "res/character/texture_openbox_star_1.json",
    "res/character/texture_openbox_star_1.png",
    "res/character/skeleton_openbox_star_2.json",
    "res/character/texture_openbox_star_2.json",
    "res/character/texture_openbox_star_2.png",
    "res/character/skeleton_openbox_up_1.json",
    "res/character/texture_openbox_up_1.json",
    "res/character/texture_openbox_up_1.png",
    "res/character/skeleton_openbox_up_2.json",
    "res/character/texture_openbox_up_2.json",
    "res/character/texture_openbox_up_2.png",
    "res/character/skeleton_reward_coin.json",
    "res/character/texture_reward_coin.json",
    "res/character/texture_reward_coin.png",
    "res/character/skeleton_union_proclaim.json",
    "res/character/texture_union_proclaim.json",
    "res/character/texture_union_proclaim.png",
    //"res/character/skeleton_union_fighting.json",
    //"res/character/texture_union_fighting.json",
    //"res/character/texture_union_fighting.png",
    "res/character/skeleton_effect_school_tactic_upgrade.json",
    "res/character/texture_effect_school_tactic_upgrade.json",
    "res/character/texture_effect_school_tactic_upgrade.png",
    "res/character/skeleton_mainscene_losttower.json",
    "res/character/texture_mainscene_losttower.json",
    "res/character/texture_mainscene_losttower.png",

    "res/character/skeleton_mainscene_cs_shadow.json",
    "res/character/texture_mainscene_cs_shadow.json",
    "res/character/texture_mainscene_cs_shadow.png",
    // "res/spine/spineboy.atlas",
    // "res/spine/spineboy.json",
    // "res/spine/spineboy.png",

    // "res/spine/liandaokui.atlas",
    // "res/spine/liandaokui.json",
    // "res/spine/liandaokui.png",



    res.MainScene_plist,
    res.MainScene_png,
    res.Chat_plist,
    res.Chat_png,
    res.Main_bg_plist,
    res.Main_bg_png,

    res.NinjaMain_plist,
    res.NinjaMain_png,
    res.Map_1_plist,
    res.Map_1_png,
    res.Map_2_plist,
    res.Map_2_png,
    res.Map_content_plist,
    res.Map_content_png,
    res.Fight_map_main_plist,
    res.Fight_map_main_png,

    res.Aboard_plist,
    res.Aboard_png,
    res.Skill_plist,
    res.Skill_png,
    res.Skill_ex_plist,
    res.Skill_ex_png,
    res.Treasure_plist,
    res.Treasure_png,
    res.Zhuanpan_plist,

    res.Fight_end_plist,
    res.Fight_end_png,
    res.Gem_plist,
    res.Gem_png,
    res.BaMen_plist,
    res.BaMen_png
];

// 战斗
var res_fight = [
    "res/character/skeleton_fight_fire_head.json",
    "res/character/texture_fight_fire_head.json",
    "res/character/texture_fight_fire_head.png",
    "res/character/skeleton_fight_blood_light.json",
    "res/character/texture_fight_blood_light.json",
    "res/character/texture_fight_blood_light.png",
    "res/character/skeleton_fight_energy_light.json",
    "res/character/texture_fight_energy_light.json",
    "res/character/texture_fight_energy_light.png",
    "res/character/skeleton_fight_hero_keep.json",
    "res/character/texture_fight_hero_keep.json",
    "res/character/texture_fight_hero_keep.png",
    "res/character/skeleton_fight_end_1.json",
    "res/character/texture_fight_end_1.json",
    "res/character/texture_fight_end_1.png",
    "res/character/skeleton_fight_end_2.json",
    "res/character/texture_fight_end_2.json",
    "res/character/texture_fight_end_2.png",
    "res/character/skeleton_fight_end_3.json",
    "res/character/texture_fight_end_3.json",
    "res/character/texture_fight_end_3.png",
    "res/character/skeleton_fight_box_star.json",
    "res/character/texture_fight_box_star.json",
    "res/character/texture_fight_box_star.png",

    "res/character/skeleton_effect_boss_halo.json",
    "res/character/texture_effect_boss_halo.json",
    "res/character/texture_effect_boss_halo.png",

    res.Ui_fight_plist,
    res.Ui_fight_png,
    res.fight_skillAnimation_plist,
    res.fight_skillAnimation_png,
    res.Fight_end_plist,
    res.Fight_end_png,
    //res.fight_skill_particle_plist,
    res.fight_skill_particle_png,
    res.Fight_map_main_plist,
    res.Fight_map_main_png

    //    res.battlebgm,
    //    res.battlewinbgm
];

// 主线任务、地图
var res_map = [
    res.NinjaMain_plist,
    res.NinjaMain_png,
    res.Map_1_plist,
    res.Map_1_png,
    res.Map_2_plist,
    res.Map_2_png,
    res.Map_content_plist,
    res.Map_content_png,
    res.Fight_map_main_plist,
    res.Fight_map_main_png
];

// 伙伴界面
var res_ninja = [
    res.NinjaMain_plist,
    res.NinjaMain_png,
    res.Fight_map_main_plist,
    res.Fight_map_main_png,
    res.Skill_plist,
    res.Skill_png,
    res.Map_content_plist,
    res.Map_content_png,
    res.Treasure_plist,
    res.Treasure_png
];

// 人物头像设置
var res_aboard = [
    res.Aboard_plist,
    res.Aboard_png
];

// 礼包
var res_gift = [
    res.Gift_plist,
    res.Gift_png
];

// 活动
var res_activity = [
    res.Activity_plist,
    res.Activity_png,
    res.Activity_common_plist,
    res.Activity_common_png
];

// PK
var res_pk = [
    res.Pvp_plist,
    res.Pvp_png
    //    res.Fight_map_main_plist,
    //    res.Fight_map_main_png
];

// 影之竞技场
var res_shadow = [
    res.Pvp_plist,
    res.Pvp_png,

    res.Shadow_plist,
    res.Shadow_png,
    res.Activity_plist,
    res.Activity_png

];

// PK 回放结束
var res_pk_video_end = [
    res.Pvp_plist,
    res.Pvp_png
];

// 据点
var res_mineral = [
    res.Mineral_plist,
    res.Mineral_plist,
    res.Pvp_plist,
    res.Pvp_png
];

// 宝箱
var res_treasure = [
    //    res.Treasure_plist,
    //    res.Treasure_png,
    //    res.Skill_plist,
    //    res.Skill_png
];

// 布阵
var res_embattle = [
    //    res.Fight_map_main_plist,
    //    res.Fight_map_main_png
];

// 狩猎森林
var res_trials = [
    res.Training_plist,
    res.Training_png
    //    res.Fight_map_main_plist,
    //    res.Fight_map_main_png
];

// 忍者试炼
var res_Train = [
    res.Training_plist,
    res.Training_png
    //    res.Fight_map_main_plist,
    //    res.Fight_map_main_png
];

// 尾兽
var res_tails = [
    res.Tails_plist,
    res.Tails_png,
    res.Bag_plist,
    res.Bag_png
];

// 签到
var res_signIn = [
    res.SignIn_plist,
    res.SignIn_png
];

// 买钻石商店
var res_shop_stone = [
    res.pay_plist,
    res.pay_png
];

// 商店
var res_shop_ninja = [
    res.Shop_plist,
    res.Shop_png
];

// 邮箱
var res_mail = [
    res.Mail_plist,
    res.Mail_png
];

// 任务、成就
var res_mission = [
    res.Mission_plist,
    res.Mission_png
];

// 好友
var res_friend = [
    res.Friendship_plist,
    res.Friendship_png
    //    res.NinjaMain_plist,
    //    res.NinjaMain_png,
    //    res.Fight_map_main_plist,
    //    res.Fight_map_main_png,
    //    res.Skill_plist,
    //    res.Skill_png,
    //    res.Map_content_plist,
    //    res.Map_content_png
];

// 忍界争霸
var res_expedition = [
    res.Crusade_plist,
    res.Crusade_png
    //    res.Map_content_plist,
    //    res.Map_content_png
];

// 背包
var res_bag = [
    res.Bag_plist,
    res.Bag_png,
    res.ninja_tool_plist,
    res.ninja_tool_png
    //    res.NinjaMain_plist,
    //    res.NinjaMain_png
];

// 公会
var res_union = [
    res.Union_plist,
    res.Union_png,
    res.Shadow_plist,
    res.Shadow_png,
    res.seasonRes_plist,
    res.seasonRes_png
];

// 公会
var res_union_embattle= [
    res.Shadow_plist,
    res.Shadow_png,
    res.MainScene_plist,
    res.MainScene_png,
    res.Fight_map_main_plist,
    res.Fight_map_main_png

];


// 公会战
var res_war = [
    res.War_plist,
    res.War_png,
    res.Union_plist,
    res.Union_png,
    res.Chat_plist,
    res.Chat_png,
    "res/character/skeleton_union_fighting.json",
    "res/character/texture_union_fighting.json",
    "res/character/texture_union_fighting.png"
];

// 忍者任务
var res_ninjamisstion = [
    res.Ninjamission_plist,
    res.Ninjamission_png
];

// 忍者任务奖励
var res_missionreward = [
    res.MissionReward_plist,
    res.MissionReward_png
];


// 抽奖界面
var res_lottery = [
    res.Lottery_plist,
    res.Lottery_png,
    res.Zhuanpan_plist,
    res.Zhuanpan_png
];

// 摇钱树界面
var res_tree = [
    res.Tree_plist,
    res.Tree_png
];

// 摇钱树骨骼动画
var res_tree_bone = [
    "res/character/skeleton_lottery_tree.json",
    "res/character/texture_lottery_tree.json",
    "res/character/texture_lottery_tree.png",
    "res/character/skeleton_lottery_leaf.json",
    "res/character/texture_lottery_leaf.json",
    "res/character/texture_lottery_leaf.png",

    res.Tree_plist,
    res.Tree_png
];

// 忍者学院
var res_school = [
    res.School_plist,
    res.School_png
];

// 忍者道具
var res_ninja_tool = [
    res.ninja_tool_plist,
    res.ninja_tool_png
];

// 忍者学院奖励
var res_schoolreward = [
    res.SchoolReward_plist,
    res.SchoolReward_png
];

// 失落之塔
var res_losttower = [
    res.LostTower_plist,
    res.LostTower_png,
    res.Pvp_plist,
    res.Pvp_png
];

// 跨服选择界面
var res_cross_choose = [
    res.commonRes_plist,
    res.commonRes_png,
    res.CrossChoose_plist,
    res.CrossChoose_png
];

// 变态版本资源
var res_biantai = [
    res.BianTai_plist,
    res.BianTai_png
];

