// T14 (J52) — chạy THẬT bộ cập nhật của client (work/client/src/AssetsManager.js) trong Node:
//   • jsb.fileUtils giả nhưng ghi trên ĐĨA THẬT (chỉ mở đúng các API đã kiểm trên máy thật — gọi API
//     khác sẽ ném lỗi, nhờ vậy test bắt được việc dùng API chưa kiểm);
//   • XHR THẬT qua http tới mock server (responseType "arraybuffer", timeout, abort, lỗi mạng);
//   • cc/NumUnit/Loading/Game giả, scheduler bằng setTimeout thật.
// Trả Promise: { entered } (vào game bằng code hiện có) hoặc { restarted } (nạp code mới) hoặc
// { crashed } (mô phỏng app chết giữa lúc áp bản — dùng cho ca "hoàn tất từ marker").
const fs = require("fs");
const path = require("path");
const http = require("http");
const vm = require("vm");

const CLIENT = path.join(__dirname, "../../client/src/AssetsManager.js");
const NATIVE_FIXTURE = path.join(__dirname, "../tests/fixtures/android_native_cleanup.json");

const ALLOWED_FS = [
  "getWritablePath", "getDataFromFile", "writeDataToFile", "writeStringToFile", "removeFile",
  "createDirectory", "getFileSize", "isFileExist", "renameFile", "purgeCachedEntries"
];

// ------------------------------------------------------------------ đoạn JS NHÚNG trong libcocos2djs.so
// Gói Android (ban_test_anbdroid.apk) nhúng một đoạn JS chạy lúc khởi động (trước mọi tệp của game):
//   var p=['res_en/','res_vn/','res_common/']; var b=[...28 script...]; var e=['.js','.jsc'];
//   for (...) try { fu.removeFile(wp+p[i]+b[j]+e[k]); } catch(ex){}
// ⇒ tệp trong writable/res_*/src/... CÓ TÊN trong danh sách bị xoá mỗi lần mở app. Danh sách chép MỘT
// lần vào fixture (strings -a lib/arm64-v8a/libcocos2djs.so | grep cur_curLanguage), không đọc .so lại.
let nativeSpecCache = null;
function nativeSpec() {
  if (!nativeSpecCache) nativeSpecCache = JSON.parse(fs.readFileSync(NATIVE_FIXTURE, "utf8"));
  return nativeSpecCache;
}

// Xoá ĐÚNG các đường dẫn đoạn JS native xoá. Trả số tệp đã xoá (để test khẳng định đã chạy thật).
function nativeBootCleanup(writableDir) {
  const spec = nativeSpec();
  const root = path.resolve(writableDir);
  let deleted = 0;
  for (const pre of spec.prefixes) {
    for (const script of spec.scripts) {
      for (const ext of spec.exts) {
        const p = path.join(root, pre + script + ext);
        try { fs.unlinkSync(p); deleted += 1; } catch (e) { /* tệp không có = như máy thật */ }
      }
    }
  }
  return deleted;
}

