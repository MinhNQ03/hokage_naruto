"use strict";
// J489: chiến lực Liên server 7v7/3v3 = TỔNG mọi đội (trước chỉ đội 1 ⇒ 7v7 hiện ~1/7).
const path = require("path");
const SERVER = path.join(__dirname, "../../server");
const CA = require(path.join(SERVER, "cross_arena"));
const SNAP = require(path.join(SERVER, "hero_snapshot"));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("PASS  " + m); } else { fail++; console.log("FAIL  " + m); } };
const team = (n) => Array.from({ length: 5 }, (_, i) => ({ hero_id: 10010 + i * 10, fight_value: n + i, power: n + i }));
const teams = [1000, 2000, 3000, 4000, 5000, 6000, 7000].map(team);
const each = teams.map((t) => SNAP.totalPower(t));
const sum = each.reduce((a, b) => a + b, 0);
ok(each[0] > 0, "totalPower đội mẫu > 0 (" + each[0] + ")");
ok(CA.teamsPower(teams, CA.KINDS["7v7"]) === sum, "7v7 = tổng 7 đội (" + sum + ")");
ok(CA.teamsPower(teams, CA.KINDS["3v3"]) === each[0] + each[1] + each[2], "3v3 = tổng 3 đội");
ok(CA.teamsPower([teams[0], [101, 102]], CA.KINDS["1v1"]) === each[0], "1v1 chỉ đội 1 (teams[1] cũ = danh sách cấm)");
ok(CA.teamsPower([teams[0]], CA.KINDS["7v7"]) === each[0], "thiếu đội ⇒ không ném, cộng đội có");
console.log("== " + (pass + fail) + " phép kiểm: " + pass + " PASS, " + fail + " FAIL ==");
process.exit(fail ? 1 : 0);
