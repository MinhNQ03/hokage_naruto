// J473 (lag trận điện thoại): client phải chạy CÙNG bộ tối ưu J309 của server và không còn clone/băm mỗi lần gán chỉ số skill.
//   node work/tools/tests/t473_client_battle_opt.js
const fs = require("fs"), path = require("path"), cp = require("child_process");
const W = path.join(__dirname, "../..");
let fail = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fail++; };
let rc = 0; try { cp.execFileSync("node", [path.join(W, "tools/battle/client_opt_sync.js"), "--check"], { stdio: "pipe" }); } catch (e) { rc = e.status || 1; }
ok(rc === 0, "client BattleUnit.js chứa đúng nguyên văn OPT_PATCHES của server (client_opt_sync --check)");
const bse = fs.readFileSync(path.join(W, "client/src/modules/battle/BattleSkillEffect.js"), "utf8");
ok(/updateCheckPw: function\(\) \{\},/.test(bse), "updateCheckPw không còn clone + băm mỗi lần gán");
ok(/Object\.defineProperty\(P, k,/.test(bse) && /BattleSkillEffect\.bindExtra = function\(bse\) \{\};/.test(bse), "accessor trên prototype, bindExtra rỗng");
ok(!/Object\.defineProperties\(bse/.test(bse), "không còn defineProperties từng hiệu ứng");
for (const f of ["modules/battle/BattleSkillEffect.js", "modules/battle/BattleUnit.js"]) {
  const a = fs.readFileSync(path.join(W, "client/src", f), "utf8"), b = fs.readFileSync(path.join(W, "server/battle/vendor/src", f), "utf8");
  ok(a === b, "vendor server trùng client: " + f);
}
console.log(fail ? "FAIL " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);
