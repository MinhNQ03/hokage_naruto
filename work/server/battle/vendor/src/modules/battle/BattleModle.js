/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-19
 * Time: 下午1:18
 */

var BattleModle = cc.Class.extend({

    /**
     * 模型id
     */
    battleId:null,


    /**
     * 战斗开始时间
     */
    beginTimePoint:null,


    /**
     * 进攻方
     */
    attackGroup:[],
    attackGroupBackup:null,

    /**
     * 防守方
     */
    defenceGroup:[],
    defenceGroupBackup:null,

//    /**
//     * 战斗记录
//     */
//    logs:[],


    /**
     * 战斗结果：（进攻方是否胜利）
     */
    result:false,

    /**
     * 本场战斗的所有掉落
     */
    alldrop:null,


    /**
     * 章节id
     */
    chapterid:0,


    /**
     * 是否是录像
     */
    isreply:false,

    /**
     * 是否显示进攻方头像
     */
    isAttackAvatar : true,


    addedId:0,


    /**
     * 录像数据
     */
    replaydata:null,

    ctor:function(){
        this.attackGroup = new Array();
        this.defenceGroup = new Array();
        this.addedId = 0;
    },


    resetForReplay:function(){


        if(this.attackGroupBackup!=null){
            this.attackGroup = this.attackGroupBackup;
        }

        if(this.defenceGroupBackup!=null){
            this.defenceGroup = this.defenceGroupBackup;
        }


        var allu = this.attackGroup.concat(this.defenceGroup);
        for(var i=0;i<allu.length;i++){
            var u = allu[i];
            u.reset(true);
            u.setCurPosition(cc.p(0,0));
            u.setHp(u.getMaxHp());
            u.setPower(0);
//            u.randoms = u.randomsRec.slice(0);
//            u.randomsRec.length = 0;
        }
        this.attackGroupBackup = null;
        this.isreply = true;
        this.addedId = 0;
    },

    zipconfig:function(){
        var allunit = this.attackGroup.concat(this.defenceGroup);
        for(var i=0;i<allunit.length;i++){
            var unit = allunit[i];
            unit.hero.config = unit.hero.config.id;
            unit.hero.quality = unit.hero.quality.quality+"_"+unit.hero.quality.hero_id;
            var sks = unit.hero.getSkills();
            for(var j=0;j<sks.length;j++){
                var sk = sks[j];
                if(sk){
                    sk.config = sk.config.id;
                }
            }
            var eqs = unit.hero.getEquip();

            if(eqs)
            {
                for(var j=0;j<eqs.length;j++){
                    var eq = eqs[j];
                    if(eq)
                        eq.config = eq.config.id;
                }
            }
        }
    },

    unzipconfig:function(){
        var allunit = this.attackGroup.concat(this.defenceGroup);
        for(var i=0;i<allunit.length;i++){
            var unit = allunit[i];
            unit.hero.config = Config.hero[unit.hero.config];
            unit.hero.quality = Config.heroQuality[unit.hero.quality.split("_")[0]][unit.hero.quality.split("_")[1]];
            var sks = unit.hero._skills;
            for(var j=0;j<sks.length;j++){
                var sk = sks[j];
                if(sk){
                    sk.config = Config.skill[sk.config];
                }
            }
            var eqs = unit.hero._equips;
            for(var j=0;j<eqs.length;j++){
                var eq = eqs[j];
                if(eq)
                    eq.config = Config.equip[eq.config];
            }
        }
    },

    cloneAttackGroup:function(){
        var rtn = new Array();
        for(var i=0;i<this.attackGroup.length;i++){
            rtn.push(this.attackGroup[i].clone());
        }
        return rtn;
    },

    cloneDefenceGroup:function(){
        var rtn = new Array();
        for(var i=0;i<this.defenceGroup.length;i++){
            rtn.push(this.defenceGroup[i].clone());
        }
        return rtn;
    },

    clear:function(){
        for(var i=0;i<this.attackGroup.length;i++){
            if(!this.attackGroup[i]) continue;
            this.attackGroup[i].dispose();
            delete this.attackGroup[i];
            this.attackGroup[i] = null;
        }
        this.attackGroup = null;

        for(var j=0;j<this.defenceGroup.length;j++){
            if(!this.defenceGroup[i]) continue;
            this.defenceGroup[j].dispose();
            delete this.defenceGroup[j];
            this.defenceGroup[j] = null;
        }
       delete this.attackGroup;
       this.attackGroup = null;
       delete this.attackGroupBackup;
       this.attackGroupBackup = null;
    }

});

