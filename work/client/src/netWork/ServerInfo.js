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
        // Cả 3 server dùng chung một địa chỉ: gắn id server vào URL để server biết người chơi chọn server nào
        // (Login chỉ gửi [userId, sessionKey, playerId] — trước đây mọi lựa chọn đều vào S1).
        this.serverip = data.host + ":" + data.port + "/rpc?sid=" + data.id;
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