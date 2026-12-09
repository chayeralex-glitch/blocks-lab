import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TEXT,
  esc,
  lineHtml,
  parseWx,
  nowOf,
  wxWarnings,
  wxLine,
  initWeather,
} from '../src/weather.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixture = name =>
  JSON.parse(readFileSync(path.join(__dirname, 'fixtures', `${name}.json`), 'utf8'));

test('lineHtml(null) даёт disabled и TEXT.noData', () => {
  const html = lineHtml(null);
  assert.ok(html.includes('disabled'));
  assert.ok(html.includes(TEXT.noData));
});

test('lineHtml на fire: класс строки, текст и тег fire', () => {
  const p = parseWx(fixture('fire'), [{ id: 'a' }])[0];
  const n = nowOf(p, p.cur.at);
  const html = lineHtml(n, wxWarnings(p, p.cur.at));
  assert.ok(html.includes('blk-wx-line'));
  assert.ok(html.includes(wxLine(n)));
  assert.ok(html.includes('blk-wx-tag-fire'));
});

test('lineHtml на calm не содержит тегов', () => {
  const p = parseWx(fixture('calm'), [{ id: 'a' }])[0];
  const n = nowOf(p);
  const html = lineHtml(n, wxWarnings(p));
  assert.ok(!html.includes('blk-wx-tag'));
});

test('esc экранирует & < > "', () => {
  assert.strictEqual(esc('<b>&"'), '&lt;b&gt;&amp;&quot;');
});

test('initWeather пишет строку в innerHTML', async () => {
  const fakeEl = { innerHTML: '', dispatchEvent() {} };
  await initWeather(
    fakeEl,
    { points: [{ id: 'a', lat: 32.8, lon: 35 }] },
    async () => fixture('fire'),
  );
  assert.ok(fakeEl.innerHTML.includes('blk-wx-line'));
});
