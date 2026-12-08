// SEED — из «Карты разрушений» v23.11.3 (weather.js, чистая логика). Не подключать как есть: блок пишется заново по BLOCK.md.
// ---------- пороги кризисного центра — ОДНО место (уточнять с Алексеем здесь)
export const WX_RULES = {
  FIRE_GUST: 40,   // порывы ≥ 40 км/ч → «סכנת התפשטות אש» (сейчас или в ближайшие 3 ч)
  HOT_T: 30, DRY_RH: 25, // жарко и сухо (шарав): ≥ 30° и влажность ≤ 25 % → тоже «סכנת התפשטות אש»
  RAIN_NOW_MM: 0.1, RAIN_MM: 0.2, RAIN_H: 3, // дождь сейчас (≥ 0,1 мм/ч) или ≥ 0,2 мм в один из ближайших 3 часов
  COLD_T: 8,       // ночью (is_day = 0) в ближайшие 12 ч ≤ 8° → «קור בלילה»
};
export const WX_POLL_MS = 10 * 60e3, WX_TIMEOUT_MS = 4000, WX_KEY = 'blk-wx', WX_OLD_MS = 60 * 60e3, WX_STALE_MS = 15 * 60e3;
// точки — из config блока (пример)
export const WX_POINTS = [
  { id: 0, he: 'חיפה', lon: 34.989, lat: 32.794 },
  { id: 1, he: 'תל אביב', lon: 34.78, lat: 32.08 },
];
export const WARN = {
  fire: { e: '⚠', he: 'סכנת התפשטות אש', c: '#b91c1c' },
  rain: { e: '🌧', he: 'גשם — לזרז פינוי / מחסה', c: '#1d4ed8' },
  cold: { e: '🥶', he: 'קור בלילה — אנשים בלי קורת גג', c: '#0e7490' },
};
const VARS = 'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day';
export function wxUrl(base, pts = WX_POINTS) {
  return `${base}/v1/forecast?latitude=${pts.map(p => p.lat).join(',')}&longitude=${pts.map(p => p.lon).join(',')}`
    + `&current=${VARS}&hourly=${VARS},precipitation_probability&forecast_hours=13&timezone=Asia%2FJerusalem&timeformat=unixtime&wind_speed_unit=kmh`;
}
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
// ответ Open-Meteo (объект — одна точка, массив — несколько) → [{ id, cur, hours }]
export function parseWx(j, pts = WX_POINTS) {
  const arr = Array.isArray(j) ? j : [j];
  return arr.map((o, i) => {
    const c = o?.current || {}, h = o?.hourly || {}, tt = Array.isArray(h.time) ? h.time : [];
    const rec = (src, k) => ({ at: (k == null ? +src.time : +tt[k]) * 1000,
      t: num(k == null ? src.temperature_2m : h.temperature_2m?.[k]), rh: num(k == null ? src.relative_humidity_2m : h.relative_humidity_2m?.[k]),
      pr: num(k == null ? src.precipitation : h.precipitation?.[k]) ?? 0, pp: k == null ? null : num(h.precipitation_probability?.[k]),
      ws: num(k == null ? src.wind_speed_10m : h.wind_speed_10m?.[k]), wd: num(k == null ? src.wind_direction_10m : h.wind_direction_10m?.[k]),
      wg: num(k == null ? src.wind_gusts_10m : h.wind_gusts_10m?.[k]), day: (k == null ? src.is_day : h.is_day?.[k]) === 0 ? 0 : 1 });
    return { id: pts[i]?.id ?? i, cur: c.time ? rec(c) : null, hours: tt.map((_, k) => rec(null, k)).filter(x => x.at > 0) };
  }).filter(p => p.cur || p.hours.length);
}
// «сейчас» точки: свежее значение (≤ часа) или час прогноза; old — данные старые, «сейчас» — из прогноза
export function nowOf(p, now = Date.now()) {
  if (!p) return null;
  if (p.cur && now - p.cur.at <= WX_OLD_MS) return { ...p.cur, fc: false };
  const h = p.hours.filter(x => x.at <= now + 30 * 60e3).pop() || null;
  if (h && now - h.at <= WX_OLD_MS) return { ...h, fc: true };
  return p.cur ? { ...p.cur, fc: false, old: true } : h ? { ...h, fc: true, old: true } : null;
}
const ahead = (p, now, hrs) => p.hours.filter(x => x.at > now - 30 * 60e3 && x.at <= now + hrs * 3600e3);
// предупреждения по точке (центр города): [{ k, why }]
export function wxWarnings(p, now = Date.now(), R = WX_RULES) {
  const n = nowOf(p, now), out = [];
  if (!n) return out;
  const next3 = ahead(p, now, R.RAIN_H), next12 = ahead(p, now, 12);
  const gMax = Math.max(n.wg ?? 0, ...next3.map(x => x.wg ?? 0));
  const hot = (n.t ?? -99) >= R.HOT_T && (n.rh ?? 100) <= R.DRY_RH;
  if ((n.wg ?? 0) >= R.FIRE_GUST) out.push({ k: 'fire', why: `משבים ${nf(n.wg)} קמ״ש עכשיו` });
  else if (gMax >= R.FIRE_GUST) { const h = next3.find(x => (x.wg ?? 0) >= R.FIRE_GUST); out.push({ k: 'fire', why: `משבים עד ${nf(gMax)} קמ״ש${h ? ` בשעה ${hm(h.at)}` : ''}` }); }
  else if (hot) out.push({ k: 'fire', why: `חם ויבש: ${nf(n.t)}°, לחות ${nf(n.rh)}%` });
  const rainNow = (n.pr ?? 0) >= R.RAIN_NOW_MM, rh = next3.find(x => x.at > now && (x.pr ?? 0) >= R.RAIN_MM);
  if (rainNow) out.push({ k: 'rain', why: `יורד עכשיו: ${nf(n.pr, 1)} מ״מ בשעה` });
  else if (rh) out.push({ k: 'rain', why: `צפוי בשעה ${hm(rh.at)}: ${nf(rh.pr, 1)} מ״מ${rh.pp != null ? ` (${nf(rh.pp)}%)` : ''}` });
  const night = [...(n.day === 0 ? [n] : []), ...next12.filter(x => x.day === 0)].filter(x => x.t != null);
  if (night.length) { const m = night.reduce((a, b) => (b.t < a.t ? b : a)); if (m.t <= R.COLD_T) out.push({ k: 'cold', why: `עד ${nf(m.t)}° בלילה${m.at > now ? ` (${hm(m.at)})` : ''}` }); }
  return out;
}
// куда дует: направление Open-Meteo — ОТКУДА (метеорологическое), дым и огонь идут в обратную сторону
export const toDeg = wd => ((wd ?? 0) + 180) % 360;
export const arrowOf = wd => ARROWS[sect8(toDeg(wd))];
// v23.11.3: ветер словом (8 румбов, откуда дует): «רוח מערבית», «רוח צפון־מזרחית» …
export const windWord = wd => SIDE_ADJ[sect8(wd ?? 0)];
export const fromAdj = windWord; // прежнее имя
export const toSide = wd => SIDE_HE[sect8(toDeg(wd))];
export const toWord = wd => SIDE_TO[sect8(toDeg(wd))]; // «מזרחה» — куда пойдут дым и огонь
const rainText = n => (n?.pr ?? 0) >= WX_RULES.RAIN_NOW_MM ? `גשם ${nf(n.pr, 1)} מ״מ` : 'בלי גשם';
// стрелка на экране — SVG с поворотом (символ «↘» в шрифтах Windows/Rubik рисуется по-разному, в RTL путается); символ — в тексте для проверок
export const arrowSvg = wd => `<svg class="wx-arr" viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${Math.round(toDeg(wd))}deg)"><path d="M12 2.5 19.5 12.5h-5v9h-5v-9h-5Z"/></svg>`;
// компас: роза (צ жирно, ד, מז, מע) + стрелка «куда»; bearing — поворот карты (роза и стрелка поворачиваются вместе с картой)
export function compassSvg(wd, { size = 44, bearing = 0, cls = '' } = {}) {
  const has = wd != null, to = has ? Math.round(toDeg(wd)) : 0;
  return `<svg class="wc-svg ${cls}" width="${size}" height="${size}" viewBox="0 0 44 44" aria-hidden="true">
    <g class="wc-rose" transform="rotate(${Math.round(-bearing)} 22 22)"><circle class="wc-ring" cx="22" cy="22" r="19.5"/>
      <text class="wc-n" x="22" y="9.6" text-anchor="middle">צ</text><text class="wc-l" x="22" y="40.4" text-anchor="middle">ד</text>
      <text class="wc-l" x="37.6" y="24.4" text-anchor="middle">מז</text><text class="wc-l" x="6.6" y="24.4" text-anchor="middle">מע</text>
      ${has ? `<g class="wc-arr" transform="rotate(${to} 22 22)"><line x1="22" y1="33" x2="22" y2="15" stroke-width="3" stroke-linecap="round"/><path d="M16.5 17.5 22 9.8l5.5 7.7Z"/></g>` : '<text class="wc-none" x="22" y="26" text-anchor="middle">—</text>'}</g></svg>`;
}
// строка (для aria, «תמונת מצב», проверок): «רוח מערבית 24 קמ״ש · משבים 34 · 17° · בלי גשם»
export const wxLine = n => n ? `רוח ${windWord(n.wd)} ${nf(n.ws ?? 0)} קמ״ש · משבים ${nf(n.wg ?? 0)} · ${nf(n.t ?? 0)}° · ${rainText(n)}` : '';
const cmpSay = (n, W) => n ? `רוח ${windWord(n.wd)} ${nf(n.ws ?? 0)} קמ״ש, משבים ${nf(n.wg ?? 0)}${W.some(w => w.k === 'fire') ? ' — סכנת התפשטות אש' : ''}. החץ — לאן ינועו עשן ואש: ${toWord(n.wd)}` : 'רוח — אין נתונים';

