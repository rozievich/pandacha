// Prayer times. First islomapi.uz (the times mosques in Uzbekistan use, by region), and when it is
// down or the city is elsewhere, the usual astronomical calculation on this computer
// (Fajr/Isha at 15°, Hanafi Asr — close to Uzbekistan's tables, may differ by a few minutes).

const NAMES = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

export async function prayerTimes(city, lat, lon, date = new Date()) {
  const key = `prayer:${city}:${date.toDateString()}`;
  const cached = localStorage.getItem(key);
  if (cached) return JSON.parse(cached);
  let times = null, source = 'calc';
  try {
    const j = '__TAURI_INTERNALS__' in window
      ? await (await import('@tauri-apps/api/core')).invoke('islom_times', { region: city })
      : null;
    if (j) {
      const t = j.times || {};
      const list = [t.tong_saharlik, t.quyosh, t.peshin, t.asr, t.shom_iftor, t.hufton];
      if (list.every((x) => /^\d{1,2}:\d{2}$/.test(x || ''))) { times = Object.fromEntries(NAMES.map((n, i) => [n, list[i]])); source = 'islomapi'; }
    }
  } catch { /* offline or down */ }
  if (!times && lat != null && lon != null) times = calculate(date, lat, lon);
  if (!times) return null;
  const result = { times, source };
  if (source === 'islomapi') localStorage.setItem(key, JSON.stringify(result));
  return result;
}

/** Local calculation (PrayTimes-style). Returns "HH:MM" strings in this computer's time zone. */
export function calculate(date, lat, lon, { fajr = 15, isha = 15, asrFactor = 2 } = {}) {
  const tz = -date.getTimezoneOffset() / 60;
  const dr = Math.PI / 180;
  const sin = (d) => Math.sin(d * dr), cos = (d) => Math.cos(d * dr), tan = (d) => Math.tan(d * dr);
  const asin = (x) => Math.asin(x) / dr, acos = (x) => Math.acos(x) / dr, atan2 = (y, x) => Math.atan2(y, x) / dr;
  const acot = (x) => Math.atan(1 / x) / dr;
  const fix = (a, b) => { a -= b * Math.floor(a / b); return a < 0 ? a + b : a; };
  let y = date.getFullYear(), m = date.getMonth() + 1; const d = date.getDate();
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  const jDate = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5 - lon / (15 * 24);
  const sun = (jd) => {
    const D = jd - 2451545.0;
    const g = fix(357.529 + 0.98560028 * D, 360), q = fix(280.459 + 0.98564736 * D, 360);
    const L = fix(q + 1.915 * sin(g) + 0.020 * sin(2 * g), 360);
    const e = 23.439 - 0.00000036 * D;
    const RA = fix(atan2(cos(e) * sin(L), cos(L)) / 15, 24);
    return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - RA };
  };
  const midDay = (t) => fix(12 - sun(jDate + t).eqt, 24);
  const angleTime = (angle, t, ccw) => {
    const decl = sun(jDate + t).decl;
    const h = acos((-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat))) / 15;
    return midDay(t) + (ccw ? -h : h);
  };
  const asrTime = (t) => { const decl = sun(jDate + t).decl; return angleTime(-acot(asrFactor + tan(Math.abs(lat - decl))), t); };
  // two passes: the second starts from the first's answers
  let t = [5, 6, 12, 13, 18, 18].map((h) => h / 24);
  let h = [];
  for (let pass = 0; pass < 2; pass++) {
    h = [angleTime(fajr, t[0], true), angleTime(0.833, t[1], true), midDay(t[2]), asrTime(t[3]), angleTime(0.833, t[4]), angleTime(isha, t[5])];
    t = h.map((x) => x / 24);
  }
  const fmt = (x) => {
    x = fix(x + tz - lon / 15 + 1 / 120, 24);           // + rounding to the nearest minute
    const hh = Math.floor(x), mm = Math.floor((x - hh) * 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  };
  h[2] += 1 / 60;                                        // dhuhr a minute after noon
  return Object.fromEntries(NAMES.map((n, i) => [n, fmt(h[i])]));
}

/** The prayer that comes next (sunrise is not a prayer). */
export function nextPrayer(times, now = new Date()) {
  const mins = now.getHours() * 60 + now.getMinutes();
  for (const n of NAMES) {
    if (n === 'sunrise') continue;
    const [hh, mm] = times[n].split(':').map(Number);
    if (hh * 60 + mm > mins) return { name: n, at: times[n], inMin: hh * 60 + mm - mins };
  }
  const [hh, mm] = times.fajr.split(':').map(Number);
  return { name: 'fajr', at: times.fajr, inMin: 24 * 60 - mins + hh * 60 + mm, tomorrow: true };
}
