import { test, describe } from 'node:test';
import assert from 'node:assert';
import { readFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  windWord,
  toWord,
  wxWarnings,
  wxLine,
  nowOf,
  parseWx,
  wxUrl,
} from '../src/weather.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function loadFixture(name) {
  const data = await readFile(path.join(__dirname, 'fixtures', `${name}.json`), 'utf8');
  return JSON.parse(data);
}

const points = [
  { id: 0, he: 'חיפה', lon: 34.989, lat: 32.794 },
  { id: 1, he: 'תל אביב', lon: 34.78, lat: 32.08 },
];

describe('pure functions', () => {
  test('windWord covers 8 sectors', () => {
    const expected = ['צפונית','צפון־מזרחית','מזרחית','דרום־מזרחית','דרומית','דרום־מערבית','מערבית','צפון־מערבית'];
    for (let i = 0; i < 8; i++) {
      const deg = i * 45;
      assert.strictEqual(windWord(deg), expected[i]);
    }
  });

  test('toWord gives opposite direction', () => {
    const mapping = {
      0: 'דרומה', // north -> south
      45: 'מזרחה', // northeast -> east
      90: 'דרום־מזרחה', // east -> southeast
      135: 'דרומה', // southeast -> south
      180: 'צפונה', // south -> north
      225: 'צפון־מזרחה', // southwest -> northwest? actually opposite is northeast
      270: 'מערבה', // west -> east? wait opposite of west (270) is east (90) => 'מזרחה'
      315: 'צפון־מערבה', // northwest -> southwest
    };
    // We'll just test a couple
    assert.strictEqual(toWord(0), 'דרומה');
    assert.strictEqual(toWord(90), 'מערבה');
    assert.strictEqual(toWord(180), 'צפונה');
    assert.strictEqual(toWord(270), 'מזרחה');
  });

  test('wxLine formats correctly', async () => {
    const fixture = await loadFixture('calm');
    const parsed = parseWx(fixture, points);
    const now = nowOf(parsed[0]);
    const line = wxLine(now);
    assert.match(line, /^רוח .+ \d+ קמ״ש · משבים \d+ · \d+° · (גשם \d+ מ״מ|בלי גשם)$/);
  });

  test('wxWarnings fire, rain, cold, none', async () => {
    const fire = await loadFixture('fire');
    const rain = await loadFixture('rain');
    const cold = await loadFixture('cold');
    const calm = await loadFixture('calm');
    const pFire = parseWx(fire, points)[0];
    const pRain = parseWx(rain, points)[0];
    const pCold = parseWx(cold, points)[0];
    const pCalm = parseWx(calm, points)[0];
    assert.ok(wxWarnings(pFire).some(w => w.k === 'fire'));
    assert.ok(wxWarnings(pRain).some(w => w.k === 'rain'));
    assert.ok(wxWarnings(pCold).some(w => w.k === 'cold'));
    assert.strictEqual(wxWarnings(pCalm).length, 0);
  });

  test('nowOf with old data', () => {
    const oldTime = Date.now() - 2 * 60 * 60 * 1000; // 2h ago
    const point = {
      cur: { at: oldTime, t: 20, rh: 50, pr: 0, ws: 10, wd: 0, wg: 15, day: 1 },
      hours: [],
    };
    const now = nowOf(point);
    assert.notStrictEqual(now, null);
    assert.strictEqual(now.old, true);
  });
});
