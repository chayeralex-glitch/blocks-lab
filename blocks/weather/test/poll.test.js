import { test } from 'node:test';
import assert from 'node:assert';
import { initWeather } from '../src/weather.js';

const points = [{ id: 'a', lat: 32.8, lon: 35 }];

test('опрос раз в pollMs; после destroy() вызовов нет, innerHTML пуст', async () => {
  let calls = 0;
  const fakeEl = { innerHTML: '', dispatchEvent() {} };
  globalThis.localStorage = {
    getItem() { return null; },
    setItem() {},
  };
  const api = await initWeather(fakeEl, { points, pollMs: 20 }, async () => {
    calls += 1;
    return {};
  });
  await new Promise(r => setTimeout(r, 70));
  assert.ok(calls >= 3, `ожидали ≥ 3 вызовов, получили ${calls}`);
  api.destroy();
  const stopped = calls;
  await new Promise(r => setTimeout(r, 70));
  assert.strictEqual(calls, stopped, 'после destroy() новых вызовов нет');
  assert.strictEqual(fakeEl.innerHTML, '');
});
