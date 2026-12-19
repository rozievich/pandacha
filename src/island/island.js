// The island: a black pill hanging from the top of the screen, like NotchIsland's notch.
// Collapsed it shows the time and music bars (or the battery); under the cursor it opens into
// a clock, battery, the playing song with controls, and its lyrics (from LRCLIB).
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow, cursorPosition } from '@tauri-apps/api/window';
import { emit } from '@tauri-apps/api/event';
import { createDay } from './day.js';
import './island.css';

const isTauri = '__TAURI_INTERNALS__' in window;
// a blocked request or script shows up in the app's log (stderr), not silently
addEventListener('securitypolicyviolation', (e) => { if (isTauri) invoke('dev_log', { msg: `CSP island: ${e.violatedDirective} ${e.blockedURI}` }).catch(() => {}); });
const $ = (id) => document.getElementById(id);
const island = $('island');

const TEXT = {
  uz: {
    days: ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'],
    months: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
    nothing: 'Hech narsa chalinmayapti — Spotify, Yandex Music yoki boshqa pleyerda qo‘shiq qo‘ying',
    noLyrics: 'Bu qo‘shiq matni topilmadi', searching: 'Matn qidirilmoqda…',
  },
  ru: {
    days: ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'],
    months: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
    nothing: 'Ничего не играет', noLyrics: 'Текст песни не найден', searching: 'Ищу текст…',
  },
  en: {
    days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    nothing: 'Nothing is playing', noLyrics: 'No lyrics found for this song', searching: 'Looking for lyrics…',
  },
};

let settings = { language: 'uz', lyrics: true, seconds: false };
let t = TEXT.uz;
let media = null;          // last now-playing, with .at = when it was read (ms)
let battery = null;
let expanded = false;

// ---------- data from the app (or fake data in a plain browser preview)
const api = isTauri
  ? {
      settings: () => invoke('get_settings'),
      battery: () => invoke('battery'),
      nowPlaying: () => invoke('now_playing'),
      control: (action) => invoke('media_control', { action }),
      level: () => invoke('audio_level'),
      events: () => invoke('calendar_events'),
      frontApp: () => invoke('front_app'),
      week: () => invoke('usage_week'),
      tell: (name, data) => emit(name, data).catch(() => {}),
    }
  : {
      settings: async () => {
        const q = new URLSearchParams(location.search);   // preview: ?music&prayer=0&weather=0
        return { ...settings, calendar_url: q.has('music') ? 'demo' : '', focus_minutes: 25, prayer: q.get('prayer') !== '0', weather: q.get('weather') !== '0' };
      },
      battery: async () => ({ percent: 76, charging: false }),
      nowPlaying: async () => (new URLSearchParams(location.search).has('music')
        ? { app: 'Spotify', title: 'Bohemian Rhapsody', artist: 'Queen', album: 'A Night at the Opera', playing: true,
            position: (performance.now() / 1000 + 50) % 354, duration: 354, cover: null }
        : null),
      control: async () => {},
      level: async () => null,
      events: async () => (new URLSearchParams(location.search).has('music') ? [
        { title: 'Jamoa bilan uchrashuv', start: Date.now() + 25 * 60_000, end: Date.now() + 55 * 60_000, all_day: false },
        { title: 'Dizayn ko‘rib chiqish', start: Date.now() + 26 * 3600_000, end: Date.now() + 27 * 3600_000, all_day: false },
      ] : []),
      frontApp: async () => null,
      week: async () => {                                           // preview data
        const d = new Date(), iso = (x) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
        const days = [5.2, 7.1, 0, 6.4, 8.3, 3.1, 4.6].map((h, i) => { const x = new Date(d); x.setDate(d.getDate() - 6 + i); return [iso(x), Math.round(h * 3600)]; }).filter((x) => x[1]);
        return { today: iso(d), days, apps: [['Google Chrome', 61200], ['Visual Studio Code', 43200], ['Telegram', 9800], ['Figma', 7300], ['Terminal', 3600]] };
      },
    };