// ------------------------------------------------------------------ jsb.fileUtils trên ĐĨA THẬT
function makeFileUtils(opts) {
  const root = path.resolve(opts.writableDir);
  const bundle = path.resolve(opts.bundleDir || ".");
  // Đường dẫn tương đối của engine ("res/project.manifest") tìm theo search path (thư mục gói).
  const abs = function(p) {
    const s = String(p);
    return s.charAt(0) === "/" ? path.resolve(s) : path.resolve(bundle, s);
  };
  const calls = { write: 0, rename: 0, remove: 0, purge: 0 };
  const api = {
    getWritablePath: function() { return root + (root.charAt(root.length - 1) === "/" ? "" : "/"); },
    // Máy thật (Waydroid): getFileSize TRẢ CHUỖI, tệp không có = "-1" ⇒ giả lập phải y hệt engine,
    // nếu trả số thì lỗi "size=21880 (string) ≠ want=21880 (number)" không tái hiện được.
    getFileSize: function(p) {
      try { return String(fs.statSync(abs(p)).size); } catch (e) { return "-1"; }
    },
    isFileExist: function(p) {
      try { return fs.statSync(abs(p)).isFile(); } catch (e) { return false; }
    },
    getDataFromFile: function(p) {
      try {
        const buf = fs.readFileSync(abs(p));
        return new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
      } catch (e) { return null; }
    },
    // Máy thật: trả boolean; opts.failWrite cho test dựng ca "ghi hỏng".
    writeDataToFile: function(data, p) {
      const file = abs(p);
      if (opts.failWrite && opts.failWrite(file)) return false;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
      fs.writeFileSync(file, Buffer.from(u8));
      calls.write += 1;
      if (opts.onWrite) opts.onWrite(file, u8.length);
      return true;
    },
    writeStringToFile: function(text, p) {
      const file = abs(p);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, String(text));
      calls.write += 1;
      return true;
    },
    removeFile: function(p) {
      const file = abs(p);
      try { fs.unlinkSync(file); calls.remove += 1; return true; } catch (e) { return false; }
    },
    createDirectory: function(p) {
      try { fs.mkdirSync(abs(p), { recursive: true }); return true; } catch (e) { return false; }
    },
    // Máy thật: renameFile(<dir>, <oldName>, <newName>) — dùng được tên có thư mục con trong cùng dir.
    renameFile: function(dir, oldName, newName) {
      const from = abs(String(dir) + oldName);
      const to = abs(String(dir) + newName);
      try {
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.renameSync(from, to);
      } catch (e) { return false; }
      calls.rename += 1;
      if (opts.onRename) opts.onRename(from, to, calls.rename);   // test có thể "giết app" ở đây
      return true;
    },
    purgeCachedEntries: function() { calls.purge += 1; }
  };
  const wrapped = new Proxy(api, {
    get: function(target, prop) {
      if (prop in target) return target[prop];
      if (typeof prop === "string") throw new Error("dùng API fileUtils chưa kiểm trên máy thật: " + prop);
      return undefined;
    }
  });
  return { api: wrapped, calls: calls, root: root };
}

// ------------------------------------------------------------------ XHR (http THẬT) — hook để kiểm lỗi
function makeXHR(opts) {
  function XHR() {
    this.readyState = 0;
    this.status = 0;
    this.response = null;
    this.responseType = "";
    this.timeout = 0;
    this.onreadystatechange = null;
    this.onerror = null;
    this.ontimeout = null;
    this.onprogress = null;
    this._aborted = false;
    this._req = null;
  }
  XHR.prototype.open = function(method, url) { this._method = method; this._url = url; this.readyState = 1; };
  XHR.prototype.setRequestHeader = function() {};
  XHR.prototype.abort = function() {
    this._aborted = true;
    if (this._req) { try { this._req.destroy(); } catch (e) { /* đã đóng */ } }
  };
  XHR.prototype._finish = function(status, buf) {
    if (this._aborted) return;
    this.status = status;
    this.readyState = 4;
    this.response = buf ? buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) : null;
    if (opts.onResponse) opts.onResponse(this._url, status);
    if (this.onreadystatechange) this.onreadystatechange();
  };
  XHR.prototype.send = function() {
    const self = this;
    const req = { url: this._url, method: this._method || "GET" };
    const action = opts.request ? opts.request(req) : null;
    if (action && action.action === "reset") {
      setImmediate(function() { if (!self._aborted && self.onerror) self.onerror(); });
      return;
    }
    if (action && action.action === "hang") return;                        // không trả lời (kiểm timeout)
    if (action && action.action === "body") {
      setImmediate(function() { self._finish(action.status == null ? 200 : action.status, Buffer.from(action.body || "")); });
      return;
    }
    let u;
    try { u = new URL(this._url); } catch (e) { setImmediate(function() { if (self.onerror) self.onerror(); }); return; }
    const r = http.get({ host: u.hostname, port: u.port, path: u.pathname + u.search, method: "GET", agent: false }, function(res) {
      const chunks = [];
      res.on("data", function(c) { chunks.push(c); if (self.onprogress) self.onprogress(); });
      res.on("end", function() { self._finish(res.statusCode, Buffer.concat(chunks)); });
    });
    this._req = r;
    r.setTimeout(60000, function() { try { r.destroy(); } catch (e) { /* đã đóng */ } });
    r.on("error", function() { if (!self._aborted && self.onerror) self.onerror(); });
  };
  return XHR;
}

