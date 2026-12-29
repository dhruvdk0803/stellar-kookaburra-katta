import assert from 'node:assert/strict';
import test from 'node:test';
import { HistoryMemory } from '../src/lib/historyMemory.ts';

const storage = (initial) => { const data = new Map(initial ? [['katta-history', initial]] : []); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }; };

test('remembers each history step separately, and survives a reload', () => {
  const store = storage();
  const memory = new HistoryMemory(store);
  memory.set('abc|scroll', 2400);
  memory.set('abc|visible', 72);
  memory.set('xyz|scroll', 0);
  memory.save();
  const reloaded = new HistoryMemory(store);
  assert.deepEqual([reloaded.get('abc|scroll'), reloaded.get('abc|visible'), reloaded.get('xyz|scroll'), reloaded.get('new|scroll')], [2400, 72, 0, undefined]);
});

test('a fresh visit forgets only the first step', () => {
  const memory = new HistoryMemory(null);
  memory.set('default|scroll', 900);
  memory.set('default2|scroll', 100);
  memory.forget('default');
  assert.deepEqual([memory.get('default|scroll'), memory.get('default2|scroll')], [undefined, 100]);
});

test('old steps make room for new ones, and damaged or blocked storage is harmless', () => {
  const memory = new HistoryMemory({ getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } });
  for (let step = 0; step < 400; step += 1) memory.set(`${step}|scroll`, step);
  memory.save();
  assert.equal(memory.get('0|scroll'), undefined);
  assert.equal(memory.get('399|scroll'), 399);
  for (const broken of ['{', '{"a":1}', '[1,2]', 'null']) assert.equal(new HistoryMemory(storage(broken)).get('a'), undefined);
});
