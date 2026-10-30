# Record and index-read scan

Scripts (all in `work/tools/`):
- `scan_records.py` → `records_spec.json`: rows a listener hands to a model (`new Cls(row)`, `obj.updateX(row)`, `gameMap.*Arr.push(row)`) and the fields that model reads.
- `check_records.js`: calls the running mock (ws 8899) and compares those fields with real reply rows (MISMATCH / EMPTY / ERROR).
- `scan_index_reads.py` → `index_reads.json`: unguarded `data.data...[0]` / `[len-1]` reads inside listeners.
- `scan_index_reads2.py` → `index_reads2.json`: same for instance fields filled from server data (`this.f = x.data...` or pushed in a loop) anywhere in the file.

## Findings

| Class | Command | Problem | Status |
|---|---|---|---|
| Key-iteration list | `MatcDarkhFighters` | Returned `{fighters: []}`; `ChallengeView` iterates `data` keys, so it showed one bogus opponent; its detail `PlayerDarkArenaInfo` returned `{}` and `ShadowFoeDetial` crashes on `obj.def_heros_1.length` | Fixed: 5 NPC opponents keyed 1..5; detail returns `def_heros_1..3` (JSON hero records) and `win_count` |
| Key-iteration list | `CrossMatcDarkhFighters`, `CrossMatchArenaFighters` | Same `{fighters: []}` shape | Fixed: `{}` (no rows; cross modes are closed) |
| Missing field | `GetWorShipGold` | `WorshipView` prints `data.count2` (was undefined) | Fixed: `count2: 0` |
| Unguarded `[0]` | `ChapterInfo` (`LoginLogic.js`) | `chapters["1"][0].chapter_id` crashes on an empty list | Fixed: row 50001 always first |
| Unguarded `[len-1]` | `NinjaFightInfo` (`ExpeditionMain.js` x8) | `_chapter_arr[len-1]` on `fightWaves` | Already safe: `zz_modes.js` never returns empty waves (checked for [], [1..3], undefined) |
| Stored record | `ChapterInfo` → `gameMap.mapCommonArr` | `Map.js` reads `.star` (seed used `star_num`) | Fixed earlier in `z_seed_chapters.js` / `z_seed_fight.js` |

## Checked, not bugs

- `NinjaTool` / `BagInfo` "missing ninja_tool_1..6": name collision between `Hero.updateNinjaTool` and `Player.updateNinjaTool`; bag rows match `Player.updateNinjaTool` (`ninja_tool_id`, `amount`). Items (`item_id`, `amount`) and equips (`equip_id`, `amount`) match too.
- `Beast` "missing fields" with no params: rows exist when a hero id is sent.
- `Secret`, `GetSecrets`, elite/hell/fright chapter lists, guild group, cross detail views: empty by design (no config / no guild / closed modes / no progress yet), guarded by the client.
- `DugTreasure`, `OpenTowerBox`: return Vietnamese errors without valid params (correct).

Fix file: `work/server/handlers/zzz_record_fixes.js` (loads last). Needs a mock restart to take effect.
