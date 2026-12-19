// The "day" part of the island: weather, prayer times with a 10-minute reminder, the next
// calendar events with a reminder, and the focus timer (with nudges when a distracting app opens).
import { prayerTimes, nextPrayer } from './prayer.js';

const T = {
  uz: {
    prayers: { fajr: 'Bomdod', sunrise: 'Quyosh', dhuhr: 'Peshin', asr: 'Asr', maghrib: 'Shom', isha: 'Xufton' },
    left: (m) => (m >= 60 ? `${Math.floor(m / 60)} soat ${m % 60} daq qoldi` : `${m} daqiqa qoldi`),
    prayerSoon: (n, at) => `${n} namoziga 10 daqiqa qoldi (${at}) 🕌`,
    eventSoon: (t, at) => `10 daqiqadan keyin: ${t} (${at}) 📅`,
    eventNow: (t) => `Boshlandi: ${t} 📅`,
    noEvents: 'Bugun boshqa uchrashuv yo‘q',
    tomorrow: 'ertaga',
    allDay: 'kun bo‘yi',
    focus: 'Fokus', stop: 'To‘xtatish',
    focusStart: (m) => `Fokus boshlandi: ${m} daqiqa. Hech kim yaqinlashmaydi!`,
    focusEnd: (m, d) => `Barakalla! ${m} daqiqa fokus tugadi${d ? ` (${d} marta chalg‘idingiz)` : ''}. Endi 5 daqiqa dam oling ☕`,
    focusStopped: 'Fokus to‘xtatildi. Mayli, keyinroq davom etamiz.',
    distracted: (app) => [`${app}? Hozir fokus vaqti-ku! 👀`, `Hey, ${app} kutib turadi. Ishga qayting!`, `Fokusdamiz! ${app}ni keyin ko‘ramiz 😉`],
    weather: {
      0: 'Ochiq', 1: 'Asosan ochiq', 2: 'Bulutli', 3: 'Bulutli', 45: 'Tuman', 48: 'Tuman', 51: 'Mayda yomg‘ir', 53: 'Mayda yomg‘ir', 55: 'Yomg‘ir',
      61: 'Yomg‘ir', 63: 'Yomg‘ir', 65: 'Kuchli yomg‘ir', 71: 'Qor', 73: 'Qor', 75: 'Kuchli qor', 80: 'Jala', 81: 'Jala', 82: 'Kuchli jala', 95: 'Momaqaldiroq',
    },
  },
  ru: {
    prayers: { fajr: 'Фаджр', sunrise: 'Восход', dhuhr: 'Зухр', asr: 'Аср', maghrib: 'Магриб', isha: 'Иша' },
    left: (m) => (m >= 60 ? `через ${Math.floor(m / 60)} ч ${m % 60} мин` : `через ${m} мин`),
    prayerSoon: (n, at) => `До намаза ${n} 10 минут (${at}) 🕌`,
    eventSoon: (t, at) => `Через 10 минут: ${t} (${at}) 📅`,
    eventNow: (t) => `Началось: ${t} 📅`,
    noEvents: 'Сегодня встреч больше нет', tomorrow: 'завтра', allDay: 'весь день',
    focus: 'Фокус', stop: 'Стоп',
    focusStart: (m) => `Фокус: ${m} минут. Никто не мешает!`,
    focusEnd: (m, d) => `Молодец! ${m} минут фокуса${d ? ` (отвлеклись ${d} раз)` : ''}. Теперь 5 минут отдыха ☕`,
    focusStopped: 'Фокус остановлен.',
    distracted: (app) => [`${app}? Сейчас же фокус! 👀`, `${app} подождёт. Возвращайтесь к работе!`],
    weather: { 0: 'Ясно', 1: 'Ясно', 2: 'Облачно', 3: 'Пасмурно', 45: 'Туман', 48: 'Туман', 51: 'Морось', 61: 'Дождь', 63: 'Дождь', 65: 'Ливень', 71: 'Снег', 73: 'Снег', 75: 'Снегопад', 80: 'Ливень', 95: 'Гроза' },
  },
  en: {
    prayers: { fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' },
    left: (m) => (m >= 60 ? `in ${Math.floor(m / 60)}h ${m % 60}m` : `in ${m} min`),
    prayerSoon: (n, at) => `${n} in 10 minutes (${at}) 🕌`,
    eventSoon: (t, at) => `In 10 minutes: ${t} (${at}) 📅`,
    eventNow: (t) => `Starting now: ${t} 📅`,
    noEvents: 'No more events today', tomorrow: 'tomorrow', allDay: 'all day',
    focus: 'Focus', stop: 'Stop',
    focusStart: (m) => `Focus: ${m} minutes. Nobody gets near you!`,
    focusEnd: (m, d) => `Well done! ${m} minutes of focus${d ? ` (${d} distractions)` : ''}. Take a 5-minute break ☕`,
    focusStopped: 'Focus stopped.',
    distracted: (app) => [`${app}? It's focus time! 👀`, `${app} can wait. Back to work!`],
    weather: { 0: 'Clear', 1: 'Mostly clear', 2: 'Cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Fog', 51: 'Drizzle', 61: 'Rain', 63: 'Rain', 65: 'Heavy rain', 71: 'Snow', 73: 'Snow', 75: 'Heavy snow', 80: 'Showers', 95: 'Thunderstorm' },
  },
};
const ICON = (code, night) => code <= 1 ? (night ? '🌙' : '☀️') : code <= 3 ? '⛅' : code <= 48 ? '🌫️' : code <= 67 || (code >= 80 && code <= 82) ? '🌧️' : code <= 77 || code === 85 || code === 86 ? '❄️' : '⛈️';
const DISTRACTING = /youtube|instagram|tiktok|telegram|facebook|twitter|x\.com|netflix|twitch|reddit|vk\.com|steam|discord/i;

const pad = (n) => String(n).padStart(2, '0');
const hm = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

// line icons (currentColor), used instead of emoji
const UI_ICON = {
  focus: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>',
  stop: '<svg class="ico" viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="6.5" width="11" height="11" rx="2.5"/></svg>',
};

export function createDay({ $, api, say, getSettings }) {
  let t = T.uz;
  let place = null;          // { city, lat, lon }
  let prayers = null;        // { times, source }
  let weather = null;        // { temp, code, max, min, night }
  let events = [];
  const reminded = new Set();
  let focus = null;          // { until, minutes, distractions, lastNudge }

  async function locate(city) {
    const key = `geo:${city}`;
    const cached = localStorage.getItem(key);
    if (cached) return JSON.parse(cached);
    const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`, { signal: AbortSignal.timeout(15000) });
    const j = await r.json();
    const g = j.results?.[0];
    if (!g) return null;
    const p = { city, lat: g.latitude, lon: g.longitude };
    localStorage.setItem(key, JSON.stringify(p));
    return p;
  }

  async function refreshPlace() {
    const city = (getSettings().city || 'Toshkent').trim();
    if (place?.city !== city) { place = await locate(city).catch(() => null) || { city, lat: null, lon: null }; prayers = null; }
  }
  async function refreshPrayers() {
    if (getSettings().prayer === false) { prayers = null; render(); return; }
    await refreshPlace();
    prayers = await prayerTimes(place.city, place.lat, place.lon).catch(() => null);
    render();
  }
  async function refreshWeather() {
    if (getSettings().weather === false) { weather = null; api.tell?.('weather', null); render(); return; }
    await refreshPlace();
    if (place.lat == null) return;
    try {
      const q = new URLSearchParams({ latitude: place.lat, longitude: place.lon, current: 'temperature_2m,weather_code,is_day', daily: 'temperature_2m_max,temperature_2m_min', timezone: 'auto', forecast_days: '1' });
      const j = await (await fetch(`https://api.open-meteo.com/v1/forecast?${q}`, { signal: AbortSignal.timeout(15000) })).json();
      weather = { temp: Math.round(j.current.temperature_2m), code: j.current.weather_code, night: !j.current.is_day, max: Math.round(j.daily.temperature_2m_max[0]), min: Math.round(j.daily.temperature_2m_min[0]) };
    } catch { /* offline */ }
    tellWeather();
    render();
  }
  // the pet dresses for the weather
  function tellWeather() { if (weather && api.tell) api.tell('weather', { temp: weather.temp, code: weather.code, night: weather.night }); }
  async function refreshEvents() {
    events = await api.events().catch(() => events);
    render();
  }

  function weatherText(code) {
    const w = t.weather;
    let k = code; while (k > 0 && !(k in w)) k--;
    return w[k] || '';
  }

  // ---------- focus
  function startFocus() {
    const minutes = Math.max(5, Math.min(180, +getSettings().focus_minutes || 25));
    focus = { until: Date.now() + minutes * 60_000, minutes, distractions: 0, lastNudge: 0 };
    say(t.focusStart(minutes), { focus: true });
    render();
  }
  function stopFocus(done) {
    if (!focus) return;
    const f = focus; focus = null;
    say(done ? t.focusEnd(f.minutes, f.distractions) : t.focusStopped, { focus: false, mood: done ? 'happy' : 'neutral' });
    render();
  }
  $('focus').addEventListener('click', () => (focus ? stopFocus(false) : startFocus()));
  async function checkDistraction() {
    if (!focus) return;
    const f = await api.frontApp().catch(() => null);
    if (!f) return;
    const hay = `${f.app} ${f.title}`;
    const m = hay.match(DISTRACTING);
    if (m && Date.now() - focus.lastNudge > 90_000) {
      focus.lastNudge = Date.now();
      focus.distractions++;
      const name = m[0].replace(/\.com$/, '');
      const lines = t.distracted(name.charAt(0).toUpperCase() + name.slice(1));
      say(lines[Math.floor(Math.random() * lines.length)], { mood: 'angry' });
    }
  }

  // ---------- reminders (checked every 20 s)
  function remind() {
    const now = Date.now();
    if (focus && now >= focus.until) stopFocus(true);
    if (getSettings().prayer !== false && getSettings().prayer_remind !== false && prayers) {
      const n = nextPrayer(prayers.times);
      const k = `p:${new Date().toDateString()}:${n.name}`;
      if (n.inMin <= 10 && n.inMin >= 8 && !reminded.has(k)) { reminded.add(k); say(t.prayerSoon(t.prayers[n.name], n.at)); }
    }
    for (const e of events) {
      if (e.all_day) continue;
      const k = `e:${e.start}:${e.title}`;
      const left = (e.start - now) / 60_000;
      if (left <= 10 && left > 8 && !reminded.has(k)) { reminded.add(k); say(t.eventSoon(e.title, hm(e.start))); }
      if (left <= 0 && left > -1.5 && !reminded.has(k + ':now')) { reminded.add(k + ':now'); say(t.eventNow(e.title)); }
    }
    render();
  }

  // ---------- drawing
  function render() {
    const s = getSettings();
    // weather
    $('weather').hidden = s.weather === false;
    $('weather').textContent = weather ? `${ICON(weather.code, weather.night)} ${weather.temp}° ${weatherText(weather.code)} · ${weather.max}°/${weather.min}°` : place?.city || '';
    $('weather').title = place?.city || '';
    // prayers
    const box = $('prayers');
    if (prayers && s.prayer !== false) {
      const n = nextPrayer(prayers.times);
      $('next-prayer').textContent = `🕌 ${t.prayers[n.name]} ${n.at} · ${t.left(n.inMin)}`;
      box.innerHTML = Object.entries(prayers.times).map(([k, v]) => `<span class="${k === n.name && !n.tomorrow ? 'now' : ''}"><b>${t.prayers[k]}</b>${v}</span>`).join('');
      box.hidden = false;
      box.title = prayers.source === 'islomapi' ? 'islomapi.uz' : '≈';
    } else { $('next-prayer').textContent = ''; box.hidden = true; }
    // events
    const now = Date.now();
    const upcoming = events.filter((e) => e.end > now).slice(0, 3);
    const today = new Date().toDateString();
    $('events').hidden = !s.calendar_url;
    $('events').innerHTML = upcoming.length
      ? upcoming.map((e) => {
          const when = e.all_day ? t.allDay : hm(e.start);
          const day = new Date(e.start).toDateString() === today ? '' : ` · ${t.tomorrow}`;
          const live = e.start <= now ? ' live' : '';
          return `<div class="ev${live}"><span class="ev-time">${when}${day}</span><span class="ev-title"></span></div>`;
        }).join('')
      : `<div class="ev empty">${t.noEvents}</div>`;
    [...$('events').querySelectorAll('.ev-title')].forEach((el, i) => { el.textContent = upcoming[i].title; });   // titles as text, never HTML
    // focus
    const btn = $('focus');
    if (focus) {
      const left = Math.max(0, focus.until - now);
      const clock = `${Math.floor(left / 60000)}:${pad(Math.floor((left % 60000) / 1000))}`;
      btn.innerHTML = `${UI_ICON.stop}<span>${clock}</span>`; btn.classList.add('on'); btn.title = t.stop;
      $('mini-focus').innerHTML = `${UI_ICON.focus}<span>${clock}</span>`; $('mini-focus').hidden = false;
    } else {
      btn.innerHTML = `${UI_ICON.focus}<span>${t.focus} ${Math.round(+s.focus_minutes || 25)}</span>`; btn.classList.remove('on'); btn.title = '';
      $('mini-focus').hidden = true;
    }
  }

  return {
    setLanguage(lang) { t = T[lang] || T.uz; render(); },
    settingsChanged() { place = null; refreshPrayers(); refreshWeather(); refreshEvents(); },
    get focusing() { return !!focus; },
    start() {
      refreshPrayers(); refreshWeather(); refreshEvents();
      setInterval(refreshWeather, 20 * 60_000);
      setInterval(tellWeather, 60_000);
      setInterval(refreshEvents, 5 * 60_000);
      setInterval(() => { if (new Date().getHours() === 0) refreshPrayers(); }, 30 * 60_000);
      setInterval(remind, 20_000);
      setInterval(checkDistraction, 15_000);
      setInterval(() => { if (focus) render(); }, 1000);
    },
  };
}
