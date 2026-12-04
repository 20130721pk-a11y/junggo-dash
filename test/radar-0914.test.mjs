// 앱 0.9.14·0.9.22 짝 — 당근 거리 '전국/가까운 동네/km' 명령 값 · 같은 말(소파=쇼파·블랙=검정)이 앱과 같은지.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await import(`${REPO}/radar-cmd.js`);
const C = globalThis.RadarCmd;
const NOW = Date.UTC(2026, 11, 4, 4, 0, 0);
const edit = (set, base) => C.validate(C.make('edit', { pid: 's_1', set, base }, NOW), NOW);

test('당근 거리: null(전국)·0(가까운 동네)·km 만 — 앱 WebCmd maxKm 와 같게', () => {
  assert.deepEqual(C.KM_CHOICES, [null, 0, 3, 5, 10, 20]);
  for (const v of [null, 0, 3, 5, 10, 20]) assert.equal(edit({ maxKm: v }, { maxKm: 5 }), '', String(v));
  for (const v of [7, -1, '0', 1.5]) assert.throws(() => edit({ maxKm: v }, { maxKm: null }), /value/, String(v));
});

test('조건 창 처음 값: 0 은 0 으로, 모르는 값은 전국', () => {
  const p = (maxKm) => ({ id: 's_1', cfg: { keyword: '블랙 쇼파', maxKm }, cfgText: {} });
  assert.equal(C.editInit(p(0)).maxKm, 0);
  assert.equal(C.editInit(p(10)).maxKm, 10);
  assert.equal(C.editInit(p(null)).maxKm, null);
  assert.equal(C.editInit(p(7)).maxKm, null);
});

test('같은 말 0.9.22: 소파=쇼파=sofa · 블랙=검정=black', () => {
  assert.deepEqual(C.aliasesOf('쇼파'), ['소파', '쇼파', 'sofa']);
  assert.deepEqual(C.aliasesOf('검정'), ['블랙', '검정', '검정색', '검은', '검은색', 'black']);
  assert.ok(C.aliasesOf('블랙').includes('검은색'));
});
