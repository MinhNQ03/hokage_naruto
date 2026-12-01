(function(){var sc=cc.director.getRunningScene();var old=sc.getChildByTag(98765);if(old)old.removeFromParent(true);
var L=new cc.LayerColor(cc.color(255,0,255,255),2000,2000);L.setTag(98765);sc.addChild(L,99999);
var ids=[__IDS__],v=Ranked.view,n=0;for(var i=0;i<ids.length;i++){var sp=v.head(ids[i],15,80+(i%8)*140,560-Math.floor(i/8)*140,128,L);if(sp)n++;}return 'heads '+n;})()