// ---------- the pet speaks for the island (reminders, focus)
function sayViaPet(text, extra = {}) {
  if (isTauri) emit('pet-say', { text, ...extra }).catch(() => {});
  else console.log('[pet]', text, extra);
}
const day = createDay({ $, api, say: sayViaPet, getSettings: () => settings });

// ---------- the pet's visits (it flies in, peeks out, the island shakes, it parachutes down)
const PEEK = { blob: ['#2f9bff', '#eaf6ff'], spark: ['#ff8a1a', '#2b1206'], ghost: ['#eef0ff', '#1d1830'] };
function islandAnim(cls) {
  island.classList.remove('bump', 'shake');
  void island.offsetWidth;
  island.classList.add(cls);
  setTimeout(() => island.classList.remove(cls), 700);
}
function puffDust() {
  const d = $('dust');
  for (let i = 0; i < 9; i++) {
    const b = document.createElement('b');
    b.style.setProperty('--dx', `${(Math.random() - 0.5) * 140}px`);
    b.style.setProperty('--dy', `${10 + Math.random() * 30}px`);
    b.style.left = `${(Math.random() - 0.5) * 60}px`;
    d.appendChild(b);
    setTimeout(() => b.remove(), 900);
  }
}
function petFx({ kind, character, offended, text }) {
  const peek = $('peek');
  const [c, eye] = PEEK[character] || PEEK.blob;
  peek.style.setProperty('--peek', c);
  peek.style.setProperty('--peek-eye', eye);
  if (kind === 'open') islandAnim('bump');
  if (kind === 'peek') { peek.hidden = false; peek.classList.toggle('offended', !!offended); }
  if (kind === 'say' && text) toast(text);
  if (kind === 'shake') islandAnim('shake');
  if (kind === 'drop') { peek.hidden = true; islandAnim('bump'); puffDust(); }
}
$('peek').addEventListener('click', () => { if (isTauri) emit('pet-out', {}).catch(() => {}); else petFx({ kind: 'drop' }); });
if (isTauri) listen('island-fx', (e) => petFx(e.payload || {}));