BattleModle.createWithModle = function (modle) {
    var bm = new BattleModle();
    bm.chapterid = modle.chapterid;
    bm.attackGroup = modle.cloneAttackGroup();
    bm.defenceGroup = modle.cloneDefenceGroup();
    bm.result = modle.result;
    bm.alldrop = modle.alldrop;
    bm.battleId = modle.battleId;
    return bm;
};

BattleModle.getDataString = function(bm){
    var ag = bm.attackGroupBackup;
    if(ag==null || ag.length==0){
        ag = bm.attackGroup;
    }

    var dg = bm.defenceGroupBackup;
    if(dg==null || dg.length==0){
        dg = bm.defenceGroup;
    }

    var pw = new PackageWriter(0);
    pw.appendByte(ag.length);
    for(var i=0;i<ag.length;i++){
        var u = ag[i];
        pw.appendInt(u.id);
        pw.appendInt(u.hero.config.id);
        pw.appendInt(u.getHp());
        pw.appendInt(u.hero.level);
        pw.appendInt(u.hero.quality.quality);
        pw.appendInt(u.getMaxHp());
        pw.appendInt(u.physicDmg);
        pw.appendInt(u.physicDef);
        pw.appendInt(u.physicCirt * 100);
        pw.appendInt(u.getPower());
        pw.appendInt(u.getMaxPower());
        pw.appendInt(u.magicDmg);
        pw.appendInt(u.magicDef);
        pw.appendInt(u.magicCirt * 100);
        pw.appendInt(u.moveSpeed);
        pw.appendInt(u.attackRange);
        pw.appendInt(u.attackSpeed);
        pw.appendInt(u.powerSpeed);
        pw.appendInt(u.randomsRec.length);
        for(var j=0;j< u.randomsRec.length;j++){
            pw.appendInt(u.randomsRec[j]);
        }
        pw.appendByte(u.hero.getSkills().length);
        for(var k=0;k<u.hero.getSkills().length;k++){
            pw.appendInt(u.hero.getSkills()[k].config.id);
            pw.appendInt(u.hero.getSkills()[k].getLevel());
            pw.appendInt(u.hero.getSkills()[k].status);
        }
        pw.appendByte(u.hero.has_awake);
    }
    pw.appendByte(dg.length);
    for(var i=0;i<dg.length;i++){
        var u = dg[i];
        pw.appendInt(u.id);
        pw.appendInt(u.hero.config.id);
        pw.appendInt(u.getHp());
        pw.appendInt(u.hero.level);
        pw.appendInt(u.hero.quality.quality);
        pw.appendInt(u.getMaxHp());
        pw.appendInt(u.physicDmg);
        pw.appendInt(u.physicDef);
        pw.appendInt(u.physicCirt * 100);
        pw.appendInt(u.getPower());
        pw.appendInt(u.getMaxPower());
        pw.appendInt(u.magicDmg);
        pw.appendInt(u.magicDef);
        pw.appendInt(u.magicCirt * 100);
        pw.appendInt(u.moveSpeed);
        pw.appendInt(u.attackRange);
        pw.appendInt(u.attackSpeed);
        pw.appendInt(u.powerSpeed);
        pw.appendInt(u.randomsRec.length);
        for(var j=0;j< u.randomsRec.length;j++){
            pw.appendInt(u.randomsRec[j]);
        }
        pw.appendByte(u.hero.getSkills().length);
        for(var k=0;k<u.hero.getSkills().length;k++){
            pw.appendInt(u.hero.getSkills()[k].config.id);
            pw.appendInt(u.hero.getSkills()[k].getLevel());
            pw.appendInt(u.hero.getSkills()[k].status);
        }
        pw.appendByte(u.hero.has_awake);
    }

    pw.appendByte(this.result?1:0);
    // J384: khối đuôi cờ Boss Guild (cc_guard/energy_guard) — CHỈ ghi khi có ≥1 đơn vị mang cờ ⇒ chuỗi cũ giữ nguyên từng byte.
    // [dấu 384384 (int)][N (byte)] rồi N mục [nhóm 0=công/1=thủ (byte)][chỉ số trong nhóm (byte)][ccGuard (byte)][energyGuard (byte)]
    var gtail = [];
    var gl = [ag, dg];
    for(var gi=0;gi<2;gi++){
        for(var ui=0;ui<gl[gi].length && ui<255;ui++){
            var gh = gl[gi][ui].hero;
            if(gh && (gh.ccGuard || gh.energyGuard)){
                gtail.push([gi, ui, gh.ccGuard ? 1 : 0, gh.energyGuard ? 1 : 0]);
            }
        }
    }
    if(gtail.length > 0){
        pw.appendInt(384384);
        pw.appendByte(gtail.length);
        for(var ti=0;ti<gtail.length;ti++){
            pw.appendByte(gtail[ti][0]);
            pw.appendByte(gtail[ti][1]);
            pw.appendByte(gtail[ti][2]);
            pw.appendByte(gtail[ti][3]);
        }
    }
    // J386: khối đuôi SKIN đang mặc (Hero.skinWear) — server gắn skin vào đơn vị (Hero.initUpdate data.skin) nhưng
    // chuỗi bm không mang ⇒ phát lại trận (Đấu trường, Boss...) luôn hiện mô hình mặc định. CHỈ ghi khi có skin.
    // [dấu 386386 (int)][N (byte)] rồi N mục [nhóm 0/1 (byte)][chỉ số trong nhóm (byte)][skin (byte)]
    var stail = [];
    for(var si=0;si<2;si++){
        for(var sj=0;sj<gl[si].length && sj<255;sj++){
            var sh = gl[si][sj].hero, sw = sh ? (Number(sh.skinWear) || 0) : 0;
            if(sw > 0 && sw < 256) stail.push([si, sj, sw]);
        }
    }
    if(stail.length > 0){
        pw.appendInt(386386);
        pw.appendByte(stail.length);
        for(var sk=0;sk<stail.length;sk++){ pw.appendByte(stail[sk][0]); pw.appendByte(stail[sk][1]); pw.appendByte(stail[sk][2]); }
    }
    // J408: khối đuôi beastRule (Vĩ thú làm boss) — CHỈ ghi khi có ≥1 đơn vị mang beastRule ⇒ chuỗi cũ giữ nguyên từng byte.
    // [dấu 408408 (int)][N (byte)] rồi N mục [nhóm 0/1 (byte)][chỉ số trong nhóm (byte)][beastRule (int)]
    var btail = [];
    for(var bi=0;bi<2;bi++){
        for(var bj=0;bj<gl[bi].length && bj<255;bj++){
            var bh = gl[bi][bj].hero;
            if(bh && bh.beastRule) btail.push([bi, bj, bh.beastRule]);
        }
    }
    if(btail.length > 0){
        pw.appendInt(408408);
        pw.appendByte(btail.length);
        for(var bk=0;bk<btail.length;bk++){ pw.appendByte(btail[bk][0]); pw.appendByte(btail[bk][1]); pw.appendInt(btail[bk][2]); }
    }
    // J414: khối đuôi cc_immune (Vĩ thú Huyết Nguyệt mức 7+) — CHỈ ghi khi có ≥1 đơn vị mang cờ ⇒ chuỗi cũ giữ nguyên từng byte.
    // [dấu 414414 (int)][N (byte)] rồi N mục [nhóm 0/1 (byte)][chỉ số trong nhóm (byte)]
    var ctail = [];
    for(var ci=0;ci<2;ci++){
        for(var cj=0;cj<gl[ci].length && cj<255;cj++){
            var ch = gl[ci][cj].hero;
            if(ch && ch.ccImmune) ctail.push([ci, cj]);
        }
    }
    if(ctail.length > 0){
        pw.appendInt(414414);
        pw.appendByte(ctail.length);
        for(var ck=0;ck<ctail.length;ck++){ pw.appendByte(ctail[ck][0]); pw.appendByte(ctail[ck][1]); }
    }
    // J480: khối đuôi PHẦN CAO của máu (hp/maxhp ≥ 2^32, Boss Guild bậc ≥13). appendInt chỉ giữ 32 bit thấp ⇒ ghi thêm
    // bội số 2^32 — CHỈ ghi khi có ≥1 đơn vị vượt ⇒ chuỗi cũ giữ nguyên từng byte; client cũ gặp dấu lạ thì bỏ qua.
    // [dấu 480480 (int)][N (byte)] rồi N mục [nhóm 0/1 (byte)][chỉ số trong nhóm (byte)][hp cao (int)][maxhp cao (int)]
    var htail = [], P32 = 4294967296;
    for(var hi=0;hi<2;hi++){
        for(var hj=0;hj<gl[hi].length && hj<255;hj++){
            var hu = gl[hi][hj], hh = Math.floor(Math.max(0, hu.getHp()) / P32), hm = Math.floor(Math.max(0, hu.getMaxHp()) / P32);
            if(hh > 0 || hm > 0) htail.push([hi, hj, hh, hm]);
        }
    }
    if(htail.length > 0){
        pw.appendInt(480480);
        pw.appendByte(htail.length);
        for(var hk=0;hk<htail.length;hk++){ pw.appendByte(htail[hk][0]); pw.appendByte(htail[hk][1]); pw.appendInt(htail[hk][2]); pw.appendInt(htail[hk][3]); }
    }
    return pw.getPackage();
}

