(function(){var sc=cc.director.getRunningScene();var old=sc.getChildByTag(98765);if(old)old.removeFromParent(true);
var L=new cc.LayerColor(cc.color(255,0,255,255),2000,2000);L.setTag(98765);sc.addChild(L,99999);
var h=gamePlayer.getHeros,hero=null;for(var k in h){if(h[k].id==__HID__){hero=h[k];}}if(!hero)return 'nohero';
var key=Hero.getModelId(hero);cc.loader.load(['res/character/skeleton_'+key+'.json','res/character/texture_'+key+'.json','res/character/texture_'+key+'.png'],function(){
var arm=DragonBonesNode.create('skeleton_'+key,'texture_'+key,'character_'+key);arm.setScale(__SC__);arm.setPosition(568,__Y__);L.addChild(arm,1);arm.gotoAndPlay('wait');window.__capArm=arm;});return 'ok '+key;})()
