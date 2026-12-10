// Weather block – core logic (ES module, no external deps)
// Implements API described in blocks/weather/BLOCK.md

// Default configuration
export const DEFAULT_RULES = {
  FIRE_GUST: 40,
  HOT_T: 30,
  DRY_RH: 25,
  RAIN_NOW_MM: 0.1,
  RAIN_MM: 0.2,
  RAIN_H: 3,
  COLD_T: 8,
};
export const DEFAULT_POLL_MS = 10 * 60 * 1000; // 10 min
export const DEFAULT_STORAGE_KEY = 'blk-wx';

// All interface words (Hebrew) in one place; config.text overrides via texts()
export const TEXT = {
  wind: 'רוח',
  gusts: 'משבים',
  kmh: 'קמ״ש',
  noRain: 'בלי גשם',
  rain: 'גשם',
  mm: 'מ״מ',
  deg: '°',
  arrowTo: 'החץ — לאן ינועו עשן ואש',
  pointsNow: 'בנקודות — עכשיו',
  noWarnings: '✓ אין אזהרות',
  noWarningNow: '⚠ אין אזהרה כרגע',
  updatedBefore: 'עודכן לפני',
  min: 'דק׳',
  noData: '🌬️ אין נתוני מזג אוויר',
  hour: 'שעה',
};

// Merge default words with config.text (project may replace any word)
export function texts(config) {
  return { ...TEXT, ...(config?.text || {}) };
}

// Helper: number safe
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Build Open-Meteo URL
export function wxUrl(base, pts) {
  const lat = pts.map(p => p.lat).join(',');
  const lon = pts.map(p => p.lon).join(',');
  const vars = 'temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day';
  return `${base}/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=${vars}&hourly=${vars},precipitation_probability&forecast_hours=13&timezone=Asia%2FJerusalem&timeformat=unixtime&wind_speed_unit=kmh`;
}

// Parse response – returns array of points {id, cur, hours}
export function parseWx(j, pts) {
  const arr = Array.isArray(j) ? j : [j];
  return arr.map((o, i) => {
    const c = o?.current || {};
    const h = o?.hourly || {};
    const tt = Array.isArray(h.time) ? h.time : [];
    const rec = (src, k) => ({
      at: (k == null ? +src.time : +tt[k]) * 1000,
      t: num(k == null ? src.temperature_2m : h.temperature_2m?.[k]),
      rh: num(k == null ? src.relative_humidity_2m : h.relative_humidity_2m?.[k]),
      pr: num(k == null ? src.precipitation : h.precipitation?.[k]) ?? 0,
      pp: k == null ? null : num(h.precipitation_probability?.[k]),
      ws: num(k == null ? src.wind_speed_10m : h.wind_speed_10m?.[k]),
      wd: num(k == null ? src.wind_direction_10m : h.wind_direction_10m?.[k]),
      wg: num(k == null ? src.wind_gusts_10m : h.wind_gusts_10m?.[k]),
      day: (k == null ? src.is_day : h.is_day?.[k]) === 0 ? 0 : 1,
    });
    return {
      id: pts[i]?.id ?? i,
      cur: c.time ? rec(c) : null,
      hours: tt.map((_, k) => rec(null, k)).filter(x => x.at > 0),
    };
  }).filter(p => p.cur || p.hours.length);
}

// Determine "now" value for a point
export const WX_OLD_MS = 60 * 60 * 1000; // 1 hour
export function nowOf(p, now = Date.now()) {
  if (!p) return null;
  if (p.cur && now - p.cur.at <= WX_OLD_MS) return { ...p.cur, fc: false };
  const h = p.hours.filter(x => x.at <= now + 30 * 60 * 1000).pop() || null;
  if (h && now - h.at <= WX_OLD_MS) return { ...h, fc: true };
  return p.cur ? { ...p.cur, fc: false, old: true } : h ? { ...h, fc: true, old: true } : null;
}

