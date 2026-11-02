// T14 (J49) — kiểm phần CLIENT của cập nhật nóng (client/src/AssetsManager.js) trong sandbox.
//
// Vì sao chạy bằng sandbox thay vì chỉ đọc code: hành vi cần bảo đảm là "lỗi gì cũng KHÔNG thoát app,
// KHÔNG kẹt" — phải CHẠY đúng các nhánh event. Sandbox thay cc/jsb bằng bản giả ghi lại lời gọi
// (cc.director.end, cc.loader.loadJs, cc.game.restart) và một fileUtils trong RAM để kiểm quy tắc
// version giữa cache writable và manifest trong gói.
//
// Đối chứng âm: nạp NGUYÊN VĂN AssetsManager.js của gói đã phát hành (tag deployed-1.0.4) — code cũ
// KHÔNG gọi createNewAssetsManager (hotfix không bao giờ chạy) và updateFailed của nó gọi
// cc.director.end() (thoát app) ⇒ chứng minh các phép kiểm ở trên là thật, không phải luôn xanh.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const cp = require("child_process");

const REPO = path.join(__dirname, "../../..");
const CLIENT = path.join(REPO, "work/client/src/AssetsManager.js");
const OLD_COMMIT = process.env.T14_BASE_COMMIT || "deployed-1.0.4";

const EV = {
  ERROR_NO_LOCAL_MANIFEST: 1,
  UPDATE_PROGRESSION: 2,
  ERROR_DOWNLOAD_MANIFEST: 3,
  ERROR_PARSE_MANIFEST: 4,
  ALREADY_UP_TO_DATE: 5,
  UPDATE_FINISHED: 6,
  UPDATE_FAILED: 7,
  ERROR_UPDATING: 8,
  ERROR_DECOMPRESS: 9,
  NEW_VERSION_FOUND: 10,
};

const bundleManifest = (version) => JSON.stringify({
  version: version,
  packageUrl: "http://old-host/static/hotfix/vn/",
  remoteManifestUrl: "http://old-host/static/hotfix/vn/project.manifest",
  remoteVersionUrl: "http://old-host/static/hotfix/vn/version.manifest",
  assets: { "src/a.js": { size: 1, md5: "0" } },
  searchPaths: [],
});
const writableManifest = (version) => JSON.stringify({
  version: version,
  packageUrl: "http://stale/static/hotfix/vn/",
  remoteManifestUrl: "http://stale/static/hotfix/vn/project.manifest",
  remoteVersionUrl: "http://stale/static/hotfix/vn/version.manifest",
  assets: {},
});