// ---------- the pet row in the expanded island (like NotchIsland's Bulutcha tab)
const PET_TEXT = {
  uz: { names: { blob: 'Bulutcha', spark: 'Uchqun', ghost: 'Arvohcha' }, desk: 'Ekranda yuribdi', island: 'Orolchada dam olyapti',
    travel: 'Yo‘lda…', hurt: (s) => `Xafa — ${s}dan keyin chaqiring`, angry: (s) => `Jahli chiqqan — ${s}dan keyin chaqiring`, call: 'Chaqirish', hide: 'Yashirish', hungry: 'Qorni och — ovqat bering', feed: 'Ovqat',
    week: 'Shu hafta', total: 'jami', noStats: 'Hali ma’lumot yo‘q — bir oz ishlaganingizdan keyin chiqadi', wd: ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'], h: 'soat', m: 'daq' },
  ru: { names: { blob: 'Облачко', spark: 'Искорка', ghost: 'Призрачок' }, desk: 'Гуляет по экрану', island: 'Отдыхает на островке',
    travel: 'В пути…', hurt: (s) => `Обижен — позовите через ${s}`, angry: (s) => `Злится — позовите через ${s}`, call: 'Позвать', hide: 'Спрятать', hungry: 'Голоден — покормите', feed: 'Еда',
    week: 'Эта неделя', total: 'всего', noStats: 'Данных пока нет', wd: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'], h: 'ч', m: 'мин' },
  en: { names: { blob: 'Cloudy', spark: 'Sparky', ghost: 'Ghosty' }, desk: 'On your screen', island: 'Resting on the island',
    travel: 'On the way…', hurt: (s) => `Hurt — call again in ${s}`, angry: (s) => `Angry — call again in ${s}`, call: 'Call', hide: 'Hide', hungry: 'Hungry — feed me', feed: 'Food',
    week: 'This week', total: 'total', noStats: 'No data yet', wd: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'], h: 'h', m: 'min' },
};
const PET_ICON = {
  blob: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 18a5 5 0 0 1-.6-9.96A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1-.5 8.5z"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c1 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2.6 1.3-4 2.3-5.3.3 1.6 1 2.6 2 3C10.2 7.6 11 4.6 12 2z"/></svg>',
  ghost: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5a7 7 0 0 1 7 7v11l-2.3-1.6L14.4 21 12 19.4 9.6 21l-2.3-2.1L5 20.5v-11a7 7 0 0 1 7-7zM9.5 9a1.2 1.5 0 1 0 0 3 1.2 1.5 0 0 0 0-3zm5 0a1.2 1.5 0 1 0 0 3 1.2 1.5 0 0 0 0-3z"/></svg>',
};
const FOOD_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a9 9 0 1 0 9 9 3.2 3.2 0 0 1-3.6-3.4A3.4 3.4 0 0 1 14 5.2 3 3 0 0 1 12 3zM9 9.2a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6zm5.5 4a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6zm-5 2.3a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2z"/></svg>';
let petNow = null;
function fmtLeft(sec) { return sec >= 60 ? `${Math.ceil(sec / 60)} min` : `${sec} s`; }
function showPet(st) {
  petNow = st;
  const T = PET_TEXT[settings.language] || PET_TEXT.uz;
  $('pet-row').hidden = false;
  $('pet-ico').innerHTML = PET_ICON[st.character] || PET_ICON.blob;
  $('pet-ico').style.setProperty('--pet-c', (PEEK[st.character] || PEEK.blob)[0]);
  $('pet-name').textContent = st.name || T.names[st.character] || T.names.blob;
  const status = $('pet-status');
  status.className = 'pet-status';
  if (st.where === 'island' && st.offended) {
    const left = fmtLeft(st.grudgeLeft).replace('min', settings.language === 'ru' ? 'мин' : settings.language === 'en' ? 'min' : 'daqiqa').replace(' s', settings.language === 'ru' ? ' сек' : settings.language === 'en' ? ' s' : ' soniya');
    status.textContent = (st.character === 'spark' ? T.angry : T.hurt)(left);
    status.classList.add(st.character === 'spark' ? 'angry' : 'sad');
  } else if (st.where === 'desk' && st.hungry) {
    status.textContent = T.hungry;
    status.classList.add('hungry');
  } else status.textContent = T[st.where] || '';
  const feed = $('feed-btn');
  feed.hidden = st.where !== 'desk' || settings.care === false;
  feed.classList.toggle('hungry', !!st.hungry);
  feed.innerHTML = `${FOOD_ICON}<span>${T.feed}</span>`;
  const btn = $('pet-btn');
  btn.hidden = st.where === 'travel';
  btn.textContent = st.where === 'desk' ? T.hide : T.call;
  btn.classList.toggle('primary', st.where === 'island');
}
$('pet-btn').addEventListener('click', () => {
  if (!petNow) return;
  const ev = petNow.where === 'desk' ? 'pet-hide' : 'pet-call';
  if (isTauri) emit(ev, {}).catch(() => {});
});
$('feed-btn').addEventListener('click', () => { if (isTauri) emit('pet-feed', {}).catch(() => {}); });
if (isTauri) listen('pet-state', (e) => showPet(e.payload));

// ---------- this week's screen time: a bar per day and the apps used most
const STATS_ICON = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 20v-7M12 20V5M19 20v-10"/></svg>';
let statsOpen = localStorage.getItem('stats-open') === '1';
const dur = (sec, T) => { const m = Math.round(sec / 60); return m >= 60 ? `${Math.floor(m / 60)} ${T.h}${m % 60 ? ` ${m % 60} ${T.m}` : ''}` : `${m} ${T.m}`; };
async function renderStats() {
  const T = PET_TEXT[settings.language] || PET_TEXT.uz;
  $('stats-btn').innerHTML = STATS_ICON;
  $('stats-btn').title = T.week;
  $('stats-btn').classList.toggle('on', statsOpen);
  $('stats').hidden = !statsOpen;
  if (!statsOpen) return;
  const w = await api.week().catch(() => null);
  if (!w) return;
  const by = Object.fromEntries(w.days);
  const [y, mo, d] = w.today.split('-').map(Number);
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const x = new Date(y, mo - 1, d - i);
    const iso = `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
    days.push({ wd: T.wd[x.getDay()], sec: by[iso] || 0, today: i === 0 });
  }
  const max = Math.max(3600, ...days.map((x) => x.sec));
  const total = days.reduce((a, x) => a + x.sec, 0);
  $('stats-title').textContent = T.week;
  $('stats-total').textContent = total ? `${T.total} ${dur(total, T)}` : '';
  $('stats-bars').innerHTML = days.map((x) => `<div class="${x.today ? 'today' : ''}${x.sec ? '' : ' none'}"><em>${x.sec ? (x.sec >= 3600 ? (x.sec / 3600).toFixed(1) : `${Math.round(x.sec / 60)}′`) : ''}</em><i style="height:${Math.max(2, (x.sec / max) * 36)}px"></i><span>${x.wd}</span></div>`).join('');
  const top = w.apps.slice(0, 4), most = top[0]?.[1] || 1;
  const box = $('stats-apps');
  box.innerHTML = top.length ? top.map(([, sec]) => `<div><b></b><u><i style="width:${Math.max(3, (sec / most) * 100)}%"></i></u><span>${dur(sec, T)}</span></div>`).join('') : `<div class="stats-empty"></div>`;
  [...box.querySelectorAll('b')].forEach((el, i) => { el.textContent = top[i][0]; });   // app names as text, never HTML
  if (!top.length) box.querySelector('.stats-empty').textContent = T.noStats;
}
$('stats-btn').addEventListener('click', () => { statsOpen = !statsOpen; localStorage.setItem('stats-open', statsOpen ? '1' : '0'); renderStats(); });
setInterval(() => { if (statsOpen && expanded) renderStats(); }, 60_000);
let toastTimer = 0;
// the note hangs right under the island and follows it as it opens and closes
function placeToast() { const el = $('pet-toast'); if (!el.hidden) el.style.top = `${island.getBoundingClientRect().bottom + 8}px`; }
function toast(text) {
  const el = $('pet-toast');
  el.textContent = text;
  el.hidden = false;
  placeToast();
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3500);
}
window.__island = { petFx, showPet, toast };

// ---------- clock
const pad = (n) => String(n).padStart(2, '0');
function tickClock() {
  const d = new Date();
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  $('mini-time').textContent = hm;
  $('time').textContent = settings.seconds ? `${hm}:${pad(d.getSeconds())}` : hm;
  $('date').textContent = settings.language === 'en'
    ? `${t.days[d.getDay()]}, ${t.months[d.getMonth()]} ${d.getDate()}`
    : `${t.days[d.getDay()]}, ${d.getDate()}-${t.months[d.getMonth()]}`.replace('-', settings.language === 'ru' ? ' ' : '-');
}

// ---------- battery
function batteryHtml(b) {
  if (!b) return '';
  const lvl = Math.max(4, Math.min(100, b.percent));
  return `${b.charging ? '⚡︎' : ''}${Math.round(b.percent)}% <span class="cell"><span class="lvl" style="width:${(lvl / 100) * 15}px"></span></span>`;
}
async function refreshBattery() {
  battery = await api.battery().catch(() => null);
  for (const el of [$('mini-batt'), $('batt')]) {
    el.innerHTML = batteryHtml(battery);
    el.classList.toggle('low', !!battery && battery.percent <= 20 && !battery.charging);
    el.classList.toggle('charging', !!battery?.charging);
  }
}

// ---------- music
const fmt = (s) => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;
function position() {
  if (!media) return 0;
  const p = media.position + (media.playing ? (performance.now() - media.at) / 1000 : 0);
  return media.duration ? Math.min(p, media.duration) : p;
}

let lastKey = '';
async function refreshMedia() {
  const m = await api.nowPlaying().catch(() => null);
  media = m ? { ...m, at: performance.now() } : null;
  const key = m ? `${m.artist}\u0001${m.title}` : '';
  if (key !== lastKey) { lastKey = key; songChanged(); }
  if (isTauri) emit('music', { playing: !!m?.playing, key }).catch(() => {});
  render();
}

function songChanged() {
  $('cover').src = media?.cover || '';
  $('mini-cover').src = media?.cover || '';
  $('cover').hidden = !media?.cover;
  $('cover-fallback').hidden = !!media?.cover;
  lyrics = null;
  if (media && settings.lyrics) loadLyrics(media);
}

function render() {
  const on = !!media;
  $('media').hidden = !on;
  $('idle-media').textContent = on ? '' : t.nothing;
  $('bars').hidden = !(on && media.playing);
  $('mini-cover').hidden = !(on && media.cover);
  $('mini-batt').hidden = (on && media.playing) || day.focusing;
  if (!on) return;
  $('title').textContent = media.title;
  $('artist').textContent = [media.artist, media.app].filter(Boolean).join(' · ');
  $('play').textContent = media.playing ? '⏸' : '▶';
}

for (const [id, action] of [['prev', 'prev'], ['play', 'toggle'], ['next', 'next']]) {
  $(id).addEventListener('click', async () => {
    if (media && action === 'toggle') { media.position = position(); media.at = performance.now(); media.playing = !media.playing; render(); }
    await api.control(action).catch(() => {});
    setTimeout(refreshMedia, 350);
  });
}

// ---------- lyrics (lrclib.net: free, no key; cached per song)
let lyrics = null;   // { synced: [{t, text}], plain: string } | { none: true } | { loading: true }
async function loadLyrics(m) {
  const key = `ly:${m.artist}|${m.title}`;
  const cached = localStorage.getItem(key);
  if (cached) { lyrics = JSON.parse(cached); return; }
  lyrics = { loading: true };
  const q = new URLSearchParams({ artist_name: m.artist, track_name: m.title });
  if (m.album) q.set('album_name', m.album);
  if (m.duration) q.set('duration', String(Math.round(m.duration)));
  let found = null;
  try {
    let r = await fetch(`https://lrclib.net/api/get?${q}`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) {
      r = await fetch(`https://lrclib.net/api/search?${new URLSearchParams({ track_name: m.title, artist_name: m.artist })}`, { signal: AbortSignal.timeout(15000) });
      const list = r.ok ? await r.json() : [];
      found = list.find((x) => x.syncedLyrics) || list[0] || null;
    } else {
      found = await r.json();
    }
  } catch { /* offline */ }
  if (`${media?.artist}\u0001${media?.title}` !== `${m.artist}\u0001${m.title}`) return;   // song changed meanwhile
  lyrics = found?.syncedLyrics ? { synced: parseLrc(found.syncedLyrics) } : found?.plainLyrics ? { plain: found.plainLyrics } : { none: true };
  try { localStorage.setItem(key, JSON.stringify(lyrics)); } catch { /* full */ }
}
function parseLrc(text) {
  const out = [];
  for (const line of text.split('\n')) {
    const m = line.match(/^\[(\d+):(\d+(?:\.\d+)?)\](.*)$/);
    if (m) out.push({ t: +m[1] * 60 + +m[2], text: m[3].trim() });
  }
  return out;
}
let shownLine = '';
function renderLyrics() {
  const box = $('lyrics');
  const show = settings.lyrics && !!media && !!lyrics;
  box.hidden = !show;
  if (!show) return 0;
  let now = '', next = '';
  if (lyrics.loading) now = t.searching;
  else if (lyrics.none) now = t.noLyrics;
  else if (lyrics.plain) now = lyrics.plain.split('\n').find((l) => l.trim()) || '';
  else {
    const p = position() + 0.3;
    let i = lyrics.synced.findIndex((l) => l.t > p) - 1;
    if (i === -2) i = lyrics.synced.length - 1;
    now = i >= 0 ? lyrics.synced[i].text || '♪' : '♪';
    next = lyrics.synced[i + 1]?.text || '';
  }
  if (now !== shownLine) { shownLine = now; $('ly-now').textContent = now; $('ly-next').textContent = next; }
  return 1;
}

// ---------- music bars: real loudness on Windows, a gentle fake dance elsewhere
const bars = [...document.querySelectorAll('#bars i')];
let level = null, levelSmooth = 0;
async function refreshLevel() { level = await api.level().catch(() => null); }
function renderBars(time) {
  if (!media?.playing) return;
  const real = typeof level === 'number';
  levelSmooth += ((real ? Math.min(1, level * 4) : 0.6) - levelSmooth) * 0.3;
  bars.forEach((b, i) => {
    const wave = 0.45 + 0.55 * Math.abs(Math.sin(time / (170 + i * 37) + i * 1.7));
    b.style.height = `${3 + 11 * levelSmooth * wave}px`;
  });
}

// ---------- expand under the cursor; click-through everywhere else
const win = isTauri ? getCurrentWindow() : null;
let winPos = { x: 0, y: 0 }, scale = window.devicePixelRatio || 1, mouse = { x: -1, y: -1 };
let ignoring = null, leaveAt = 0;
async function refreshWindow() {
  if (!win) return;
  scale = await win.scaleFactor();
  winPos = await win.outerPosition();
}
let polling = false;
async function pollCursor() {
  if (!win || polling) return;
  polling = true;
  try {
    const c = await cursorPosition();
    mouse = { x: (c.x - winPos.x) / scale, y: (c.y - winPos.y) / scale };
  } catch { /* ignore */ }
  polling = false;
}
if (!isTauri) addEventListener('mousemove', (e) => { mouse = { x: e.clientX, y: e.clientY }; });

function setIgnore(v) {
  if (!win || v === ignoring) return;
  ignoring = v;
  win.setIgnoreCursorEvents(v).catch(() => {});
}

function frame(time) {
  pollCursor();
  const r = island.getBoundingClientRect();
  const over = mouse.x >= r.left - 6 && mouse.x <= r.right + 6 && mouse.y >= 0 && mouse.y <= r.bottom + 6;
  if (over) {
    leaveAt = 0;
    if (!expanded) { expanded = true; island.classList.add('expanded'); island.classList.remove('collapsed'); }
  } else if (expanded) {
    if (!leaveAt) leaveAt = time + 450;
    else if (time > leaveAt) { expanded = false; leaveAt = 0; island.classList.remove('expanded'); island.classList.add('collapsed'); }
  }
  setIgnore(!over);

  const hasLyrics = renderLyrics();
  if (media) {
    const p = position();
    $('pos').textContent = fmt(p);
    $('dur').textContent = media.duration ? fmt(media.duration) : '';
    $('fill').style.width = media.duration ? `${(100 * p) / media.duration}%` : '0';
  }
  island.style.setProperty('--h', `${island.querySelector('.full').scrollHeight}px`);
  void hasLyrics;
  renderBars(time);
  placeToast();
  requestAnimationFrame(frame);
}

// ---------- start
function applySettings(s) {
  settings = { ...settings, ...s };
  t = TEXT[settings.language] || TEXT.uz;
  day.setLanguage(settings.language);
  tickClock();
  render();
  renderStats();
}
applySettings(await api.settings().catch(() => ({})));
if (isTauri) listen('settings-changed', (e) => { const had = settings.lyrics; applySettings(e.payload); day.settingsChanged(); if (!had && settings.lyrics && media) loadLyrics(media); });
day.start();
await refreshWindow();
setInterval(refreshWindow, 3000);
setInterval(tickClock, 1000);
refreshBattery(); setInterval(refreshBattery, 30000);
refreshMedia(); setInterval(refreshMedia, 1500);
setInterval(refreshLevel, 80);
requestAnimationFrame(frame);
