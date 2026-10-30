/**
 * Created with JetBrains WebStorm.
 * User: A2XM
 * Date: 14-5-15
 * Time: 上午10:22
 */


var StringUtil = {
    getUTF8StringLength:function(str){
        var rtn = 0;
        var code;
        for(var i=0;i<str.length;i++){
            code = str.charCodeAt(i);
            if(code < UBYTE_MAX){
                rtn ++;
            }else{
                var c = str.charAt(i);
                var ec = encodeURIComponent(c);
                var sparr = ec.split("%");
                var codenum = eval("0x"+sparr[1]);
                var c2l = codenum.toString(2);
                while(c2l.length<8){
                    c2l = "0"+c2l;
                }
                if(c2l.substring(0,4)=="1110"){
                    rtn += 3;
                }else if(c2l.substring(0,3) == "110"){
                    rtn += 2;
                }
            }
        }

        return rtn;
    },

    _endFun:null
}