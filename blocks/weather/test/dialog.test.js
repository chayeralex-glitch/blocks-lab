import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEXT, parseWx, dialogHtml } from '../src/weather.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixture = name =>
  JSON.parse(readFileSync(path.join(__dirname, 'fixtures', `${name}.json`), 'utf8'));

test('dialogHtml на fire: svg, to, таблица 12 строк данных, предупреждение в подвале', () => {
  const parsed = parseWx(fixture('fire'), [{ id: 'a' }]);
  const html = dialogHtml(parsed);
  assert.ok(html.includes('<svg'));
  assert.ok(html.includes('blk-wx-to'));
  const table = html.match(/<table class="blk-wx-hours">[\s\S]*?<\/table>/)[0];
  const rows = table.match(/<tr>/g) || [];
  assert.strictEqual(rows.length, 13);
  const foot = html.match(/<p class="blk-wx-foot">([\s\S]*?)<\/p>/)[1];
  assert.ok(!foot.includes(TEXT.noWarnings));
});

test('dialogHtml на calm: подвал — noWarnings', () => {
  const parsed = parseWx(fixture('calm'), [{ id: 'a' }]);
  const html = dialogHtml(parsed);
  assert.ok(html.includes(`<p class="blk-wx-foot">${TEXT.noWarnings}</p>`));
});