// Helper: ahead window
const ahead = (p, now, hrs) => p.hours.filter(x => x.at > now - 30 * 60 * 1000 && x.at <= now + hrs * 3600 * 1000);

// Warnings per point
export function wxWarnings(p, now = Date.now(), R = DEFAULT_RULES) {
  const n = nowOf(p, now);
  const out = [];
  if (!n) return out;
  const next3 = ahead(p, now, R.RAIN_H);
  const next12 = ahead(p, now, 12);
  const gMax = Math.max(n.wg ?? 0, ...next3.map(x => x.wg ?? 0));
  const hot = (n.t ?? -99) >= R.HOT_T && (n.rh ?? 100) <= R.DRY_RH;
  if ((n.wg ?? 0) >= R.FIRE_GUST) out.push({ k: 'fire', why: `משבים ${n.wg} קמ״ש עכשיו` });
  else if (gMax >= R.FIRE_GUST) {
    const h = next3.find(x => (x.wg ?? 0) >= R.FIRE_GUST);
    out.push({ k: 'fire', why: `משבים עד ${gMax} קמ״ש${h ? ` בשעה ${new Date(h.at).toLocaleTimeString('he-IL')}` : ''}` });
  } else if (hot) {
    out.push({ k: 'fire', why: `חם ויבש: ${n.t}°, לחות ${n.rh}%` });
  }
  const rainNow = (n.pr ?? 0) >= R.RAIN_NOW_MM;
  const rh = next3.find(x => x.at > now && (x.pr ?? 0) >= R.RAIN_MM);
  if (rainNow) out.push({ k: 'rain', why: `יורד עכשיו: ${n.pr} מ״מ בשעה` });
  else if (rh) out.push({ k: 'rain', why: `צפוי בשעה ${new Date(rh.at).toLocaleTimeString('he-IL')}: ${rh.pr} מ״מ${rh.pp != null ? ` (${rh.pp}%)` : ''}` });
  const night = [...(n.day === 0 ? [n] : []), ...next12.filter(x => x.day === 0)].filter(x => x.t != null);
  if (night.length) {
    const m = night.reduce((a, b) => (b.t < a.t ? b : a));
    if (m.t <= R.COLD_T) out.push({ k: 'cold', why: `עד ${m.t}° בלילה${m.at > now ? ` (${new Date(m.at).toLocaleTimeString('he-IL')})` : ''}` });
  }
  return out;
}

// Wind direction helpers – 8 sectors
export const SIDE_ADJ = ['צפונית', 'צפון־מזרחית', 'מזרחית', 'דרום־מזרחית', 'דרומית', 'דרום־מערבית', 'מערבית', 'צפון־מערבית'];
export const SIDE_TO = ['צפונה', 'צפון־מזרחה', 'מזרחה', 'דרום־מזרחה', 'דרומה', 'דרום־מערבה', 'מערבה', 'צפון־מערבה'];
export const sect8 = deg => Math.round(((deg % 360) + 360) % 360 / 45) % 8;
export function windWord(wd) { return SIDE_ADJ[sect8(wd ?? 0)]; }
export function toWord(wd) { return SIDE_TO[sect8(((wd ?? 0) + 180) % 360)]; }

// Rain text for line
function rainText(n, T = TEXT) {
  return (n?.pr ?? 0) >= DEFAULT_RULES.RAIN_NOW_MM ? `${T.rain} ${n.pr} ${T.mm}` : T.noRain;
}

// Main line string
export function wxLine(n, T = TEXT) {
  if (!n) return '';
  return `${T.wind} ${windWord(n.wd)} ${n.ws ?? 0} ${T.kmh} · ${T.gusts} ${n.wg ?? 0} · ${n.t ?? 0}${T.deg} · ${rainText(n, T)}`;
}

