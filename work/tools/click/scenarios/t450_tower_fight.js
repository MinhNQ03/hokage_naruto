// J450 — Tháp Thất Lạc: bấm bắt đầu ở tầng N phải VÀO TRẬN (không kẹt "Đang load"). Người dùng 30/11: tầng 5.
// Dựng tài khoản → qua N-1 tầng bằng WS → mở LostTowerView → toChallenge → LostTowerEmbattleView
// → làm đúng việc của nút bắt đầu (Loading.add + requestBattle) → chờ FightScene; bắt mọi lỗi JS.
const path = require('path');
const lib = require('../lib'), openMod = require('../open');
const common = require('./common'), fixture = require('../fixture');
(async () => {
  const { opt } = common.args(), c = lib.cfg(opt('slot', process.env.CLICK_SLOT || 48));
  const floors = String(opt('floors', '5')).split(',').map(Number);
  const shots = path.resolve(opt('shots', path.join(lib.DIR, 'logs', String(c.slot), 't450')));
  require('fs').mkdirSync(shots, { recursive: true });
  const result = new lib.Result('t450_tower_fight');
  const HEROES = '10010,10020,10030,10040,10250';
  const acc = await fixture.build({ slot: c.slot, out: path.join(shots, 'acc.json'), lv: 60, gold: 1000000, stone: 10000, vip: 3,
    guide: 'done', heroes: HEROES, heroLv: 45 });
  let cur = 1;
  for (const target of floors) {
    const { conn } = await lib.wsLogin(c, acc);
    await conn.ask('PlayerTowerInfo', []);
    for (; cur < target; cur++) { const b = await conn.ask('BeforeTowerFight', [HEROES]); await conn.ask('AfterTowerFight', [b.data.sign, []]); }
    conn.close();
    const home = await openMod.ensureHome(c, acc, {});
    if (!home.ok) throw Error(home.why);
    openMod.SCREENS['t450_' + target] = { markers: ['Tầng ' + target], js: `(function(){
      EventDispatcher.shared().addListener(SVRCMD.PlayerTowerInfo,function(cmd,p){
        EventDispatcher.shared().removeListenerByDelgate(this,cmd);
        var v=new LostTowerView(p.data,true,true,null); window.__ltv=v;
        cc.director.getRunningScene().addChild(v,9999);
      },cc.director.getRunningScene());Netty.shared().sendPackage(SVRCMD.PlayerTowerInfo,[]);return {ok:true};})()` };
    const opened = await openMod.open(c, 't450_' + target, {});
    result.check('mở tháp tầng ' + target, opened.ok, opened.why || '');
    const ev = (js) => lib.getJson('http://127.0.0.1:' + c.player + '/eval?js=' + encodeURIComponent(js));
    // J450 ảnh rương: tên món trên 4 rương = tên của 4 dòng box_drop bốc sẵn (không còn "Huy Hiệu Kage (Mảnh)" cố định).
    if (target > 1) {
      const nm = await ev(`(function(){ var L=window.__ltv._data.layer, out=[]; for (var k=1;k<=4;k++){ var id=L['box_'+k+'_id']; var r=Config.box_drop_item[id];
        if(!r){ out.push('THIẾU:'+id); continue; } var c=(r.type==BOXDROPTYPE_EQUIP?Config.equip:Config.item)[r.item_id]; out.push(c?c.name:'?'+r.item_id); } return out; })()`);
      const names = (nm && nm.value) || [];
      console.log('RƯƠNG màn tháp tầng', target, JSON.stringify(names));
      result.check('rương màn tháp tầng ' + target + ': 4 id là dòng box_drop có thật (client tra được tên)', names.length === 4 && names.every((x) => !/^THIẾU|^\?/.test(x)), JSON.stringify(names));
    }
    await ev(`(function(){ window.__errs=[]; if(!window.__eh){window.__eh=1; window.addEventListener('error',function(e){window.__errs.push(String(e.message)+' @'+e.filename+':'+e.lineno);});}
      gameArmy.losttower_str='${HEROES}'; window.__ltv.toChallenge(); return 1; })()`);
    await lib.sleep(2500);
    const r = await ev(`(function(){ var sc=cc.director.getRunningScene(), emb=null;
      (function walk(n){ if(emb||!n) return; if(n.requestBattle && n._defArr) { emb=n; return; } var ch=n.getChildren?n.getChildren():[]; for(var i=0;i<ch.length;i++) walk(ch[i]); })(sc);
      if(!emb) return {err:'không thấy LostTowerEmbattleView'};
      var army=emb.army_arr.length, def=emb._defArr.map(function(d){return d.hero_id;}).join(',');
      try { Loading.add(); emb.requestBattle(); } catch(e) { return {army:army, def:def, thrown:String(e&&e.message), stack:String(e&&e.stack).split('\\n').slice(0,6).join(' | ')}; }
      return {army:army, def:def, thrown:null}; })()`);
    console.log('TẦNG', target, JSON.stringify(r));
    let fight = false;
    for (let i = 0; i < 30 && !fight; i++) {
      await lib.sleep(1000);
      const s = await ev(`(function(){ var sc=cc.director.getRunningScene(); return (sc instanceof FightScene)?'fight':'other'; })()`);
      fight = JSON.stringify(s).indexOf('fight') >= 0;
    }
    const errs = await ev('JSON.stringify(window.__errs||[])');
    result.check('tầng ' + target + ': bắt đầu ⇒ vào FightScene (không kẹt Đang load)', fight, JSON.stringify(r) + ' errs=' + JSON.stringify(errs).slice(0, 600));
    await lib.shot(c, path.join(shots, 'floor' + target + '.png'));
    // về làng cho tầng kế: tải lại trang
    await lib.getJson('http://127.0.0.1:' + c.player + '/reload').catch(() => null);
    await lib.sleep(4000);
    cur = target;
  }
  console.log('T450 CLICK', JSON.stringify(result.summary()));
  process.exit(result.fail ? 1 : 0);
})().catch(e => { console.error(e.stack); process.exit(1); });
