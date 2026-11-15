// For commands whose data is read inside helper functions (helper_paths2.json), call the mock and
// report helper-read fields that are missing. Fields read from each element of a list are checked
// on the first element when the prefixed value is an array/object of records.
const WSC = require("./ws_client");
const spec = require("./helper_paths2.json");
const PORT = Number(process.env.MOCK_PORT || 8899);
let conn = null; // client dùng chung (work/tools/ws_client.js), nối ở đầu khối chạy
// Client dùng chung khớp reply theo func_name; mốc chờ 1500 ms như cũ.
const ask = (cmd) => conn.ask(cmd, [], 1500);
const get = (o, ps) => ps.reduce((x, k) => (x == null ? undefined : x[k]), o);
const results = [];
(async () => {
  conn = await WSC.connect(PORT);
  for (const [cmd, uses] of Object.entries(spec)) {
    const reply = await ask(cmd);
    if (reply.timeout) { console.log(cmd, "NO REPLY"); results.push({ cmd, issue: "no_reply" }); continue; }
    // OpponentInfo: data=null khi bang chưa ghép đối thủ là ĐÚNG (UnionWarView.js:162-166,184-188 kiểm `!data.data`; xem ABSENT_OK ở listener_shape_audit.js).
    if (cmd === "OpponentInfo" && reply.data === null) continue;
    for (const u of uses) {
      let base = get(reply.data, u.prefix);
      const prefix = u.prefix.join(".") || "(data)";
      if (base == null) { console.log(cmd, "via", u.via, "MISSING prefix", prefix); results.push({ cmd, issue: "prefix_missing", prefix }); continue; }
      const sample = Array.isArray(base) ? base[0] : (typeof base === "object" && u.fields.every((f) => !(f in base)) ? Object.values(base)[0] : base);
      if (sample == null) { console.log(cmd, "via", u.via, "EMPTY list at", prefix); results.push({ cmd, issue: "empty", prefix }); continue; }
      const miss = u.fields.filter((f) => typeof sample === "object" && !(f in sample));
      if (miss.length) { console.log(cmd, "via", u.via, "missing:", miss.join(",")); results.push({ cmd, issue: "field_missing", prefix, fields: miss }); }
    }
  }
  require("fs").writeFileSync("missing_helpers.json", JSON.stringify(results, null, 1));
  conn.close();
})();
