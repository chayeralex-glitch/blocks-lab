import { test, describe } from 'node:test';
import assert from 'node:assert';
import { TEXT, texts, wxLine, compassSvg } from '../src/weather.js';

describe('TEXT и texts(config)', () => {
  test('TEXT содержит слова интерфейса на иврите', () => {
    assert.strictEqual(TEXT.wind, 'רוח');
    assert.strictEqual(TEXT.gusts, 'משבים');
    assert.strictEqual(TEXT.kmh, 'קמ״ש');
    assert.strictEqual(TEXT.noRain, 'בלי גשם');
    assert.strictEqual(TEXT.rain, 'גשם');
    assert.strictEqual(TEXT.mm, 'מ״מ');
    assert.strictEqual(TEXT.deg, '°');
    assert.strictEqual(TEXT.hour, 'שעה');
    assert.strictEqual(TEXT.arrowTo, 'החץ — לאן ינועו עשן ואש');
    assert.strictEqual(TEXT.pointsNow, 'בנקודות — עכשיו');
    assert.strictEqual(TEXT.noWarnings, '✓ אין אזהרות');
    assert.strictEqual(TEXT.noWarningNow, '⚠ אין אזהרה כרגע');
    assert.strictEqual(TEXT.updatedBefore, 'עודכן לפני');
    assert.strictEqual(TEXT.min, 'דק׳');
    assert.strictEqual(TEXT.noData, '🌬️ אין נתוני מזג אוויר');
  });

  test('texts заменяет слова через config.text', () => {
    const t = texts({ text: { wind: 'רוחה', noRain: 'יבש' } });
    assert.strictEqual(t.wind, 'רוחה');
    assert.strictEqual(t.noRain, 'יבש');
    assert.strictEqual(t.gusts, TEXT.gusts);
  });

  test('texts без config возвращает копию TEXT', () => {
    assert.deepStrictEqual(texts(), { ...TEXT });
    assert.deepStrictEqual(texts({}), { ...TEXT });
  });
});

describe('wxLine и слова из T', () => {
  const n = { wd: 270, ws: 24, wg: 38, t: 18, pr: 0 };

  test('по умолчанию вывод не изменился', () => {
    assert.strictEqual(wxLine(n), 'רוח מערבית 24 קמ״ש · משבים 38 · 18° · בלי גשם');
  });

  test('берёт слова из переданного T', () => {
    const T = { ...TEXT, wind: 'WIND', gusts: 'GUST', kmh: 'KMH', deg: 'DEG', noRain: 'DRY' };
    assert.strictEqual(wxLine(n, T), 'WIND מערבית 24 KMH · GUST 38 · 18DEG · DRY');
  });

  test('дождь использует слова rain и mm', () => {
    const T = { ...TEXT, rain: 'RAIN', mm: 'MM' };
    assert.strictEqual(
      wxLine({ ...n, pr: 0.5 }, T),
      'רוח מערבית 24 קמ״ש · משבים 38 · 18° · RAIN 0.5 MM',
    );
  });

  test('null даёт пустую строку', () => {
    assert.strictEqual(wxLine(null), '');
  });
});

describe('compassSvg', () => {
  test('начинается с <svg и содержит צ/מ/ד/מע', () => {
    const s = compassSvg(270);
    assert.ok(s.startsWith('<svg'));
    for (const ch of ['צ', 'מ', 'ד', 'מע']) assert.ok(s.includes(ch), ch);
  });

  test('для wd=270 стрелка повёрнута на 90°', () => {
    const s = compassSvg(270);
    assert.match(s, /rotate\(90[\s)]/);
  });

  test('fire: есть #b91c1c и «!»', () => {
    const s = compassSvg(270, { fire: true });
    assert.ok(s.includes('#b91c1c'));
    assert.ok(s.includes('!'));
  });

  test('без fire нет #b91c1c', () => {
    assert.ok(!compassSvg(270).includes('#b91c1c'));
  });

  test('размер по умолчанию 72', () => {
    assert.match(compassSvg(270), /width="72"/);
  });
});
