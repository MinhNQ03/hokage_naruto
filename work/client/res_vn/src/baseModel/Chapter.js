/**
 * Created by Administrator on 2014/7/2.
 */
var Chapter = cc.Class.extend({
    id : 0,
    config : null,  // 关卡配置信息
    star : null,    // 通关星星
    status : 0,     // 关卡状态：0未开启，1待开启，2已开启

    ctor : function (config) {
        this.config = config;
        this.id = config.id;
    }
});

Chapter.DIFFICULT_NORMAL = 1; //普通关卡
Chapter.DIFFICULT_ELITE = 2; //精英关卡
Chapter.DIFFICULT_HERO = 3; //英雄关卡
Chapter.DIFFICULT_TRIAL = 4; //忍者试炼
Chapter.DIFFICULT_TRAIN = 5; //狩猎森林
Chapter.DIFFICULT_EXPEDITION = 6; //忍者争霸
Chapter.DIFFICULT_MISSION = 7; //任务
Chapter.DIFFICULT_TAILS = 8; //尾兽讨伐
Chapter.DIFFICULT_SCHOOL = 9;   // 忍者学院
Chapter.DIFFICULT_NOENDTOWER_10 = 10; // 无尽之塔
Chapter.DIFFICULT_NOENDTOWER_11 = 11; // 无尽之塔
Chapter.DIFFICULT_NOENDTOWER_12 = 12; // 无尽之塔
Chapter.DIFFICULT_NOENDTOWER_13 = 13; // 无尽之塔
Chapter.DIFFICULT_NOENDTOWER_14 = 14; // 无尽之塔
Chapter.DIFFICULT_Boss = 15; // 世界boss
Chapter.DIFFICULT_FRIGHT = 16; // 噩梦副本

Chapter.GetNoendTowerDifficultStartId = function(difficult)
{
	var startId = 85000;
	if(Chapter.DIFFICULT_NOENDTOWER_11 == difficult)
	{
		startId = 90000;
	}
	else if(Chapter.DIFFICULT_NOENDTOWER_12 == difficult)
	{
		startId = 95000;
	}
	else if(Chapter.DIFFICULT_NOENDTOWER_13 == difficult)
	{
		startId = 100000;
	}
	else if(Chapter.DIFFICULT_NOENDTOWER_14 == difficult)
	{
		startId = 105000;
	}

	return startId;
};

Chapter.GetNoendTowerRefreshId = function(difficult)
{
	var id = 17001;
	if(Chapter.DIFFICULT_NOENDTOWER_11 == difficult)
	{
		id = 19001;
	}
	else if(Chapter.DIFFICULT_NOENDTOWER_12 == difficult)
	{
		id = 19002;
	}
	else if(Chapter.DIFFICULT_NOENDTOWER_13 == difficult)
	{
		id = 19003;
	}
	else if(Chapter.DIFFICULT_NOENDTOWER_14 == difficult)
	{
		id = 19004;
	}

	return id;
};


Chapter.CHAPTER_NAME = ["", LANSTR.chapter01, LANSTR.chapter02, LANSTR.chapter03, LANSTR.chapter04, LANSTR.chapter05, LANSTR.chapter06, LANSTR.chapter07, LANSTR.chapter08, LANSTR.chapter09, LANSTR.chapter10, LANSTR.chapter11, LANSTR.chapter12, LANSTR.chapter13, LANSTR.chapter14, LANSTR.chapter15];
