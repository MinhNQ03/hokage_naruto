#!/usr/bin/env node
// J145 — đo mô hình thời gian nạp code lúc khởi động: bản cũ (nạp TỪNG file, nhường 1 khung hình mỗi
// file) so với bản mới (nạp theo lô BATCH file, nhường 1 khung hình mỗi lô).
// Đọc danh sách file thật từ work/client/src/Files.js, đọc file thật từ đĩa, khung hình 16.7ms (60fps).
//   node work/tools/pack/boot_bench.js            # in ms cũ/mới
"use strict";
var fs = require("fs");
var path = require("path");

var ROOT = path.resolve(__dirname, "../../..");
var SRC = path.join(ROOT, "work/client");   // jsFiles ghi "src/..."
var FRAME_MS = 16.7;

function listFiles() {
    var text = fs.readFileSync(path.join(SRC, "src/Files.js"), "utf8");
    var start = text.indexOf("var jsFiles");
    var open = text.indexOf("[", start);
    var close = text.indexOf("];", open);
    var body = text.slice(open + 1, close).replace(/\/\/[^\n]*/g, "");
    var files = [];
    body.replace(/"([^"]+)"/g, function (m, p) { files.push(p); return m; });
    return files;
}

function frame() { return new Promise(function (r) { setTimeout(r, FRAME_MS); }); }
function readOne(rel) {
    return new Promise(function (resolve, reject) {
        fs.readFile(path.join(SRC, rel), function (err, data) { return err ? reject(err) : resolve(data.length); });
    });
}

async function runOld(files) {
    var t0 = Date.now(), bytes = 0, frames = 0;
    for (var i = 0; i < files.length; i++) { bytes += await readOne(files[i]); frames++; await frame(); }
    return { ms: Date.now() - t0, frames: frames, bytes: bytes };
}

async function runNew(files, batch) {
    var t0 = Date.now(), bytes = 0, frames = 0, batches = 0;
    for (var i = 0; i < files.length; i += batch) {
        var part = files.slice(i, i + batch);
        for (var j = 0; j < part.length; j++) bytes += await readOne(part[j]);
        batches++; frames++; await frame();
    }
    return { ms: Date.now() - t0, frames: frames, batches: batches, bytes: bytes };
}

(async function () {
    var boot = fs.readFileSync(path.join(__dirname, "ios_boot.js"), "utf8");
    var m = boot.match(/BATCH:\s*(\d+)/);
    var batch = m ? parseInt(m[1], 10) : 50;
    var files = listFiles();
    var missing = files.filter(function (f) { return !fs.existsSync(path.join(SRC, f)); });
    console.log("jsFiles: " + files.length + " file, lô mới: " + batch + ", thiếu file: " + missing.length);
    var oldR = await runOld(files);
    var newR = await runNew(files, batch);
    console.log("CŨ  : " + oldR.ms + " ms · khung hình chờ: " + oldR.frames + " · đọc " + Math.round(oldR.bytes / 1024) + " KB");
    console.log("MỚI : " + newR.ms + " ms · khung hình chờ: " + newR.frames + " (" + newR.batches + " lô) · đọc " + Math.round(newR.bytes / 1024) + " KB");
    console.log("GIẢM : " + (oldR.ms - newR.ms) + " ms (" + (oldR.ms / newR.ms).toFixed(1) + "×), bớt " + (oldR.frames - newR.frames) + " khung hình");
    if (missing.length) { console.log("FAIL thiếu file: " + missing.slice(0, 5).join(", ")); process.exit(1); }
})().catch(function (e) { console.error("FAIL: " + (e && e.stack || e)); process.exit(1); });