// Escape HTML special characters
export function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// HTML line button with warning tags
export function lineHtml(n, warnings = [], T = TEXT) {
  if (!n) return `<button type="button" class="blk-wx-line" disabled>${esc(T.noData)}</button>`;
  const tags = warnings.map(w => `<span class="blk-wx-tag blk-wx-tag-${esc(w.k)}">${esc(w.why)}</span>`).join('');
  return `<button type="button" class="blk-wx-line"><span class="blk-wx-txt">${esc(wxLine(n, T))}</span>${tags}</button>`;
}

// Кэш устарел: «обновлено N минут назад»
export function oldHtml(minutes, T = TEXT) {
  return `<span class="blk-wx-old">${esc(T.updatedBefore)} ${esc(minutes)} ${esc(T.min)}</span>`;
}

// Compass: rose (צ top, מ right, ד bottom, מע left) + arrow "where wind goes" = wd + 180°
// fire: true — arrow and frame turn red and show "!" (fire-spread danger)
export function compassSvg(wd, { size = 72, fire = false } = {}) {
  const has = wd != null;
  const to = has ? Math.round((((wd ?? 0) + 180) % 360 + 360) % 360) : 0;
  const col = fire ? '#b91c1c' : 'currentColor';
  const frame = fire ? 3 : 2;
  const arrow = has
    ? `<g transform="rotate(${to} 36 36)" stroke="${col}" fill="${col}">` +
      `<line x1="36" y1="56" x2="36" y2="22" stroke-width="3.5" stroke-linecap="round"/>` +
      `<path d="M29 28 36 18l7 10Z" stroke="none"/></g>`
    : '';
  const bang = fire ? `<text x="58" y="18" text-anchor="middle" font-size="18" font-weight="700" fill="#b91c1c">!</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 72 72" class="blk-wx-compass" aria-hidden="true">` +
    `<circle cx="36" cy="36" r="32" fill="none" stroke="${col}" stroke-width="${frame}"/>` +
    `<text x="36" y="15" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">צ</text>` +
    `<text x="66" y="40" text-anchor="middle" font-size="12" fill="currentColor">מ</text>` +
    `<text x="36" y="66" text-anchor="middle" font-size="12" fill="currentColor">ד</text>` +
    `<text x="9" y="40" text-anchor="middle" font-size="12" fill="currentColor">מע</text>` +
    arrow + bang + `</svg>`;
}

// Dialog body: compass, wind/to lines, 12-hour table, other points, footer warning
export function dialogHtml(parsed, now = Date.now(), T = TEXT) {
  const p = parsed?.[0];
  if (!p) return `<div class="blk-wx-dlg-body"></div>`;
  const n = nowOf(p, now);
  const warnings = wxWarnings(p, now);
  const fire = warnings.some(w => w.k === 'fire');
  const head = `<tr><th>${esc(T.hour)}</th><th>${esc(T.wind)}</th><th>${esc(T.gusts)}</th><th>${esc(T.rain)}</th><th>${esc(T.deg)}</th></tr>`;
  const rows = p.hours.slice(0, 12).map(h => {
    const time = new Date(h.at).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
    return `<tr><td>${esc(time)}</td><td>${esc(h.ws ?? 0)}</td><td>${esc(h.wg ?? 0)}</td><td>${esc(h.pr ?? 0)}</td><td>${esc(h.t ?? 0)}</td></tr>`;
  }).join('');
  const others = parsed.slice(1).map(q => esc(wxLine(nowOf(q, now), T))).join('<br>');
  const pts = others ? `<p class="blk-wx-pts">${esc(T.pointsNow)}<br>${others}</p>` : '';
  const foot = warnings.length ? esc(warnings[0].why) : esc(T.noWarnings);
  return `<div class="blk-wx-dlg-body">` +
    compassSvg(n?.wd, { size: 72, fire }) +
    `<p class="blk-wx-wind">${esc(`${T.wind} ${windWord(n?.wd)} · ${n?.ws} ${T.kmh}`)}</p>` +
    `<p class="blk-wx-to">${esc(`${T.arrowTo}: ${toWord(n?.wd)}`)}</p>` +
    `<table class="blk-wx-hours">${head}${rows}</table>` +
    pts +
    `<p class="blk-wx-foot">${foot}</p>` +
    `</div>`;
}

