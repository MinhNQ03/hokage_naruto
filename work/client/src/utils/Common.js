
var zipflateStr = "SXWMCHANGEZOL";
//解密
function zip_inflate (str) {
    str = str.toString();
    var rtn = 1;
    var nstr = str.split("Q")[0];
    var dir = nstr.charAt(0) == "P" ? -1 : 1;
    nstr = nstr.substring(1, nstr.length);
    var rstr = [];
    var c = "";
    for (var i = 0; i < nstr.length; i++)
    {
        c = nstr.charAt(i);
        if (c == "T")
        {
            rstr.push(".");
        } else if (c == "O")
        {
            rstr.push("e");
        } else if (c == "Z")
        {
            rstr.push("+");
        } else
        {
            rstr.push(zipflateStr.indexOf(c));
        }
    }

    rtn = parseFloat(rstr.join(""));
    return rtn * dir;
}

//加密
function zip_deflate (n) {
    var rtn = [];
    if (n < 0)
    {
        rtn.push("P");
        n = Math.abs(n);
    } else
    {
        rtn.push("I");
    }
    var nstr = n.toString();
    var c = 0;
    for (var i = 0; i < nstr.length; i++)
    {
        c = nstr.charAt(i);
        if (c == ".")
        {
            rtn.push("T");
        } else if (c == "e")
        {
            rtn.push("O");
        } else if (c == "+")
        {
            rtn.push("Z");
        } else
        {
            rtn.push(zipflateStr.charAt(parseInt(c)));
        }
    }
    if (rtn.length < 32)
    {
        rtn.push("Q");
    }
    while (rtn.length < 32)
    {
        rtn.push(zipflateStr[Math.floor(Math.random() * 12)]);
    }
    return rtn.join("");
}

// 加
stat_add = function(o, k, value) {
    o[k] += value;

    if (value > 0)
    {
        var nk = k + "_stat"
        if (!o[nk])
        {

            o[nk] = value;
        } else
        {
            o[nk] += value;
        }
    }
}

get_stat = function(o, k) {
    var nk = k + "_stat"
    return o[nk] || 0
}

collectBattleModel = function(bm) {
    bm.checkStr = getDataStringEx(bm).toString()
}

checkBattleModel = function(bmlist) {
    for (var i = 0; i < bmlist.length; ++i)
    {
        var bm = bmlist[i]
        if (!bm.checkStr)
            continue;

        if (bm.checkStr != getDataStringEx(bm).toString())
        {
            // 战斗数据有误
            NumUnit.prompts(LANSTR.ERROR_PKFIGHT);
            return false;
        }
    }

    return true;
}


getDataStringEx = function(bm) {
    var ag = bm.attackGroupBackup;
    if (ag == null || ag.length == 0)
    {
        ag = bm.attackGroup;
    }

    var dg = bm.defenceGroupBackup;
    if (dg == null || dg.length == 0)
    {
        dg = bm.defenceGroup;
    }

    var pw = new PackageWriter(0);
    pw.appendByte(ag.length);
    for (var i = 0; i < ag.length; i++)
    {
        var u = ag[i];
        pw.appendInt(u.id);
        pw.appendInt(u.hero.config.id);

        for (var ks in Object.keys(u.hero.config).sort())
        {
            var value = u.hero.config[ks]
            if (typeof value == "number")
            {
                pw.appendInt(value);
            }
        }

        //pw.appendInt(u.getHp());
        pw.appendInt(u.hero.level);
        pw.appendInt(u.hero.quality.quality);
        pw.appendInt(u.getMaxHp());
        pw.appendInt(u.physicDmg);
        pw.appendInt(u.physicDef);
        pw.appendInt(u.physicCirt * 100);
        // pw.appendInt(u.getPower());
        pw.appendInt(u.getMaxPower());
        pw.appendInt(u.magicDmg);
        pw.appendInt(u.magicDef);
        pw.appendInt(u.magicCirt * 100);
        pw.appendInt(u.moveSpeed);
        pw.appendInt(u.attackRange);
        pw.appendInt(u.attackSpeed);
        pw.appendInt(u.powerSpeed);
        pw.appendInt(u.randomsRec.length);
        for (var j = 0; j < u.randomsRec.length; j++)
        {
            pw.appendInt(u.randomsRec[j]);
        }
        pw.appendByte(u.hero.getSkills().length);
        for (var k = 0; k < u.hero.getSkills().length; k++)
        {
            var cfg = u.hero.getSkills()[k].config
            pw.appendInt(cfg.id);
            for (var ks in Object.keys(cfg).sort())
            {
                var value = cfg[ks]
                if (typeof value == "number")
                {
                    pw.appendInt(value);
                }
            }

            pw.appendInt(u.hero.getSkills()[k].getLevel());
            pw.appendInt(u.hero.getSkills()[k].status);
        }
        pw.appendByte(u.hero.has_awake);
    }
    pw.appendByte(dg.length);
    for (var i = 0; i < dg.length; i++)
    {
        var u = dg[i];
        pw.appendInt(u.id);
        pw.appendInt(u.hero.config.id);
        for (var ks in Object.keys(u.hero.config).sort())
        {
            var value = u.hero.config[ks]
            if (typeof value == "number")
            {
                pw.appendInt(value);
            }
        }

        //pw.appendInt(u.getHp());
        pw.appendInt(u.hero.level);
        pw.appendInt(u.hero.quality.quality);
        pw.appendInt(u.getMaxHp());
        pw.appendInt(u.physicDmg);
        pw.appendInt(u.physicDef);
        pw.appendInt(u.physicCirt * 100);
        // pw.appendInt(u.getPower());
        pw.appendInt(u.getMaxPower());
        pw.appendInt(u.magicDmg);
        pw.appendInt(u.magicDef);
        pw.appendInt(u.magicCirt * 100);
        pw.appendInt(u.moveSpeed);
        pw.appendInt(u.attackRange);
        pw.appendInt(u.attackSpeed);
        pw.appendInt(u.powerSpeed);
        pw.appendInt(u.randomsRec.length);
        for (var j = 0; j < u.randomsRec.length; j++)
        {
            pw.appendInt(u.randomsRec[j]);
        }
        pw.appendByte(u.hero.getSkills().length);
        for (var k = 0; k < u.hero.getSkills().length; k++)
        {
            var cfg = u.hero.getSkills()[k].config
            pw.appendInt(cfg.id);
            for (var ks in Object.keys(cfg).sort())
            {
                var value = cfg[ks]
                if (typeof value == "number")
                {
                    pw.appendInt(value);
                }
            }

            pw.appendInt(u.hero.getSkills()[k].getLevel());
            pw.appendInt(u.hero.getSkills()[k].status);
        }
        pw.appendByte(u.hero.has_awake);
    }

    pw.appendByte(this.result ? 1 : 0);
    return pw.getPackage();
}