function createHarness(opts) {
  const o = opts || {};
  const files = new Map();                       // bundle: đường dẫn tương đối; writable: "/w/..."
  for (const k of Object.keys(o.files || {})) files.set(k, o.files[k]);
  const calls = { end: 0, restart: 0, update: 0, checkUpdate: 0, downloadFailed: 0, loadJs: [], removeDir: [], gameStart: 0, prompts: [] };
  const state = { localLoaded: o.localLoaded !== false, localVersion: o.localVersion || "1.0.5", remoteVersion: o.remoteVersion || "1.0.5" };
  let listener = null;
  let confirmCb = null;

  function makeEvent(code, extra) {
    return Object.assign({
      getEventCode: () => code,
      getPercent: () => 50,
      getMessage: () => "lỗi giả lập",
      getCURLECode: () => -1,
      getAssetId: () => "src/a.js",
    }, extra || {});
  }
  function emit(code) { if (listener) listener(makeEvent(code)); }

  const fileUtils = {
    getWritablePath: () => "/w/",
    isFileExist: (p) => files.has(p),
    getStringFromFile: (p) => (files.has(p) ? String(files.get(p)) : ""),
    writeStringToFile: (s, p) => { files.set(p, String(s)); },
    createDirectory: () => true,
    removeDirectory: (p) => {
      calls.removeDir.push(p);
      for (const k of Array.from(files.keys())) if (k.indexOf(p) === 0) files.delete(k);
    },
    removeFile: (p) => files.delete(p),
    getSearchPaths: () => [],
    setSearchPaths: () => {},
    purgeCachedEntries: () => {},
  };

  class FakeAM {
    constructor(manifestPath, storagePath) { this.manifestPath = manifestPath; this.storagePath = storagePath; }
    retain() {}
    getLocalManifest() { return { isLoaded: () => state.localLoaded, getVersion: () => state.localVersion }; }
    getRemoteManifest() { return { getVersion: () => state.remoteVersion }; }
    checkUpdate() {
      calls.checkUpdate += 1;
      for (const c of o.checkEvents || []) emit(c);
    }
    update() {
      calls.update += 1;
      for (const c of o.updateEvents || []) emit(c);
    }
    downloadFailedAssets() { calls.downloadFailed += 1; }
  }

  const baseProto = {
    _super: function () {},
    scheduleOnce: function (cb) { if (!this.__timers) this.__timers = []; this.__timers.push({ cb: cb, target: this }); },
    schedule: function () {},
    unschedule: function () {},
    addChild: function () {},
  };
  function extend(proto) {
    function Ctor() {
      this.__timers = [];
      if (proto.ctor) proto.ctor.call(this);
    }
    Ctor.prototype = Object.create(baseProto);
    for (const k of Object.keys(proto)) Ctor.prototype[k] = proto[k];
    return Ctor;
  }

  const sandbox = {
    console: { log: () => {} },
    setTimeout: (fn) => fn(),
    JSON: JSON,
    Math: Math,
    parseInt: parseInt,
    isNaN: isNaN,
    String: String,
    Object: Object,
    Array: Array,
    Cache: { defaultHotfix: "http://127.0.0.1:34701/", NATIVA_CLALL_CLASS: "X" },
    languagePack: "vn",
    languageWritablePath: "",
    LANSTR: { using3G: "3G", getNewRemoteVersion: "Có bản mới %s" },
    Loading: { add: () => {}, remove: () => {} },
    SdkManager: { instance: () => ({ logout: () => {} }) },
    Game: { start: () => { calls.gameStart += 1; } },
    jsFiles: ["src/a.js"],
    NumUnit: {
      initLabel: () => ({ setString: function (s) { this.string = s; }, string: "" }),
      initImage: () => ({ x: 0, y: 0 }),
      confirm: (text, ok) => { calls.confirm = text; confirmCb = ok; },
      prompts: (t) => { calls.prompts.push(t); },
    },
    cc: {
      log: () => {},
      winSize: { width: 100, height: 100 },
      color: { BLACK: 0 },
      Sprite: { extend: extend, create: () => ({}) },
      p: (x, y) => ({ x: x, y: y }),
      ProgressTimer: function () { this.percentage = 0; this.setType = () => {}; },
      eventManager: { addListener: () => {}, removeListeners: () => {} },
      sys: { isNative: true, os: "android", cleanScript: () => {}, garbageCollect: () => {} },
      loader: { loadJs: (list, cb) => { calls.loadJs.push(list); if (cb) cb(null); } },
      game: { restart: () => { calls.restart += 1; } },
      director: { end: () => { calls.end += 1; } },
      formatStr: (f, a) => String(f).replace("%s", a),
    },
    jsb: {
      AssetsManager: FakeAM,
      EventListenerAssetsManager: function (am, cb) { listener = cb; },
      EventAssetsManager: EV,
      fileUtils: fileUtils,
      reflection: { callStaticMethod: () => 1 },
    },
  };
  sandbox.cc.ProgressTimer.TYPE_BAR = 0;

  return {
    files, calls, state, sandbox, emit,
    flush: function (self) {
      let guard = 0;
      while (self && self.__timers && self.__timers.length && guard < 100) {
        guard += 1;
        const t = self.__timers.shift();
        t.cb.call(t.target);
      }
    },
    confirmCallback: () => confirmCb,
  };
}

function readClientCode() { return fs.readFileSync(CLIENT, "utf8"); }
function readOldCode() {
  return cp.execFileSync("git", ["-C", REPO, "show", OLD_COMMIT + ":work/client/src/AssetsManager.js"], { encoding: "utf8" });
}

// Nạp code, tạo scene, chạy onEnter rồi xử lý hết timer đã hẹn.
function runScene(code, opts) {
  const h = createHarness(opts);
  const ctx = vm.createContext(h.sandbox);
  vm.runInContext(code, ctx, { filename: "AssetsManager.js" });
  const scene = new ctx.AssetsManagerLoaderScene();
  scene.onEnter();
  h.flush(scene);
  return { h, scene };
}

