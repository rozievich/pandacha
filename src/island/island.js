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
function petFx({ kind, character }) {
  const peek = $('peek');
  const [c, eye] = PEEK[character] || PEEK.blob;
  peek.style.setProperty('--peek', c);
  peek.style.setProperty('--peek-eye', eye);
  if (kind === 'open') islandAnim('bump');
  if (kind === 'peek') { peek.hidden = false; }
  if (kind === 'shake') islandAnim('shake');
  if (kind === 'drop') { peek.hidden = true; islandAnim('bump'); puffDust(); }
}
$('peek').addEventListener('click', () => { if (isTauri) emit('pet-out', {}).catch(() => {}); else petFx({ kind: 'drop' }); });
if (isTauri) listen('island-fx', (e) => petFx(e.payload || {}));
window.__island = { petFx };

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
    let r = await fetch(`https://lrclib.net/api/get?${q}`);
    if (!r.ok) {
      r = await fetch(`https://lrclib.net/api/search?${new URLSearchParams({ track_name: m.title, artist_name: m.artist })}`);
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
  requestAnimationFrame(frame);
}

// ---------- start
function applySettings(s) {
  settings = { ...settings, ...s };
  t = TEXT[settings.language] || TEXT.uz;
  day.setLanguage(settings.language);
  tickClock();
  render();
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