// Minimal initWeather – fetches data and stores in localStorage, dispatches event "blk-wx"
export async function initWeather(el, config = {}, dataFetcher = null) {
  const base = config.base || 'https://api.open-meteo.com';
  const points = config.points || [];
  const storageKey = config.storageKey || DEFAULT_STORAGE_KEY;
  const T = texts(config);
  const pollMs = config.pollMs ?? DEFAULT_POLL_MS;
  const fetchFn = dataFetcher || ((url, opts) => fetch(url, opts).then(r => r.json()));
  const url = wxUrl(base, points);
  let nowVals = [];
  let parsedAll = [];

  // Одна загрузка: первая и все последующие идут этим же путём
  async function load() {
    let raw;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4000);
      try {
        raw = await fetchFn(url, { signal: ctrl.signal });
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Ошибка или тайм-аут: показываем сохранённое, если есть
      let cached = null;
      try {
        const s = localStorage.getItem(storageKey);
        if (s) cached = JSON.parse(s);
      } catch {}
      if (cached && cached.raw) {
        const parsed = parseWx(cached.raw, points);
        nowVals = parsed.map(p => nowOf(p));
        parsedAll = parsed;
        const minutes = Math.round((Date.now() - cached.now) / 60000);
        if ('innerHTML' in el) el.innerHTML = lineHtml(nowVals[0], wxWarnings(parsed[0]), T) + oldHtml(minutes, T);
        return;
      }
      nowVals = [];
      parsedAll = [];
      if ('innerHTML' in el) el.innerHTML = lineHtml(null, [], T);
      return;
    }
    const parsed = parseWx(raw, points);
    nowVals = parsed.map(p => nowOf(p));
    parsedAll = parsed;
    if ('innerHTML' in el) el.innerHTML = lineHtml(nowVals[0], wxWarnings(parsed[0]), T);
    // Окно с подробностями: диалог создаём после записи строки, один раз
    if (typeof el.querySelector === 'function') {
      const line = el.querySelector('.blk-wx-line');
      let dlg = el.querySelector('.blk-wx-dlg');
      if (!dlg) {
        dlg = document.createElement('dialog');
        dlg.className = 'blk-wx-dlg';
        dlg.innerHTML = `<button type="button" class="blk-wx-x" aria-label="סגור">✕</button>` + dialogHtml(parsed);
        el.appendChild(dlg);
        const x = dlg.querySelector('.blk-wx-x');
        if (x && typeof x.addEventListener === 'function') x.addEventListener('click', () => dlg.close());
      }
      if (line && typeof line.addEventListener === 'function') {
        line.addEventListener('click', () => dlg.showModal());
      }
    }
    // store raw for later
    try { localStorage.setItem(storageKey, JSON.stringify({ raw, now: Date.now() })); } catch {}
    const event = new CustomEvent('blk-wx', { detail: { now: nowVals, warnings: parsed.map(p => wxWarnings(p)) } });
    el.dispatchEvent(event);
  }

  await load();

  let pollId = null;
  if (typeof setInterval === 'function') {
    pollId = setInterval(() => {
      if (globalThis.document?.hidden) return; // вкладка скрыта — пропускаем раз
      load();
    }, pollMs);
    if (pollId && typeof pollId.unref === 'function') pollId.unref();
  }
  const onOnline = () => { load(); };
  if (typeof globalThis.addEventListener === 'function') globalThis.addEventListener('online', onOnline);

  return {
    now() { return nowVals; },
    warnings() { return parsedAll.map(p => wxWarnings(p)); },
    async refresh() { return await initWeather(el, config, dataFetcher); },
    destroy() {
      if (pollId != null && typeof clearInterval === 'function') clearInterval(pollId);
      if (typeof globalThis.removeEventListener === 'function') globalThis.removeEventListener('online', onOnline);
      el.innerHTML = '';
    },
  };
}
