/**
 * Created by manliu on 2020/02/01.
 *
 * webview
 */
var webViewLayer = BaseLayer.extend({
    _targetUrl: null,
    _webView: null,
    _bg: null,

    ctor: function(url) {
        this._targetUrl = url;
        this.bgTouch = true;
        this._super();
    },

    initLayer: function() {
        this._super();
        Loading.add();

        cc.log("this._targetUrl" + this._targetUrl)
        this._webView = new ccui.WebView(this._targetUrl);

        // 坐标
        var vws = cc.director.getVisibleSize();
        this._webView.setPosition(vws.width / 2, vws.height / 2);

        // 控件大小
        this._webView.setContentSize(vws.width / 2, vws.height);

        // 允许缩放
        this._webView.setScalesPageToFit(true);

        this.addChild(this._webView);

        // 设置加载流程回调
        this._webView.setEventListener(ccui.WebView.EventType.LOADED, this.OnDidFinishLoading.bind(this));
        this._webView.setEventListener(ccui.WebView.EventType.ERROR, this.OnDidFailLoading.bind(this));
        this._webView.setEventListener(ccui.WebView.EventType.LOADING, this.OnShouldStartLoading.bind(this));

        // 设置一个JS跳转的规则，cocosjs是前缀，即当跳转界面cocosjs://xxxx时，会进行回调，查看下面的OnJSCallback()函数
        this._webView.setJavascriptInterfaceScheme("cocosjs");

        // 设置JS回调
        this._webView.setEventListener(ccui.WebView.EventType.JS_EVALUATED, this.OnJSCallback.bind(this));
    },

    setUrl: function(url) {
        Loading.add();
        this._targetUrl = url;
        _webView.loadURL(_targetUrl);
    },

    /**
     * 加载完成后的回调
     * @param sender WebView
     * @param url    链接
     */
    OnDidFinishLoading: function(sender, url) {
        cc.log("webView OnDidFinishLoading");
        cc.log("url = " + url);
        Loading.remove();

        if (url.indexOf("payStatusCheck/stop") != -1)
        {
            this.onClose();
        }
    },

    /**
     * 加载失败后的回调
     * @param sender WebView
     * @param url    链接
     */
    OnDidFailLoading: function(sender, url) {
        cc.log("webView OnDidFailLoading");
        cc.log("url = " + url);
        Loading.remove();
    },

    /**
     * JS触发时的回调
     * @param sender WebView
     * @param url    链接
     */
    OnJSCallback: function(sender, url) {
        cc.log("JS回调 = " + url);
    },

    /**
     * 开始加载时的回调
     * @param sender WebView
     * @param url    链接
     */
    OnShouldStartLoading: function(sender, url) {
        cc.log("webView OnShouldStartLoading");
        cc.log("url = " + url);

        if (url.indexOf("payStatusCheck/stop") != -1)
        {
            this.onClose();
        }

        return true;
    },

    onExit: function() {
        if (this._webView)
        {
            this._webView.stopLoading();
        }
        Loading.remove()
        this._super();
    }
});
