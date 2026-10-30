if(!Array.prototype.indexOf) {
	Array.prototype.indexOf = function(obj) {
		for(var i=0; i<this.length; i++) {
			if(this[i] == obj) {
				return i;
			}
		}
		
		return -1;
	}
}

if(!Array.prototype.removeAt) {
	Array.prototype.removeAt = function(index) {
		return this.splice(index, 1);
	}
}

if(!Array.prototype.remove) {
	Array.prototype.remove = function(obj) {
		var index = this.indexOf(obj);
		if(index != -1) {
			return this.removeAt(index);
		}
	}
}