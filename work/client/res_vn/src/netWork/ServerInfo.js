/**
 * Created with JetBrains WebStorm.
 * User: A2xm
 * Date: 14-5-13
 * Time: 下午1:48
 */


/**
 * 服务器信息
 * @type {*}
 */
var ServerInfo = cc.Class.extend({
    serverId:null,
    serverip:null,
    serverport:null,
    serverName:null,
    serverStatus:null,
    host:null,
    id:null,
    newer:null,
    hot:null,
    name:null,
    port:null,
    remark:null,
    status:null,

    ctor:function(data){
        this.serverip = data.host + ":" + data.port + "/rpc";
        //this.serverip = "121.41.49.171" + ":" + "10011" + "/rpc";
        this.serverport = data.port;
        this.serverId = data.id;
        this.serverName = data.name;
        this.name = data.name;
        this.id = data.id;
        this.host = data.host;
        this.newer = data.newer;
        this.hot = data.hot;
        this.port = data.port;
        this.remark = data.remark;
        this.status = data.status;
    }
})