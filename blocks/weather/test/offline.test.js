import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEXT, initWeather, oldHtml } from '../src/weather.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const calm = JSON.parse(readFileSync(path.join(__dirname, 'fixtures', 'calm.json'), 'utf8'));
const points = [{ id: 'a', lat: 32.8, lon: 35 }];

function fakeLocalStorage(initial = {}) {
  const store = { ...initial };
  return {
    getItem(k) {
      return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null;
    },
    setItem(k, v) {
      store[k] = String(v);
    },
  };
}

const boom = async () => {
  throw new Error('offline');
};

test('ошибка загрузки + есть кэш -> сохранённое и «обновлено 5 мин назад»', async () => {
  globalThis.localStorage = fakeLocalStorage({
    'blk-wx': JSON.stringify({ raw: calm, now: Date.now() - 5 * 60000 }),
  });
  const fakeEl = { innerHTML: '', dispatchEvent() {} };
  const api = await initWeather(fakeEl, { points }, boom);
  assert.ok(fakeEl.innerHTML.includes(TEXT.updatedBefore));
  assert.ok(fakeEl.innerHTML.includes(`5 ${TEXT.min}`));
  assert.ok(fakeEl.innerHTML.includes('blk-wx-line'));
  assert.strictEqual(api.now().length, 1);
});

test('ошибка загрузки, кэш пуст -> noData и now() = []', async () => {
  globalThis.localStorage = fakeLocalStorage();
  const fakeEl = { innerHTML: '', dispatchEvent() {} };
  const api = await initWeather(fakeEl, { points }, boom);
  assert.ok(fakeEl.innerHTML.includes(TEXT.noData));
  assert.deepStrictEqual(api.now(), []);
});

test('dataFetcher получил вторым аргументом { signal }', async () => {
  let got = null;
  globalThis.localStorage = fakeLocalStorage();
  const fakeEl = { innerHTML: '', dispatchEvent() {} };
  await initWeather(fakeEl, { points }, async (url, opts) => {
    got = opts;
    return calm;
  });
  assert.ok(got && got.signal instanceof AbortSignal);
});

test('oldHtml(3) содержит blk-wx-old и 3', () => {
  const html = oldHtml(3);
  assert.ok(html.includes('blk-wx-old'));
  assert.ok(html.includes('3'));
  assert.ok(html.includes(TEXT.updatedBefore));
});