BattleModle.getModleFromString = function(arr){
    var bm = new BattleModle();
    var pr = new PackageReader(arr);
    pr.readShort();
    pr.readByte();
    var al = pr.readByte();
    for(var i=0;i<al;i++){
        var uid = pr.readInt();
        var hid = pr.readInt();
        var hero = new Hero(Config.hero[hid]);
        var unit = new BattleUnit(hero,0,0);
        unit.id = uid;
        unit.setHp(pr.readInt() >>> 0);   // J480: máu > 2^31 (Boss Guild bậc 12 = 2,9 tỷ) đọc ra số âm ⇒ boss chết từ đầu, không hiện
        hero.level = pr.readInt();
        var q = pr.readInt();
        hero.quality = Config.heroQuality[q][hid];
        unit.setMaxHp(pr.readInt() >>> 0);   // J480
        unit.physicDmg = pr.readInt();
        hero.physicDmg = unit.physicDmg;
        unit.physicDef = pr.readInt();
        hero.physicDef = unit.physicDef;
        unit.physicCirt = pr.readInt()/100;
        hero.physicCirt = unit.physicCirt;
        unit.setPower(pr.readInt());
        unit.setMaxPower(pr.readInt());
        unit.magicDmg = pr.readInt();
        hero.magicDmg = unit.magicDmg;
        unit.magicDef = pr.readInt();
        hero.magicDef = unit.magicDef;
        unit.magicCirt = pr.readInt()/100;
        hero.magicCirt = unit.magicCirt;
        unit.moveSpeed = pr.readInt();
        unit.attackRange = pr.readInt();
        unit.attackSpeed = pr.readInt();
        hero.attackSpeed = unit.attackSpeed;
        unit.powerSpeed = pr.readInt();
        unit.randoms = new Array();
        var rlen = pr.readInt();
        for(var j=0;j<rlen;j++){
            unit.randoms.push(pr.readInt());
        }
        var skl = pr.readByte();
        for(var k=0;k<skl;k++){
            var skid = pr.readInt();
            var sk = new Skill(Config.skill[skid]);
            sk.setLevel(pr.readInt());
            sk.status = pr.readInt();
            unit.hero.getSkills().push(sk);
        }
        unit.hero.has_awake = pr.readByte();
        bm.attackGroup.push(unit);
    }

    var dl = pr.readByte();
    for(var i=0;i<dl;i++){
        var uid = pr.readInt();
        var hid = pr.readInt();
        var hero = new Hero(Config.hero[hid]);
        var unit = new BattleUnit(hero,0,0);
        unit.id = uid;
        unit.setHp(pr.readInt() >>> 0);   // J480
        hero.level = pr.readInt();
        var q = pr.readInt();
        hero.quality = Config.heroQuality[q][hid];
        unit.setMaxHp(pr.readInt() >>> 0);   // J480
        unit.physicDmg = pr.readInt();
        hero.physicDmg = unit.physicDmg;
        unit.physicDef = pr.readInt();
        hero.physicDef = unit.physicDef;
        unit.physicCirt = pr.readInt()/100;
        hero.physicCirt = unit.physicCirt;
        unit.setPower(pr.readInt());
        unit.setMaxPower(pr.readInt());
        unit.magicDmg = pr.readInt();
        hero.magicDmg = unit.magicDmg;
        unit.magicDef = pr.readInt();
        hero.magicDef = unit.magicDef;
        unit.magicCirt = pr.readInt()/100;
        hero.magicCirt = unit.magicCirt;
        unit.moveSpeed = pr.readInt();
        unit.attackRange = pr.readInt();
        unit.attackSpeed = pr.readInt();
        hero.attackSpeed = unit.attackSpeed;
        unit.powerSpeed = pr.readInt();
        unit.randoms = new Array();
        var rlen = pr.readInt();
        for(var j=0;j<rlen;j++){
            unit.randoms.push(pr.readInt());
        }
        var skl = pr.readByte();
        for(var k=0;k<skl;k++){
            var skid = pr.readInt();
            var sk = new Skill(Config.skill[skid]);
            sk.setLevel(pr.readInt());
            sk.status = pr.readInt();
            unit.hero.getSkills().push(sk);
        }
        unit.hero.has_awake = pr.readByte();
        bm.defenceGroup.push(unit);
    }
    bm.result = pr.readByte();
    // J384/J386: các khối đuôi (xem getDataString): 384384 = cờ Boss Guild, 386386 = skin đang mặc. Đọc lần lượt;
    // gặp dấu lạ ⇒ trả vị trí đọc về rồi dừng. Chuỗi cũ/lạ không có đuôi ⇒ bỏ qua, không ném lỗi.
    try {
        for(var guardLoop=0; guardLoop<8 && pr._index + 5 <= pr._package.length; guardLoop++){
            var mark = pr._index, tag = pr.readInt();
            if(tag == 384384){
                var gn = pr.readByte();
                for(var gi=0;gi<gn;gi++){
                    var gg = pr.readByte(), gu = pr.readByte(), gcc = pr.readByte(), gen = pr.readByte();
                    var gunit = (gg == 0 ? bm.attackGroup : bm.defenceGroup)[gu];
                    if(gunit && gunit.hero){ gunit.hero.ccGuard = gcc; gunit.hero.energyGuard = gen; }
                }
            } else if(tag == 408408){
                var bn = pr.readByte();
                for(var bi=0;bi<bn;bi++){
                    var bg = pr.readByte(), bu = pr.readByte(), br = pr.readInt();
                    var bunit = (bg == 0 ? bm.attackGroup : bm.defenceGroup)[bu];
                    if(bunit && bunit.hero){ bunit.hero.beastRule = br; BeastRules.onCreate(bunit); }
                }
            } else if(tag == 414414){
                var cn = pr.readByte();
                for(var ci2=0;ci2<cn;ci2++){
                    var cg = pr.readByte(), cu = pr.readByte();
                    var cunit = (cg == 0 ? bm.attackGroup : bm.defenceGroup)[cu];
                    if(cunit && cunit.hero) cunit.hero.ccImmune = 1;
                }
            } else if(tag == 386386){
                var sn = pr.readByte();
                for(var si=0;si<sn;si++){
                    var sg = pr.readByte(), su = pr.readByte(), sw = pr.readByte();
                    var sunit = (sg == 0 ? bm.attackGroup : bm.defenceGroup)[su];
                    if(sunit && sunit.hero) sunit.hero.skinWear = sw;
                }
            } else if(tag == 480480){
                var hn = pr.readByte();
                for(var hi2=0;hi2<hn;hi2++){
                    var hg = pr.readByte(), hx = pr.readByte(), hhi = pr.readInt() >>> 0, hmi = pr.readInt() >>> 0;
                    var hunit = (hg == 0 ? bm.attackGroup : bm.defenceGroup)[hx];
                    if(hunit){ hunit.setMaxHp(hunit.getMaxHp() + hmi * 4294967296); if(hhi > 0) hunit.setHp(hunit.getHp() + hhi * 4294967296); }
                }
            } else { pr._index = mark; break; }
        }
    } catch(e) {}
    return bm;
}