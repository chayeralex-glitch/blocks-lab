export const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  json(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } },
};
export const nf = (n, d = 0) => Number(n).toLocaleString('he-IL', { maximumFractionDigits: d, minimumFractionDigits: 0 });
export const hm = ms => new Date(ms).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jerusalem' });
export const dm = ms => new Date(ms).toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit', timeZone: 'Asia/Jerusalem' });
// «לפני 12 דק׳» / «לפני 3 שע׳» / «לפני 2 ימים»
export function agoMin(ms, now = Date.now()) {
  const m = Math.max(0, Math.round((now - ms) / 60e3));
  if (m < 1) return 'עכשיו';
  if (m < 60) return m === 1 ? 'לפני דקה' : `לפני ${m} דק׳`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? 'לפני שעה' : `לפני ${h} שע׳`;
  const d = Math.round(h / 24); return d === 1 ? 'אתמול' : `לפני ${d} ימים`;
}
// fetch с тайм-аутом (4 с по заданию): AbortController; ответ не ok — ошибка с кодом
export async function fetchT(url, ms = 4000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(url, { cache: 'no-store', signal: ac.signal }); if (!r.ok && r.status !== 204) throw new Error('HTTP ' + r.status); return r; }
  finally { clearTimeout(t); }
}
// расстояние (км) и азимут (° от севера) от a к b; [lon, lat]
export function distKm(a, b) {
  const R = 6371, r = Math.PI / 180, dLa = (b[1] - a[1]) * r, dLo = (b[0] - a[0]) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function bearing(a, b) {
  const r = Math.PI / 180, y = Math.sin((b[0] - a[0]) * r) * Math.cos(b[1] * r),
    x = Math.cos(a[1] * r) * Math.sin(b[1] * r) - Math.sin(a[1] * r) * Math.cos(b[1] * r) * Math.cos((b[0] - a[0]) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}
// 8 сторон света: стрелка «куда» и слово «откуда/где»
export const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
export const SIDE_HE = ['צפון', 'צפון־מזרח', 'מזרח', 'דרום־מזרח', 'דרום', 'דרום־מערב', 'מערב', 'צפון־מערב'];
export const SIDE_ADJ = ['צפונית', 'צפון־מזרחית', 'מזרחית', 'דרום־מזרחית', 'דרומית', 'דרום־מערבית', 'מערבית', 'צפון־מערבית'];
// v23.11.3: «куда» словом — «החץ — לאן ינועו עשן ואש: מזרחה»
export const SIDE_TO = ['צפונה', 'צפון־מזרחה', 'מזרחה', 'דרום־מזרחה', 'דרומה', 'דרום־מערבה', 'מערבה', 'צפון־מערבה'];
export const sect8 = deg => Math.round(((deg % 360) + 360) % 360 / 45) % 8;
// круг радиусом km вокруг [lon, lat] (для колец расстояния)
export function circleKm(c, km, n = 72) {
  const out = [], r = Math.PI / 180, d = km / 6371, la = c[1] * r, lo = c[0] * r;
  for (let i = 0; i <= n; i++) { const b = i / n * 2 * Math.PI;
    const la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
    const lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
    out.push([lo2 / r, la2 / r]); }
  return out;
}
// опрос: раз в ms, вкладка скрыта — не опрашивать (вернулась — сразу, если пора), сеть вернулась — сразу
export function poller(fn, ms) {
  let last = 0, t = 0, busy = false;
  const due = () => Date.now() - last >= ms - 1000;
  async function run(force = false) {