// 获取战斗录像数据
getBattleRecData = function(useZip, allstr) {
    if(useZip) {
        // 使用战斗压缩
        var result = JSON.parse(eval(allstr));
        allstr = pako.inflate(result.recdata, { to:"string" })
    }

    var datasource = null;
    try {
        datasource = JSON.parse(allstr);
    } catch (e){
    }

    return datasource
}

// Biên bản replay của một trận (chuỗi client ghi ra) → object {bm, result, seed, maxframetime, …}.
// Trả "" khi KHÔNG có/không đọc được biên bản, và LUÔN trả "" thay vì chuỗi/đối tượng hỏng:
// nơi gọi đều kiểm `datasource == ""` rồi hiện "Lỗi dữ liệu video" (NULL/undefined thì `null == ""`
// là FALSE nên họ đọc thẳng `datasource.bm` và ném TypeError ⇒ toast chung "Có lỗi khi hiển thị dữ
// liệu" — đúng lỗi #119 khi trận bỏ qua giữa trận không có biên bản).
getVideoBattleRecData = function(allstr) {
    var datasource = "";
    if (typeof allstr !== "string" || !allstr) return datasource;
    if(allstr.charAt(0)!="{"){
        var orgAllstr = allstr
        try{
            allstr = zip.zip_inflate(allstr);
            datasource = JSON.parse(allstr);
        }catch (e){

        }

        if (! allstr || allstr.charAt(0)!="{") {
            datasource = getBattleRecData(true, orgAllstr)
        }
    } else
    {
        try { datasource = JSON.parse(allstr); } catch (e) { datasource = ""; }
    }

    // Chỉ một biên bản ĐỌC ĐƯỢC (có `bm`) mới dùng được: JSON.parse có thể ra null/số/chuỗi rỗng.
    if (!datasource || typeof datasource !== "object" || typeof datasource.bm !== "string" || !datasource.bm) return "";
    return datasource
}

// Biên bản replay trong reply LỊCH SỬ của server (`{history: {fight_data: "..."}}`). #119: `history` có
// thể thiếu/không có biên bản — đọc thẳng `data.data.history.fight_data` sẽ ném TypeError trong listener
// (⇒ toast chung "Có lỗi khi hiển thị dữ liệu"), nên MỌI màn xem lại đọc qua hàm này, thiếu thì trả "".
getFightDataOf = function(data) {
    var hist = (data && data.data) ? data.data.history : null;
    return (hist && hist.fight_data) ? hist.fight_data : "";
}

sortByHeroId = function(army_arr) {
    army_arr.sort(function(a, b) {
        return a.config.id - b.config.id
    });
}

arrayInclude = function(arr, key) {
    for (var i in arr) {
        if (arr[i] == key) {
            return true
        }
    }

    return false;
}
