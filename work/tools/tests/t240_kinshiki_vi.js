'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { TextDecoder } = require('node:util');

const root = path.resolve(__dirname, '../../..');
const target = path.join(root, 'work/server/data/kinshiki_vi.json');
const source = process.env.KINSHIKI_EN_CONFIG ||
  '/home/minhnq03/Downloads/kinshiki_assets/ConfigData_en_1.0.3.74.json';
const ids = {
  hero: [11070],
  skill: [11070, 15319, 21071, 21072, 21073, 21074, 21075,
    31071, 31072, 31073, 31074, 31075, 40811, 40812, 40941, 40942,
    41071, 41072, 60991],
  item: [21070, 91070, 91071],
};
const fields = {
  hero: ['name', 'intro'],
  skill: ['name', 'intro', 'intro2', 'intro3'],
  item: ['name', 'desc', 'function'],
};
// Read only the required tables/IDs from the original config, using isolated Python.
const extracted = spawnSync('python3', ['-I', '-c', `
import json, sys
with open(sys.argv[1], encoding='utf-8') as f:
    data = json.load(f)
ids = json.loads(sys.argv[2])
fields = json.loads(sys.argv[3])
result = {}
for table, wanted in ids.items():
    rows = data[table]
    rows = rows.values() if isinstance(rows, dict) else rows
    result[table] = {str(r['id']): {k: r[k] for k in fields[table]}
                     for r in rows if int(r['id']) in wanted}
print(json.dumps(result, ensure_ascii=False))
`, source, JSON.stringify(ids), JSON.stringify(fields)], { encoding: 'utf8' });
assert.equal(extracted.status, 0, `Cannot read English source: ${extracted.stderr || extracted.error}`);
const english = JSON.parse(extracted.stdout);
const tokens = value => (value.match(/\$\{[^}]+\}|\{\$[^}]+\}|%(?:\d+\$)?[-+0 #]*\d*(?:\.\d+)?[sdif]/g) || []).sort();
const tags = value => value.match(/\[\/?f[^\]]*\]/g) || [];
const numbers = value => value.replace(/\$\{[^}]+\}|\{\$[^}]+\}|\[\/?f[^\]]*\]/g, '')
  .match(/\d+(?:\.\d+)?/g) || [];

function validate(data) {
  assert.deepEqual(Object.keys(data).sort(), Object.keys(ids).sort(), 'Unexpected tables');
  let count = 0;
  for (const [table, wanted] of Object.entries(ids)) {
    assert.deepEqual(Object.keys(data[table]).sort(), wanted.map(String).sort(), `${table}: missing/extra ID`);
    for (const id of wanted) {
      const row = data[table][id];
      const original = english[table][id];
      assert.ok(original, `${table}.${id}: missing source`);
      assert.deepEqual(Object.keys(row).sort(), [...fields[table]].sort(), `${table}.${id}: fields`);
      for (const field of fields[table]) {
        const label = `${table}.${id}.${field}`;
        const value = row[field];
        const before = original[field];
        assert.equal(typeof value, 'string', `${label}: string required`);
        if (before.trim()) assert.ok(value.trim(), `${label}: empty translation`);
        assert.ok(!/ the | DMG| to all/i.test(value), `${label}: untranslated English`);
        assert.ok(!/[\u3400-\u9fff]/u.test(value), `${label}: untranslated Chinese`);
        assert.deepEqual(tokens(value), tokens(before), `${label}: placeholders`);
        assert.deepEqual(tags(value), tags(before), `${label}: formatting tags`);
        assert.deepEqual(numbers(value), numbers(before), `${label}: numbers`);
        // Preserve technical sentinels instead of inventing player-facing text.
        if (before === '0' || before === 'p') assert.equal(value, before, `${label}: sentinel`);
        count++;
      }
    }
  }
  return count;
}

try {
  const bytes = fs.readFileSync(target);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  const data = JSON.parse(text);
  const mode = process.argv[2];
  if (mode === '--missing-id') delete data.skill['21071'];
  else if (mode === '--bad-placeholder') {
    data.skill['21071'].intro2 = data.skill['21071'].intro2.replace('${var_1}', '${var_2}');
  } else assert.ok(mode === undefined, `Unknown mode: ${mode}`);
  const count = validate(data);
  console.log(`PASS T240: UTF-8 JSON, 23 IDs, ${count} fields, translations/placeholders/tags/numbers match source`);
} catch (error) {
  console.error(`FAIL T240: ${error.message}`);
  process.exitCode = 1;
}