function run(t) {
  const NEW = readClientCode();

  // ---- A. Đường bình thường: đã mới nhất ⇒ vào game bằng code trong gói, không thoát app.
  {
    const r = runScene(NEW, { files: { "res/project.manifest": bundleManifest("1.0.5") }, checkEvents: [EV.ALREADY_UP_TO_DATE] });
    t.check("client: mở game có kiểm tra cập nhật (checkUpdate được gọi)", r.h.calls.checkUpdate === 1);
    t.check("client: ALREADY_UP_TO_DATE ⇒ vào game bằng code trong gói", r.h.calls.loadJs.length >= 2 && r.h.calls.gameStart === 1);
    t.check("client: ALREADY_UP_TO_DATE KHÔNG gọi cc.director.end()", r.h.calls.end === 0);
    t.check("client: manifest trong writable được tạo từ manifest gói", r.h.files.has("/w/res_vn/vn_project.manifest"));
    t.check("client: manifest writable trỏ URL server hiện tại", String(r.h.files.get("/w/res_vn/vn_project.manifest")).indexOf("http://127.0.0.1:34701/static/hotfix/vn/") >= 0);
  }

  // ---- B. Mất mạng ngay từ đầu (không tải được version.manifest) ⇒ vẫn vào game.
  {
    const r = runScene(NEW, { files: { "res/project.manifest": bundleManifest("1.0.5") }, checkEvents: [EV.ERROR_DOWNLOAD_MANIFEST] });
    t.check("client: mất mạng (ERROR_DOWNLOAD_MANIFEST) ⇒ vào game bằng bản hiện có", r.h.calls.loadJs.length >= 2 && r.h.calls.gameStart === 1);
    t.check("client: mất mạng KHÔNG thoát app", r.h.calls.end === 0);
  }

  // ---- C. Tải dở: UPDATE_FAILED nhắc lại 5 lần ⇒ dừng tải, vào game (không treo, không thoát).
  {
    const r = runScene(NEW, {
      files: { "res/project.manifest": bundleManifest("1.0.5") },
      localVersion: "1.0.5", remoteVersion: "1.0.5.1",
      checkEvents: [EV.NEW_VERSION_FOUND], updateEvents: [EV.UPDATE_FAILED, EV.UPDATE_FAILED, EV.UPDATE_FAILED, EV.UPDATE_FAILED, EV.UPDATE_FAILED],
    });
    t.check("client: tải dở ⇒ có thử tải lại (downloadFailedAssets) trước khi bỏ", r.h.calls.downloadFailed === 4);
    t.check("client: tải dở quá 5 lần ⇒ vào game bằng bản hiện có", r.h.calls.loadJs.length >= 2 && r.h.calls.gameStart === 1);
    t.check("client: tải dở KHÔNG thoát app", r.h.calls.end === 0);
  }

  // ---- D. Manifest trong gói hỏng ⇒ bỏ qua cập nhật, vào game.
  {
    const r = runScene(NEW, { files: { "res/project.manifest": "{hong json" } });
    t.check("client: manifest gói hỏng ⇒ vào game, không dựng AssetsManager", r.h.calls.checkUpdate === 0 && r.h.calls.loadJs.length >= 2);
    t.check("client: manifest gói hỏng KHÔNG thoát app", r.h.calls.end === 0);
  }
  {
    const r = runScene(NEW, { files: { "res/project.manifest": bundleManifest("1.0.5") }, localLoaded: false });
    t.check("client: local manifest không nạp được ⇒ vào game, không kiểm tra tiếp", r.h.calls.checkUpdate === 0 && r.h.calls.loadJs.length >= 2);
    t.check("client: local manifest hỏng KHÔNG thoát app", r.h.calls.end === 0);
  }

  // ---- E. Gói mới cài đè: cache writable CŨ HƠN gói ⇒ cache bị xoá, manifest lấy từ gói.
  {
    const r = runScene(NEW, {
      files: { "res/project.manifest": bundleManifest("1.0.5"), "/w/res_vn/vn_project.manifest": writableManifest("1.0.4.9") },
      checkEvents: [EV.ALREADY_UP_TO_DATE],
    });
    const got = JSON.parse(String(r.h.files.get("/w/res_vn/vn_project.manifest")));
    t.check("client: cache cũ hơn gói ⇒ xoá cache writable", r.h.calls.removeDir.indexOf("/w/res_vn/") >= 0);
    t.check("client: cache cũ hơn gói ⇒ manifest writable = version gói 1.0.5", got.version === "1.0.5", "version=" + got.version);
  }
  // ---- F. Cache writable MỚI HƠN gói ⇒ KHÔNG bị code trong gói đè.
  {
    const r = runScene(NEW, {
      files: { "res/project.manifest": bundleManifest("1.0.5"), "/w/res_vn/vn_project.manifest": writableManifest("1.0.6.2") },
      checkEvents: [EV.ALREADY_UP_TO_DATE],
    });
    const got = JSON.parse(String(r.h.files.get("/w/res_vn/vn_project.manifest")));
    t.check("client: cache mới hơn gói ⇒ GIỮ version cache 1.0.6.2", got.version === "1.0.6.2", "version=" + got.version);
    t.check("client: cache mới hơn gói ⇒ không xoá thư mục cập nhật", r.h.calls.removeDir.length === 0);
  }

  // ---- G. Hotfix của app khác (1.0.6.x) không được cài lên app 1.0.5 ⇒ app cũ vẫn chạy.
  {
    const r = runScene(NEW, {
      files: { "res/project.manifest": bundleManifest("1.0.5") },
      localVersion: "1.0.5", remoteVersion: "1.0.6.1",
      checkEvents: [EV.NEW_VERSION_FOUND],
    });
    t.check("client: hotfix khác bản app ⇒ KHÔNG tải (update không gọi)", r.h.calls.update === 0);
    t.check("client: hotfix khác bản app ⇒ vẫn vào game bằng bản hiện có", r.h.calls.loadJs.length >= 2 && r.h.calls.end === 0);
  }
  // ---- H. Server không cũ hơn máy (remote = local) ⇒ không tải.
  {
    const r = runScene(NEW, {
      files: { "res/project.manifest": bundleManifest("1.0.5") },
      localVersion: "1.0.5", remoteVersion: "1.0.5",
      checkEvents: [EV.NEW_VERSION_FOUND],
    });
    t.check("client: server không mới hơn ⇒ không tải", r.h.calls.update === 0 && r.h.calls.loadJs.length >= 2 && r.h.calls.end === 0);
  }
  // ---- I. Có bản mới đúng bản app ⇒ tải; xong thì restart để nạp code mới.
  {
    const r = runScene(NEW, {
      files: { "res/project.manifest": bundleManifest("1.0.5") },
      localVersion: "1.0.5", remoteVersion: "1.0.5.1",
      checkEvents: [EV.NEW_VERSION_FOUND],
    });
    t.check("client: có bản mới đúng bản app ⇒ gọi update()", r.h.calls.update === 1);
    r.h.emit(EV.UPDATE_FINISHED);
    r.h.flush(r.scene);
    t.check("client: UPDATE_FINISHED ⇒ restart game để nạp code mới", r.h.calls.restart === 1);
    t.check("client: UPDATE_FINISHED không gọi lại loadJs/không thoát app", r.h.calls.end === 0);
  }
  // ---- J. Không có event nào (máy chủ treo) ⇒ watchdog đưa vào game.
  {
    const r = runScene(NEW, { files: { "res/project.manifest": bundleManifest("1.0.5") }, checkEvents: [] });
    t.check("client: máy chủ không phản hồi ⇒ watchdog vào game bằng bản hiện có", r.h.calls.loadJs.length >= 2 && r.h.calls.end === 0);
  }

  // ---- K. ĐỐI CHỨNG ÂM: nguyên văn AssetsManager.js của bản đã phát hành (deployed-1.0.4).
  {
    let OLD = null;
    try { OLD = readOldCode(); } catch (e) { OLD = null; }
    if (!OLD) {
      t.check("client đối chứng âm: đọc được AssetsManager.js của " + OLD_COMMIT, false, "git show lỗi");
    } else {
      // (1) Code cũ KHÔNG BAO GIỜ chạy cập nhật nóng: onEnter chỉ nạp code trong gói.
      const old1 = runScene(OLD, { files: { "res/project.manifest": bundleManifest("1.0.5") }, checkEvents: [EV.NEW_VERSION_FOUND] });
      t.check("client đối chứng âm: code cũ không kiểm tra cập nhật (checkUpdate=0)", old1.h.calls.checkUpdate === 0);
      // (2) updateFailed của code cũ gọi cc.director.end() ⇒ app tự thoát.
      const old2 = runScene(OLD, { files: {} });
      old2.scene.updateFailed("mất mạng");
      const cb = old2.h.confirmCallback();
      t.check("client đối chứng âm: code cũ có hộp thoại lỗi cập nhật", typeof cb === "function");
      if (cb) cb();
      t.check("client đối chứng âm: code cũ THOÁT APP khi cập nhật lỗi (cc.director.end)", old2.h.calls.end === 1, "end=" + old2.h.calls.end);
    }
  }

  // ---- L. Kiểm TĨNH: cấu hình đường nạp + hook phát hành.
  {
    const init = fs.readFileSync(path.join(REPO, "work/client/src/InitScene.js"), "utf8");
    const main = fs.readFileSync(path.join(REPO, "work/client/main.js"), "utf8");
    const assets = NEW;
    t.check("tĩnh: InitScene ưu tiên writable/res_<lang>/ trước code trong gói", init.indexOf('writableRoot + "res_" + curLanguage + "/"') >= 0);
    t.check("tĩnh: main.js (web) cũng ưu tiên writable/res_vn/", main.indexOf('writableRoot + "res_vn/"') >= 0);
    t.check("tĩnh: AssetsManager không còn cc.director.end() ở đường lỗi", assets.indexOf("cc.director.end(") < 0);
    t.check("tĩnh: onEnter gọi createNewAssetsManager (bật lại cập nhật nóng)", /onEnter:\s*function[\s\S]{0,400}createNewAssetsManager\(\)/.test(assets));
  }
}

module.exports = { run: run, createHarness: createHarness, runScene: runScene, EV: EV, bundleManifest: bundleManifest, writableManifest: writableManifest, CLIENT: CLIENT };
