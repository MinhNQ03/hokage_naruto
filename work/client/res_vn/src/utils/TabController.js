/**
 * Created by YanNX on 2015/4/15.
 */

var TabController = cc.Node.extend({

    _data:null,
    _curSelectIndex:null,

    ctor: function () {
        this._super();
        this._curSelectIndex = -1;
    },

    setProvider: function (data) {
        this._data = data;
        if(!this._data) return;
        for(var i = 0;i < this._data.length;i++){
            this._data[i].index = i;
        }

        EventDispatcher.shared().addListener(EventConst.SelectItemRender, this.onSelect, this);
    },

    onSelect: function (event,index) {
        this._curSelectIndex = index;
        this.updateSelect();
    },
    
    updateSelect: function () {
        for(var i in this._data){
            if(this._data[i].index == this._curSelectIndex){
                this._data[i].selected = true;
                continue;
            }
            this._data[i].selected = false;
        }

    },

    setSelectedIndex: function (value) {
        if(this._curSelectIndex == value) return;
        this._curSelectIndex = value;
        this.updateSelect();
    },
    
    getSelectedIndex: function () {
        return this._curSelectIndex;
    },
    
    onExit: function () {
        EventDispatcher.shared().removeListenerByDelgate(this);
        this._super();
    }


});

var _pro = TabController.prototype;
cc.defineGetterSetter(_pro, "selectedIndex", _pro.getSelectedIndex, _pro.setSelectedIndex);