// ------------------------------------------------------------------ cả thế giới giả của client
function makeWorld(opts) {
  const timers = new Set();
  const errors = [];
  let finished = false;
  let onFinish = function() {};
  const result = { entered: false, restarted: false, crashed: false, log: [], loadJs: [] };

  function clearAll() {
    for (const rec of Array.from(timers)) {
      if (rec.interval) clearInterval(rec.id); else clearTimeout(rec.id);
    }
    timers.clear();
  }
  function finish(res) {
    if (finished) return;
    finished = true;
    clearAll();
    onFinish(Object.assign({}, result, res || {}));
  }

  const ctx = {
    console: { log: function() {} },
    window: null, Uint8Array: Uint8Array, Int32Array: Int32Array, JSON: JSON, Math: Math,
    encodeURI: encodeURI, parseInt: parseInt, isNaN: isNaN, String: String,
    __errors: errors, __isFinished: function() { return finished; }
  };
  ctx.window = ctx;

  const fsShim = makeFileUtils(Object.assign({}, opts, {
    onRename: function(from, to, count) {
      if (opts.onRename) opts.onRename(from, to, count);
      if (opts.crashAfterRename && count >= opts.crashAfterRename) {
        finish({ crashed: true, afterRenames: count });
        throw new Error("simulated app crash after " + count + " rename");
      }
    }
  }));

  function baseScene(props) {
    function Scene() { this.__timers = []; if (this.ctor) this.ctor(); }
    Object.assign(Scene.prototype, {
      _super: function() {},
      addChild: function() {},
      scheduleOnce: function(fn, delay) {
        const rec = { fn: fn };
        rec.id = setTimeout(function() {
          timers.delete(rec);
          if (finished) return;
          try { fn.call(this); } catch (e) { errors.push(String(e)); }
        }.bind(this), Math.max(0, (delay || 0) * 1000));
        timers.add(rec);
        this.__timers.push(rec);
        return rec.id;
      },
      schedule: function(fn, interval) {
        const rec = { fn: fn, interval: true };
        rec.id = setInterval(function() {
          if (finished) return;
          try { fn.call(this); } catch (e) { errors.push(String(e)); }
        }.bind(this), Math.max(1, (interval || 0) * 1000));
        timers.add(rec);
        this.__timers.push(rec);
        return rec.id;
      },
      unschedule: function(fn) {
        for (const rec of Array.from(timers)) {
          if (rec.fn === fn) { if (rec.interval) clearInterval(rec.id); else clearTimeout(rec.id); timers.delete(rec); }
        }
      }
    }, props);
    return Scene;
  }

  ctx.cc = {
    log: function(msg) { result.log.push(String(msg)); if (opts.verbose) console.log("[client] " + msg); },
    winSize: { width: 960, height: 640 },
    color: { BLACK: [0, 0, 0] },
    p: function(x, y) { return { x: x, y: y }; },
    sys: {
      isNative: true, os: "android", OS_ANDROID: "android", OS_IOS: "ios",
      // J425: opts.localStorage = object thật (LoginHeal đọc/ghi) — mặc định rỗng như cũ.
      localStorage: (function(m) { return {
        getItem: function(k) { return m && Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
        setItem: function(k, v) { if (m) m[k] = String(v); },
        removeItem: function(k) { if (m) delete m[k]; } }; })(opts.localStorage),
      cleanScript: function() {}, garbageCollect: function() {}
    },
    loader: {
      getXMLHttpRequest: function() { return new (makeXHR(opts))(); },
      loadJs: function(files, cb) { result.loadJs = result.loadJs.concat(files); if (cb) setImmediate(function() { if (!finished) cb(null); }); }
    },
    Sprite: { create: function() { return { setType: function() {}, x: 0, y: 0 }; }, extend: baseScene },
    ProgressTimer: function() { this.percentage = 0; this.setType = function() {}; this.x = 0; this.y = 0; },
    eventManager: { removeListeners: function() {} },
    game: { restart: function() { result.restarted = true; finish({ restarted: true }); } },
    formatStr: function(fmt) {
      const args = Array.prototype.slice.call(arguments, 1);
      let i = 0;
      return String(fmt).replace(/%[sd]/g, function() { return String(args[i++]); });
    }
  };
  ctx.cc.ProgressTimer.TYPE_BAR = 1;
  ctx.jsb = { fileUtils: fsShim.api, reflection: { callStaticMethod: function() { return 1; } } };
  ctx.NumUnit = {
    initLabel: function() { return { string: "", setString: function(v) { this.string = String(v); } }; },
    initImage: function(x, y) { return { x: x, y: y }; },
    confirm: function(text, onOk, flag, onCancel) {
      result.confirm = (result.confirm || 0) + 1;
      result.confirmText = String(text);
      if (opts.confirm3G === false) { if (onCancel) setImmediate(onCancel); }
      else if (onOk) setImmediate(onOk);
    },
    prompts: function(t) { result.prompt = t; }
  };
  ctx.LANSTR = {};
  ctx.Loading = { add: function() {}, remove: function() {} };
  ctx.Game = { start: function() { result.entered = true; finish({ entered: true }); } };
  ctx.SdkManager = { instance: function() { return { logout: function() {} }; } };
  ctx.Cache = { defaultHotfix: opts.serverUrl || "", NATIVA_CLALL_CLASS: "x" };
  ctx.languagePack = opts.lang || "vn";
  ctx.languageWritablePath = "";
  ctx.jsFiles = [];

  return {
    ctx: ctx, result: result, timers: timers, errors: errors, calls: fsShim.calls,
    finish: finish, setOnFinish: function(fn) { onFinish = fn; }
  };
}

// Nạp code client vào thế giới giả mà KHÔNG chạy scene (dùng để kiểm MD5/so version/path-safety).
function loadClient(opts) {
  const o = opts || { writableDir: require("os").tmpdir(), bundleDir: "." };
  const world = makeWorld(o);
  vm.createContext(world.ctx);
  vm.runInContext(fs.readFileSync(o.clientFile || CLIENT, "utf8"), world.ctx, { filename: "AssetsManager.js" });
  return world;
}

// opts: { bundleDir, writableDir, lang, serverUrl, wifi, confirm3G, request(req), onRename,
//         crashAfterRename, timeoutMs, verbose, clientFile, nativeBoot }
// nativeBoot !== false ⇒ mỗi lần gọi = MỘT lần "mở app": chạy đoạn JS native (nativeBootCleanup) rồi
// mới nạp AssetsManager — đúng thứ tự trên máy thật.
function runUpdater(opts) {
  return new Promise(function(resolve) {
    const nativeDeleted = opts.nativeBoot === false ? 0 : nativeBootCleanup(opts.writableDir);
    const world = makeWorld(opts);
    let done = false;
    world.setOnFinish(function(res) {
      if (done) return;
      done = true;
      res.nativeDeleted = nativeDeleted;
      res.log = world.result.log;
      res.errors = world.errors;
      res.calls = world.calls;
      resolve(res);
    });
    const ctx = world.ctx;
    vm.createContext(ctx);
    try {
      vm.runInContext(fs.readFileSync(opts.clientFile || CLIENT, "utf8"), ctx, { filename: "AssetsManager.js" });
      const scene = new ctx.AssetsManagerLoaderScene();
      if (opts.wifi === false) scene.inWifi = function() { return false; };
      world.scene = scene;
      scene.onEnter();
    } catch (e) {
      world.result.exception = String(e && e.stack ? e.stack : e);
      world.finish({ entered: true });
      return;
    }
    // Hết giờ = FAIL rõ ràng của test, không để treo cả bộ test.
    const limit = opts.timeoutMs || 45000;
    setInterval(function() {
      if (!done) world.finish({ timeout: true });
    }, limit).unref();
  });
}

module.exports = { runUpdater, loadClient, makeFileUtils, makeXHR, nativeBootCleanup, nativeSpec, NATIVE_FIXTURE, CLIENT, ALLOWED_FS };
